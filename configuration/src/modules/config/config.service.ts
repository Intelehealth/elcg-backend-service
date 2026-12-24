import fs from 'fs';
import path from 'path';
import { isDeepStrictEqual } from 'util';
import type { Transaction } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { HttpError } from '@/middleware/error-handler';
import { PUBLIC_DIR, resolveInside } from '@/utils/public-dir';
import * as configRepository from '@/modules/config/config.repository';
import * as auditTrailRepository from '@/modules/audit-trail/audit-trail.repository';
import { AUDIT_ACTIVITY } from '@/modules/audit-trail/audit-trail.model';
import {
  CONFIG_PROFILE,
  CONFIG_SCHEMA_VERSION,
  NO_BASELINE,
  NOTHING_PUBLISHED,
  NOTHING_TO_DISCARD,
  NOTHING_TO_PUBLISH,
  UNKNOWN_CONFIG_KEY,
} from '@/modules/config/config.dto';
import {
  restoreRows,
  SECTION_TABLES,
  snapshotRows,
  type Baseline,
} from '@/modules/config/section-tables';
import type { DicConfig } from '@/modules/config/config.model';
import type { DicPublish } from '@/modules/config/publish.model';
import type { AuditActor } from '@/modules/audit-trail/audit-trail.repository';
import type {
  ConfigBundle,
  ConfigStatus,
  ConfigValueType,
  PublishedConfig,
  PublishInfo,
} from '@/modules/config/config.dto';

/** Published bundles are written here, as IH writes `dist/public/configs`. */
export const CONFIGS_DIR = path.join(PUBLIC_DIR, 'configs');

/**
 * Parses a stored value the way IH's `parseValue` does. A boolean may be stored as
 * `1`/`0` or `true`/`false`. A null value stays null; IH would parse it to 0 or false.
 */
export function parseValue(type: ConfigValueType, value: string | null): unknown {
  if (value === null) return null;
  switch (type) {
    case 'array':
    case 'json':
      return JSON.parse(value);
    case 'number':
      return Number(value);
    case 'boolean':
      return Number.isNaN(Number(value)) ? value === 'true' : Boolean(Number(value));
    case 'string':
      return value;
  }
}

/** A dotted key's path: `screens.registration` → `['screens', 'registration']`. */
const pathOf = (key: string): string[] => key.split('.');

function getIn(bundle: ConfigBundle, key: string): { found: boolean; value?: unknown } {
  let node: unknown = bundle;
  for (const part of pathOf(key)) {
    if (node === null || typeof node !== 'object' || !(part in node)) return { found: false };
    node = (node as ConfigBundle)[part];
  }
  return { found: true, value: node };
}

function setIn(bundle: ConfigBundle, key: string, value: unknown): void {
  const path = pathOf(key);
  const leaf = path.pop() as string;
  let parent = bundle;
  for (const part of path) {
    parent = (parent[part] ??= {}) as ConfigBundle;
  }
  parent[leaf] = value;
}

/**
 * Every key with its parsed value. A dotted key nests: `screens.registration` becomes
 * `bundle.screens.registration`, so several modules can each own one part of `screens`.
 */
function toBundle(rows: DicConfig[]): ConfigBundle {
  const bundle: ConfigBundle = {};
  for (const row of rows) setIn(bundle, row.key, parseValue(row.type, row.value));
  return bundle;
}

/**
 * The bundle with only `keys` at their current value: every other key as the `previous`
 * bundle published it, and left out if it was never published. Keys keep the order of a
 * full bundle.
 */
function toPartialBundle(
  rows: DicConfig[],
  keys: ReadonlySet<string>,
  previous: ConfigBundle | null,
): ConfigBundle {
  const bundle: ConfigBundle = {};
  for (const row of rows) {
    if (keys.has(row.key)) {
      setIn(bundle, row.key, parseValue(row.type, row.value));
      continue;
    }
    const published = previous ? getIn(previous, row.key) : { found: false };
    if (published.found) setIn(bundle, row.key, published.value);
  }
  return bundle;
}

/**
 * `schemaVersion` and `profile` (both hardcoded for now), then every key with its current
 * value, published or not.
 */
export async function getApplicationConfig(): Promise<ConfigBundle> {
  return {
    schemaVersion: CONFIG_SCHEMA_VERSION,
    profile: CONFIG_PROFILE,
    ...toBundle(await configRepository.findAllConfigs()),
  };
}

/** The last published bundle, read back from its file. */
export async function getPublishedConfig(): Promise<PublishedConfig> {
  const latest = await configRepository.findLatestPublish();
  if (!latest) {
    throw new HttpError(400, 'NOTHING_PUBLISHED', NOTHING_PUBLISHED);
  }
  return readBundle(latest);
}

/**
 * A key's value in the last published bundle. `found` is false when nothing has been
 * published yet, or that bundle has no such key.
 */
export async function getPublishedValue(key: string): Promise<{ found: boolean; value?: unknown }> {
  const latest = await configRepository.findLatestPublish();
  if (!latest) return { found: false };
  return getIn(await readBundle(latest), key);
}

async function readBundle(publish: DicPublish): Promise<PublishedConfig> {
  const filePath = resolveInside(CONFIGS_DIR, publish.path);
  if (!filePath || !fs.existsSync(filePath)) {
    /* The DB row outlived its file: PUBLIC_DIR was not on a persistent volume. */
    throw new HttpError(500, 'PUBLISHED_CONFIG_MISSING', 'Published config file not found');
  }
  return JSON.parse(await fs.promises.readFile(filePath, 'utf8')) as PublishedConfig;
}

/**
 * Writes the next bundle version, stamped with when and by whom it was published, then
 * records it. `schemaVersion` and `profile` (hardcoded for now) lead, in the Phase 1
 * config's order.
 *
 * Without `keys` every key is published at its current value, as IH does. With `keys`
 * (one admin section, say) only those are: every other key goes out as the last bundle
 * had it, so another section's pending changes stay pending. Either way the call is
 * refused when none of the keys has a change to publish, as IH does.
 */
export async function publish(
  actor: AuditActor,
  keys?: string[],
): Promise<{ version: number; keys: string[] }> {
  const rows = await configRepository.findAllConfigs();
  if (keys) {
    const known = new Set(rows.map((row) => row.key));
    const unknown = keys.filter((key) => !known.has(key));
    if (unknown.length) {
      throw new HttpError(
        400,
        'UNKNOWN_CONFIG_KEY',
        `${UNKNOWN_CONFIG_KEY}: ${unknown.join(', ')}`,
      );
    }
  }

  const selected = keys ? rows.filter((row) => keys.includes(row.key)) : rows;
  if (!selected.some((row) => !row.published)) {
    throw new HttpError(400, 'NOTHING_TO_PUBLISH', NOTHING_TO_PUBLISH);
  }
  /* What this publish ships at a new value: pending keys, and keys never published before. */
  const shippedKeys = selected
    .filter((row) => !row.published || row.publishId === null)
    .map((row) => row.key);

  let body: ConfigBundle;
  if (keys) {
    const latest = await configRepository.findLatestPublish();
    const previous = latest ? await readBundle(latest) : null;
    body = toPartialBundle(rows, new Set(selected.map((row) => row.key)), previous);
  } else {
    body = toBundle(rows);
  }

  /* The shipped field sections' rows: what their Discard Changes goes back to from now on. */
  const baselines: Record<string, string> = {};
  for (const key of shippedKeys) {
    const tables = SECTION_TABLES[key];
    if (tables) baselines[key] = JSON.stringify(await snapshotRows(tables));
  }

  const version = ((await configRepository.findMaxPublishId()) ?? 0) + 1;
  const publishedAt = new Date();
  const bundle: PublishedConfig = {
    schemaVersion: CONFIG_SCHEMA_VERSION,
    version,
    profile: CONFIG_PROFILE,
    ...body,
    publishedAt: publishedAt.toISOString(),
    publishedBy: actor.name,
  };

  const fileName = `config-${publishedAt.getTime()}.json`;
  await fs.promises.mkdir(CONFIGS_DIR, { recursive: true });
  await fs.promises.writeFile(path.join(CONFIGS_DIR, fileName), JSON.stringify(bundle));

  await configRepository.recordPublish({
    version,
    name: fileName,
    path: `configs/${fileName}`,
    actor,
    keys: keys ? shippedKeys : null,
    shippedKeys,
    baselines,
  });
  return { version, keys: shippedKeys };
}

function toPublishInfo(publish: DicPublish): PublishInfo {
  return { version: publish.id, publishedAt: publish.createdAt, publishedBy: publish.publishedBy };
}

/**
 * Whether a key has changes the apps do not have. Once published, that is `!published`.
 * Before the first publish every key is unpublished, so it is whether the key differs from
 * the seed: a field section's rows against its seeded baseline (exact whatever the
 * deployment's units), any other key's value against its default.
 */
async function hasChanges(row: DicConfig): Promise<boolean> {
  if (row.publishId !== null && row.publishId !== undefined) return !row.published;
  const tables = SECTION_TABLES[row.key];
  if (tables && row.baseline) {
    return !isDeepStrictEqual(await snapshotRows(tables), JSON.parse(row.baseline));
  }
  if (row.defaultValue === null || row.defaultValue === undefined) return !row.published;
  return !isDeepStrictEqual(
    parseValue(row.type, row.value),
    parseValue(row.type, row.defaultValue),
  );
}

/**
 * The current bundle version, and per key whether it has unpublished changes and which
 * publish shipped its current value: what each admin section's card shows.
 */
export async function getStatus(): Promise<ConfigStatus> {
  const [rows, publishes] = await Promise.all([
    configRepository.findAllConfigs(),
    configRepository.findAllPublishes(),
  ]);
  const byId = new Map(publishes.map((publish) => [publish.id, publish]));
  const latest = publishes.length ? publishes[publishes.length - 1] : null;
  return {
    latest: latest ? toPublishInfo(latest) : null,
    keys: await Promise.all(
      rows.map(async (row) => {
        const shippedBy = row.publishId === null ? undefined : byId.get(row.publishId);
        return {
          key: row.key,
          published: Boolean(row.published),
          hasChanges: await hasChanges(row),
          lastPublish: shippedBy ? toPublishInfo(shippedBy) : null,
        };
      }),
    ),
  };
}

/**
 * A field section's Discard Changes: puts its rows back to the key's baseline (the last
 * publish, or the seed before one), rebuilds its bundle entry with `rebuild` and writes
 * the audit entry, all in one transaction. The key is marked published again when the
 * rebuilt entry is the one the apps have.
 */
export async function discardSectionChanges(
  key: string,
  rebuild: (transaction: Transaction) => Promise<string>,
  actor: AuditActor,
  description: string,
): Promise<void> {
  const tables = SECTION_TABLES[key];
  const row = await configRepository.findConfigByKey(key);
  if (!tables || !row || !(await hasChanges(row))) {
    throw new HttpError(400, 'NOTHING_TO_DISCARD', NOTHING_TO_DISCARD);
  }
  if (!row.baseline) {
    throw new HttpError(400, 'NO_BASELINE', NO_BASELINE);
  }
  const baseline = JSON.parse(row.baseline) as Baseline;
  const shipped = row.publishId === null ? { found: false } : await getPublishedValue(key);

  await sequelize.transaction(async (transaction) => {
    await restoreRows(tables, baseline, transaction);
    const value = await rebuild(transaction);
    const published = shipped.found && isDeepStrictEqual(JSON.parse(value), shipped.value);
    await configRepository.setConfigValue(key, value, published, transaction);
    await auditTrailRepository.record(
      actor,
      AUDIT_ACTIVITY.CONFIG_CHANGES_DISCARDED,
      description,
      transaction,
    );
  });
}
