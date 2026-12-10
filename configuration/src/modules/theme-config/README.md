# theme-config module (branding)

Logos, colours, app name, login slides and help tour, ported from the IH
configuration-microservice (`ThemeConfigRoutes` / `ThemeConfigService`), with IH's
endpoints and behaviour. Every path, key and property name is camelCase (see
"Differences from IH").

Every change also rewrites the `themeConfig` entry of the config bundle and marks it
unpublished. Apps see it after `POST /api/config/publish`, in
`GET /api/config/getPublishedConfig` (see `../config/README.md`).

| Endpoint | Auth | Body | Returns |
|---|---|---|---|
| `GET /api/themeConfig/all` | Bearer | | `{ themeConfig: [{ key, value }] }` (slides parsed) |
| `PUT /api/themeConfig/updateThemeConfig` | Admin | `{ key, value }`, or multipart `key` + `file` | `{ success, data: ThemeConfig }` |
| `PUT /api/themeConfig/uploadImage` | Admin | multipart `file` | `{ success, data: { …, imagePath } }` |
| `PUT /api/themeConfig/updateImagesText` | Admin | `{ data: [{ text, image }] }` | `{ success }` |
| `PUT /api/themeConfig/updateHelpTour` | Admin | `{ helpTourConfig }` (any JSON) | `{ success }` |
| `DELETE /api/themeConfig/deleteImage` | Admin | `{ filePath }` | `{ success }` |

Image values are paths relative to the service root (`assets/images/logo-1733….png`);
clients prefix them with the config service URL. Images are served without a token.

## Keys

| Key | Type | Seeded value | Read by |
|---|---|---|---|
| `logo` | image | `assets/images/default-logo.png` | both apps |
| `thumbnailLogo` | image | `assets/images/default-thumbnail.png` | web |
| `primaryColor` | colour | `#2E1E91` | both |
| `secondaryColor` | colour | `#FD8C3E` | both |
| `imagesWithText` | JSON, via `updateImagesText` | `[]` | both |
| `helpTourConfig` | JSON, via `updateHelpTour` | `[]` | web |
| `appName` | text | `Ezazi` | both |
| `primaryDarkColor` | colour | `#241871` | both |
| `splashLogo` | image | `assets/images/default-splash-logo.png` | mobile |
| `showPoweredByLogo` | `true` / `false` | `false` | both |
| `printHeader`, `printFooter` | text | `''` | both (LCG print) |

The first six are IH's keys in camelCase (`thumbnail_logo` → `thumbnailLogo`, …). The rest
are what eZazi brands that IH has no key for: they
replace the build-time `clientConfig` values (`displayName`, `theme.primaryDark`,
`assets.splashLogo`, `branding.showPoweredByLogo`) and the print header and footer.
Seeded values are the eZazi `default` client; see `src/db/seed-data/theme-config.cjs`.

In the bundle, `themeConfig` is an array of `{ key, value, defaultValue }`, as IH
publishes it: an empty value falls back to its default, the slides are an array, and
the help tour is a JSON **string**. The platform column only labels which app reads a
key; every key is published to every app, as in IH.

## Differences from IH

Requests and responses have IH's shape apart from these:

- **camelCase everywhere**: the path (`/api/themeConfig`, IH `/api/theme_config`), the
  bundle key (`themeConfig`), the theme keys (`primaryColor`, IH `primary_color`), and
  properties (`defaultValue`, `helpTourConfig`, `imagePath`; IH `default_value`,
  `help_tour_config`, `image_path`). The database keeps snake_case columns.
- **Writes need an admin role** (`Admin` / `SystemAdministrator`). IH let any signed-in
  user change the branding.
- **`deleteImage` only deletes under `assets/images`**, and never a bundled default
  (`400 INVALID_FILE_PATH`, `400 DEFAULT_IMAGE_PROTECTED`). IH deleted any path it was sent.
- **Uploads**: PNG, JPEG, WebP or SVG only (`415`), at most `UPLOAD_MAX_BYTES` (`413`).
  The file name is `<key>-<ms>.<ext>` with the extension taken from the MIME type; an
  unsafe key becomes `image`. IH built the name from the key as sent.
- **A replaced upload is deleted, a default image never is.** IH deleted the file the
  key pointed to before, which removed `default-logo.png` on the first logo upload.
- **Values are checked**: colours must be `#RRGGBB`, `showPoweredByLogo` must be
  `true`/`false`, image keys take a file or a path under `assets/images`, and only
  image keys accept a file. `imagesWithText` and `helpTourConfig` change only
  through their own endpoints, so `updateThemeConfig` cannot store invalid JSON there.
- **`uploadImage`** returns the file's name, type, size and `imagePath`, but not the
  server's absolute `path` / `destination`.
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
