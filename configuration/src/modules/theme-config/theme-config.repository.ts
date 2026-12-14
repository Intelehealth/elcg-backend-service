import { Transaction } from 'sequelize';
import { ThemeConfig } from '@/modules/theme-config/theme-config.model';

export async function findAll(transaction?: Transaction): Promise<ThemeConfig[]> {
  return ThemeConfig.findAll({
    attributes: ['key', 'value', 'defaultValue'],
    order: [['id', 'ASC']],
    transaction,
  });
}

export async function findByKey(key: string): Promise<ThemeConfig | null> {
  return ThemeConfig.findOne({ where: { key } });
}

export async function updateValue(
  key: string,
  value: string,
  transaction?: Transaction,
): Promise<void> {
  await ThemeConfig.update({ value }, { where: { key }, transaction });
}
