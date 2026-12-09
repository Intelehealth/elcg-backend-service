'use strict';

/**
 * Default branding: the eZazi `default` client
 * (`apps/{mobile,web}/src/.../config/clients/default.ts` in ezazi-fhw-mobileapp).
 * The first six keys are IH's, unchanged; the rest are what eZazi brands that IH has no
 * key for. Both theme seeders read this list, so `theme_config` and the bundle's
 * `theme_config` entry start out identical.
 *
 * Image values point at files in `src/public/assets/images` (copied to dist by the
 * build). Their names contain "default", so uploads never delete them.
 */
const THEME_CONFIG_DEFAULTS = [
  { key: 'logo', value: 'assets/images/default-logo.png', platform: 'Both' },
  { key: 'thumbnail_logo', value: 'assets/images/default-thumbnail.png', platform: 'Webapp' },
  { key: 'primary_color', value: '#2E1E91', platform: 'Both' },
  { key: 'secondary_color', value: '#FD8C3E', platform: 'Both' },
  { key: 'images_with_text', value: [], platform: 'Both' },
  { key: 'help_tour_config', value: [], platform: 'Webapp' },
  { key: 'app_name', value: 'Ezazi', platform: 'Both' },
  { key: 'primary_dark_color', value: '#241871', platform: 'Both' },
  { key: 'splash_logo', value: 'assets/images/default-splash-logo.png', platform: 'Mobile' },
  { key: 'show_powered_by_logo', value: 'false', platform: 'Both' },
  { key: 'print_header', value: '', platform: 'Both' },
  { key: 'print_footer', value: '', platform: 'Both' },
];

/** How a default is stored in `theme_config.value`: JSON keys as a JSON string. */
function toStoredValue(value) {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/**
 * The bundle's `theme_config` entry, built the way the service builds it: the slides
 * as an array, the help tour as a JSON string (as IH publishes it).
 */
function toBundleThemeConfig() {
  return THEME_CONFIG_DEFAULTS.map(({ key, value }) => ({
    key,
    value: key === 'images_with_text' ? value : toStoredValue(value),
    default_value: toStoredValue(value),
  }));
}

module.exports = { THEME_CONFIG_DEFAULTS, toStoredValue, toBundleThemeConfig };
