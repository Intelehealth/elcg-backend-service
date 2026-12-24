import { Request, Response } from 'express';
import * as themeConfigService from '@/modules/theme-config/theme-config.service';
import { actorFrom } from '@/utils/request-actor';
import {
  DeleteImageSchema,
  SaveThemeSchema,
  UpdateHelpTourSchema,
  UpdateImagesTextSchema,
  UpdateThemeConfigSchema,
} from '@/modules/theme-config/theme-config.dto';

/** `GET /api/themeConfig/all` */
export async function getAll(_req: Request, res: Response): Promise<void> {
  res.status(200).json({ themeConfig: await themeConfigService.getAll() });
}

/** `PUT /api/themeConfig/updateThemeConfig`, JSON or multipart with an optional `file`. */
export async function updateThemeConfig(req: Request, res: Response): Promise<void> {
  const parsed = UpdateThemeConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    themeConfigService.discardUpload(req.file);
    throw parsed.error;
  }
  const data = await themeConfigService.updateThemeConfig(parsed.data, actorFrom(req), req.file);
  res.status(200).json({ success: true, data });
}

/** The `save` uploads by key: multer's `{ logo: [file] }` as `{ logo: file }`. */
function uploadsByKey(req: Request): Record<string, Express.Multer.File> {
  const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
  return Object.fromEntries(Object.entries(files).map(([key, [file]]) => [key, file]));
}

/** `PUT /api/themeConfig/save`, JSON or multipart with a file per image key */
export async function save(req: Request, res: Response): Promise<void> {
  const files = uploadsByKey(req);
  const parsed = SaveThemeSchema.safeParse(req.body);
  if (!parsed.success) {
    Object.values(files).forEach((file) => themeConfigService.discardUpload(file));
    throw parsed.error;
  }
  const themeConfig = await themeConfigService.saveTheme(parsed.data, files, actorFrom(req));
  res.status(200).json({ success: true, themeConfig });
}

/** `POST /api/themeConfig/discardChanges` */
export async function discardChanges(req: Request, res: Response): Promise<void> {
  await themeConfigService.discardChanges(actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/themeConfig/uploadImage`, multipart `file` */
export async function uploadImage(req: Request, res: Response): Promise<void> {
  res.status(200).json({ success: true, data: themeConfigService.describeSlideUpload(req.file) });
}

/** `PUT /api/themeConfig/updateImagesText` */
export async function updateImagesText(req: Request, res: Response): Promise<void> {
  const { data } = UpdateImagesTextSchema.parse(req.body);
  await themeConfigService.updateImagesText(data, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/themeConfig/updateHelpTour` */
export async function updateHelpTour(req: Request, res: Response): Promise<void> {
  const { helpTourConfig } = UpdateHelpTourSchema.parse(req.body);
  await themeConfigService.updateHelpTourConfig(helpTourConfig, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `DELETE /api/themeConfig/deleteImage` */
export async function deleteImage(req: Request, res: Response): Promise<void> {
  const { filePath } = DeleteImageSchema.parse(req.body);
  await themeConfigService.deleteImage(filePath);
  res.status(200).json({ success: true });
}
