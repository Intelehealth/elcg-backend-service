import { Transaction } from 'sequelize';
import { LocaleSetting } from '@/modules/locale/locale.model';
import { MstLanguage } from '@/db/models/mst-language.model';
import { LOCALE_KEY } from '@/modules/locale/locale.dto';
import {
  STORED_TEMPERATURE_UNIT,
  TEMPERATURE_UNITS,
  type TemperatureUnit,
} from '@/utils/temperature';

/** Every setting in seed order, which is the published order. */
export async function findAllSettings(transaction?: Transaction): Promise<LocaleSetting[]> {
  return LocaleSetting.findAll({ order: [['id', 'ASC']], transaction });
}

/** One setting's value; null when it is unset or missing. */
export async function findSettingValue(
  key: string,
  transaction?: Transaction,
): Promise<string | null> {
  const row = await LocaleSetting.findOne({ where: { key }, transaction });
  return row?.value ?? null;
}

/** Active master-data languages, in the order master data lists them. */
export async function findActiveLanguages(transaction?: Transaction): Promise<MstLanguage[]> {
  return MstLanguage.findAll({
    where: { isActive: true },
    order: [
      ['displayOrder', 'ASC'],
      ['name', 'ASC'],
    ],
    transaction,
  });
}

/**
 * The deployment's temperature unit; °F (today's behaviour) when the setting is missing.
 * Modules that publish temperatures read it inside their own transaction.
 */
export async function findTemperatureUnit(transaction?: Transaction): Promise<TemperatureUnit> {
  const value = (await findSettingValue(
    LOCALE_KEY.TEMPERATURE_UNIT,
    transaction,
  )) as TemperatureUnit | null;
  return value && TEMPERATURE_UNITS.includes(value) ? value : STORED_TEMPERATURE_UNIT;
}

export async function updateValue(
  key: string,
  value: string | null,
  transaction: Transaction,
): Promise<void> {
  await LocaleSetting.update({ value }, { where: { key }, transaction });
}
