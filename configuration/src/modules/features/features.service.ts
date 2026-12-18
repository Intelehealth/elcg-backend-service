import { Transaction } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { HttpError } from '@/middleware/error-handler';
import * as featuresRepository from '@/modules/features/features.repository';
import * as configRepository from '@/modules/config/config.repository';
import * as auditTrailRepository from '@/modules/audit-trail/audit-trail.repository';
import { AUDIT_ACTIVITY } from '@/modules/audit-trail/audit-trail.model';
import { FEATURE_NOT_FOUND, FEATURES_BUNDLE_KEY } from '@/modules/features/features.dto';
import type { AuditActor } from '@/modules/audit-trail/audit-trail.repository';
import type { Feature } from '@/modules/features/features.model';
import type { FeatureItem, FeaturesBundle } from '@/modules/features/features.dto';

function toItem(row: Feature): FeatureItem {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    isEnabled: Boolean(row.isEnabled),
    settings: row.settings ?? null,
    platform: row.platform,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Each feature keyed by its key, its settings next to `isEnabled`. */
function toBundle(rows: Feature[]): FeaturesBundle {
  const bundle: FeaturesBundle = {};
  for (const row of rows) {
    bundle[row.key] = { isEnabled: Boolean(row.isEnabled), ...(row.settings ?? {}) };
  }
  return bundle;
}

/**
 * The bundle's `features` entry as the tables give it now (JSON text).
 */
export async function buildBundleValue(transaction?: Transaction): Promise<string> {
  return JSON.stringify(toBundle(await featuresRepository.findAll(transaction)));
}

/** Every feature, in seed order. */
export async function getAll(): Promise<FeatureItem[]> {
  return (await featuresRepository.findAll()).map(toItem);
}

/** One feature by key, as IH's `getByKey` (404 when unknown). */
export async function getByKey(key: string): Promise<FeatureItem> {
  const feature = await featuresRepository.findByKey(key);
  if (!feature) {
    throw new HttpError(404, 'FEATURE_NOT_FOUND', FEATURE_NOT_FOUND);
  }
  return toItem(feature);
}

/**
 * Switches a feature on or off. The feature, the bundle's `features` entry (unpublished)
 * and the audit entry commit in one transaction. An unchanged value is a no-op, as in IH.
 */
export async function updateIsEnabled(
  id: number,
  isEnabled: boolean,
  actor: AuditActor,
): Promise<void> {
  const feature = await featuresRepository.findById(id);
  if (!feature) {
    throw new HttpError(404, 'FEATURE_NOT_FOUND', FEATURE_NOT_FOUND);
  }
  if (Boolean(feature.isEnabled) === isEnabled) return;

  await sequelize.transaction(async (transaction) => {
    await featuresRepository.updateIsEnabled(id, isEnabled, transaction);
    await configRepository.updateConfigValue(
      FEATURES_BUNDLE_KEY,
      await buildBundleValue(transaction),
      transaction,
    );
    await auditTrailRepository.record(
      actor,
      AUDIT_ACTIVITY.FEATURE_CONFIG_UPDATED,
      `${isEnabled ? 'Enabled' : 'Disabled'} "${feature.key}" config.`,
      transaction,
    );
  });
}
