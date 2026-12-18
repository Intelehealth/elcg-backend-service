# config module (config bundle)

The published configuration bundle, ported from the IH configuration-microservice
(`ConfigRoutes` / `ConfigService`). Paths and response bodies are unchanged. This is
the endpoint the mobile app already calls (`/api/config/getPublishedConfig`).

| Endpoint | Auth | Returns |
|---|---|---|
| `GET /api/config/getApplicationConfig` | public | `schemaVersion`, `profile`, then every `dic_config` key with its current value, published or not |
| `GET /api/config/getPublishedConfig` | public | The last published bundle: `schemaVersion`, `version`, `profile`, every key, `publishedAt`, `publishedBy` |
| `GET /api/config/status` | Bearer | `latest` publish, then per key: `published` (no pending change) and `lastPublish` (`version`, `publishedAt`, `publishedBy`) |
| `POST /api/config/publish` | Admin | Body `{ keys? }`. `{ success: true, version, keys }`; publishes pending changes, all of them or only `keys`, as the next version |

Both reads are public, as in IH: the apps need the bundle (branding included) on splash
and login, before anyone signs in.

## How it works

- `dic_config` holds one row per bundle key (`themeConfig`, `features`, `screens.registration`, `screens.visitDetails`, `screens.stage3`, `screens.stage4`, `locale`, …). The module that owns a
  key rewrites it on every change and sets `published = false`.
- `publish` refuses with `400 NOTHING_TO_PUBLISH` when none of the keys it publishes has
  a change. Otherwise it writes `PUBLIC_DIR/configs/config-<ms>.json`, adds a `dic_publish`
  row (its `id` is the version: the highest so far plus one, with the publisher's name),
  marks the keys it shipped published by that version and writes a `CONFIG PUBLISHED`
  audit entry ("Config version 4 published." or "Config version 4 published:
  screens.registration.").
- `getPublishedConfig` reads the file of the latest `dic_publish` row.

## Publishing one section

The admin screens publish one section at a time: `POST /api/config/publish` with
`{ "keys": ["screens.registration"] }`. Only those keys go out at their current value;
every other key goes out as the last bundle had it (read back from its file), and is left
out if it was never published. Another section's pending changes stay pending. The
version is still one counter for the whole bundle, which is what the apps download.
Without `keys` everything is published, as in IH. An unknown key is
`400 UNKNOWN_CONFIG_KEY`.

The admin cards and their keys:

| Card | Key |
|---|---|
| Patient Registration | `screens.registration` |
| White Labelling | `themeConfig` |
| Pregnancy Details | `screens.visitDetails` |
| Stage 3 | `screens.stage3` |
| Stage 4 | `screens.stage4` |

`features` and `locale` have no card yet; a publish without `keys` ships them.

## Publish status

`GET /api/config/status` gives each card its line ("Published · Version 3 on 28 Oct 2026
by Sakshi Patil"): per key, `published` is false while it has changes not yet published,
and `lastPublish` is the publish that shipped its current published value, i.e. the
version its last change went out in. Publishing everything moves only the keys that had
changes (or were never published) to the new version.

`dic_config.publish_id` and `dic_publish.published_by` hold this (created with their
tables).

A dotted key nests: `screens.registration` is published as `screens: { registration }`, so
several modules can each own one part of `screens`.

Values are parsed by `dic_config.type`: `array` / `json` as JSON, `number`, `boolean`
(`1`/`0` or `true`/`false`), `string`.

`PUBLIC_DIR` must be on a persistent volume (`docker-compose.yml` mounts one). Without
it a recreated container loses the bundle files while `dic_publish` still points at
them, and `getPublishedConfig` answers `500 PUBLISHED_CONFIG_MISSING`.

## Hardcoded for now

`schemaVersion` (1) and `profile` (`{ id: "default", clientName: "India", countryCode: "IN",
updatedAt: "2026-11-26T00:00:00Z" }`) are constants in `config.dto.ts`, as the Phase 1
config has them, and lead every bundle. They have no table or endpoint yet: raise
`CONFIG_SCHEMA_VERSION` when the bundle's shape changes in a way old apps cannot read, and
make the profile configurable with country / facility levels (Phase 2). Bundles published
before this change do not have them.

## Differences from IH

- **`publish` needs an admin role**. IH needed only a token.
- **The bundle says when and by whom it was published**: `publishedAt` (ISO 8601) and
  `publishedBy` (the admin's display name from the token). IH's bundle has only
  `version`. The bundle is public, so the publisher's user id is not in it; it stays in
  the `CONFIG PUBLISHED` audit entry.
- **`dic_publish.path` is relative** to `PUBLIC_DIR` (`configs/config-….json`), so the
  bundle survives a move of the directory. It is only ever read from inside `configs/`.
- **A missing bundle file is `500 PUBLISHED_CONFIG_MISSING`**. IH crashed reading it.
- **A null value stays null** in the bundle. IH parsed it to `0` or `false`.
- **Publishing per key**, and **`GET /api/config/status`**: IH publishes every key at once
  and keeps no publisher or per-key version.
- **The publish rows, the published flags and the audit entry commit in one transaction.**
- **Errors** use the service-wide envelope `{ error: { code, message } }`; the messages
  are IH's.
- **`audit_trail.activity_type` is a string**, not IH's ENUM, so new modules need no
  ALTER TABLE. The values are IH's (`CONFIG PUBLISHED`, `THEME CONFIG UPDATED`).

## Files

- `config.routes.ts`: Express router
- `config.controller.ts`: HTTP layer
- `config.service.ts`: value parsing, publish, reading the bundle
- `config.repository.ts`: DB access, publish transaction
- `config.dto.ts`: value types, bundle types, IH messages
- `config.model.ts` / `publish.model.ts`: `dic_config` / `dic_publish` tables
- `config.test.ts`: Jest + Supertest
- Audit entries: `../audit-trail/`
