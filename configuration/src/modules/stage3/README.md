# stage3 module

The Stage 3 (delivery) form: which fields the mobile app shows, which are mandatory, their
labels per language and their option lists. Published exactly as the eZazi Phase 1 config has
it (`Config response revamp - phase1 (latest).json`, `screens.stage3`). Which settings an admin
may change follows the configurability matrix ("3 Stage 3 & 4"). IH has no equivalent; the
module follows `visit-details`, with sections as in `patient-registration`.

Every change also rewrites the `screens.stage3` entry of the config bundle and marks it
unpublished. Apps see it after `POST /api/config/publish`, in
`GET /api/config/getPublishedConfig` under `screens.stage3`.

| Endpoint | Auth | Body | Returns |
|---|---|---|---|
| `GET /api/stage3/all` | Bearer | | `{ stage3: { sections: [...] } }`, each field with `id`, `name`, `isLocked`, `isMandatoryLocked`, `followsParent`, `parentKey`, `parentValue`, `optionRule`, `platform`, timestamps; dependent fields nested |
| `POST /api/stage3/discardChanges` | Admin | | `{ success: true }`; the fields back to the last published version, or the seeded ones before a publish (see the config README's Discard Changes). `400 NOTHING_TO_DISCARD`, `400 NO_BASELINE` |
| `PUT /api/stage3/updateIsEnabled/:id` | Admin | `{ isEnabled }` | `{ success: true }` |
| `PUT /api/stage3/updateIsMandatory/:id` | Admin | `{ isMandatory }` | `{ success: true }` |
| `PUT /api/stage3/updateIsEditable/:id` | Admin | `{ isEditable }` | `{ success: true }` |
| `PUT /api/stage3/updateLabel/:id` | Admin | `{ label: { en, hi, … } }` | `{ success: true }` |
| `PUT /api/stage3/updateOption/:id` | Admin | `{ value, isEnabled?, label? }` | `{ success: true }` |
| `PUT /api/stage3/updateOptionOrder/:id` | Admin | `{ values: [...] }` | `{ success: true }` |

A write that changes nothing succeeds without a bundle change or audit entry. There is no
`updateValidation` or `updateSettings`: nothing in the config's Stage 3 validation or settings
is configurable in Phase 1 (see below).

## Published shape

`{ "sections": [ { key, label, isEnabled, [repeat], fields: [...] } ] }`. A field has `key`,
`label`, `inputType`, `isEnabled`, `isMandatory`, `isEditable`, then where they apply `validation`, its
settings (`multiSelect`, `appliesTo`, `defaultValue`, `viabilityThresholdWeeks`,
`codingStandard`, `classificationStandard`) and `options`. Every value is the Phase 1
config's ('Phase 1 Config Response- Final -17-12-2026 RN.json', kept as
`src/db/seed-data/phase1-config.json`); `placentaDeliveryTime` is mandatory, as the config
has it. `typeOfStillbirth` is optional, as in the config, and locked so it stays that way.
Some fields list `options` before some of their settings in the config, and are published
with `options` last.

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
| `modeOfDelivery` = Other | `modeOfDeliveryOther` |
| `perinealTear` = Yes | `perinealTearDegree` |
| `placentaCordAbnormality` = Yes | `placentaCordAbnormalityDetails` |
| `amtslMedications` = Other | `amtslMedicationsOther` |
| `typeOfBirth` = Stillbirth | `typeOfStillbirth` |
| `congenitalAnomalies` = Yes | `congenitalAnomalyType`, and under its Other: `congenitalAnomalyOther` |

The live-birth fields (`apgar1`, `apgar5`, `resuscitation`, `skinToSkinContact`,
`breastfedWithin1Hour`) stay in the list with `appliesTo: ["Live Birth"]`, as in the config.

## Locks

From the matrix: "Locked ON" is `isLocked` (cannot be hidden, `400 FIELD_LOCKED`), "Locked
mandatory" is `isMandatoryLocked` (`400 FIELD_LOCKED`), "Follows parent" is `followsParent`:
the field is shown and required only when its parent answer asks for it, so neither can be set
on its own (`400 FIELD_FOLLOWS_PARENT`). Every field's label can change.

`isEditable` says whether a saved answer can be changed later. It is not in the Phase 1 JSON;
it is published after `isMandatory`, as patient registration publishes it (the apps read a
missing `isEditable` as editable). Every field starts editable. `updateIsEditable` is not
limited by `isLocked` or `isMandatoryLocked`; follows-parent fields refuse it
(`400 FIELD_FOLLOWS_PARENT`), as they go with their parent answer.

## Fields

Seeded from `src/db/seed-data/stage3.cjs`, in this order, with the config's values.

| Section | Key | Mandatory | Locks | Options: besides relabel |
|---|---|---|---|---|
| deliveryDetails | `deliveryDate` | yes | locked, mandatory locked | |
| | `deliveryTime` | yes | locked, mandatory locked | |
| | `modeOfDelivery` | yes | locked, mandatory locked | hide, reorder |
| | `modeOfDeliveryOther` | yes | follows parent | |
| | `perinealTear` | yes | | relabel only (Yes / No) |
| | `perinealTearDegree` | yes | | hide |
| placentaAndMembranes | `placentaStatus` | yes | | hide, reorder |
| | `placentaDeliveryDate` | yes | | |
| | `placentaDeliveryTime` | yes | | |
| | `placentaCordAbnormality` | no | | relabel only (Yes / No) |
| | `placentaCordAbnormalityDetails` | yes | follows parent | |
| | `amtslMedications` | yes | | hide, reorder |
| | `amtslMedicationsOther` | yes | follows parent | |
| newbornDetails | `typeOfBirth` | yes | locked, mandatory locked | relabel only (drives the live / still-birth branch) |
| | `sex` | yes | locked, mandatory locked | relabel only |
| | `apgar1`, `apgar5` | yes | locked, mandatory locked | fixed 0–10 scale |
| | `resuscitation` | yes | | relabel only (Yes / No) |
| | `birthWeight` | yes | locked, mandatory locked | |
| | `skinToSkinContact` | yes | | relabel only (Yes / No) |
| | `breastfedWithin1Hour` | yes | | relabel only (Yes / No) |
| | `gestation` | yes | locked (mandatory can change) | fixed |
| | `congenitalAnomalies` | yes | | fixed |
| | `congenitalAnomalyType` | yes | follows parent | hide, reorder |
| | `congenitalAnomalyOther` | yes | follows parent | |
| | `typeOfStillbirth` | no | locked, mandatory locked | hide, reorder |

## Options

`updateOption` relabels one option, or shows / hides it where the field's `optionRule.hide`
is true (`400 OPTION_HIDE_NOT_ALLOWED` otherwise); at least one option stays shown
(`400 LAST_OPTION`). `updateOptionOrder` needs `optionRule.reorder` (`400
OPTION_REORDER_NOT_ALLOWED`) and every option value exactly once (`400 OPTION_ORDER_INVALID`).
`404 OPTION_NOT_FOUND` for an unknown value. The stored `value` never changes; adding and
deleting options are Phase 2. Fields with fixed options: `400 OPTIONS_NOT_CONFIGURABLE`.

The matrix allows hide / reorder on Resuscitation, Skin-to-skin contact and Breastfed within
1 hour, but these are Yes / No lists, and the matrix's own radio rule allows hiding only when
a list has more than Yes and No; they are relabel only. Change `OPTION_RULES` in
`stage3.dto.ts` to allow more.

## Labels

`updateLabel` (and an option's `label`) needs English; every other code must be an active
language in master data, otherwise `400 LABEL_LANGUAGE_NOT_SUPPORTED`.

## Audit

`STAGE 3 FIELD STATUS UPDATED`, `… MANDATORY STATUS UPDATED`, `… EDITABLE STATUS UPDATED`, `… LABEL UPDATED`,
`STAGE 3 OPTION UPDATED`, `STAGE 3 OPTION ORDER UPDATED`. Label and option changes record old
and new values.

## Not in this module (from the matrix, not in the config)

- Birth weight entry range: the matrix makes min / max configurable inside a guardrail and
  flags today's 90,000 g maximum as a defect, but the config's `birthWeight` has no
  `validation`.
- Core (protected) options: clinical has not marked them yet.
- Viability threshold, coding / classification standards, calendar system: Phase 2 (the
  config carries `viabilityThresholdWeeks`, `codingStandard`, `classificationStandard` as
  null).
- Section show / hide and labels: the matrix has no section rows.
- Matrix sections 4 and 5 (early postpartum woman and newborn) are the `stage4` module;
  section 6 (end of stage 3 & 4) is not in the config and is planned for later.

## Files

- `stage3.dto.ts`: field keys, option rules, request schemas, types
- `stage3.service.ts`: locks, options, bundle rebuild, audit
- `stage3.repository.ts`: DB access
- `stage3.controller.ts` / `stage3.routes.ts`: HTTP layer
- `stage3.model.ts`: `mst_stage3_section`, `mst_stage3`
- `src/db/migrations/20261214000001-create-mst-stage3.cjs`
- `src/db/seed-data/stage3.cjs` and its two seeders (sections and fields, bundle entry)
- `src/utils/field-options.ts` (shared with `visit-details`): option change and reorder
