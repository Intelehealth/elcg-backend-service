import { Transaction } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { HttpError } from '@/middleware/error-handler';
import * as localeRepository from '@/modules/locale/locale.repository';
import * as configRepository from '@/modules/config/config.repository';
import * as auditTrailRepository from '@/modules/audit-trail/audit-trail.repository';
import * as stage4Service from '@/modules/stage4/stage4.service';
import { AUDIT_ACTIVITY, type AuditActivity } from '@/modules/audit-trail/audit-trail.model';
import { LOCALE_BUNDLE_KEY, LOCALE_KEY, type Locale } from '@/modules/locale/locale.dto';
import type { AuditActor } from '@/modules/audit-trail/audit-trail.repository';
import type { TemperatureUnit } from '@/utils/temperature';

/**
 * `locale`: the active master-data languages (the default one marked `isDefault`), then
 * every setting but `defaultLanguage`, in seed order.
 */
async function toLocale(transaction?: Transaction): Promise<Locale> {
  const [languages, settings] = await Promise.all([
    localeRepository.findActiveLanguages(transaction),
    localeRepository.findAllSettings(transaction),
  ]);
  const defaultLanguage = settings.find((row) => row.key === LOCALE_KEY.DEFAULT_LANGUAGE)?.value;
  const rest = Object.fromEntries(
    settings
      .filter((row) => row.key !== LOCALE_KEY.DEFAULT_LANGUAGE)
      .map((row) => [row.key, row.value]),
  );
  return {
    languages: languages.map((language) => ({
      code: language.code,
      name: language.nativeName || language.name,
      enName: language.name,
      isDefault: language.code === defaultLanguage,
    })),
    ...rest,
  } as Locale;
}

/**
 * Rewrites the bundle's `locale` entry (unpublished). Also called by the master-data
 * module when a language changes.
 */
export async function rebuildBundle(transaction: Transaction): Promise<void> {
  await configRepository.updateConfigValue(
    LOCALE_BUNDLE_KEY,
    JSON.stringify(await toLocale(transaction)),
    transaction,
  );
}

/** The default language's code; null when it is not set. */
export async function findDefaultLanguage(transaction?: Transaction): Promise<string | null> {
  return localeRepository.findSettingValue(LOCALE_KEY.DEFAULT_LANGUAGE, transaction);
}

/** Changes one setting, rebuilds the `locale` entry and audits it, in one transaction. */
async function saveSetting(
  key: string,
  value: string,
  actor: AuditActor,
  activity: AuditActivity,
  description: string,
  alsoRebuild?: (transaction: Transaction) => Promise<void>,
): Promise<void> {
  const settings = await localeRepository.findAllSettings();
  if (!settings.some((row) => row.key === key)) {
    throw new HttpError(404, 'SETTING_NOT_FOUND', `Locale setting "${key}" not found`);
  }
  await sequelize.transaction(async (transaction) => {
    await localeRepository.updateValue(key, value, transaction);
    await rebuildBundle(transaction);
    if (alsoRebuild) await alsoRebuild(transaction);
    await auditTrailRepository.record(actor, activity, description, transaction);
  });
}

/** The locale, as published. */
export async function getAll(): Promise<Locale> {
  return toLocale();
}

/**
 * Switches the deployment's temperature unit. Stored temperatures stay in °F; the bundle's
 * `locale` entry and every entry that publishes temperatures (`screens.stage4`) are
 * rebuilt in the new unit, unpublished, with the audit entry, in one transaction.
 */
export async function updateTemperatureUnit(
  temperatureUnit: TemperatureUnit,
  actor: AuditActor,
): Promise<void> {
  const current = await localeRepository.findTemperatureUnit();
  if (current === temperatureUnit) return;
  await saveSetting(
    LOCALE_KEY.TEMPERATURE_UNIT,
    temperatureUnit,
    actor,
    AUDIT_ACTIVITY.LOCALE_TEMPERATURE_UNIT_UPDATED,
    `Temperature unit changed from ${current} to ${temperatureUnit}.`,
    stage4Service.rebuildBundle,
  );
}

/** Makes an active master-data language the default (`isDefault` in `locale.languages`). */
export async function updateDefaultLanguage(code: string, actor: AuditActor): Promise<void> {
  const current = await findDefaultLanguage();
  if (current === code) return;
  const active = await localeRepository.findActiveLanguages();
  if (!active.some((language) => language.code === code)) {
    throw new HttpError(400, 'LANGUAGE_NOT_ACTIVE', `Not an active language: ${code}`);
  }
  await saveSetting(
    LOCALE_KEY.DEFAULT_LANGUAGE,
    code,
    actor,
    AUDIT_ACTIVITY.LOCALE_DEFAULT_LANGUAGE_UPDATED,
    `Default language changed from ${current ?? 'none'} to ${code}.`,
  );
}
