import { Transaction } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { DicConfig } from '@/modules/config/config.model';
import { DicPublish } from '@/modules/config/publish.model';
import * as auditTrailRepository from '@/modules/audit-trail/audit-trail.repository';
import { AUDIT_ACTIVITY } from '@/modules/audit-trail/audit-trail.model';
import type { AuditActor } from '@/modules/audit-trail/audit-trail.repository';

export async function findAllConfigs(): Promise<DicConfig[]> {
  return DicConfig.findAll({
    attributes: ['id', 'key', 'value', 'type', 'published', 'publishId'],
    order: [['id', 'ASC']],
  });
}

/**
 * Stores a module's part of the bundle and marks it unpublished, so the next
 * publish picks it up. Pass the caller's transaction so the change and its
 * bundle entry commit together.
 */
export async function updateConfigValue(
  key: string,
  value: string,
  transaction?: Transaction,
): Promise<void> {
  await DicConfig.update({ value, published: false }, { where: { key }, transaction });
}

export async function findLatestPublish(): Promise<DicPublish | null> {
  return DicPublish.findOne({
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
  });
}

export async function findAllPublishes(): Promise<DicPublish[]> {
  return DicPublish.findAll({ order: [['id', 'ASC']] });
}

export async function findMaxPublishId(): Promise<number | null> {
  return DicPublish.max<number | null, DicPublish>('id');
}

/**
 * Records a publish: the bundle row (its id is the version), the shipped keys marked
 * published by it, the audit entry. `keys` is null when every key was published.
 */
export async function recordPublish(publish: {
  version: number;
  name: string;
  path: string;
  actor: AuditActor;
  keys: string[] | null;
  shippedKeys: string[];
}): Promise<void> {
  const { version, name, path, actor, keys, shippedKeys } = publish;
  await sequelize.transaction(async (transaction) => {
    await DicPublish.create({ id: version, name, path, publishedBy: actor.name }, { transaction });
    await DicConfig.update(
      { published: true, publishId: version },
      { where: { key: shippedKeys }, transaction },
    );
    await auditTrailRepository.record(
      actor,
      AUDIT_ACTIVITY.CONFIG_PUBLISHED,
      keys
        ? `Config version ${version} published: ${keys.join(', ')}.`
        : `Config version ${version} published.`,
      transaction,
    );
  });
}
