import { Router } from 'express';
import { asyncHandler } from '@/utils/async-handler';
import { requireAuth } from '@/modules/jwt/jwt.middleware';
import { ADMIN_ROLES, requireRoles } from '@/modules/jwt/roles.middleware';
import * as patientRegistrationController from '@/modules/patient-registration/patient-registration.controller';

/**
 * Patient registration fields, ported from IH `PatientRegistrationRoutes`. Mounted at
 * `/api/pr`, so the paths match IH; `updateLabel` is new.
 *
 * Every route needs a token, as in IH. Writes also need an admin role; IH let any
 * signed-in user change them.
 */
const router = Router();
const adminOnly = requireRoles(...ADMIN_ROLES);

router.use(requireAuth);

/* GET /api/pr/all — every field grouped by section, with admin details */
router.get('/all', asyncHandler(patientRegistrationController.getAll));

/* PUT /api/pr/updateIsEnabled/:id — { isEnabled } */
router.put(
  '/updateIsEnabled/:id',
  adminOnly,
  asyncHandler(patientRegistrationController.updateIsEnabled),
);

/* PUT /api/pr/updateIsMandatory/:id — { isMandatory } */
router.put(
  '/updateIsMandatory/:id',
  adminOnly,
  asyncHandler(patientRegistrationController.updateIsMandatory),
);

/* PUT /api/pr/updateIsEditable/:id — { isEditable } */
router.put(
  '/updateIsEditable/:id',
  adminOnly,
  asyncHandler(patientRegistrationController.updateIsEditable),
);

/* PUT /api/pr/updateValidations/:id — { validations } */
router.put(
  '/updateValidations/:id',
  adminOnly,
  asyncHandler(patientRegistrationController.updateValidations),
);

/* PUT /api/pr/updateLabel/:id — { label: { en, hi, … } } */
router.put('/updateLabel/:id', adminOnly, asyncHandler(patientRegistrationController.updateLabel));

export default router;
