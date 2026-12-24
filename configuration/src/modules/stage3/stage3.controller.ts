import { Request, Response } from 'express';
import * as stage3Service from '@/modules/stage3/stage3.service';
import { actorFrom } from '@/utils/request-actor';
import {
  FieldIdParam,
  UpdateIsEditableSchema,
  UpdateIsEnabledSchema,
  UpdateIsMandatorySchema,
  UpdateLabelSchema,
  UpdateOptionOrderSchema,
  UpdateOptionSchema,
} from '@/modules/stage3/stage3.dto';

/** `GET /api/stage3/all` */
export async function getAll(_req: Request, res: Response): Promise<void> {
  res.status(200).json({ stage3: await stage3Service.getAll() });
}

/** `POST /api/stage3/discardChanges` */
export async function discardChanges(req: Request, res: Response): Promise<void> {
  await stage3Service.discardChanges(actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/stage3/updateIsEnabled/:id` */
export async function updateIsEnabled(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { isEnabled } = UpdateIsEnabledSchema.parse(req.body);
  await stage3Service.updateIsEnabled(id, isEnabled, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/stage3/updateIsMandatory/:id` */
export async function updateIsMandatory(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { isMandatory } = UpdateIsMandatorySchema.parse(req.body);
  await stage3Service.updateIsMandatory(id, isMandatory, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/stage3/updateIsEditable/:id` */
export async function updateIsEditable(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { isEditable } = UpdateIsEditableSchema.parse(req.body);
  await stage3Service.updateIsEditable(id, isEditable, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/stage3/updateLabel/:id` */
export async function updateLabel(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { label } = UpdateLabelSchema.parse(req.body);
  await stage3Service.updateLabel(id, label, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/stage3/updateOption/:id` */
export async function updateOption(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const change = UpdateOptionSchema.parse(req.body);
  await stage3Service.updateOption(id, change, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/stage3/updateOptionOrder/:id` */
export async function updateOptionOrder(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { values } = UpdateOptionOrderSchema.parse(req.body);
  await stage3Service.updateOptionOrder(id, values, actorFrom(req));
  res.status(200).json({ success: true });
}
