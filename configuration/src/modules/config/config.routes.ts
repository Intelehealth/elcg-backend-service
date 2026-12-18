import { Router } from 'express';
import { asyncHandler } from '@/utils/async-handler';
import { requireAuth } from '@/modules/jwt/jwt.middleware';
import { ADMIN_ROLES, requireRoles } from '@/modules/jwt/roles.middleware';
import * as configController from '@/modules/config/config.controller';

/**
 * The config bundle, ported from IH `ConfigRoutes`. Mounted at `/api/config`, so the
 * paths match IH and the mobile app's existing `getPublishedConfig` call.
 *
 * Both bundle reads are public, as in IH: the apps need the bundle (branding included)
 * on splash and login, before anyone has signed in. The publish status needs a token.
 */
const router = Router();

/* GET /api/config/getApplicationConfig — every key, published or not */
router.get('/getApplicationConfig', asyncHandler(configController.getApplicationConfig));

/* GET /api/config/getPublishedConfig — the last published bundle */
router.get('/getPublishedConfig', asyncHandler(configController.getPublishedConfig));

/* GET /api/config/status — per key: unpublished changes, and the publish that shipped it */
router.get('/status', requireAuth, asyncHandler(configController.getStatus));

/* POST /api/config/publish — { keys? }: publish pending changes (all, or those keys) as the next version */
router.post(
  '/publish',
  requireAuth,
  requireRoles(...ADMIN_ROLES),
  asyncHandler(configController.publish),
);

export default router;
