import { Request, Response } from 'express';
import * as featuresService from '@/modules/features/features.service';
import { actorFrom } from '@/utils/request-actor';
import {
  FeatureIdParam,
  FeatureKeyParam,
  UpdateIsEnabledSchema,
} from '@/modules/features/features.dto';

/** `GET /api/feature/all` */
export async function getAll(_req: Request, res: Response): Promise<void> {
  res.status(200).json({ features: await featuresService.getAll() });
}

/** `GET /api/feature/getByKey/:key` */
export async function getByKey(req: Request, res: Response): Promise<void> {
  const { key } = FeatureKeyParam.parse(req.params);
  res.status(200).json({ feature: await featuresService.getByKey(key) });
}

/** `PUT /api/feature/updateIsEnabled/:id` */
export async function updateIsEnabled(req: Request, res: Response): Promise<void> {
  const { id } = FeatureIdParam.parse(req.params);
  const { isEnabled } = UpdateIsEnabledSchema.parse(req.body);
  await featuresService.updateIsEnabled(id, isEnabled, actorFrom(req));
  res.status(200).json({ success: true });
}
