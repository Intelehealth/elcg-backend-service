import { Router } from 'express';
import { asyncHandler } from '@/utils/async-handler';
import { requireAuth } from '@/modules/jwt/jwt.middleware';
import { ADMIN_ROLES, requireRoles } from '@/modules/jwt/roles.middleware';
import * as stage3Controller from '@/modules/stage3/stage3.controller';

/**
 * Stage 3 (delivery) fields (`screens.stage3`), mounted at `/api/stage3`. Built in the
 * visit details module's pattern; IH has no equivalent.
 *
 * Every route needs a token. Writes also need an admin role.
 */
const router = Router();
const adminOnly = requireRoles(...ADMIN_ROLES);

router.use(requireAuth);

/* GET /api/stage3/all — Stage 3 as published, with admin details */
router.get('/all', asyncHandler(stage3Controller.getAll));

/* POST /api/stage3/discardChanges — back to the last published version (the seeded one before a publish) */
router.post('/discardChanges', adminOnly, asyncHandler(stage3Controller.discardChanges));

/* PUT /api/stage3/updateIsEnabled/:id — { isEnabled } */
router.put('/updateIsEnabled/:id', adminOnly, asyncHandler(stage3Controller.updateIsEnabled));

/* PUT /api/stage3/updateIsMandatory/:id — { isMandatory } */
router.put('/updateIsMandatory/:id', adminOnly, asyncHandler(stage3Controller.updateIsMandatory));

/* PUT /api/stage3/updateIsEditable/:id — { isEditable } */
router.put('/updateIsEditable/:id', adminOnly, asyncHandler(stage3Controller.updateIsEditable));

/* PUT /api/stage3/updateLabel/:id — { label: { en, hi, … } } */
router.put('/updateLabel/:id', adminOnly, asyncHandler(stage3Controller.updateLabel));

/* PUT /api/stage3/updateOption/:id — { value, isEnabled?, label? } */
router.put('/updateOption/:id', adminOnly, asyncHandler(stage3Controller.updateOption));

/* PUT /api/stage3/updateOptionOrder/:id — { values: [...] } */
router.put('/updateOptionOrder/:id', adminOnly, asyncHandler(stage3Controller.updateOptionOrder));

export default router;
