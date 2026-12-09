import { Request } from 'express';
import { HttpError } from '@/middleware/error-handler';
import type { AuditActor } from '@/modules/audit-trail/audit-trail.repository';

/** The signed-in user, for the audit trail. Use only behind `requireAuth`. */
export function actorFrom(req: Request): AuditActor {
  if (!req.user) {
    throw new HttpError(401, 'AUTH_REQUIRED', 'Authorization header missing');
  }
  return { userId: req.user.userId, name: req.user.name };
}
