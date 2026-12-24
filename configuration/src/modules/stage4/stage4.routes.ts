import { Router } from 'express';
import { asyncHandler } from '@/utils/async-handler';
import { requireAuth } from '@/modules/jwt/jwt.middleware';
import { ADMIN_ROLES, requireRoles } from '@/modules/jwt/roles.middleware';
import * as stage4Controller from '@/modules/stage4/stage4.controller';

/**
 * Stage 4 (early postpartum monitoring) fields (`screens.stage4`), mounted at
 * `/api/stage4`. Built in the stage3 module's pattern; IH has no equivalent.
 *
 * Every route needs a token. Writes also need an admin role.
 */
const router = Router();
const adminOnly = requireRoles(...ADMIN_ROLES);

router.use(requireAuth);

/* GET /api/stage4/all — Stage 4 as published, with admin details */
router.get('/all', asyncHandler(stage4Controller.getAll));

/* POST /api/stage4/discardChanges — back to the last published version (the seeded one before a publish) */
router.post('/discardChanges', adminOnly, asyncHandler(stage4Controller.discardChanges));

/* PUT /api/stage4/updateIsEnabled/:id — { isEnabled } */
router.put('/updateIsEnabled/:id', adminOnly, asyncHandler(stage4Controller.updateIsEnabled));

/* PUT /api/stage4/updateIsMandatory/:id — { isMandatory } */
router.put('/updateIsMandatory/:id', adminOnly, asyncHandler(stage4Controller.updateIsMandatory));

/* PUT /api/stage4/updateIsEditable/:id — { isEditable } */
router.put('/updateIsEditable/:id', adminOnly, asyncHandler(stage4Controller.updateIsEditable));

/* PUT /api/stage4/updateValidation/:id — { validation: { min, max } } */
router.put('/updateValidation/:id', adminOnly, asyncHandler(stage4Controller.updateValidation));

/* PUT /api/stage4/updateLabel/:id — { label: { en, hi, … } } */
router.put('/updateLabel/:id', adminOnly, asyncHandler(stage4Controller.updateLabel));

/* PUT /api/stage4/updateOption/:id — { value, isEnabled?, label? } */
router.put('/updateOption/:id', adminOnly, asyncHandler(stage4Controller.updateOption));

export default router;
