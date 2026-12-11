import { Transaction } from 'sequelize';
import { Feature } from '@/modules/features/features.model';

/** Every feature in seed order. */
export async function findAll(transaction?: Transaction): Promise<Feature[]> {
  return Feature.findAll({ order: [['id', 'ASC']], transaction });
}

export async function findById(id: number): Promise<Feature | null> {
  return Feature.findByPk(id);
}

export async function findByKey(key: string): Promise<Feature | null> {
  return Feature.findOne({ where: { key } });
}

export async function updateIsEnabled(
  id: number,
  isEnabled: boolean,
  transaction: Transaction,
): Promise<void> {
  await Feature.update({ isEnabled }, { where: { id }, transaction });
}
