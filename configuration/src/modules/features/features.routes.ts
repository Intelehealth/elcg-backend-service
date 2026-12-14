import { Router } from 'express';
import { asyncHandler } from '@/utils/async-handler';
import { requireAuth } from '@/modules/jwt/jwt.middleware';
import { ADMIN_ROLES, requireRoles } from '@/modules/jwt/roles.middleware';
import * as featuresController from '@/modules/features/features.controller';

/**
 * App features switched on or off, ported from IH `FeaturesRoutes`. Mounted at
 * `/api/feature`, so the paths match IH.
 *
 * Every route needs a token, as in IH. Switching a feature also needs an admin role;
 * IH let any signed-in user do it.
 */
const router = Router();

router.use(requireAuth);

/* GET /api/feature/all — every feature */
router.get('/all', asyncHandler(featuresController.getAll));

/* GET /api/feature/getByKey/:key — one feature */
router.get('/getByKey/:key', asyncHandler(featuresController.getByKey));

/* PUT /api/feature/updateIsEnabled/:id — { isEnabled } */
router.put(
  '/updateIsEnabled/:id',
  requireRoles(...ADMIN_ROLES),
  asyncHandler(featuresController.updateIsEnabled),
);

export default router;
