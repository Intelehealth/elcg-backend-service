import { Request, Response } from 'express';
import * as patientRegistrationService from '@/modules/patient-registration/patient-registration.service';
import { actorFrom } from '@/utils/request-actor';
import {
  FieldIdParam,
  UpdateIsEditableSchema,
  UpdateIsEnabledSchema,
  UpdateIsMandatorySchema,
  UpdateLabelSchema,
  UpdateSettingsSchema,
  UpdateValidationSchema,
} from '@/modules/patient-registration/patient-registration.dto';

/** `GET /api/pr/all` */
export async function getAll(_req: Request, res: Response): Promise<void> {
  res.status(200).json({ registration: await patientRegistrationService.getAll() });
}

/** `POST /api/pr/discardChanges` */
export async function discardChanges(req: Request, res: Response): Promise<void> {
  await patientRegistrationService.discardChanges(actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/pr/updateIsEnabled/:id` */
export async function updateIsEnabled(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { isEnabled } = UpdateIsEnabledSchema.parse(req.body);
  await patientRegistrationService.updateIsEnabled(id, isEnabled, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/pr/updateIsMandatory/:id` */
export async function updateIsMandatory(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { isMandatory } = UpdateIsMandatorySchema.parse(req.body);
  await patientRegistrationService.updateIsMandatory(id, isMandatory, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/pr/updateIsEditable/:id` */
export async function updateIsEditable(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { isEditable } = UpdateIsEditableSchema.parse(req.body);
  await patientRegistrationService.updateIsEditable(id, isEditable, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/pr/updateValidation/:id` */
export async function updateValidation(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { validation } = UpdateValidationSchema.parse(req.body);
  await patientRegistrationService.updateValidation(id, validation, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/pr/updateSettings/:id` */
export async function updateSettings(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { settings } = UpdateSettingsSchema.parse(req.body);
  await patientRegistrationService.updateSettings(id, settings, actorFrom(req));
  res.status(200).json({ success: true });
}

/** `PUT /api/pr/updateLabel/:id` */
export async function updateLabel(req: Request, res: Response): Promise<void> {
  const { id } = FieldIdParam.parse(req.params);
  const { label } = UpdateLabelSchema.parse(req.body);
  await patientRegistrationService.updateLabel(id, label, actorFrom(req));
  res.status(200).json({ success: true });
}
