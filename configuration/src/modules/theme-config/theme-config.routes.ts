import { Router } from 'express';
import { asyncHandler } from '@/utils/async-handler';
import { requireAuth } from '@/modules/jwt/jwt.middleware';
import { ADMIN_ROLES, requireRoles } from '@/modules/jwt/roles.middleware';
import * as themeConfigController from '@/modules/theme-config/theme-config.controller';
import {
  slideImageUpload,
  themeImageUpload,
} from '@/modules/theme-config/theme-config.upload';

/**
 * Branding (logos, colours, login slides, help tour), ported from IH `ThemeConfigRoutes`.
 * Mounted at `/api/theme_config`, so the paths match IH.
 *
 * Every route needs a token, as in IH. Writes also need an admin role; IH let any
 * signed-in user change them. The role check runs before multer, so a refused
 * request never writes a file.
 */
const router = Router();
const adminOnly = requireRoles(...ADMIN_ROLES);

router.use(requireAuth);

/* GET /api/theme_config/all — every key with its stored value */
router.get('/all', asyncHandler(themeConfigController.getAll));

/* PUT /api/theme_config/updateThemeConfig — { key, value } or multipart { key, file } */
router.put(
  '/updateThemeConfig',
  adminOnly,
  themeImageUpload,
  asyncHandler(themeConfigController.updateThemeConfig),
);

/* PUT /api/theme_config/uploadImage — multipart { file }: a slide image, saved later */
router.put(
  '/uploadImage',
  adminOnly,
  slideImageUpload,
  asyncHandler(themeConfigController.uploadImage),
);

/* PUT /api/theme_config/updateImagesText — { data: [{ text, image }] } */
router.put('/updateImagesText', adminOnly, asyncHandler(themeConfigController.updateImagesText));

/* PUT /api/theme_config/updateHelpTour — { help_tour_config } */
router.put('/updateHelpTour', adminOnly, asyncHandler(themeConfigController.updateHelpTour));

/* DELETE /api/theme_config/deleteImage — { filePath } */
router.delete('/deleteImage', adminOnly, asyncHandler(themeConfigController.deleteImage));

export default router;
