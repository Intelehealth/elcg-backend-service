# stage4 module

The Stage 4 (early postpartum monitoring) form: which fields the mobile app shows, which are
mandatory, the entry ranges of the vital signs, labels per language and the answer options.
Published exactly as the eZazi Phase 1 config has it (`Config response revamp - phase1
(latest).json`, `screens.stage4`). Which settings an admin may change follows the
configurability matrix ("3 Stage 3 & 4", sections 4 and 5, and "Numeric Ranges"). IH has no
equivalent; the module follows `stage3`.

Every change also rewrites the `screens.stage4` entry of the config bundle and marks it
unpublished. Apps see it after `POST /api/config/publish`, in
`GET /api/config/getPublishedConfig` under `screens.stage4`.

| Endpoint | Auth | Body | Returns |
|---|---|---|---|
| `GET /api/stage4/all` | Bearer | | `{ stage4: { sections: [...] } }`, each field with `id`, `name`, `isLocked`, `isMandatoryLocked`, `followsParent`, `parentKey`, `parentValue`, `guardrail`, `optionRule`, `platform`, timestamps; dependent fields nested |
| `POST /api/stage4/discardChanges` | Admin | | `{ success: true }`; the fields back to the last published version, or the seeded ones before a publish (see the config README's Discard Changes). `400 NOTHING_TO_DISCARD`, `400 NO_BASELINE` |
| `PUT /api/stage4/updateIsEnabled/:id` | Admin | `{ isEnabled }` | `{ success: true }` |
| `PUT /api/stage4/updateIsMandatory/:id` | Admin | `{ isMandatory }` | `{ success: true }` |
| `PUT /api/stage4/updateIsEditable/:id` | Admin | `{ isEditable }` | `{ success: true }` |
| `PUT /api/stage4/updateValidation/:id` | Admin | `{ validation: { min, max } }` | `{ success: true }` |
| `PUT /api/stage4/updateLabel/:id` | Admin | `{ label: { en, hi, … } }` | `{ success: true }` |
| `PUT /api/stage4/updateOption/:id` | Admin | `{ value, isEnabled?, label? }` | `{ success: true }` |

A write that changes nothing succeeds without a bundle change or audit entry. No Stage 4
option list can be reordered, so there is no `updateOptionOrder`.

## Published shape

`{ "sections": [ { key, label, isEnabled, fields: [...] } ] }`, with every value the Phase 1
config's ('Phase 1 Config Response- Final -17-12-2026 RN.json', kept as
`src/db/seed-data/phase1-config.json`). A field has `key`, `label`, `inputType`,
`isEnabled`, `isMandatory`, `isEditable`, then where they apply `validation`, its settings
(`multiSelect`, `alert`) and `options`. Every Stage 4 field starts optional. Yes / No
answers are stored as `Y` / `N`; `isAlert` marks the answer that raises an alert; Suckling &
feeding also offers "Not yet breastfed".

`alert` is the normal range: a reading outside it raises an alert. `min` / `max` are its
bounds, and `minInclusive` / `maxInclusive` say whether the bound itself is still normal
(pulse `{ min: 60, minInclusive: true, max: 120, maxInclusive: false }`: below 60, or 120
and above, alerts).

Keys repeat across the two sections (`respiratoryRate`, `temperature`, `complicationSigns`,
`complicationSignsType`, `complicationSignsOther`, `assessment`, `plan`), so a field is unique
by `(section, key)`. Writes use the field `id`; `name` carries the section, e.g.
"Temperature (newborn)".

## Dependent fields

A field shown only for one answer of another field is published under that answer, in the
option's `children`, as 'Phase 1 Config Response- Final -17-12-2026 RN.json' has it, and not
in the top-level list. A child has the same shape as any field and may have children of its
own. Each row stores its parent link (`parent_key`: the parent field, `parent_value`: the
option value that reveals it; null at top level); `GET …/all` returns them as `parentKey` /
`parentValue` and nests the admin view the same way. Writes still use each field's `id`. The
links come from the Phase 1 config itself (`src/db/seed-data/phase1-config.json`, read by
`phase1-config.cjs`).

| Parent field = answer (both sections) | Children |
|---|---|
| `complicationSigns` = Y | `complicationSignsType`, and under its Other: `complicationSignsOther` |

## Locks

The matrix locks no field in sections 4 and 5 (`isLocked` and `isMandatoryLocked` are false;
the columns are there for clinical review). `followsParent` fields are shown and required only
when their parent answer asks for it, so neither can be set on its own
(`400 FIELD_FOLLOWS_PARENT`): `complicationSignsType` and `complicationSignsOther` in both
sections. Every field's label can change.

`isEditable` says whether a saved answer can be changed later. It is not in the Phase 1 JSON;
it is published after `isMandatory`, as patient registration publishes it (the apps read a
missing `isEditable` as editable). Every field starts editable. `updateIsEditable` is not
limited by `isLocked` or `isMandatoryLocked`; follows-parent fields refuse it
(`400 FIELD_FOLLOWS_PARENT`), as they go with their parent answer.

## Entry ranges

`updateValidation` takes `{ min, max }` inside the field's guardrail ("Numeric Ranges"), with
`min` below `max`. `unit` (and `decimals` for temperature) stay fixed and may be left out or
sent with their fixed value. Other fields' validation is fixed
(`400 VALIDATION_NOT_CONFIGURABLE`).

## Temperature unit

The deployment's unit is `locale.temperatureUnit` (`locale` module). Stage 4 stores every
temperature in °F and converts when it publishes and in `GET /api/stage4/all`; switching the
unit never changes a stored value. In °C:

- `validation` (min, max, `unit: "degC"`) and the `alert` bounds are converted, to 1
  decimal: 89.6–109 °F is 32.0–42.8 °C; the alert bounds 95 / 97.7 / 99.5 °F are
  35 / 36.5 / 37.5 °C (`minInclusive` / `maxInclusive` stay as they are).
- Temperatures written in labels and option labels are rewritten ("Fever (Temp ≥99.5 °F)"
  becomes "Fever (Temp ≥37.5 °C)").
- Admins enter temperature ranges in °C inside 32.0–42.8 (`guardrail` shows it); they are
  stored in °F to 2 decimals, so 35.1 °C comes back as 35.1 °C.

| Section | Field | Seeded | Guardrail |
|---|---|---|---|
| woman | `pulse` | 30–250 bpm | 30–250 |
| woman | `systolicBp` | 30–300 mmHg | 30–300 |
| woman | `diastolicBp` | 20–180 mmHg | 20–180 |
| woman | `temperature` | 89.6–109 °F, 1 decimal | 89.6–109, 1 decimal |
| woman | `respiratoryRate` | 10–80 /min | 10–98 (widest in the source; clinical to confirm) |
| woman | `bloodLoss` | 0–3000 mL | 0–3000 |
| newborn | `respiratoryRate` | 10–98 /min | 10–98 |
| newborn | `spo2` | 30–100 % | 30–100 |
| newborn | `temperature` | 89.6–109 °F, 1 decimal | 89.6–109, 1 decimal |

The `alert` thresholds are not configurable (PPH alert thresholds are Phase 2 in the matrix).

## Options

`updateOption` relabels one option; the `value` and `isAlert` never change.

- Yes / No answers (both sections' radios, and Suckling & feeding with its extra "Not yet
  breastfed"): relabel only (`400 OPTION_HIDE_NOT_ALLOWED`).
- `complicationSignsType` (both sections): relabel and show / hide; at least one option
  stays shown (`400 LAST_OPTION`). The matrix sets this for the woman's list only; the
  newborn's works the same way.
- Fields without options: `400 OPTIONS_NOT_CONFIGURABLE`.

Change `OPTION_RULES` in `stage4.dto.ts` to allow more.

## Labels

`updateLabel` (and an option's `label`) needs English; every other code must be an active
language in master data, otherwise `400 LABEL_LANGUAGE_NOT_SUPPORTED`.

## Audit

`STAGE 4 FIELD STATUS UPDATED`, `… MANDATORY STATUS UPDATED`, `… VALIDATION UPDATED`,
`… LABEL UPDATED`, `STAGE 4 OPTION UPDATED`. Validation, label and option changes record old
and new values.

## Not in this module (from the matrix, not in the config)

- Stage 1 & 2 temperature: not in the config; the apps read `locale.temperatureUnit` for it.
- Matrix section 6, "End stage 3 & 4" (mother status, newborn status): not in the config;
  planned for later.
- Core (protected) options: clinical has not marked them yet.
- Structured assessment picklist: Phase 2.

## Files

- `stage4.dto.ts`: guardrails, range schema, option rules, request schemas, types
- `stage4.service.ts`: locks, ranges, temperature unit, options, bundle rebuild, audit
- `stage4.repository.ts`: DB access
- `stage4.controller.ts` / `stage4.routes.ts`: HTTP layer
- `stage4.model.ts`: `mst_stage4_section`, `mst_stage4`
- `src/db/migrations/20261214000002-create-mst-stage4.cjs`
- `src/db/seed-data/stage4.cjs` and its two seeders (sections and fields, bundle entry)
- `src/utils/field-options.ts` (shared with `visit-details`, `stage3`): option change
