import { Router } from 'express';
import { asyncHandler } from '@/utils/async-handler';
import { requireAuth } from '@/modules/jwt/jwt.middleware';
import { ADMIN_ROLES, requireRoles } from '@/modules/jwt/roles.middleware';
import * as patientRegistrationController from '@/modules/patient-registration/patient-registration.controller';

/**
 * Patient registration fields, ported from IH `PatientRegistrationRoutes`. Mounted at
 * `/api/pr`, as in IH. `updateValidation` is IH's `updateValidations`; `updateSettings` and
 * `updateLabel` are new.
 *
 * Every route needs a token, as in IH. Writes also need an admin role; IH let any
 * signed-in user change them.
 */
const router = Router();
const adminOnly = requireRoles(...ADMIN_ROLES);

router.use(requireAuth);

/* GET /api/pr/all — the registration as published, with admin details */
router.get('/all', asyncHandler(patientRegistrationController.getAll));

/* POST /api/pr/discardChanges — back to the last published version (the seeded one before a publish) */
router.post(
  '/discardChanges',
  adminOnly,
  asyncHandler(patientRegistrationController.discardChanges),
);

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

/* PUT /api/pr/updateValidation/:id — { validation } */
router.put(
  '/updateValidation/:id',
  adminOnly,
  asyncHandler(patientRegistrationController.updateValidation),
);

/* PUT /api/pr/updateSettings/:id — { settings } */
router.put(
  '/updateSettings/:id',
  adminOnly,
  asyncHandler(patientRegistrationController.updateSettings),
);

/* PUT /api/pr/updateLabel/:id — { label: { en, hi, … } } */
router.put('/updateLabel/:id', adminOnly, asyncHandler(patientRegistrationController.updateLabel));

export default router;
