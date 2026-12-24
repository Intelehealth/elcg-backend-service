# patient-registration module

Which registration fields the mobile app shows, which are mandatory and editable, their
labels per language, validation and settings. Ported from the IH configuration-microservice
(`PatientRegistrationRoutes` / `PatientRegistrationService`), shaped as the eZazi Phase 1
config (`Config response revamp - phase1 (latest).json`, `screens.registration`), with the
settings from the configurability matrix ("1 Patient Registration", "Numeric Ranges").

Every change also rewrites the `screens.registration` entry of the config bundle and marks
it unpublished. Apps see it after `POST /api/config/publish`, in
`GET /api/config/getPublishedConfig` under `screens.registration` (see `../config/README.md`).

| Endpoint | Auth | Body | Returns |
|---|---|---|---|
| `GET /api/pr/all` | Bearer | | `{ registration: { sections: [...] } }`, each field with `id`, `name`, `isLocked`, `platform`, timestamps |
| `POST /api/pr/discardChanges` | Admin | | `{ success: true }`; the fields back to the last published version, or the seeded ones before a publish (see the config README's Discard Changes). `400 NOTHING_TO_DISCARD`, `400 NO_BASELINE` |
| `PUT /api/pr/updateIsEnabled/:id` | Admin | `{ isEnabled }` | `{ success: true }` |
| `PUT /api/pr/updateIsMandatory/:id` | Admin | `{ isMandatory }` | `{ success: true }` |
| `PUT /api/pr/updateIsEditable/:id` | Admin | `{ isEditable }` | `{ success: true }` |
| `PUT /api/pr/updateValidation/:id` | Admin | `{ validation }` | `{ success: true }` |
| `PUT /api/pr/updateSettings/:id` | Admin | `{ settings }` | `{ success: true }` |
| `PUT /api/pr/updateLabel/:id` | Admin | `{ label: { en, hi, … } }` | `{ success: true }` |

A write that changes nothing (same value) succeeds without a bundle change or audit entry,
as in IH.

## Published shape

```json
"screens": {
  "registration": {
    "sections": [
      { "key": "personal", "label": { "en": "Personal" }, "isEnabled": true, "fields": [
        { "key": "dateOfBirth", "label": { "en": "Date of birth" }, "inputType": "Date",
          "isEnabled": true, "isMandatory": true, "isEditable": true,
          "validation": { "maxDate": { "value": -13, "unit": "years" }, "belowMinAge": "block" },
          "captureMode": "dobOrAge", "derivedFrom": "age" }
      ] },
      { "key": "address", "label": { "en": "Address" }, "isEnabled": true,
        "addressHierarchy": { "levels": [
          { "key": "country", "label": { "en": "Country" }, "inputType": "Option", "isEnabled": true,
            "isMandatory": true, "isEditable": false, "multiSelect": false, "source": "masterData",
            "defaultValue": "India", "hideWhenSingleOption": false }
        ] },
        "fields": [ … ] }
    ]
  }
}
```

A field has `key`, `label`, `inputType`, `isEnabled`, `isMandatory`, `isEditable`, then
where they apply `validation` and `options`, then its settings (`multiSelect`,
`captureMode`, `derivedFrom`, `source`, `defaultValue`, `hideWhenSingleOption`). Every
published value is the Phase 1 config's ('Phase 1 Config Response- Final -17-12-2026
RN.json', kept as `src/db/seed-data/phase1-config.json`). Gender and the address hierarchy
levels publish a fixed `isEditable` that admins cannot change (`400 EDITABLE_NOT_APPLICABLE`).

## Fields

Seeded from `src/db/seed-data/patient-registration.cjs`, in this order. The apps render the
fields in `sortOrder` (seed order), not by id, so a field added later can still come first.

| Section | Key | Label | Input | Mandatory | Locked | Validation / settings |
|---|---|---|---|---|---|---|
| personal | `profilePhoto` | Profile photo | Photo | | | none |
| | `firstName` | First Name | Text | yes | **yes** | `pattern` `^[A-Za-z ]+$`, min 1 (fixed) |
| | `middleName` | Middle Name | Text | | | min 1, `pattern` `^[A-Za-z ]+$` (fixed) |
| | `lastName` | Last Name | Text | yes | | `pattern` `^[A-Za-z ]+$`, min 1 (fixed) |
| | `gender` | Gender | Option | yes | **yes** | option Female only, `defaultValue` Female, not editable |
| | `dateOfBirth` | Date of birth | Date | yes | **yes** | 13 years ago at the latest, `block`; `captureMode` dobOrAge, `derivedFrom` age |
| | `age` | Age (years) | Number | yes | **yes** | 13–99, `block`; `derivedFrom` dateOfBirth |
| | `mobileNumber` | Mobile No. | Number | | | 10–10, `pattern` null, `+91` |
| | `alternateMobileNumber` | Alternate Mobile No. | Number | | | follows Mobile |
| address (levels) | `country` | Country | Option | yes | | `source` masterData, `defaultValue` India, not editable |
| | `state` | Province/State | Option | yes | | `source` masterData (key was `province`) |
| | `district` | District | Option | yes | | `source` masterData |
| address | `villageTownCity` | Village / Town / City | Text | yes | | `pattern` `^\p{L}[\p{L}\p{M} '-]*$`, min 1 (fixed); `source` freeText |
| | `addressLine1`, `addressLine2` | Address Line 1, 2 | Text | | | min 1 (fixed) |
| | `postalCode` | Postal code | Number | | | 6–6, `pattern` null |

Every field is editable apart from gender and country. Sections: `personal` (locked) and
`address`; no endpoint changes them yet.

## Validation

`updateValidation` replaces a field's whole `validation`. Only the settings the
configurability matrix lists can be changed; anything else is a `400`.

| Field | Body `validation` | Guardrail |
|---|---|---|
| Mobile | `{ minLength, maxLength, callingCode }` | 7–15 digits; `+` and 1–4 digits |
| Postal code | `{ minLength, maxLength }` | 3–10 digits |
| Date of birth | `{ maxDate: { value } }` (`-13` = 13 years ago) | -99 to -10 |
| Age | `{ min, max }` | 10–99; min below max |

- **Date of birth and Age share the minimum age**: changing Date of birth's
  `maxDate.value` sets Age's `min` (and the reverse). It must stay below Age's `max`.
- **`belowMinAge`** is `block` (the Phase 1 config's) or `softWarning`, shared by Date of
  birth and Age; left out, the current value stays. `unit` is always `years`.
- **`pattern`** is a regex the value must match, or null for none. On the configurable
  fields (mobile, postal code) it is null and may only be sent as null (regex
  configuration is Phase 2). Names and the village have the config's fixed patterns.
- **A `Number` input takes digits only.** The input type says so; there is no separate
  setting.
- **Names, village and address lines are fixed** (`400 VALIDATION_NOT_CONFIGURABLE`).
- **Alternate Mobile follows Mobile**: Mobile's validation is copied to it in the same
  save, and it cannot be set directly (`400 FIELD_FOLLOWS_PARENT`).

## Settings

`updateSettings` changes the given settings; the field's fixed ones (`source`,
`derivedFrom`) stay. Other fields: `400 SETTINGS_NOT_CONFIGURABLE`.

| Field | Body `settings` |
|---|---|
| Date of birth | `{ captureMode }`: `dob`, `age` or `dobOrAge` |
| Country | `{ defaultValue?, hideWhenSingleOption? }` (at least one) |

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
| validation | `PATIENT REGISTRATION FIELD VALIDATION UPDATED` (old and new in the description) |
| settings | `PATIENT REGISTRATION FIELD SETTINGS UPDATED` (old and new) |
| label | `PATIENT REGISTRATION FIELD LABEL UPDATED` (old and new) |

## Differences from IH

- **Published as `screens.registration.sections`**, the eZazi Phase 1 config shape: sections
  with a label and on / off, address hierarchy levels apart from the fields, and per field
  `inputType`, `options`, `captureMode`, `derivedFrom`, `source`, `defaultValue`,
  `hideWhenSingleOption`. IH publishes `patient_registration: { personal: [], address: [],
  other: [] }` with `name`, `key`, the flags and `validations`.
- **camelCase everywhere**: properties and keys (`mobileNumber`, `villageTownCity`;
  IH `p_phone_number`, `a_village_town_city`). Audit activity types are IH's.
- **No `Other` section**, and no `patient_reg_address` / `patient_reg_other` flags: eZazi
  registers Personal and Address only.
- **New**: `profilePhoto` (not in the Phase 1 JSON either: from the admin design, the first
  Personal row; optional, no validation or settings), `alternateMobileNumber`, `label` per language, `updateLabel`, `updateSettings`.
  `updateValidation` is IH's `updateValidations`, taking `{ validation }`.
- **Validation is checked** against each field's settings and guardrails. IH stored any
  object.
- **Locked fields return `400 FIELD_LOCKED`**; IH returned `404` with the same message.
- **Writes need an admin role** (`Admin` / `SystemAdministrator`). IH needed only a token.
- **Each change commits atomically**: the field(s), the bundle entry and the audit row.
- **Errors** use the service-wide envelope `{ error: { code, message } }`.

## Files

- `patient-registration.dto.ts`: field keys, validation and settings schemas, guardrails, request schemas, types
- `patient-registration.service.ts`: locks, linked fields, bundle rebuild, audit
- `patient-registration.repository.ts`: DB access (sections, fields)
- `patient-registration.controller.ts` / `patient-registration.routes.ts`: HTTP layer
- `patient-registration.model.ts`: `mst_patient_registration_section`, `mst_patient_registration`
- `src/db/migrations/20261209000001-create-mst-patient-registration.cjs`
- `src/db/seed-data/patient-registration.cjs` and its two seeders (sections and fields, bundle entry);
  values from `src/db/seed-data/phase1-config.json`
