import { Router } from 'express';
import { asyncHandler } from '@/utils/async-handler';
import { requireAuth } from '@/modules/jwt/jwt.middleware';
import { ADMIN_ROLES, requireRoles } from '@/modules/jwt/roles.middleware';
import * as configController from '@/modules/config/config.controller';

/**
 * The config bundle, ported from IH `ConfigRoutes`. Mounted at `/api/config`, so the
 * paths match IH and the mobile app's existing `getPublishedConfig` call.
 *
 * Both reads are public, as in IH: the apps need the bundle (branding included)
 * on splash and login, before anyone has signed in.
 */
const router = Router();

/* GET /api/config/getApplicationConfig — every key, published or not */
router.get('/getApplicationConfig', asyncHandler(configController.getApplicationConfig));

/* GET /api/config/getPublishedConfig — the last published bundle */
router.get('/getPublishedConfig', asyncHandler(configController.getPublishedConfig));

/* POST /api/config/publish — publish every pending change as the next version */
router.post(
  '/publish',
  requireAuth,
  requireRoles(...ADMIN_ROLES),
  asyncHandler(configController.publish),
);

export default router;
