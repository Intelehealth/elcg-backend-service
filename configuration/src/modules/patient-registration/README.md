# patient-registration module

Which registration fields the mobile app shows, which are mandatory, their labels per
language and their validation rules. Ported from the IH configuration-microservice
(`PatientRegistrationRoutes` / `PatientRegistrationService`), with the Phase 1 settings
from the eZazi configurability matrix ("1 Patient Registration", "Numeric Ranges").

Every change also rewrites the `patientRegistration` entry of the config bundle and marks
it unpublished. Apps see it after `POST /api/config/publish`, in
`GET /api/config/getPublishedConfig` (see `../config/README.md`).

| Endpoint | Auth | Body | Returns |
|---|---|---|---|
| `GET /api/pr/all` | Bearer | | `{ patientRegistration: { personal: [...], address: [...] } }` |
| `PUT /api/pr/updateIsEnabled/:id` | Admin | `{ isEnabled }` | `{ success: true }` |
| `PUT /api/pr/updateIsMandatory/:id` | Admin | `{ isMandatory }` | `{ success: true }` |
| `PUT /api/pr/updateIsEditable/:id` | Admin | `{ isEditable }` | `{ success: true }` |
| `PUT /api/pr/updateValidations/:id` | Admin | `{ validations }` | `{ success: true }` |
| `PUT /api/pr/updateLabel/:id` | Admin | `{ label: { en, hi, … } }` | `{ success: true }` |

`GET /all` returns each field as `{ id, name, key, isMandatory, isEditable, isEnabled,
validations, label, isLocked, platform, createdAt, updatedAt }`. The bundle has the same
fields without `id`, `isLocked`, `platform` and the timestamps:

```json
"patientRegistration": {
  "personal": [
    { "name": "Phone Number", "key": "phoneNumber", "isMandatory": false, "isEditable": false, "isEnabled": true,
      "validations": { "charset": "digits", "minLength": 10, "maxLength": 10, "callingCode": "+91" },
      "label": { "en": "Mobile Number" } }
  ],
  "address": [ … ]
}
```

A write that changes nothing (same value) succeeds without a bundle change or audit entry,
as in IH.

## Fields

Seeded from today's registration form (`src/db/seed-data/patient-registration.cjs`), with
the matrix's "Fix First" defects 1–4 fixed. No field is editable: eZazi cannot edit a
registered patient.

| Section | Key | Label | Mandatory | Locked | Validations |
|---|---|---|---|---|---|
| personal | `profilePhoto` | Profile Photo | | | none |
| | `firstName` | First Name | yes | **yes** | letters, `" -'"`, min 1 (fixed) |
| | `middleName` | Middle Name | | | letters, `" -'"`, min 1 (fixed) |
| | `lastName` | Last Name | yes | | letters, `" -'"`, min 1 (fixed) |
| | `gender` | Gender | yes | **yes** | none (always Female) |
| | `dateOfBirth` | Date of Birth | yes | **yes** | `captureMode` either, warn under 13, max 99 |
| | `age` | Age | yes | **yes** | follows Date of Birth |
| | `phoneNumber` | Mobile Number | | | digits, 10–10, `+91` |
| | `alternatePhoneNumber` | Alternate Mobile Number | | | follows Mobile |
| address | `country` | Country | yes | | `defaultValue` India |
| | `state` | Province/State | yes | | none |
| | `district` | District | yes | | none |
| | `villageTownCity` | Village/Town/City | yes | | letters, `" -'"`, min 1 (fixed) |
| | `addressLine1`, `_2` | Address Line 1, 2 | | | lettersDigits, `" ,./-#'"`, min 1 (fixed) |
| | `postalCode` | Postal Code | | | digits, 6–6 |

## Validations

`updateValidations` replaces a field's whole `validations` object. Only the settings the
configurability matrix lists ("Other Phase 1 configuration" column, "Numeric Ranges"
guardrails) can be changed; anything else is a `400`.

| Field | Settings | Guardrail |
|---|---|---|
| Mobile | `minLength`, `maxLength`, `callingCode` | 7–15 digits; `+` and 1–4 digits |
| Postal code | `minLength`, `maxLength` | 3–10 digits |
| Date of birth | `captureMode` (`dob`/`age`/`either`), `minAgeYears` (under-age warning), `maxAgeYears` | ages 10–99; min below max |
| Country | `defaultValue` | 1–100 characters |

- **Names, village and address lines are fixed** (`400 VALIDATIONS_NOT_CONFIGURABLE`):
  character-set configuration is Phase 2. They are published so the apps check the same
  rules: `letters` (any script, `\p{L}\p{M}`) plus `" -'"` for names and village;
  `lettersDigits` (adds `\p{N}`) plus `" ,./-#'"` for address lines.
- **`charset` is fixed** on Mobile and Postal code (`digits`, 0–9). It may be left out
  (the server fills it in) but not changed.
- **Under the minimum age the app warns** and lets the user carry on. `belowMinAge` is
  always `warn`: Phase 1 has no hard block ("Fix First" 4).
- **Alternate Mobile follows Mobile**: Mobile's digit range and calling code are copied to
  it in the same save, and it cannot be set directly (`400 FIELD_FOLLOWS_PARENT`).
- **Age follows Date of birth**: capture mode `dob` disables Age, `age` and `either` enable
  it. Age's validations cannot be set directly.

## Labels

`updateLabel` replaces a field's `label`. English is required (the apps fall back to it);
every other code must be an active language in master data (`/config/languages`),
otherwise `400 LABEL_LANGUAGE_NOT_SUPPORTED`. Each label is at most 100 characters.

## Audit

| Change | `activityType` |
|---|---|
| show / hide | `PATIENT REGISTRATION FIELD STATUS UPDATED` |
| mandatory | `PATIENT REGISTRATION FIELD MANDATORY STATUS UPDATED` |
| editable | `PATIENT REGISTRATION FIELD EDITABLE STATUS UPDATED` |
| validations | `PATIENT REGISTRATION FIELD VALIDATION UPDATED` (old and new in the description) |
| label | `PATIENT REGISTRATION FIELD LABEL UPDATED` (old and new in the description) |

## Differences from IH

- **camelCase everywhere**: properties in bodies, responses and the bundle (`isEnabled`,
  `patientRegistration`) and the field keys (`firstName`, `villageTownCity`,
  `addressLine1`, `postalCode`; IH `p_first_name`, `a_village_town_city`,
  `a_corresponding_address_1`, `a_postal_address`). Names, section values and audit
  activity types are IH's.
- **No `Other` section** and no `patient_reg_address` / `patient_reg_other` section flags:
  eZazi registers Personal and Address only.
- **`label` per language and `updateLabel`** are new; IH has only the English `name`.
- **`alternatePhoneNumber`** is new.
- **Validations are checked** against each field's settings and guardrails. IH stored any
  object.
- **Locked fields return `400 FIELD_LOCKED`**; IH returned `404` with the same message.
- **Writes need an admin role** (`Admin` / `SystemAdministrator`). IH needed only a token.
- **Each change commits atomically**: the field, the bundle entry and the audit row.
- **Errors** use the service-wide envelope `{ error: { code, message } }`.

## Files

- `patient-registration.dto.ts`: field keys, validation schemas and guardrails, request schemas, types
- `patient-registration.service.ts`: locks, linked fields, bundle rebuild, audit
- `patient-registration.repository.ts`: DB access (fields, active language codes)
- `patient-registration.controller.ts` / `patient-registration.routes.ts`: HTTP layer
- `patient-registration.model.ts`: `mst_patient_registration`
- `src/db/migrations/20261209000001-create-mst-patient-registration.cjs`
- `src/db/seed-data/patient-registration.cjs` and its two seeders (fields, bundle entry)
