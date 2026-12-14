import { Transaction } from 'sequelize';
import { AuditTrail, AuditActivity } from '@/modules/audit-trail/audit-trail.model';

/** The user an audit entry is attributed to, taken from the access token. */
export interface AuditActor {
  userId: string;
  name: string;
}

/** Writes one audit entry, inside the caller's transaction when one is given. */
export async function record(
  actor: AuditActor,
  activityType: AuditActivity,
  description: string,
  transaction?: Transaction,
): Promise<AuditTrail> {
  return AuditTrail.create(
    { userId: actor.userId, userName: actor.name, activityType, description },
    { transaction },
  );
}
