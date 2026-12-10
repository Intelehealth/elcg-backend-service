# configuration

Master data + feature flags + theme + dynamic form schemas.

**Modules:**

- `master-data`: specializations, languages, dropdown values (`/config/*`)
- `config`: the published config bundle, public (`/api/config/*`)
- `theme-config`: branding (logos, colours, slides, help tour) (`/api/theme_config/*`)
- `patient-registration`: registration fields: show / hide, mandatory, labels, validations (`/api/pr/*`)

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
npm run seed              # default branding and registration fields, with their bundle entries; safe to repeat
npm run seed:undo         # undo the last seeder
npm run seed:undo:all     # remove all seeded data
```

Run seeders after their migrations. Each seeder runs once (tracked in `SequelizeData`).

## Naming

JSON is **camelCase everywhere**: request bodies, responses and each module's entry in
the published bundle (e.g. `isEnabled`, `isMandatory`). Database columns stay snake_case
through Sequelize's `underscored: true`. Modules ported from IH keep IH's structure,
endpoints and **data values** exactly as IH has them (field keys such as `p_first_name`,
enum values, audit activity strings); only property names become camelCase.

Exception, kept for now: the `theme-config` and `config` output still uses IH's names
(`theme_config`, `default_value`, `help_tour_config`, `version`, `published_at`,
`published_by`). Converting it changes what the apps read, so it is a separate change.

Port: `3004`. Modules planned: master data CRUD, feature flags engine (Nepal gating for IHRDMP-627 Stage-3), theme, patient-registration schema, visit-section schema, vitals, LCG/partograph config, WebRTC settings.
