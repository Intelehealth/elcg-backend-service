# visit-details module

The visit (admission) form, the admin screens' "Pregnancy Details": its three sections
(Admission, Obstetric history, Labour details) and their fields — which the mobile app shows,
which are mandatory, their labels per language, the configurable limits and the risk factor
options. Published exactly as the eZazi Phase 1 config has it
('Phase 1 Config Response- Final -17-12-2026 RN.json', `screens.visitDetails`). Which settings an
admin may change follows the configurability matrix ("2 Visit Registration",
"Numeric Ranges"). IH has no equivalent; the module follows `patient-registration`.

Every change also rewrites the `screens.visitDetails` entry of the config bundle and marks
it unpublished. Apps see it after `POST /api/config/publish`, in
`GET /api/config/getPublishedConfig` under `screens.visitDetails`.

| Endpoint | Auth | Body | Returns |
|---|---|---|---|
| `GET /api/visitDetails/all` | Bearer | | `{ visitDetails: { sections: [{ key, label, isEnabled, fields }], parityVsAge } }`, each field with `id`, `name`, `section`, `isLocked`, `parentKey`, `parentValue`, `platform`, timestamps |
| `POST /api/visitDetails/discardChanges` | Admin | | `{ success: true }`; the fields back to the last published version, or the seeded ones before a publish (see the config README's Discard Changes). `400 NOTHING_TO_DISCARD`, `400 NO_BASELINE` |
| `PUT /api/visitDetails/updateIsEnabled/:id` | Admin | `{ isEnabled }` | `{ success: true }` |
| `PUT /api/visitDetails/updateIsMandatory/:id` | Admin | `{ isMandatory }` | `{ success: true }` |
| `PUT /api/visitDetails/updateIsEditable/:id` | Admin | `{ isEditable }` | `{ success: true }` |
| `PUT /api/visitDetails/updateValidation/:id` | Admin | `{ validation }` | `{ success: true }` |
| `PUT /api/visitDetails/updateLabel/:id` | Admin | `{ label: { en, hi, … } }` | `{ success: true }` |
| `PUT /api/visitDetails/updateOption/:id` | Admin | `{ value, isEnabled?, label? }` | `{ success: true }` |
| `PUT /api/visitDetails/updateOptionOrder/:id` | Admin | `{ values: [...] }` | `{ success: true }` |

A write that changes nothing succeeds without a bundle change or audit entry.

## Published shape

`{ "sections": [ { key, label, isEnabled, fields: [ … ] } ], "parityVsAge": { … } }`, the
sections in the config's order:

| Section | Label | Fields |
|---|---|---|
| `admission` | Admission | admissionDate, admissionTime, hospitalId, bedNumber, primaryDoctor, secondaryDoctor |
| `obstetricHistory` | Obstetric history | lmp, edd, totalBirth, totalAbortion, gravida, riskFactors (→ riskFactorsOther) |
| `labourDetails` | Labour details | labourOnset, activeLabourDate, activeLabourTime, ruptureMembraneStatus (→ rupturedMembranesDate, rupturedMembranesTime) |

The sections are `mst_visit_details_section`; a field's `section` column is its section's
key. Section labels and on / off are published but have no admin endpoint yet.

A field has `key`, `label`, `inputType`,
`isEnabled`, `isMandatory`, `isEditable`, then where they apply `validation`, its settings
(`multiSelect`, `formula`) and `options`. Dependent fields are nested (below). Every
published value is the Phase 1 config's (kept as `src/db/seed-data/phase1-config.json`).

`parityVsAge` is the config's parity-vs-age warning rule, published as it is (`isEnabled`,
`enforcement: softWarning`, `minAgeOfFirstPregnancyYears: 12`,
`minIntervalBetweenPregnanciesMonths: 12`, `warnWhen`). It is fixed for now
(`PARITY_VS_AGE` in `visit-details.dto.ts`); admins cannot change it yet.

## Dependent fields

A field shown only for one answer of another field is published under that answer, in the
option's `children`, as 'Phase 1 Config Response- Final -17-12-2026 RN.json' has it, and not
in the top-level list. A child has the same shape as any field and may have children of its
own. Each row stores its parent link (`parent_key`: the parent field, `parent_value`: the
option value that reveals it; null at top level); `GET …/all` returns them as `parentKey` /
`parentValue` and nests the admin view the same way. Writes still use each field's `id`. The
links come from the Phase 1 config itself (`src/db/seed-data/phase1-config.json`, read by
`phase1-config.cjs`).

| Parent field = answer | Children |
|---|---|
| `ruptureMembraneStatus` = Known | `rupturedMembranesDate`, `rupturedMembranesTime` |
| `riskFactors` = Other | `riskFactorsOther` |

## Fields

Seeded from `src/db/seed-data/visit-details.cjs`, section by section in the config's order
(shown here by key), with the config's values.
"Locked" is the matrix's "Locked ON / Locked mandatory".

| Key | Label | Input | Mandatory | Locked | Admin can change |
|---|---|---|---|---|---|
| `admissionDate` | Admission date | Date | yes | yes | label |
| `admissionTime` | Admission time | Time (not in the future: `maxTime` 0 minutes) | yes | yes | label |
| `totalBirth` | Parity | Number (0–15) | yes | yes | label, max (0–15) |
| `totalAbortion` | Total abortions | Number (0–8) | yes | yes | label, max (0–8) |
| `gravida` | Gravida | Number, `formula` totalBirth + totalAbortion + 1, not editable | yes | yes | label |
| `labourOnset` | Labour Onset | Option | yes | yes | label |
| `lmp` | LMP | Date | yes | yes | label |
| `edd` | EDD | Date, `formula` lmp + 7 days − 3 months + 1 year, not editable | yes | yes | label |
| `activeLabourDate` | Active labour date | Date | yes | yes | label |
| `activeLabourTime` | Active labour time | Time | yes | yes | label |
| `ruptureMembraneStatus` | Rupture of Membranes | Option | yes | yes | label |
| `rupturedMembranesDate` | Ruptured membranes date | Date (up to today) | yes | yes | label |
| `rupturedMembranesTime` | Ruptured membranes time | Time | yes | yes | label |
| `riskFactors` | Risk factors | Option (multi), 41 options | yes | | show / hide, mandatory, label, options |
| `riskFactorsOther` | Other risk factor | Text | yes | | show / hide, mandatory, label |
| `hospitalId` | Hospital ID | Alphanumeric (1–10) | | | show / hide, mandatory, label, max length (1–20) |
| `bedNumber` | Bed number | Alphanumeric (1–3) | | | show / hide, mandatory, label, max length (1–10) |
| `primaryDoctor` | Primary Doctor | Option | yes | yes | label |
| `secondaryDoctor` | Secondary Doctor | Option | | | show / hide, mandatory, label |

`ruptureMembraneStatus` is not a row in the matrix: it is locked with the membranes date and
time it belongs to. Hospital / Maternity and its "Other" text field are no longer in the
config (removed in the 17-12 version), so they are gone, and with them the only admin setting
(the hospital default) and `updateSettings`.

## Editable

`isEditable` says whether a saved answer can be changed later, published after
`isMandatory`. Every field starts editable apart from the calculated gravida and EDD, as the
config has them, and `updateIsEditable` changes any field, locked ones included: a lock keeps
a field shown, not changeable.

## Validation

| Field | Body | Guardrail |
|---|---|---|
| Parity (`totalBirth`) | `validation: { max }` | 0–15; `min` stays 0 |
| Total abortions | `validation: { max }` | 0–8; `min` stays 0 |
| Hospital ID | `validation: { maxLength }` | 1–20; `pattern` null, `allowedSymbols` "", `minLength` 1 stay |
| Bed number | `validation: { maxLength }` | 1–10; the rest stays |

The fixed parts may be left out or sent with their fixed value. Every other field's
validation is fixed (`400 VALIDATION_NOT_CONFIGURABLE`), and every field's settings are: the
date windows and the calendar are Phase 2.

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
`… VALIDATION UPDATED`, `… LABEL UPDATED`, `VISIT DETAILS OPTION UPDATED`,
`VISIT DETAILS OPTION ORDER UPDATED`. Validation, label and option changes record old and new
values.

## Not in this module (from the matrix, not in the config)

The care team (0–6 doctor slots), an admin setting for the parity-vs-age rule (it is
published fixed) and protected core risk factors. "Required when" links are the dependent
fields above.

## Files

- `visit-details.dto.ts`: field keys, validation schemas, guardrails, request schemas, types
- `visit-details.service.ts`: locks, options, bundle rebuild, audit
- `visit-details.repository.ts`: DB access
- `visit-details.controller.ts` / `visit-details.routes.ts`: HTTP layer
- `visit-details.model.ts`: `mst_visit_details_section`, `mst_visit_details`
- `src/db/migrations/20261211000002-create-mst-visit-details.cjs`
- `src/db/seed-data/visit-details.cjs` and its two seeders (sections and fields, bundle entry)
- `src/utils/field-options.ts` (shared with `stage3`): option change and reorder
