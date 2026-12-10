import { z } from 'zod';

/** Field keys. IH's, unchanged, plus `p_alternate_phone_number`, which IH has no key for. */
export const PR_KEY = {
  PROFILE_PHOTO: 'p_profile_photo',
  FIRST_NAME: 'p_first_name',
  MIDDLE_NAME: 'p_middle_name',
  LAST_NAME: 'p_last_name',
  GENDER: 'p_gender',
  DATE_OF_BIRTH: 'p_date_of_birth',
  AGE: 'p_age',
  PHONE_NUMBER: 'p_phone_number',
  ALTERNATE_PHONE_NUMBER: 'p_alternate_phone_number',
  COUNTRY: 'a_country',
  STATE: 'a_state',
  DISTRICT: 'a_district',
  VILLAGE_TOWN_CITY: 'a_village_town_city',
  ADDRESS_LINE_1: 'a_corresponding_address_1',
  ADDRESS_LINE_2: 'a_corresponding_address_2',
  POSTAL_CODE: 'a_postal_address',
} as const;

/** `dic_config` key, and so the bundle property, the fields are published under. */
export const PATIENT_REGISTRATION_BUNDLE_KEY = 'patientRegistration';

/** Character sets a text field accepts. Fixed per field: an admin cannot change it. */
export const CHARSET = {
  /** Letters of any script, with combining marks (`\p{L}\p{M}`). */
  LETTERS: 'letters',
  /** `letters` plus digits of any script (`\p{N}`). */
  LETTERS_DIGITS: 'lettersDigits',
  /** ASCII digits 0-9. */
  DIGITS: 'digits',
} as const;

export const CAPTURE_MODES = ['dob', 'age', 'either'] as const;

/**
 * Below the minimum age the app warns and lets the user carry on. Fixed: Phase 1 has no
 * hard block (configurability matrix, "Fix First" 4).
 */
export const BELOW_MIN_AGE_WARN = 'warn';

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

const PhoneValidations = z
  .object({
    charset: z.literal(CHARSET.DIGITS).default(CHARSET.DIGITS),
    minLength: boundedInt('minLength', GUARDRAIL.PHONE_DIGITS),
    maxLength: boundedInt('maxLength', GUARDRAIL.PHONE_DIGITS),
    callingCode: z.string().regex(/^\+\d{1,4}$/, 'callingCode must look like +91'),
  })
  .strict()
  .refine(minNotAboveMax.check, minNotAboveMax.issue);

const PostalCodeValidations = z
  .object({
    charset: z.literal(CHARSET.DIGITS).default(CHARSET.DIGITS),
    minLength: boundedInt('minLength', GUARDRAIL.POSTAL_CODE_DIGITS),
    maxLength: boundedInt('maxLength', GUARDRAIL.POSTAL_CODE_DIGITS),
  })
  .strict()
  .refine(minNotAboveMax.check, minNotAboveMax.issue);

/** Date of birth also drives Age: capture mode, under-age warning threshold, max age. */
const DateOfBirthValidations = z
  .object({
    captureMode: z.enum(CAPTURE_MODES),
    minAgeYears: boundedInt('minAgeYears', GUARDRAIL.AGE_YEARS),
    belowMinAge: z.literal(BELOW_MIN_AGE_WARN).default(BELOW_MIN_AGE_WARN),
    maxAgeYears: boundedInt('maxAgeYears', GUARDRAIL.AGE_YEARS),
  })
  .strict()
  .refine((v) => v.minAgeYears < v.maxAgeYears, {
    message: 'minAgeYears must be less than maxAgeYears',
    path: ['minAgeYears'],
  });

const CountryValidations = z
  .object({ defaultValue: z.string().trim().min(1).max(100) })
  .strict();

/**
 * What `updateValidations` accepts, per field: the "Other Phase 1 configuration" column
 * of the configurability matrix. Any other field's validations are fixed (names, village
 * and address lines: character-set configuration is Phase 2), and a field in
 * `FOLLOWS_FIELD` takes them from another field.
 */
export const FIELD_VALIDATION_SCHEMAS: Readonly<Record<string, z.ZodTypeAny>> = {
  [PR_KEY.DATE_OF_BIRTH]: DateOfBirthValidations,
  [PR_KEY.PHONE_NUMBER]: PhoneValidations,
  [PR_KEY.COUNTRY]: CountryValidations,
  [PR_KEY.POSTAL_CODE]: PostalCodeValidations,
};

/** Fields whose validations follow another field's, and that field's key. */
export const FOLLOWS_FIELD: Readonly<Record<string, string>> = {
  [PR_KEY.ALTERNATE_PHONE_NUMBER]: PR_KEY.PHONE_NUMBER,
  [PR_KEY.AGE]: PR_KEY.DATE_OF_BIRTH,
};

/** `/:id` of every write. */
export const FieldIdParam = z.object({ id: z.coerce.number().int().positive() });

export const UpdateIsEnabledSchema = z.object({ isEnabled: z.boolean() });
export const UpdateIsMandatorySchema = z.object({ isMandatory: z.boolean() });
export const UpdateIsEditableSchema = z.object({ isEditable: z.boolean() });

/** The whole validations object; checked per field by the service. */
export const UpdateValidationsSchema = z.object({
  validations: z.record(z.string(), z.unknown()),
});

/** The field's label per language. English is required: the apps fall back to it. */
export const UpdateLabelSchema = z.object({
  label: z
    .record(
      z.string().regex(/^[a-z]{2,3}$/, 'language codes are ISO 639 codes such as en'),
      z.string().trim().min(1).max(100),
    )
    .refine((label) => typeof label.en === 'string', 'label.en is required'),
});

export type FieldValidations = Record<string, unknown>;
export type FieldLabel = Record<string, string>;
export type DateOfBirthValidations = z.infer<typeof DateOfBirthValidations>;

/** One field as published in the bundle, grouped by section. */
export interface PatientRegistrationBundleField {
  name: string;
  key: string;
  isMandatory: boolean;
  isEditable: boolean;
  isEnabled: boolean;
  validations: FieldValidations | null;
  label: FieldLabel | null;
}

/** One field as `GET /api/pr/all` returns it: the bundle's view plus admin details. */
export interface PatientRegistrationAdminField extends PatientRegistrationBundleField {
  id: number;
  isLocked: boolean;
  platform: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Fields grouped by lower-cased section (`personal`, `address`), as IH groups them. */
export type FieldsBySection<T> = Record<string, T[]>;
