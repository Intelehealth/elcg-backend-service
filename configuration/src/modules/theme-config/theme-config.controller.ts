import { Request, Response } from 'express';
import * as themeConfigService from '@/modules/theme-config/theme-config.service';
import { actorFrom } from '@/utils/request-actor';
import {
  DeleteImageSchema,
  UpdateHelpTourSchema,
  UpdateImagesTextSchema,
  UpdateThemeConfigSchema,
} from '@/modules/theme-config/theme-config.dto';

/** `GET /api/theme_config/all` */
export async function getAll(_req: Request, res: Response): Promise<void> {
  res.status(200).json({ theme_config: await themeConfigService.getAll() });
}

/** `PUT /api/theme_config/updateThemeConfig`, JSON or multipart with an optional `file`. */
export async function updateThemeConfig(req: Request, res: Response): Promise<void> {
  const parsed = UpdateThemeConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    themeConfigService.discardUpload(req.file);
    throw parsed.error;
  }
  const data = await themeConfigService.updateThemeConfig(parsed.data, actorFrom(req), req.file);
  res.status(200).json({ success: true, data });
}

/** `PUT /api/theme_config/uploadImage`, multipart `file` */
export async function uploadImage(req: Request, res: Response): Promise<void> {
  res.status(200).json({ success: true, data: themeConfigService.describeSlideUpload(req.file) });
}

/** `PUT /api/theme_config/updateImagesText` */
export async function updateImagesText(req: Request, res: Response): Promise<void> {
  const { data } = UpdateImagesTextSchema.parse(req.body);
  await themeConfigService.updateImagesText(data, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/theme_config/updateHelpTour` */
export async function updateHelpTour(req: Request, res: Response): Promise<void> {
  const { help_tour_config } = UpdateHelpTourSchema.parse(req.body);
  await themeConfigService.updateHelpTourConfig(help_tour_config, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `DELETE /api/theme_config/deleteImage` */
export async function deleteImage(req: Request, res: Response): Promise<void> {
  const { filePath } = DeleteImageSchema.parse(req.body);
  await themeConfigService.deleteImage(filePath);
  res.status(200).json({ success: true });
}
