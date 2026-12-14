import { z } from 'zod';
import { LabelSchema, type Label } from '@/utils/label';

/** Field keys, as the eZazi Phase 1 config names them. */
export const VD_KEY = {
  ADMISSION_DATE: 'admissionDate',
  ADMISSION_TIME: 'admissionTime',
  TOTAL_BIRTH: 'totalBirth',
  TOTAL_ABORTION: 'totalAbortion',
  GRAVIDA: 'gravida',
  LABOUR_ONSET: 'labourOnset',
  LMP: 'lmp',
  EDD: 'edd',
  ACTIVE_LABOUR_DATE: 'activeLabourDate',
  ACTIVE_LABOUR_TIME: 'activeLabourTime',
  RUPTURE_MEMBRANE_STATUS: 'ruptureMembraneStatus',
  RUPTURED_MEMBRANES_DATE: 'rupturedMembranesDate',
  RUPTURED_MEMBRANES_TIME: 'rupturedMembranesTime',
  RISK_FACTORS: 'riskFactors',
  RISK_FACTORS_OTHER: 'riskFactorsOther',
  HOSPITAL_MATERNITY: 'hospitalMaternity',
  HOSPITAL_MATERNITY_OTHER: 'hospitalMaternityOther',
  HOSPITAL_ID: 'hospitalId',
  BED_NUMBER: 'bedNumber',
  PRIMARY_DOCTOR: 'primaryDoctor',
  SECONDARY_DOCTOR: 'secondaryDoctor',
} as const;

/** `dic_config` key the visit details are published under: `bundle.screens.visitDetails`. */
export const VISIT_DETAILS_BUNDLE_KEY = 'screens.visitDetails';

/**
 * Product guardrails, from the configurability matrix's "Numeric Ranges" sheet. An admin
 * can narrow a value inside them, never widen past them. Parity and abortions: "today;
 * narrow only".
 */
export const GUARDRAIL = {
  TOTAL_BIRTH_MAX: { min: 0, max: 15 },
  TOTAL_ABORTION_MAX: { min: 0, max: 8 },
  HOSPITAL_ID_MAX_LENGTH: { min: 1, max: 20 },
  BED_NUMBER_MAX_LENGTH: { min: 1, max: 10 },
} as const;

export const FIELD_NOT_FOUND = 'Visit details field not found';
export const CANT_UPDATE_MANDATORY_IF_LOCKED =
  'Can not update mandatory status for default compulsory field';
export const CANT_UPDATE_ENABLED_IF_LOCKED =
  'Can not update enable status for default compulsory field';

type Bounds = { readonly min: number; readonly max: number };

function boundedInt(name: string, bounds: Bounds) {
  return z
    .number()
    .int()
    .min(bounds.min, `${name} must be at least ${bounds.min}`)
    .max(bounds.max, `${name} must be at most ${bounds.max}`);
}

/** A count from 0: only the maximum is configurable. */
function countValidation(max: Bounds) {
  return z
    .object({
      min: z.literal(0).default(0),
      max: boundedInt('max', max),
    })
    .strict();
}

/** An alphanumeric ID: only the maximum length is configurable. */
function idValidation(maxLength: Bounds) {
  return z
    .object({
      pattern: z.null().default(null),
      allowedSymbols: z.literal('').default(''),
      minLength: z.literal(1).default(1),
      maxLength: boundedInt('maxLength', maxLength),
    })
    .strict();
}

/**
 * What `updateValidation` accepts, per field: the matrix's "Other Phase 1 configuration"
 * (Parity and Total abortions max, Hospital ID and Bed number max length). Every other
 * field's validation is fixed.
 */
export const FIELD_VALIDATION_SCHEMAS: Readonly<Record<string, z.ZodTypeAny>> = {
  [VD_KEY.TOTAL_BIRTH]: countValidation(GUARDRAIL.TOTAL_BIRTH_MAX),
  [VD_KEY.TOTAL_ABORTION]: countValidation(GUARDRAIL.TOTAL_ABORTION_MAX),
  [VD_KEY.HOSPITAL_ID]: idValidation(GUARDRAIL.HOSPITAL_ID_MAX_LENGTH),
  [VD_KEY.BED_NUMBER]: idValidation(GUARDRAIL.BED_NUMBER_MAX_LENGTH),
};

/**
 * What `updateSettings` accepts, per field. The given settings replace those keys; the
 * field's fixed settings (`source`) stay.
 */
export const FIELD_SETTINGS_SCHEMAS: Readonly<Record<string, z.ZodTypeAny>> = {
  [VD_KEY.HOSPITAL_MATERNITY]: z
    .object({ defaultValue: z.string().trim().min(1).max(100).nullable() })
    .strict(),
};

/** Fields whose options an admin may hide, relabel and reorder (matrix VIS-12). */
export const CONFIGURABLE_OPTION_FIELDS: ReadonlySet<string> = new Set([VD_KEY.RISK_FACTORS]);

/** `/:id` of every write. */
export const FieldIdParam = z.object({ id: z.coerce.number().int().positive() });

export const UpdateIsEnabledSchema = z.object({ isEnabled: z.boolean() });
export const UpdateIsMandatorySchema = z.object({ isMandatory: z.boolean() });
export const UpdateLabelSchema = z.object({ label: LabelSchema });

/** The whole validation object; checked per field by the service. */
export const UpdateValidationSchema = z.object({
  validation: z.record(z.string(), z.unknown()),
});

/** Settings to change; checked per field by the service. */
export const UpdateSettingsSchema = z.object({
  settings: z.record(z.string(), z.unknown()),
});

/** One option to change: show / hide it or relabel it. */
export const UpdateOptionSchema = z
  .object({
    value: z.string().min(1).max(200),
    isEnabled: z.boolean().optional(),
    label: LabelSchema.optional(),
  })
  .refine((v) => v.isEnabled !== undefined || v.label !== undefined, 'Give isEnabled or label');

/** Every option value of the field, in the new order. */
export const UpdateOptionOrderSchema = z.object({
  values: z.array(z.string().min(1).max(200)).min(1),
});

export type FieldValidation = Record<string, unknown>;
export type FieldSettings = Record<string, unknown>;
export interface FieldOption {
  value: string;
  label: Label;
  isEnabled: boolean;
}

/**
 * One field as published, in the config's property order: base properties, then
 * `validation`, the settings and `options`, each where it applies.
 */
export type VisitDetailsFieldItem = {
  key: string;
  label: Label | null;
  inputType: string;
  isEnabled: boolean;
  isMandatory: boolean;
  validation?: FieldValidation;
  options?: FieldOption[];
} & FieldSettings;

/** One field as `GET /api/visitDetails/all` returns it: the published view plus admin details. */
export type VisitDetailsAdminField = VisitDetailsFieldItem & {
  id: number;
  name: string;
  section: string;
  isLocked: boolean;
  platform: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** `screens.visitDetails` */
export interface VisitDetails<F> {
  fields: F[];
}
