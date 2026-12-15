import { Request, Response } from 'express';
import * as visitDetailsService from '@/modules/visit-details/visit-details.service';
import { actorFrom } from '@/utils/request-actor';
import {
  FieldIdParam,
  UpdateIsEditableSchema,
  UpdateIsEnabledSchema,
  UpdateIsMandatorySchema,
  UpdateLabelSchema,
  UpdateOptionOrderSchema,
  UpdateOptionSchema,
  UpdateSettingsSchema,
  UpdateValidationSchema,
} from '@/modules/visit-details/visit-details.dto';

/** `GET /api/visitDetails/all` */
export async function getAll(_req: Request, res: Response): Promise<void> {
  res.status(200).json({ visitDetails: await visitDetailsService.getAll() });
}

/** `PUT /api/visitDetails/updateIsEnabled/:id` */
export async function updateIsEnabled(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { isEnabled } = UpdateIsEnabledSchema.parse(req.body);
  await visitDetailsService.updateIsEnabled(id, isEnabled, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/visitDetails/updateIsMandatory/:id` */
export async function updateIsMandatory(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { isMandatory } = UpdateIsMandatorySchema.parse(req.body);
  await visitDetailsService.updateIsMandatory(id, isMandatory, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/visitDetails/updateIsEditable/:id` */
export async function updateIsEditable(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { isEditable } = UpdateIsEditableSchema.parse(req.body);
  await visitDetailsService.updateIsEditable(id, isEditable, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/visitDetails/updateValidation/:id` */
export async function updateValidation(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { validation } = UpdateValidationSchema.parse(req.body);
  await visitDetailsService.updateValidation(id, validation, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/visitDetails/updateSettings/:id` */
export async function updateSettings(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { settings } = UpdateSettingsSchema.parse(req.body);
  await visitDetailsService.updateSettings(id, settings, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/visitDetails/updateLabel/:id` */
export async function updateLabel(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { label } = UpdateLabelSchema.parse(req.body);
  await visitDetailsService.updateLabel(id, label, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/visitDetails/updateOption/:id` */
export async function updateOption(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const change = UpdateOptionSchema.parse(req.body);
  await visitDetailsService.updateOption(id, change, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/visitDetails/updateOptionOrder/:id` */
export async function updateOptionOrder(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { values } = UpdateOptionOrderSchema.parse(req.body);
  await visitDetailsService.updateOptionOrder(id, values, actorFrom(req));
  res.status(200).json({ success: true });
}
