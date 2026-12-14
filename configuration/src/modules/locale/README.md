# locale module

The deployment's locale, published as the bundle's `locale` object, as the eZazi Phase 1
config has it (`Config response revamp - phase1 (latest).json`), plus the temperature unit
the configurability matrix asks for. IH has no equivalent.

```json
"locale": {
  "languages": [
    { "code": "en", "name": "English", "enName": "English", "isDefault": true },
    { "code": "hi", "name": "हिंदी", "enName": "Hindi", "isDefault": false },
    { "code": "ne", "name": "नेपाली", "enName": "Nepali", "isDefault": false }
  ],
  "calendar": null,
  "dateFormat": null,
  "timeFormat": "12h",
  "temperatureUnit": "degF"
}
```

| Endpoint | Auth | Body | Returns |
|---|---|---|---|
| `GET /api/locale/all` | Bearer | | `{ locale: { ... } }`, as published |
| `PUT /api/locale/updateDefaultLanguage` | Admin | `{ code }` | `{ success: true }` |
| `PUT /api/locale/updateTemperatureUnit` | Admin | `{ temperatureUnit: "degF" \| "degC" }` | `{ success: true }` |

Every change rewrites the bundle's `locale` entry, marks it unpublished and writes an audit
entry (`LOCALE DEFAULT LANGUAGE UPDATED`, `LOCALE TEMPERATURE UNIT UPDATED`). An unchanged
value is a no-op.

## Languages

`languages` is built from the active master-data languages (`/config/languages`,
`mst_language`), in master data's order (display order, then name): `name` is the
language's own name (`nativeName`, else `name`), `enName` its English name. The same list
decides which languages labels can be written in.

- Master-data language create / update / delete rebuild the `locale` entry in the same
  transaction.
- The default language (`isDefault`) is the `defaultLanguage` setting, `en` by default.
  `updateDefaultLanguage` accepts an active language only (`400 LANGUAGE_NOT_ACTIVE`).
  Master data refuses to deactivate, delete or recode the default language
  (`400 DEFAULT_LANGUAGE`).
- The seeders add English, Hindi and Nepali to master data; a code that already exists is
  left as it is, and undoing the seeder leaves them in place.

## Calendar, date and time format

Published as seeded (`calendar` null, `dateFormat` null, `timeFormat` "12h"). They are not
configuration types in the matrix (the calendar system is Phase 2), so there is no endpoint
to change them yet.

## Temperature unit

`temperatureUnit` is `"degF"` (default, today's behaviour) or `"degC"`: one deployment-level
unit for every temperature, Stage 1 & 2 included.

- Configuration stores every temperature in °F, the unit existing records use. Switching the
  unit never changes a stored value.
- A switch also rebuilds every entry that publishes temperatures (`screens.stage4`) in the
  new unit, in the same transaction. Published temperatures are already in the deployment's
  unit, so the apps only render them. See the stage4 README for what is converted.
- Patient readings stay stored in °F in OpenMRS: the apps convert a reading entered in °C
  before saving it, and stored readings when showing them. Stage 1 & 2 (not in the config)
  follow `locale.temperatureUnit` the same way.

## Files

- `locale.dto.ts`, `locale.service.ts`, `locale.repository.ts`, `locale.controller.ts`,
  `locale.routes.ts`, `locale.model.ts` (`mst_locale_setting`)
- `src/db/migrations/20261214000003-create-mst-locale-setting.cjs`
- `src/db/seed-data/locale.cjs` and its three seeders (master-data languages, settings,
  bundle entry)
- `src/utils/temperature.ts`: units, °F / °C conversion, text rewriting
