'use strict';

/**
 * Default locale, as 'Config response revamp - phase1 (latest).json' (`locale`) has it, plus
 * `temperatureUnit` (°F, today's behaviour).
 *
 * - `LANGUAGE_DEFAULTS`: master-data languages (`mst_language`) the config lists: English,
 *   Hindi, Nepali. `locale.languages` is built from the active master-data languages.
 * - `LOCALE_DEFAULTS`: the settings, in published order. `defaultLanguage` is not published
 *   itself: it sets `isDefault` on its language.
 */
const LANGUAGE_DEFAULTS = [
  { code: 'en', name: 'English', nativeName: 'English', displayOrder: 1 },
  { code: 'hi', name: 'Hindi', nativeName: 'हिंदी', displayOrder: 2 },
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली', displayOrder: 3 },
];

const LOCALE_DEFAULTS = [
  { key: 'defaultLanguage', value: 'en' },
  { key: 'calendar', value: null },
  { key: 'dateFormat', value: null },
  { key: 'timeFormat', value: '12h' },
  { key: 'temperatureUnit', value: 'degF' },
];

/**
 * The bundle's `locale` entry, built the way the service builds it, from active languages
 * (`{ code, name, nativeName }`, in display order) and the settings.
 */
function toBundleLocale(languages = LANGUAGE_DEFAULTS, settings = LOCALE_DEFAULTS) {
  const values = Object.fromEntries(settings.map(({ key, value }) => [key, value]));
  const { defaultLanguage, ...rest } = values;
  return {
    languages: languages.map((language) => ({
      code: language.code,
      name: language.nativeName || language.name,
      enName: language.name,
      isDefault: language.code === defaultLanguage,
    })),
    ...rest,
  };
}

module.exports = { LANGUAGE_DEFAULTS, LOCALE_DEFAULTS, toBundleLocale };
