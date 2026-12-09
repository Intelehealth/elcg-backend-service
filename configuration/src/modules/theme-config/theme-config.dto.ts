import { z } from 'zod';

/**
 * Theme keys. The first six are IH's, unchanged; the rest are what eZazi brands that
 * IH has no key for.
 */
export const THEME_KEY = {
  LOGO: 'logo',
  THUMBNAIL_LOGO: 'thumbnail_logo',
  PRIMARY_COLOR: 'primary_color',
  SECONDARY_COLOR: 'secondary_color',
  IMAGES_WITH_TEXT: 'images_with_text',
  HELP_TOUR_CONFIG: 'help_tour_config',
  APP_NAME: 'app_name',
  PRIMARY_DARK_COLOR: 'primary_dark_color',
  SPLASH_LOGO: 'splash_logo',
  SHOW_POWERED_BY_LOGO: 'show_powered_by_logo',
  PRINT_HEADER: 'print_header',
  PRINT_FOOTER: 'print_footer',
} as const;

/** `dic_config` key the theme is published under. */
export const THEME_CONFIG_BUNDLE_KEY = 'theme_config';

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
 * `PUT /api/theme_config/updateThemeConfig`, sent as JSON or as multipart with a `file`
 * part. `value` is optional because an uploaded file replaces it.
 */
export const UpdateThemeConfigSchema = z.object({
  key: z.string().trim().min(1, 'key is required').max(100),
  value: z.string().max(10_000).optional(),
});
export type UpdateThemeConfig = z.infer<typeof UpdateThemeConfigSchema>;

/** One login-carousel slide, as IH stores it. */
export const SlideSchema = z.object({
  text: z.string().max(500),
  image: z.string().trim().min(1, 'image is required').max(500),
});
export type Slide = z.infer<typeof SlideSchema>;

/** `PUT /api/theme_config/updateImagesText` */
export const UpdateImagesTextSchema = z.object({
  data: z.array(SlideSchema).max(20),
});

/** `PUT /api/theme_config/updateHelpTour`: any JSON, stored as IH stores it. */
export const UpdateHelpTourSchema = z.object({
  help_tour_config: z.unknown().refine((v) => v !== undefined, 'help_tour_config is required'),
});

/** `DELETE /api/theme_config/deleteImage` */
export const DeleteImageSchema = z.object({
  filePath: z.string().trim().min(1, 'filePath is required').max(500),
});

/** One entry of `GET /all`. */
export interface ThemeConfigItem {
  key: string;
  value: unknown;
}

/** One entry of the published `theme_config` array, which also carries IH's `default_value`. */
export interface ThemeConfigBundleItem extends ThemeConfigItem {
  default_value: string;
}
