# features module

App features an admin switches on or off, ported from the IH configuration-microservice
(`FeaturesRoutes` / `FeaturesService`).

Every change also rewrites the `features` entry of the config bundle and marks it
unpublished. Apps see it after `POST /api/config/publish`, in
`GET /api/config/getPublishedConfig` (see `../config/README.md`).

| Endpoint | Auth | Body | Returns |
|---|---|---|---|
| `GET /api/feature/all` | Bearer | | `{ features: [{ id, key, name, isEnabled, settings, platform, createdAt, updatedAt }] }` |
| `GET /api/feature/getByKey/:key` | Bearer | | `{ feature }`; `404 FEATURE_NOT_FOUND` when unknown |
| `PUT /api/feature/updateIsEnabled/:id` | Admin | `{ isEnabled }` | `{ success: true }` |

Switching a feature to the value it already has succeeds without a bundle change or
audit entry, as in IH. Each switch writes a `FEATURE CONFIG UPDATED` audit entry.

## Features

Seeded from `src/db/seed-data/features.cjs`.

| Key | Name | Seeded | Settings |
|---|---|---|---|
| `stage4` | Stage 4 | on | |
| `chat` | Chat | **off** | |
| `videoCall` | Video Call | **off** | |
| `viewLcg` | View LCG | on | `paperSize: "A4"` |
| `postpartumReport` | Postpartum Report | on | |

In the bundle, each feature is an object keyed by its key, with its settings next to
`isEnabled`:

```json
"features": {
  "stage4": { "isEnabled": true },
  "chat": { "isEnabled": false },
  "videoCall": { "isEnabled": false },
  "viewLcg": { "isEnabled": true, "paperSize": "A4" },
  "postpartumReport": { "isEnabled": true }
}
```

To add a feature, add it to `seed-data/features.cjs` and write a seeder that inserts its
`mst_feature` row and rewrites the bundle's `features` entry.

## Differences from IH

- **One grouped `features` entry** in the bundle. IH publishes each feature as its own
  top-level boolean (`"webrtc_section": true`) next to every other module's entries.
- **Each feature is an object** (`{ isEnabled }`), so it can carry settings
  (`viewLcg.paperSize`). IH features are on/off only. Settings are fixed for now: no
  endpoint changes them.
- **camelCase everywhere**: keys (`videoCall`), properties (`isEnabled`), and the
  `features` / `feature` response properties (IH `feature` for both).
- **Switching needs an admin role** (`Admin` / `SystemAdministrator`). IH needed only a token.
- **The feature, the bundle entry and the audit row commit in one transaction.**
- **Errors** use the service-wide envelope `{ error: { code, message } }`, with IH's message.

## Files

- `features.dto.ts`: keys, request schemas, types
- `features.service.ts`: bundle rebuild, audit
- `features.repository.ts`: DB access
- `features.controller.ts` / `features.routes.ts`: HTTP layer
- `features.model.ts`: `mst_feature`
- `src/db/migrations/20261211000001-create-mst-feature.cjs`
- `src/db/seed-data/features.cjs` and its two seeders (features, bundle entry)
