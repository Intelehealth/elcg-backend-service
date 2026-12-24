import { z } from 'zod';

/**
 * Theme keys. The first six are IH's, unchanged; the rest are what eZazi brands that
 * IH has no key for.
 */
export const THEME_KEY = {
  LOGO: 'logo',
  THUMBNAIL_LOGO: 'thumbnailLogo',
  PRIMARY_COLOR: 'primaryColor',
  SECONDARY_COLOR: 'secondaryColor',
  IMAGES_WITH_TEXT: 'imagesWithText',
  HELP_TOUR_CONFIG: 'helpTourConfig',
  APP_NAME: 'appName',
  PRIMARY_DARK_COLOR: 'primaryDarkColor',
  SPLASH_LOGO: 'splashLogo',
  SHOW_POWERED_BY_LOGO: 'showPoweredByLogo',
  PRINT_HEADER: 'printHeader',
  PRINT_FOOTER: 'printFooter',
} as const;

/** `dic_config` key the theme is published under. */
export const THEME_CONFIG_BUNDLE_KEY = 'themeConfig';

/** Keys whose value is an uploaded image path. Only these accept a file. */
export const IMAGE_KEYS: ReadonlySet<string> = new Set([
  THEME_KEY.LOGO,
  THEME_KEY.THUMBNAIL_LOGO,
  THEME_KEY.SPLASH_LOGO,
]);

export const COLOR_KEYS: ReadonlySet<string> = new Set([
  THEME_KEY.PRIMARY_COLOR,
  THEME_KEY.SECONDARY_COLOR,
  THEME_KEY.PRIMARY_DARK_COLOR,
]);

export const BOOLEAN_KEYS: ReadonlySet<string> = new Set([THEME_KEY.SHOW_POWERED_BY_LOGO]);

/** Stored as JSON. Each has its own endpoint, so it is not set through `updateThemeConfig`. */
export const JSON_KEYS: ReadonlySet<string> = new Set([
  THEME_KEY.IMAGES_WITH_TEXT,
  THEME_KEY.HELP_TOUR_CONFIG,
]);

export const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

/**
 * `PUT /api/themeConfig/updateThemeConfig`, sent as JSON or as multipart with a `file`
 * part. `value` is optional because an uploaded file replaces it.
 */
export const UpdateThemeConfigSchema = z.object({
  key: z.string().trim().min(1, 'key is required').max(100),
  value: z.string().max(10_000).optional(),
});
export type UpdateThemeConfig = z.infer<typeof UpdateThemeConfigSchema>;

const themeText = z.string().max(10_000).optional();

/**
 * `PUT /api/themeConfig/save`, sent as JSON or as multipart: the text keys being changed,
 * the help tour as JSON text, and image keys as files (`logo`, `thumbnailLogo`,
 * `splashLogo`). Every key is optional; at least one value or file is required.
 */
export const SaveThemeSchema = z
  .object({
    appName: themeText,
    primaryColor: themeText,
    secondaryColor: themeText,
    primaryDarkColor: themeText,
    showPoweredByLogo: themeText,
    printHeader: themeText,
    printFooter: themeText,
    helpTourConfig: z.string().max(1_000_000).optional(),
  })
  .strict();
export type SaveTheme = z.infer<typeof SaveThemeSchema>;

/** One login-carousel slide, as IH stores it. */
export const SlideSchema = z.object({
  text: z.string().max(500),
  image: z.string().trim().min(1, 'image is required').max(500),
});
export type Slide = z.infer<typeof SlideSchema>;

/** `PUT /api/themeConfig/updateImagesText` */
export const UpdateImagesTextSchema = z.object({
  data: z.array(SlideSchema).max(20),
});

/** `PUT /api/themeConfig/updateHelpTour`: any JSON, stored as IH stores it. */
export const UpdateHelpTourSchema = z.object({
  helpTourConfig: z.unknown().refine((v) => v !== undefined, 'helpTourConfig is required'),
});

/** `DELETE /api/themeConfig/deleteImage` */
export const DeleteImageSchema = z.object({
  filePath: z.string().trim().min(1, 'filePath is required').max(500),
});

/** One entry of `GET /all`. */
export interface ThemeConfigItem {
  key: string;
  value: unknown;
}

/** One entry of the published `themeConfig` array, which also carries the key's default. */
export interface ThemeConfigBundleItem extends ThemeConfigItem {
  defaultValue: string;
}
