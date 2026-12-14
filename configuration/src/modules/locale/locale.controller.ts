import { Request, Response } from 'express';
import * as localeService from '@/modules/locale/locale.service';
import { actorFrom } from '@/utils/request-actor';
import {
  UpdateDefaultLanguageSchema,
  UpdateTemperatureUnitSchema,
} from '@/modules/locale/locale.dto';

/** `GET /api/locale/all` */
export async function getAll(_req: Request, res: Response): Promise<void> {
  res.status(200).json({ locale: await localeService.getAll() });
}

/** `PUT /api/locale/updateTemperatureUnit` */
export async function updateTemperatureUnit(req: Request, res: Response): Promise<void> {
  const { temperatureUnit } = UpdateTemperatureUnitSchema.parse(req.body);
  await localeService.updateTemperatureUnit(temperatureUnit, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/locale/updateDefaultLanguage` */
export async function updateDefaultLanguage(req: Request, res: Response): Promise<void> {
  const { code } = UpdateDefaultLanguageSchema.parse(req.body);
  await localeService.updateDefaultLanguage(code, actorFrom(req));
  res.status(200).json({ success: true });
}
