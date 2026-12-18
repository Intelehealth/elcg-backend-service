import { z } from 'zod';
import { LabelSchema, type Label } from '@/utils/label';
import type { FieldOption } from '@/utils/field-options';
import type { TemperatureUnit } from '@/utils/temperature';

export type { FieldOption } from '@/utils/field-options';
export { UpdateOptionSchema } from '@/utils/field-options';

/** Section keys, as the eZazi Phase 1 config names them. */
export const S4_SECTION = {
  WOMAN: 'womanMonitoring',
  NEWBORN: 'newbornMonitoring',
} as const;

/** `dic_config` key Stage 4 is published under: `bundle.screens.stage4`. */
export const STAGE4_BUNDLE_KEY = 'screens.stage4';

export const FIELD_NOT_FOUND = 'Stage 4 field not found';
export const CANT_UPDATE_ENABLED_IF_LOCKED =
  'Can not update enable status for default compulsory field';
export const CANT_UPDATE_MANDATORY_IF_LOCKED =
  'Can not update mandatory status for default compulsory field';
export const CANT_UPDATE_IF_FOLLOWS_PARENT =
  'Shown and required only when its parent answer asks for it';

/** A field is named by its section and key: keys repeat across the two sections. */
export const fieldRef = (section: string, key: string): string => `${section}.${key}`;

/**
 * Entry range guardrail of a numeric field, from the configurability matrix's "Numeric
 * Ranges" sheet: an admin can narrow `min` / `max` inside it, never widen past it. `unit`
 * and `decimals` are the config's and stay fixed.
 */
export interface RangeGuardrail {
  readonly min: number;
  readonly max: number;
  readonly unit: string;
  readonly decimals?: number;
}

/**
 * Guardrails per field, in the stored unit. Woman respiratory rate: 10–98, the widest value
 * in the source (clinical to confirm; seeded 10–80). Temperature: 89.6–109 °F; see
 * `guardrailFor` for °C.
 */
export const RANGE_GUARDRAILS: Readonly<Record<string, RangeGuardrail>> = {
  [fieldRef(S4_SECTION.WOMAN, 'pulse')]: { min: 30, max: 250, unit: 'bpm' },
  [fieldRef(S4_SECTION.WOMAN, 'systolicBp')]: { min: 30, max: 300, unit: 'mmHg' },
  [fieldRef(S4_SECTION.WOMAN, 'diastolicBp')]: { min: 20, max: 180, unit: 'mmHg' },
  [fieldRef(S4_SECTION.WOMAN, 'temperature')]: { min: 89.6, max: 109, unit: 'degF', decimals: 1 },
  [fieldRef(S4_SECTION.WOMAN, 'respiratoryRate')]: { min: 10, max: 98, unit: 'perMin' },
  [fieldRef(S4_SECTION.WOMAN, 'bloodLoss')]: { min: 0, max: 3000, unit: 'mL' },
  [fieldRef(S4_SECTION.NEWBORN, 'respiratoryRate')]: { min: 10, max: 98, unit: 'perMin' },
  [fieldRef(S4_SECTION.NEWBORN, 'spo2')]: { min: 30, max: 100, unit: 'percent' },
  [fieldRef(S4_SECTION.NEWBORN, 'temperature')]: {
    min: 89.6,
    max: 109,
    unit: 'degF',
    decimals: 1,
  },
};

/**
 * The temperature guardrail in °C, from "Numeric Ranges": 32.0–42.8 °C (= 89.6–109 °F).
 * Temperatures are stored in °F; when the deployment unit is °C, admins edit in °C inside it.
 */
export const TEMPERATURE_GUARDRAIL_C: RangeGuardrail = {
  min: 32,
  max: 42.8,
  unit: 'degC',
  decimals: 1,
};

/** A field's guardrail in the deployment's temperature unit; null when the range is fixed. */
export function guardrailFor(ref: string, unit: TemperatureUnit): RangeGuardrail | null {
  const guardrail = RANGE_GUARDRAILS[ref];
  if (!guardrail) return null;
  return guardrail.unit === 'degF' && unit === 'degC' ? TEMPERATURE_GUARDRAIL_C : guardrail;
}

/** True when `value` has no more than `decimals` decimal places. */
function hasDecimals(value: number, decimals: number): boolean {
  const scaled = value * 10 ** decimals;
  return Math.abs(scaled - Math.round(scaled)) < 1e-9;
}

/**
 * What `updateValidation` accepts for a numeric field: `min` and `max` inside the
 * guardrail, `min` below `max`; whole numbers unless the field has `decimals`. `unit` and
 * `decimals` may be left out or sent with their fixed value.
 */
export function rangeValidationSchema(guardrail: RangeGuardrail): z.ZodTypeAny {
  const { decimals } = guardrail;
  const bound = (name: string) => {
    const base = z
      .number()
      .min(guardrail.min, `${name} must be at least ${guardrail.min}`)
      .max(guardrail.max, `${name} must be at most ${guardrail.max}`);
    return decimals === undefined
      ? base.int(`${name} must be a whole number`)
      : base.refine((v) => hasDecimals(v, decimals), `${name} allows ${decimals} decimal place`);
  };
  const shape = {
    min: bound('min'),
    max: bound('max'),
    unit: z.literal(guardrail.unit).default(guardrail.unit),
    ...(decimals === undefined ? {} : { decimals: z.literal(decimals).default(decimals) }),
  };
  return z
    .object(shape)
    .strict()
    .refine((v) => v.min < v.max, { message: 'min must be below max', path: ['min'] });
}

/** What an admin may do with a field's existing options besides relabelling them. */
export interface OptionRule {
  hide: boolean;
}

const RELABEL: OptionRule = { hide: false };
const HIDE_RELABEL: OptionRule = { hide: true };

/**
 * Option rules from the configurability matrix. Yes / No radios are relabel only (the
 * matrix allows hiding only when a list has more than Yes and No; this also covers
 * Suckling & feeding, a Yes / No dropdown). Both complication lists can hide options too
 * (the matrix sets this for the woman's; the newborn's works the same way). No Stage 4 list
 * may be reordered.
 */
export const OPTION_RULES: Readonly<Record<string, OptionRule>> = {
  [fieldRef(S4_SECTION.WOMAN, 'uterusContracted')]: RELABEL,
  [fieldRef(S4_SECTION.WOMAN, 'urinePassedIn2Hours')]: RELABEL,
  [fieldRef(S4_SECTION.WOMAN, 'hematoma')]: RELABEL,
  [fieldRef(S4_SECTION.WOMAN, 'complicationSigns')]: RELABEL,
  [fieldRef(S4_SECTION.WOMAN, 'complicationSignsType')]: HIDE_RELABEL,
  [fieldRef(S4_SECTION.NEWBORN, 'grunting')]: RELABEL,
  [fieldRef(S4_SECTION.NEWBORN, 'chestIndrawing')]: RELABEL,
  [fieldRef(S4_SECTION.NEWBORN, 'fastBreathing')]: RELABEL,
  [fieldRef(S4_SECTION.NEWBORN, 'feetWarm')]: RELABEL,
  [fieldRef(S4_SECTION.NEWBORN, 'skinCyanosed')]: RELABEL,
  [fieldRef(S4_SECTION.NEWBORN, 'umbilicalCordOozing')]: RELABEL,
  [fieldRef(S4_SECTION.NEWBORN, 'sucklingFeeding')]: RELABEL,
  [fieldRef(S4_SECTION.NEWBORN, 'complicationSigns')]: RELABEL,
  [fieldRef(S4_SECTION.NEWBORN, 'complicationSignsType')]: HIDE_RELABEL,
};

/** `/:id` of every write. */
export const FieldIdParam = z.object({ id: z.coerce.number().int().positive() });

export const UpdateIsEnabledSchema = z.object({ isEnabled: z.boolean() });
export const UpdateIsMandatorySchema = z.object({ isMandatory: z.boolean() });
export const UpdateIsEditableSchema = z.object({ isEditable: z.boolean() });
export const UpdateLabelSchema = z.object({ label: LabelSchema });

/** The whole validation object; checked per field by the service. */
export const UpdateValidationSchema = z.object({
  validation: z.record(z.string(), z.unknown()),
});

export type FieldValidation = Record<string, unknown>;
export type FieldSettings = Record<string, unknown>;

/**
 * One field as published: base properties, then `validation`, the settings (`alert`,
 * `multiSelect`) and `options`, each where it applies.
 */
export type Stage4FieldItem = {
  key: string;
  label: Label | null;
  inputType: string;
  isEnabled: boolean;
  isMandatory: boolean;
  isEditable: boolean;
  validation?: FieldValidation;
  options?: FieldOption[];
} & FieldSettings;

/** One field as `GET /api/stage4/all` returns it: the published view plus admin details. */
export type Stage4AdminField = Stage4FieldItem & {
  id: number;
  name: string;
  isLocked: boolean;
  isMandatoryLocked: boolean;
  followsParent: boolean;
  guardrail: RangeGuardrail | null;
  optionRule: OptionRule | null;
  /** The field that reveals this one and its option value; null at top level. */
  parentKey: string | null;
  parentValue: string | null;
  platform: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** One section: `key`, `label`, `isEnabled`, its settings, then `fields`. */
export type Stage4SectionItem<F> = {
  key: string;
  label: Label | null;
  isEnabled: boolean;
  fields: F[];
} & FieldSettings;

/** `screens.stage4` */
export interface Stage4<F> {
  sections: Stage4SectionItem<F>[];
}
