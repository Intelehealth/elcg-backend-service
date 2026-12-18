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

**The Phase 1 config is the seed source.** `src/db/seed-data/phase1-config.json` is an
unchanged copy of 'Phase 1 Config Response- Final -17-12-2026 RN.json'; the seed data takes
every value the apps see from it (`phase1-config.cjs`) and adds only what admins see (names,
locks, grouping). Not taken from it: `version` stays `version`, the language list comes from
master data (Nepali included), `publishedAt` / `publishedBy` come from each publish.

**One migration per table.** Each table's create migration holds all its columns; columns
are not added by later migrations while the service is pre-release. A schema or seed change
is therefore applied by rebuilding the database: undo every seeder and migration (or drop
and recreate the database), then migrate and seed again, and publish once.

## Deploy

`.github/workflows/configuration.yml` deploys to the revamp host on every push to
`dev-master` that touches `configuration/**`, or when run by hand from the Actions tab. It
typechecks, lints and tests, builds the app image and the `migrator` image (Dockerfile
stage: `db:migrate` then `db:seed:all`), runs the migrator on the host, then replaces the
container and waits for `/health`. If the migrator fails, the running container is left as
it is. The migrator only runs migrations and seeders not yet recorded, so a deploy that
changes an existing migration or seeder needs the database rebuilt first (see above);
publish once afterwards.

One-time host setup in `/home/ubuntu/deploy/configuration`:

- `.env` from `.env.example`, with the production database settings and `CORS_ORIGIN`.
  `PORT` is forced to `4004` by the workflow.
- `keys/jwt-public.pem`: auth-gateway's JWT **public** key only.
- The database named in `DB_NAME` must exist; the migrator creates the tables.

Published bundles and uploaded logos live in the Docker volume `configuration-public`
(mounted at `/app/dist/public`). After the first deploy, an admin publishes once
(`POST /api/config/publish`); until then `getPublishedConfig` answers
`400 NOTHING_PUBLISHED`.

## Naming

**camelCase everywhere** the API or the apps see a name: paths (`/api/themeConfig`),
request bodies, responses, the published bundle (`themeConfig`, `screens.registration`,
`publishedAt`), and keys (`primaryColor`, `firstName`, `postalCode`). Modules ported from
IH keep IH's structure and behaviour, with IH's snake_case names converted. Only database
tables and columns stay snake_case, through Sequelize's `underscored: true`.

Port: `3004` by default locally; `4004` in Docker and on the server. Modules planned: master data CRUD, feature flags engine (Nepal gating for IHRDMP-627 Stage-3), theme, patient-registration schema, visit-section schema, vitals, LCG/partograph config, WebRTC settings.
