import { Request, Response } from 'express';
import * as stage4Service from '@/modules/stage4/stage4.service';
import { actorFrom } from '@/utils/request-actor';
import {
  FieldIdParam,
  UpdateIsEditableSchema,
  UpdateIsEnabledSchema,
  UpdateIsMandatorySchema,
  UpdateLabelSchema,
  UpdateOptionSchema,
  UpdateValidationSchema,
} from '@/modules/stage4/stage4.dto';

/** `GET /api/stage4/all` */
export async function getAll(_req: Request, res: Response): Promise<void> {
  res.status(200).json({ stage4: await stage4Service.getAll() });
}

/** `POST /api/stage4/discardChanges` */
export async function discardChanges(req: Request, res: Response): Promise<void> {
  await stage4Service.discardChanges(actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/stage4/updateIsEnabled/:id` */
export async function updateIsEnabled(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { isEnabled } = UpdateIsEnabledSchema.parse(req.body);
  await stage4Service.updateIsEnabled(id, isEnabled, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/stage4/updateIsMandatory/:id` */
export async function updateIsMandatory(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { isMandatory } = UpdateIsMandatorySchema.parse(req.body);
  await stage4Service.updateIsMandatory(id, isMandatory, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/stage4/updateIsEditable/:id` */
export async function updateIsEditable(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { isEditable } = UpdateIsEditableSchema.parse(req.body);
  await stage4Service.updateIsEditable(id, isEditable, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/stage4/updateValidation/:id` */
export async function updateValidation(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { validation } = UpdateValidationSchema.parse(req.body);
  await stage4Service.updateValidation(id, validation, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/stage4/updateLabel/:id` */
export async function updateLabel(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { label } = UpdateLabelSchema.parse(req.body);
  await stage4Service.updateLabel(id, label, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/stage4/updateOption/:id` */
export async function updateOption(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const change = UpdateOptionSchema.parse(req.body);
  await stage4Service.updateOption(id, change, actorFrom(req));
  res.status(200).json({ success: true });
}
