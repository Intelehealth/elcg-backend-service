# visit-details module

The visit (admission) form's fields: which the mobile app shows, which are mandatory, their
labels per language, the configurable limits, the hospital default and the risk factor
options. Published exactly as the eZazi Phase 1 config has it
(`Config response revamp - phase1 (latest).json`, `screens.visitDetails`). Which settings an
admin may change follows the configurability matrix ("2 Visit Registration",
"Numeric Ranges"). IH has no equivalent; the module follows `patient-registration`.

Every change also rewrites the `screens.visitDetails` entry of the config bundle and marks
it unpublished. Apps see it after `POST /api/config/publish`, in
`GET /api/config/getPublishedConfig` under `screens.visitDetails`.

| Endpoint | Auth | Body | Returns |
|---|---|---|---|
| `GET /api/visitDetails/all` | Bearer | | `{ visitDetails: { fields: [...] } }`, each field with `id`, `name`, `section`, `isLocked`, `platform`, timestamps |
| `PUT /api/visitDetails/updateIsEnabled/:id` | Admin | `{ isEnabled }` | `{ success: true }` |
| `PUT /api/visitDetails/updateIsMandatory/:id` | Admin | `{ isMandatory }` | `{ success: true }` |
| `PUT /api/visitDetails/updateIsEditable/:id` | Admin | `{ isEditable }` | `{ success: true }` |
| `PUT /api/visitDetails/updateValidation/:id` | Admin | `{ validation }` | `{ success: true }` |
| `PUT /api/visitDetails/updateSettings/:id` | Admin | `{ settings }` | `{ success: true }` |
| `PUT /api/visitDetails/updateLabel/:id` | Admin | `{ label: { en, hi, … } }` | `{ success: true }` |
| `PUT /api/visitDetails/updateOption/:id` | Admin | `{ value, isEnabled?, label? }` | `{ success: true }` |
| `PUT /api/visitDetails/updateOptionOrder/:id` | Admin | `{ values: [...] }` | `{ success: true }` |

A write that changes nothing succeeds without a bundle change or audit entry.

## Published shape

`{ "fields": [ … ] }`: a flat list, as in the config. A field has `key`, `label`,
`inputType`, `isEnabled`, `isMandatory`, `isEditable`, then where they apply `validation`, its settings
(`multiSelect`, `source`, `defaultValue`, `derivation`) and `options`.

## Fields

Seeded from `src/db/seed-data/visit-details.cjs`, in this order, with the config's values.
"Locked" is the matrix's "Locked ON / Locked mandatory".

| Key | Label | Input | Mandatory | Locked | Admin can change |
|---|---|---|---|---|---|
| `admissionDate` | Admission date | Date picker | yes | yes | label |
| `admissionTime` | Admission time | Time picker | yes | yes | label |
| `totalBirth` | Parity | Number (0–15) | yes | yes | label, max (0–15) |
| `totalAbortion` | Total abortions | Number (0–8) | yes | yes | label, max (0–8) |
| `gravida` | Gravida | Auto (births + abortions + 1) | yes | yes | label |
| `labourOnset` | Labour Onset | Options | yes | yes | label |
| `lmp` | LMP | Date picker | yes | yes | label |
| `edd` | EDD | Date picker (auto, Naegele) | yes | yes | label |
| `activeLabourDate` | Active labour date | Date picker | yes | yes | label |
| `activeLabourTime` | Active labour time | Time picker | yes | yes | label |
| `ruptureMembraneStatus` | Rupture of Membranes | Dropdown | yes | yes | label |
| `rupturedMembranesDate` | Ruptured membranes date | Date picker | yes | yes | label |
| `rupturedMembranesTime` | Ruptured membranes time | Time picker | yes | yes | label |
| `riskFactors` | Risk factors | Options list (multi), 41 options | yes | | show / hide, mandatory, label, options |
| `riskFactorsOther` | Other risk factor | Text | yes | | show / hide, mandatory, label |
| `hospitalMaternity` | Hospital / Maternity | Options list (master data) | yes | yes | label, default value |
| `hospitalMaternityOther` | Hospital/Maternity (Other) | Text | yes | | show / hide, mandatory, label |
| `hospitalId` | Hospital ID | Alphanumeric (1–10) | | | show / hide, mandatory, label, max length (1–20) |
| `bedNumber` | Bed number | Alphanumeric (1–3) | | | show / hide, mandatory, label, max length (1–10) |
| `primaryDoctor` | Primary Doctor | Provider list | yes | yes | label |
| `secondaryDoctor` | Secondary Doctor | Provider list | | | show / hide, mandatory, label |

`ruptureMembraneStatus` and `hospitalMaternityOther` are not rows in the matrix: the first is
locked with the membranes date and time it belongs to, the second can be changed like
`riskFactorsOther`.

## Editable

`isEditable` says whether a saved answer can be changed later. It is not in the Phase 1 JSON;
it is published after `isMandatory`, as patient registration publishes it (the apps read a
missing `isEditable` as editable). Every field starts editable, and `updateIsEditable` changes
any field, locked ones included: a lock keeps a field shown, not changeable.

## Validation and settings

| Field | Body | Guardrail |
|---|---|---|
| Parity (`totalBirth`) | `validation: { max }` | 0–15; `min` stays 0 |
| Total abortions | `validation: { max }` | 0–8; `min` stays 0 |
| Hospital ID | `validation: { maxLength }` | 1–20; `pattern` null, `allowedSymbols` "", `minLength` 1 stay |
| Bed number | `validation: { maxLength }` | 1–10; the rest stays |
| Hospital / Maternity | `settings: { defaultValue }` | text or null; `source` stays |

The fixed parts may be left out or sent with their fixed value. Every other field's
validation and settings are fixed (`400 VALIDATION_NOT_CONFIGURABLE`,
`400 SETTINGS_NOT_CONFIGURABLE`): the date windows and the calendar are Phase 2.

## Options

Only Risk factors' options can be changed (matrix VIS-12): `updateOption` shows / hides or
relabels one (`404 OPTION_NOT_FOUND` for an unknown value), `updateOptionOrder` takes every
option value exactly once in the new order (`400 OPTION_ORDER_INVALID` otherwise). The
stored `value` never changes; adding and deleting options are Phase 2. Other fields' options
are fixed (`400 OPTIONS_NOT_CONFIGURABLE`).

## Labels

`updateLabel` (and an option's `label`) needs English; every other code must be an active
language in master data, otherwise `400 LABEL_LANGUAGE_NOT_SUPPORTED`.

## Audit

`VISIT DETAILS FIELD STATUS UPDATED`, `… MANDATORY STATUS UPDATED`, `… EDITABLE STATUS UPDATED`,
`… VALIDATION UPDATED`,
`… SETTINGS UPDATED`, `… LABEL UPDATED`, `VISIT DETAILS OPTION UPDATED`,
`VISIT DETAILS OPTION ORDER UPDATED`. Validation, settings, label and option changes record
old and new values.

## Not in this module (from the matrix, not in the config)

The care team (0–6 doctor slots), the parity-vs-age rule, "required when" links (other-text
fields, membranes date when status is Known) and protected core risk factors. The config has
none of them; add them when the config does.

## Files

- `visit-details.dto.ts`: field keys, validation and settings schemas, guardrails, request schemas, types
- `visit-details.service.ts`: locks, options, bundle rebuild, audit
- `visit-details.repository.ts`: DB access
- `visit-details.controller.ts` / `visit-details.routes.ts`: HTTP layer
- `visit-details.model.ts`: `mst_visit_details`
- `src/db/migrations/20261211000002-create-mst-visit-details.cjs`
- `src/db/migrations/20261215000001-add-is-editable-to-visit-details-stage3-stage4.cjs`: `is_editable`
- `src/db/seed-data/visit-details.cjs` and its two seeders (fields, bundle entry)
- `src/utils/field-options.ts` (shared with `stage3`): option change and reorder
