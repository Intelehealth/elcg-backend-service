import { Transaction } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { DicConfig } from '@/modules/config/config.model';
import { DicPublish } from '@/modules/config/publish.model';
import * as auditTrailRepository from '@/modules/audit-trail/audit-trail.repository';
import { AUDIT_ACTIVITY } from '@/modules/audit-trail/audit-trail.model';
import type { AuditActor } from '@/modules/audit-trail/audit-trail.repository';

export async function findAllConfigs(): Promise<DicConfig[]> {
  return DicConfig.findAll({
    attributes: ['id', 'key', 'value', 'type', 'published'],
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

export async function findMaxPublishId(): Promise<number | null> {
  return DicPublish.max<number | null, DicPublish>('id');
}

/** Records a publish: the bundle row, every key marked published, the audit entry. */
export async function recordPublish(
  name: string,
  path: string,
  actor: AuditActor,
  version: number,
): Promise<void> {
  await sequelize.transaction(async (transaction) => {
    await DicPublish.create({ name, path }, { transaction });
    await DicConfig.update({ published: true }, { where: { published: false }, transaction });
    await auditTrailRepository.record(
      actor,
      AUDIT_ACTIVITY.CONFIG_PUBLISHED,
      `Config version ${version} published.`,
      transaction,
    );
  });
}
