import { Router } from 'express';
import { asyncHandler } from '@/utils/async-handler';
import { requireAuth } from '@/modules/jwt/jwt.middleware';
import { ADMIN_ROLES, requireRoles } from '@/modules/jwt/roles.middleware';
import * as localeController from '@/modules/locale/locale.controller';

/**
 * The deployment's locale (`locale`: languages, calendar, date / time format, temperature
 * unit), mounted at `/api/locale`. IH has no equivalent.
 *
 * Every route needs a token. Writes also need an admin role.
 */
const router = Router();
const adminOnly = requireRoles(...ADMIN_ROLES);

router.use(requireAuth);

/* GET /api/locale/all — the locale, as published */
router.get('/all', asyncHandler(localeController.getAll));

/* PUT /api/locale/updateTemperatureUnit — { temperatureUnit: 'degF' | 'degC' } */
router.put(
  '/updateTemperatureUnit',
  adminOnly,
  asyncHandler(localeController.updateTemperatureUnit),
);

/* PUT /api/locale/updateDefaultLanguage — { code } of an active master-data language */
router.put(
  '/updateDefaultLanguage',
  adminOnly,
  asyncHandler(localeController.updateDefaultLanguage),
);

export default router;
