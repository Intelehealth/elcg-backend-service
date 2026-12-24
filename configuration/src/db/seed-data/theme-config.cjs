'use strict';

/**
 * The doctor dashboard's help tour: the eZazi doctor portal's tour (intelehealth-doctor-webapp
 * `ezazi_dev_master`, `main-container.component.ts` `startTour()`), word for word, in the
 * step shape the IH admin's Help Tour JSON uses (`{ content, title?, target? }`; a step
 * without a target is shown in the middle of the screen). The targets are that portal's
 * selectors, which the eZazi web app's dashboard carries too.
 *
 * An exception to the Phase 1 contract JSON, whose `helpTourConfig` is `[]`.
 */
const HELP_TOUR = [
  {
    content:
      'Welcome to the Doctor portal. In less than 1 min, we will show you how to check labour status and give consultation to a patient.',
  },
  {
    target: '#priority-cases',
    content:
      'These are visits that are marked as priority by health worker. Tip - Always provide consultation for priority visit table first.',
  },
  { target: '#normal-cases', content: 'These are visits that are in-progress.' },
  { target: '#completed-cases', content: 'All visits that are completed by the doctor.' },
  { target: '.search-bar', content: 'Type patients name, id to search a patient.' },
  { target: '.header-row', content: 'Click on the headings of the table to sort.' },
  {
    target: '.table-record',
    content: "Click on anywhere on row to add doctor's consultation for the patient.",
  },
  { target: '.user-info-wrap', content: 'Click here to view and edit your profile.' },
  { content: 'Great job, you have completed the tour' },
];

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
  { key: 'helpTourConfig', value: HELP_TOUR, platform: 'Webapp' },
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

module.exports = { HELP_TOUR, THEME_CONFIG_DEFAULTS, toStoredValue, toBundleThemeConfig };
