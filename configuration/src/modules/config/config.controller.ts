import { Request, Response } from 'express';
import * as configService from '@/modules/config/config.service';
import { actorFrom } from '@/utils/request-actor';
import { PublishSchema } from '@/modules/config/config.dto';

/** `GET /api/config/getApplicationConfig` */
export async function getApplicationConfig(_req: Request, res: Response): Promise<void> {
  res.status(200).json(await configService.getApplicationConfig());
}

/** `GET /api/config/getPublishedConfig` */
export async function getPublishedConfig(_req: Request, res: Response): Promise<void> {
  res.status(200).json(await configService.getPublishedConfig());
}

/** `POST /api/config/publish` — optional `{ keys }` */
export async function publish(req: Request, res: Response): Promise<void> {
  const { keys } = PublishSchema.parse(req.body ?? {});
  const result = await configService.publish(actorFrom(req), keys);
  res.status(200).json({ success: true, ...result });
}

/** `GET /api/config/status` */
export async function getStatus(_req: Request, res: Response): Promise<void> {
  res.status(200).json(await configService.getStatus());
}
