import { Router } from 'express';
import { asyncHandler } from '@/utils/async-handler';
import { requireAuth } from '@/modules/jwt/jwt.middleware';
import { ADMIN_ROLES, requireRoles } from '@/modules/jwt/roles.middleware';
import * as visitDetailsController from '@/modules/visit-details/visit-details.controller';

/**
 * Visit details fields (`screens.visitDetails`), mounted at `/api/visitDetails`. Built in
 * the patient registration module's pattern; IH has no equivalent.
 *
 * Every route needs a token. Writes also need an admin role.
 */
const router = Router();
const adminOnly = requireRoles(...ADMIN_ROLES);

router.use(requireAuth);

/* GET /api/visitDetails/all — the visit details as published, with admin details */
router.get('/all', asyncHandler(visitDetailsController.getAll));

/* POST /api/visitDetails/discardChanges — back to the last published version (the seeded one before a publish) */
router.post('/discardChanges', adminOnly, asyncHandler(visitDetailsController.discardChanges));

/* PUT /api/visitDetails/updateIsEnabled/:id — { isEnabled } */
router.put('/updateIsEnabled/:id', adminOnly, asyncHandler(visitDetailsController.updateIsEnabled));

/* PUT /api/visitDetails/updateIsMandatory/:id — { isMandatory } */
router.put(
  '/updateIsMandatory/:id',
  adminOnly,
  asyncHandler(visitDetailsController.updateIsMandatory),
);

/* PUT /api/visitDetails/updateIsEditable/:id — { isEditable } */
router.put(
  '/updateIsEditable/:id',
  adminOnly,
  asyncHandler(visitDetailsController.updateIsEditable),
);

/* PUT /api/visitDetails/updateValidation/:id — { validation } */
router.put(
  '/updateValidation/:id',
  adminOnly,
  asyncHandler(visitDetailsController.updateValidation),
);

/* PUT /api/visitDetails/updateLabel/:id — { label: { en, hi, … } } */
router.put('/updateLabel/:id', adminOnly, asyncHandler(visitDetailsController.updateLabel));

/* PUT /api/visitDetails/updateOption/:id — { value, isEnabled?, label? } */
router.put('/updateOption/:id', adminOnly, asyncHandler(visitDetailsController.updateOption));

/* PUT /api/visitDetails/updateOptionOrder/:id — { values: [...] } */
router.put(
  '/updateOptionOrder/:id',
  adminOnly,
  asyncHandler(visitDetailsController.updateOptionOrder),
);

export default router;
