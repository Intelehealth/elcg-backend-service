import { z } from 'zod';
import { LabelSchema, type Label } from '@/utils/label';
import type { FieldOption } from '@/utils/field-options';

export type { FieldOption } from '@/utils/field-options';
export { UpdateOptionOrderSchema, UpdateOptionSchema } from '@/utils/field-options';

/** Field keys, as the eZazi Phase 1 config names them. */
export const S3_KEY = {
  DELIVERY_DATE: 'deliveryDate',
  DELIVERY_TIME: 'deliveryTime',
  MODE_OF_DELIVERY: 'modeOfDelivery',
  MODE_OF_DELIVERY_OTHER: 'modeOfDeliveryOther',
  PERINEAL_TEAR: 'perinealTear',
  PERINEAL_TEAR_DEGREE: 'perinealTearDegree',
  PLACENTA_STATUS: 'placentaStatus',
  PLACENTA_DELIVERY_DATE: 'placentaDeliveryDate',
  PLACENTA_DELIVERY_TIME: 'placentaDeliveryTime',
  PLACENTA_CORD_ABNORMALITY: 'placentaCordAbnormality',
  PLACENTA_CORD_ABNORMALITY_DETAILS: 'placentaCordAbnormalityDetails',
  AMTSL_MEDICATIONS: 'amtslMedications',
  AMTSL_MEDICATIONS_OTHER: 'amtslMedicationsOther',
  TYPE_OF_BIRTH: 'typeOfBirth',
  SEX: 'sex',
  APGAR_1: 'apgar1',
  APGAR_5: 'apgar5',
  RESUSCITATION: 'resuscitation',
  BIRTH_WEIGHT: 'birthWeight',
  SKIN_TO_SKIN_CONTACT: 'skinToSkinContact',
  BREASTFED_WITHIN_1_HOUR: 'breastfedWithin1Hour',
  GESTATION: 'gestation',
  CONGENITAL_ANOMALIES: 'congenitalAnomalies',
  CONGENITAL_ANOMALY_TYPE: 'congenitalAnomalyType',
  CONGENITAL_ANOMALY_OTHER: 'congenitalAnomalyOther',
  TYPE_OF_STILLBIRTH: 'typeOfStillbirth',
} as const;

/** `dic_config` key Stage 3 is published under: `bundle.screens.stage3`. */
export const STAGE3_BUNDLE_KEY = 'screens.stage3';

export const FIELD_NOT_FOUND = 'Stage 3 field not found';
export const CANT_UPDATE_ENABLED_IF_LOCKED =
  'Can not update enable status for default compulsory field';
export const CANT_UPDATE_MANDATORY_IF_LOCKED =
  'Can not update mandatory status for default compulsory field';
export const CANT_UPDATE_IF_FOLLOWS_PARENT =
  'Shown and required only when its parent answer asks for it';

/**
 * What an admin may do with a field's existing options. Relabelling is always allowed;
 * `hide` and `reorder` only where set.
 */
export interface OptionRule {
  hide: boolean;
  reorder: boolean;
}

const RELABEL: OptionRule = { hide: false, reorder: false };
const HIDE_RELABEL: OptionRule = { hide: true, reorder: false };
const FULL: OptionRule = { hide: true, reorder: true };

/**
 * Option rules from the configurability matrix ("3 Stage 3 & 4", "Other Phase 1
 * configuration"). Yes / No lists are relabel only: the matrix allows hiding a radio
 * option only when there are more than Yes and No. Fields not listed (APGAR, gestation,
 * congenital anomalies Yes / No) have fixed options.
 */
export const OPTION_RULES: Readonly<Record<string, OptionRule>> = {
  [S3_KEY.MODE_OF_DELIVERY]: FULL,
  [S3_KEY.PERINEAL_TEAR]: RELABEL,
  [S3_KEY.PERINEAL_TEAR_DEGREE]: HIDE_RELABEL,
  [S3_KEY.PLACENTA_STATUS]: FULL,
  [S3_KEY.PLACENTA_CORD_ABNORMALITY]: RELABEL,
  [S3_KEY.AMTSL_MEDICATIONS]: FULL,
  [S3_KEY.TYPE_OF_BIRTH]: RELABEL,
  [S3_KEY.SEX]: RELABEL,
  [S3_KEY.RESUSCITATION]: RELABEL,
  [S3_KEY.SKIN_TO_SKIN_CONTACT]: RELABEL,
  [S3_KEY.BREASTFED_WITHIN_1_HOUR]: RELABEL,
  [S3_KEY.CONGENITAL_ANOMALY_TYPE]: FULL,
  [S3_KEY.TYPE_OF_STILLBIRTH]: FULL,
};

/** `/:id` of every write. */
export const FieldIdParam = z.object({ id: z.coerce.number().int().positive() });

export const UpdateIsEnabledSchema = z.object({ isEnabled: z.boolean() });
export const UpdateIsMandatorySchema = z.object({ isMandatory: z.boolean() });
export const UpdateIsEditableSchema = z.object({ isEditable: z.boolean() });
export const UpdateLabelSchema = z.object({ label: LabelSchema });

export type FieldValidation = Record<string, unknown>;
export type FieldSettings = Record<string, unknown>;

/**
 * One field as published: base properties, then `validation`, the settings and `options`,
 * each where it applies.
 */
export type Stage3FieldItem = {
  key: string;
  label: Label | null;
  inputType: string;
  isEnabled: boolean;
  isMandatory: boolean;
  isEditable: boolean;
  validation?: FieldValidation;
  options?: FieldOption[];
} & FieldSettings;

/** One field as `GET /api/stage3/all` returns it: the published view plus admin details. */
export type Stage3AdminField = Stage3FieldItem & {
  id: number;
  name: string;
  isLocked: boolean;
  isMandatoryLocked: boolean;
  followsParent: boolean;
  optionRule: OptionRule | null;
  /** The field that reveals this one and its option value; null at top level. */
  parentKey: string | null;
  parentValue: string | null;
  platform: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** One section: `key`, `label`, `isEnabled`, its settings (`repeat`), then `fields`. */
export type Stage3SectionItem<F> = {
  key: string;
  label: Label | null;
  isEnabled: boolean;
  fields: F[];
} & FieldSettings;

/** `screens.stage3` */
export interface Stage3<F> {
  sections: Stage3SectionItem<F>[];
}
