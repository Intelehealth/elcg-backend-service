# theme-config module (branding)

Logos, colours, app name, login slides and help tour, ported from the IH
configuration-microservice (`ThemeConfigRoutes` / `ThemeConfigService`). Paths, request
bodies and response bodies are unchanged, so clients built for IH only swap the base URL.

Every change also rewrites the `theme_config` entry of the config bundle and marks it
unpublished. Apps see it after `POST /api/config/publish`, in
`GET /api/config/getPublishedConfig` (see `../config/README.md`).

| Endpoint | Auth | Body | Returns |
|---|---|---|---|
| `GET /api/theme_config/all` | Bearer | | `{ theme_config: [{ key, value }] }` (slides parsed) |
| `PUT /api/theme_config/updateThemeConfig` | Admin | `{ key, value }`, or multipart `key` + `file` | `{ success, data: ThemeConfig }` |
| `PUT /api/theme_config/uploadImage` | Admin | multipart `file` | `{ success, data: { …, image_path } }` |
| `PUT /api/theme_config/updateImagesText` | Admin | `{ data: [{ text, image }] }` | `{ success }` |
| `PUT /api/theme_config/updateHelpTour` | Admin | `{ help_tour_config }` (any JSON) | `{ success }` |
| `DELETE /api/theme_config/deleteImage` | Admin | `{ filePath }` | `{ success }` |

Image values are paths relative to the service root (`assets/images/logo-1733….png`);
clients prefix them with the config service URL. Images are served without a token.

## Keys

| Key | Type | Seeded value | Read by |
|---|---|---|---|
| `logo` | image | `assets/images/default-logo.png` | both apps |
| `thumbnail_logo` | image | `assets/images/default-thumbnail.png` | web |
| `primary_color` | colour | `#2E1E91` | both |
| `secondary_color` | colour | `#FD8C3E` | both |
| `images_with_text` | JSON, via `updateImagesText` | `[]` | both |
| `help_tour_config` | JSON, via `updateHelpTour` | `[]` | web |
| `app_name` | text | `Ezazi` | both |
| `primary_dark_color` | colour | `#241871` | both |
| `splash_logo` | image | `assets/images/default-splash-logo.png` | mobile |
| `show_powered_by_logo` | `true` / `false` | `false` | both |
| `print_header`, `print_footer` | text | `''` | both (LCG print) |

The first six are IH's. The rest are what eZazi brands that IH has no key for: they
replace the build-time `clientConfig` values (`displayName`, `theme.primaryDark`,
`assets.splashLogo`, `branding.showPoweredByLogo`) and the print header and footer.
Seeded values are the eZazi `default` client; see `src/db/seed-data/theme-config.cjs`.

In the bundle, `theme_config` is an array of `{ key, value, default_value }`, as IH
publishes it: an empty value falls back to its default, the slides are an array, and
the help tour is a JSON **string**. The platform column only labels which app reads a
key; every key is published to every app, as in IH.

## Differences from IH

Requests and responses are the same apart from these:

- **Writes need an admin role** (`Admin` / `SystemAdministrator`). IH let any signed-in
  user change the branding.
- **`deleteImage` only deletes under `assets/images`**, and never a bundled default
  (`400 INVALID_FILE_PATH`, `400 DEFAULT_IMAGE_PROTECTED`). IH deleted any path it was sent.
- **Uploads**: PNG, JPEG, WebP or SVG only (`415`), at most `UPLOAD_MAX_BYTES` (`413`).
  The file name is `<key>-<ms>.<ext>` with the extension taken from the MIME type; an
  unsafe key becomes `image`. IH built the name from the key as sent.
- **A replaced upload is deleted, a default image never is.** IH deleted the file the
  key pointed to before, which removed `default-logo.png` on the first logo upload.
- **Values are checked**: colours must be `#RRGGBB`, `show_powered_by_logo` must be
  `true`/`false`, image keys take a file or a path under `assets/images`, and only
  image keys accept a file. `images_with_text` and `help_tour_config` change only
  through their own endpoints, so `updateThemeConfig` cannot store invalid JSON there.
- **`uploadImage`** returns the file's name, type, size and `image_path`, but not the
  server's absolute `path` / `destination`.
- **`updateThemeConfig`'s `data`** is the row in this service's camelCase
  (`defaultValue`, `createdAt`), not IH's `default_value`.
- **Errors** use the service-wide envelope `{ error: { code, message } }`. IH sent
  `{ error: message }`.
- **Each change commits atomically**: the key, the bundle entry and the audit row.

## Files

- `theme-config.routes.ts`: Express router
- `theme-config.controller.ts`: HTTP layer (Zod parsing, IH response shapes)
- `theme-config.service.ts`: rules, bundle rebuild, image clean-up
- `theme-config.repository.ts`: DB access
- `theme-config.upload.ts`: multer storage, type and size limits
- `theme-config.dto.ts`: keys, Zod schemas, types
- `theme-config.model.ts`: `theme_config` table
- `theme-config.test.ts`: Jest + Supertest
