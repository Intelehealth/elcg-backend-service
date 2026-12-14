import { z } from 'zod';
import { TEMPERATURE_UNITS, type TemperatureUnit } from '@/utils/temperature';

/** `dic_config` key the locale is published under: `bundle.locale`. */
export const LOCALE_BUNDLE_KEY = 'locale';

/** Setting keys (`mst_locale_setting.key`). */
export const LOCALE_KEY = {
  DEFAULT_LANGUAGE: 'defaultLanguage',
  CALENDAR: 'calendar',
  DATE_FORMAT: 'dateFormat',
  TIME_FORMAT: 'timeFormat',
  TEMPERATURE_UNIT: 'temperatureUnit',
} as const;

export const UpdateTemperatureUnitSchema = z.object({
  temperatureUnit: z.enum(TEMPERATURE_UNITS),
});

export const UpdateDefaultLanguageSchema = z.object({
  code: z.string().trim().min(2).max(8),
});

/** One language of `locale.languages`: an active master-data language. */
export interface LocaleLanguage {
  code: string;
  /** The language's own name (master data `nativeName`, else `name`). */
  name: string;
  /** The English name (master data `name`). */
  enName: string;
  isDefault: boolean;
}

/** `locale`, as published and as `GET /api/locale/all` returns it. */
export interface Locale {
  languages: LocaleLanguage[];
  calendar: string | null;
  dateFormat: string | null;
  timeFormat: string | null;
  temperatureUnit: TemperatureUnit;
}
