# configuration

Master data + feature flags + theme + dynamic form schemas.

**Modules:**

- `master-data`: specializations, languages, dropdown values (`/config/*`)
- `config`: the published config bundle, public (`/api/config/*`)
- `theme-config`: branding (logos, colours, slides, help tour) (`/api/theme_config/*`)

API docs at `/docs`. Uploaded images and published bundles live in `PUBLIC_DIR`
(default `dist/public`; run `npm run copy:assets` once in dev for the default images).

```bash
npm run migrate   # all tables
npm run seed      # default branding (theme_config + its bundle entry); safe to repeat
```

Port: `3004`. Modules planned: master data CRUD, feature flags engine (Nepal gating for IHRDMP-627 Stage-3), theme, patient-registration schema, visit-section schema, vitals, LCG/partograph config, WebRTC settings.
