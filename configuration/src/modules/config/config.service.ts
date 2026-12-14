import fs from 'fs';
import path from 'path';
import { HttpError } from '@/middleware/error-handler';
import { PUBLIC_DIR, resolveInside } from '@/utils/public-dir';
import * as configRepository from '@/modules/config/config.repository';
import {
  CONFIG_PROFILE,
  CONFIG_SCHEMA_VERSION,
  NOTHING_PUBLISHED,
  NOTHING_TO_PUBLISH,
} from '@/modules/config/config.dto';
import type { DicConfig } from '@/modules/config/config.model';
import type { AuditActor } from '@/modules/audit-trail/audit-trail.repository';
import type {
  ConfigBundle,
  ConfigValueType,
  PublishedConfig,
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

/**
 * Every key with its parsed value. A dotted key nests: `screens.registration` becomes
 * `bundle.screens.registration`, so several modules can each own one part of `screens`.
 */
function toBundle(rows: DicConfig[]): ConfigBundle {
  const bundle: ConfigBundle = {};
  for (const row of rows) {
    const path = row.key.split('.');
    const leaf = path.pop() as string;
    let parent = bundle;
    for (const part of path) {
      parent = (parent[part] ??= {}) as ConfigBundle;
    }
    parent[leaf] = parseValue(row.type, row.value);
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

  const filePath = resolveInside(CONFIGS_DIR, latest.path);
  if (!filePath || !fs.existsSync(filePath)) {
    /* The DB row outlived its file: PUBLIC_DIR was not on a persistent volume. */
    throw new HttpError(500, 'PUBLISHED_CONFIG_MISSING', 'Published config file not found');
  }
  return JSON.parse(await fs.promises.readFile(filePath, 'utf8')) as PublishedConfig;
}

/**
 * Writes every key to a new bundle file as the next version, stamped with when and by
 * whom it was published, then records it. `schemaVersion` and `profile` (hardcoded for
 * now) lead, in the Phase 1 config's order. Refuses when every key is already published,
 * as IH does.
 */
export async function publish(actor: AuditActor): Promise<{ version: number }> {
  const rows = await configRepository.findAllConfigs();
  if (!rows.some((row) => !row.published)) {
    throw new HttpError(400, 'NOTHING_TO_PUBLISH', NOTHING_TO_PUBLISH);
  }

  const version = ((await configRepository.findMaxPublishId()) ?? 0) + 1;
  const publishedAt = new Date();
  const bundle: PublishedConfig = {
    schemaVersion: CONFIG_SCHEMA_VERSION,
    version,
    profile: CONFIG_PROFILE,
    ...toBundle(rows),
    publishedAt: publishedAt.toISOString(),
    publishedBy: actor.name,
  };

  const fileName = `config-${publishedAt.getTime()}.json`;
  await fs.promises.mkdir(CONFIGS_DIR, { recursive: true });
  await fs.promises.writeFile(path.join(CONFIGS_DIR, fileName), JSON.stringify(bundle));

  await configRepository.recordPublish(fileName, `configs/${fileName}`, actor, version);
  return { version };
}
