import { z } from 'zod';
import { LabelSchema } from '@/utils/label';

/** Field keys, as the eZazi Phase 1 config names them. */
export const PR_KEY = {
  PROFILE_PHOTO: 'profilePhoto',
  FIRST_NAME: 'firstName',
  MIDDLE_NAME: 'middleName',
  LAST_NAME: 'lastName',
  GENDER: 'gender',
  DATE_OF_BIRTH: 'dateOfBirth',
  AGE: 'age',
  MOBILE_NUMBER: 'mobileNumber',
  ALTERNATE_MOBILE_NUMBER: 'alternateMobileNumber',
  COUNTRY: 'country',
  STATE: 'state',
  DISTRICT: 'district',
  VILLAGE_TOWN_CITY: 'villageTownCity',
  ADDRESS_LINE_1: 'addressLine1',
  ADDRESS_LINE_2: 'addressLine2',
  POSTAL_CODE: 'postalCode',
} as const;

/** `dic_config` key the registration is published under: `bundle.screens.registration`. */
export const PATIENT_REGISTRATION_BUNDLE_KEY = 'screens.registration';

/**
 * A configurable field's `pattern`: null in Phase 1 (regex configuration is Phase 2), so an
 * admin may send it only as null. A `Number` input takes digits only; the input type says
 * so, without a pattern. Names and the village have fixed patterns from the Phase 1 config.
 */
const FixedPattern = z.null().default(null);

/** How the age is captured: date of birth, age, or either (the Phase 1 config: `dobOrAge`). */
export const CAPTURE_MODES = ['dob', 'age', 'dobOrAge'] as const;

/**
 * Below the minimum age the app blocks registration (`block`, the Phase 1 config's value)
 * or warns and lets the user carry on (`softWarning`). Date of birth and Age share it; an
 * `updateValidation` that leaves it out keeps the current one.
 */
export const BELOW_MIN_AGE_MODES = ['block', 'softWarning'] as const;
export const BELOW_MIN_AGE = 'block';
export const AGE_UNIT = 'years';

/**
 * Product guardrails, from the configurability matrix's "Numeric Ranges" sheet. An admin
 * can narrow a value inside them, never widen past them, and the server enforces them.
 */
export const GUARDRAIL = {
  PHONE_DIGITS: { min: 7, max: 15 },
  POSTAL_CODE_DIGITS: { min: 3, max: 10 },
  AGE_YEARS: { min: 10, max: 99 },
} as const;

/** Messages kept from IH so clients that show them read the same. */
export const FIELD_NOT_FOUND = 'Patient registration field not found';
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

const minNotAboveMax = {
  check: (v: { minLength: number; maxLength: number }) => v.minLength <= v.maxLength,
  issue: { message: 'minLength must not be greater than maxLength', path: ['minLength'] },
};

const MobileValidation = z
  .object({
    minLength: boundedInt('minLength', GUARDRAIL.PHONE_DIGITS),
    maxLength: boundedInt('maxLength', GUARDRAIL.PHONE_DIGITS),
    pattern: FixedPattern,
    callingCode: z.string().regex(/^\+\d{1,4}$/, 'callingCode must look like +91'),
  })
  .strict()
  .refine(minNotAboveMax.check, minNotAboveMax.issue);

const PostalCodeValidation = z
  .object({
    minLength: boundedInt('minLength', GUARDRAIL.POSTAL_CODE_DIGITS),
    maxLength: boundedInt('maxLength', GUARDRAIL.POSTAL_CODE_DIGITS),
    pattern: FixedPattern,
  })
  .strict()
  .refine(minNotAboveMax.check, minNotAboveMax.issue);

/** Date of birth: the latest date allowed, `value` years before today (-13 = 13 years ago). */
const DateOfBirthValidation = z
  .object({
    maxDate: z
      .object({
        value: boundedInt('maxDate.value', {
          min: -GUARDRAIL.AGE_YEARS.max,
          max: -GUARDRAIL.AGE_YEARS.min,
        }),
        unit: z.literal(AGE_UNIT).default(AGE_UNIT),
      })
      .strict(),
    belowMinAge: z.enum(BELOW_MIN_AGE_MODES).optional(),
  })
  .strict();

const AgeValidation = z
  .object({
    min: boundedInt('min', GUARDRAIL.AGE_YEARS),
    max: boundedInt('max', GUARDRAIL.AGE_YEARS),
    unit: z.literal(AGE_UNIT).default(AGE_UNIT),
    belowMinAge: z.enum(BELOW_MIN_AGE_MODES).optional(),
  })
  .strict()
  .refine((v) => v.min < v.max, { message: 'min must be less than max', path: ['min'] });

/**
 * What `updateValidation` accepts, per field: the "Other Phase 1 configuration" column of
 * the configurability matrix. Any other field's validation is fixed (names, village and
 * address lines: pattern configuration is Phase 2), and a field in `FOLLOWS_FIELD` takes it
 * from another field.
 */
export const FIELD_VALIDATION_SCHEMAS: Readonly<Record<string, z.ZodTypeAny>> = {
  [PR_KEY.DATE_OF_BIRTH]: DateOfBirthValidation,
  [PR_KEY.AGE]: AgeValidation,
  [PR_KEY.MOBILE_NUMBER]: MobileValidation,
  [PR_KEY.POSTAL_CODE]: PostalCodeValidation,
};

/** Fields whose validation follows another field's, and that field's key. */
export const FOLLOWS_FIELD: Readonly<Record<string, string>> = {
  [PR_KEY.ALTERNATE_MOBILE_NUMBER]: PR_KEY.MOBILE_NUMBER,
};

/**
 * What `updateSettings` accepts, per field. The given settings replace those keys; the
 * field's fixed settings (`source`, `derivedFrom`) stay.
 */
export const FIELD_SETTINGS_SCHEMAS: Readonly<Record<string, z.ZodTypeAny>> = {
  [PR_KEY.DATE_OF_BIRTH]: z.object({ captureMode: z.enum(CAPTURE_MODES) }).strict(),
  [PR_KEY.COUNTRY]: z
    .object({
      defaultValue: z.string().trim().min(1).max(100).nullable().optional(),
      hideWhenSingleOption: z.boolean().optional(),
    })
    .strict()
    .refine((v) => Object.keys(v).length > 0, 'Give defaultValue or hideWhenSingleOption'),
};

/** `/:id` of every write. */
export const FieldIdParam = z.object({ id: z.coerce.number().int().positive() });

export const UpdateIsEnabledSchema = z.object({ isEnabled: z.boolean() });
export const UpdateIsMandatorySchema = z.object({ isMandatory: z.boolean() });
export const UpdateIsEditableSchema = z.object({ isEditable: z.boolean() });

/** The whole validation object; checked per field by the service. */
export const UpdateValidationSchema = z.object({
  validation: z.record(z.string(), z.unknown()),
});

/** Settings to change; checked per field by the service. */
export const UpdateSettingsSchema = z.object({
  settings: z.record(z.string(), z.unknown()),
});

/** The field's label per language. English is required: the apps fall back to it. */
export const UpdateLabelSchema = z.object({ label: LabelSchema });

export type FieldValidation = Record<string, unknown>;
export type FieldSettings = Record<string, unknown>;
export type FieldLabel = Record<string, string>;
export interface FieldOption {
  value: string;
  label: FieldLabel;
  isEnabled: boolean;
}
export type DateOfBirthValidation = z.infer<typeof DateOfBirthValidation>;
export type AgeValidation = z.infer<typeof AgeValidation>;

/**
 * One field as published, in the config's property order. `isEditable`, `validation` and
 * `options` are left out where they do not apply; `settings` are spread at the end.
 */
export type RegistrationField = {
  key: string;
  label: FieldLabel | null;
  inputType: string;
  isEnabled: boolean;
  isMandatory: boolean;
  isEditable?: boolean;
  validation?: FieldValidation;
  options?: FieldOption[];
} & FieldSettings;

/** One field as `GET /api/pr/all` returns it: the published view plus admin details. */
export type RegistrationAdminField = RegistrationField & {
  id: number;
  name: string;
  isLocked: boolean;
  platform: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** One section: its fields, and for `address` the hierarchy levels. */
export interface RegistrationSection<F> {
  key: string;
  label: FieldLabel | null;
  isEnabled: boolean;
  addressHierarchy?: { levels: F[] };
  fields: F[];
}

/** `screens.registration` */
export interface Registration<F> {
  sections: RegistrationSection<F>[];
}
