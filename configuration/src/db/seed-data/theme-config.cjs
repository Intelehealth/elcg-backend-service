'use strict';

/**
 * Default branding: the eZazi `default` client
 * (`apps/{mobile,web}/src/.../config/clients/default.ts` in ezazi-fhw-mobileapp).
 * The first six keys are IH's, unchanged; the rest are what eZazi brands that IH has no
 * key for. Both theme seeders read this list, so the `theme_config` table and the
 * bundle's `themeConfig` entry start out identical.
 *
 * Image values point at files in `src/public/assets/images` (copied to dist by the
 * build). Their names contain "default", so uploads never delete them.
 */
const THEME_CONFIG_DEFAULTS = [
  { key: 'logo', value: 'assets/images/default-logo.png', platform: 'Both' },
  { key: 'thumbnailLogo', value: 'assets/images/default-thumbnail.png', platform: 'Webapp' },
  { key: 'primaryColor', value: '#2E1E91', platform: 'Both' },
  { key: 'secondaryColor', value: '#FD8C3E', platform: 'Both' },
  { key: 'imagesWithText', value: [], platform: 'Both' },
  { key: 'helpTourConfig', value: [], platform: 'Webapp' },
  { key: 'appName', value: 'Ezazi', platform: 'Both' },
  { key: 'primaryDarkColor', value: '#241871', platform: 'Both' },
  { key: 'splashLogo', value: 'assets/images/default-splash-logo.png', platform: 'Mobile' },
  { key: 'showPoweredByLogo', value: 'false', platform: 'Both' },
  { key: 'printHeader', value: '', platform: 'Both' },
  { key: 'printFooter', value: '', platform: 'Both' },
];

/** How a default is stored in `theme_config.value`: JSON keys as a JSON string. */
function toStoredValue(value) {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/**
 * The bundle's `themeConfig` entry, built the way the service builds it: the slides
 * as an array, the help tour as a JSON string (as IH publishes it).
 */
function toBundleThemeConfig() {
  return THEME_CONFIG_DEFAULTS.map(({ key, value }) => ({
    key,
    value: key === 'imagesWithText' ? value : toStoredValue(value),
    defaultValue: toStoredValue(value),
  }));
}

module.exports = { THEME_CONFIG_DEFAULTS, toStoredValue, toBundleThemeConfig };
