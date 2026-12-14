# configuration

Master data + feature flags + theme + dynamic form schemas.

**Modules:**

- `master-data`: specializations, languages, dropdown values (`/config/*`)
- `config`: the published config bundle, public (`/api/config/*`)
- `theme-config`: branding (logos, colours, slides, help tour) (`/api/themeConfig/*`)
- `patient-registration`: registration fields: show / hide, mandatory, labels, validations (`/api/pr/*`)
- `features`: app features switched on or off (`/api/feature/*`)
- `visit-details`: the visit (admission) form fields, options and limits (`/api/visitDetails/*`)
- `stage3`: the Stage 3 (delivery) form sections, fields and option lists (`/api/stage3/*`)
- `stage4`: the Stage 4 (early postpartum monitoring) fields, entry ranges and options (`/api/stage4/*`)
- `locale`: the deployment's languages (from master data), default language, calendar, date / time format and temperature unit (`/api/locale/*`)

API docs at `/docs`. Uploaded images and published bundles live in `PUBLIC_DIR`
(default `dist/public`; run `npm run copy:assets` once in dev for the default images).

Migrations (`src/db/migrations`) and seeders (`src/db/seeders`) run through sequelize-cli
against the `DB_*` settings in `.env` (see `config/sequelize.config.js`):

```bash
npm run db:setup          # migrate, then seed: a new database in one step
npm run migrate           # run pending migrations
npm run migrate:status    # which migrations have run
npm run migrate:undo      # undo the last migration
npm run migrate:undo:all  # undo every migration (drops all tables)
npm run seed              # default branding, registration, visit details, Stage 3, Stage 4, locale and features, with their bundle entries; safe to repeat
npm run seed:undo         # undo the last seeder
npm run seed:undo:all     # remove all seeded data
```

Run seeders after their migrations. Each seeder runs once (tracked in `SequelizeData`).

## Naming

**camelCase everywhere** the API or the apps see a name: paths (`/api/themeConfig`),
request bodies, responses, the published bundle (`themeConfig`, `screens.registration`,
`publishedAt`), and keys (`primaryColor`, `firstName`, `postalCode`). Modules ported from
IH keep IH's structure and behaviour, with IH's snake_case names converted. Only database
tables and columns stay snake_case, through Sequelize's `underscored: true`.

Port: `3004`. Modules planned: master data CRUD, feature flags engine (Nepal gating for IHRDMP-627 Stage-3), theme, patient-registration schema, visit-section schema, vitals, LCG/partograph config, WebRTC settings.
