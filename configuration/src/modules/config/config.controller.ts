import { Request, Response } from 'express';
import * as configService from '@/modules/config/config.service';
import { actorFrom } from '@/utils/request-actor';

/** `GET /api/config/getApplicationConfig` */
export async function getApplicationConfig(_req: Request, res: Response): Promise<void> {
  res.status(200).json(await configService.getApplicationConfig());
}

/** `GET /api/config/getPublishedConfig` */
export async function getPublishedConfig(_req: Request, res: Response): Promise<void> {
  res.status(200).json(await configService.getPublishedConfig());
}

/** `POST /api/config/publish` */
export async function publish(req: Request, res: Response): Promise<void> {
  await configService.publish(actorFrom(req));
  res.status(200).json({ success: true });
}
