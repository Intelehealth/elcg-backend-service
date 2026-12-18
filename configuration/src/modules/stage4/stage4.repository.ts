import { Transaction } from 'sequelize';
import { Stage4Field, Stage4Section } from '@/modules/stage4/stage4.model';

type FieldChanges = Partial<
  Pick<Stage4Field, 'isEnabled' | 'isMandatory' | 'isEditable' | 'validation' | 'options' | 'label'>
>;

/** Every field in seed order, which is the order the apps render them in. */
export async function findAllFields(transaction?: Transaction): Promise<Stage4Field[]> {
  return Stage4Field.findAll({ order: [['id', 'ASC']], transaction });
}

/** Every section in seed order. */
export async function findAllSections(transaction?: Transaction): Promise<Stage4Section[]> {
  return Stage4Section.findAll({ order: [['id', 'ASC']], transaction });
}

export async function findFieldById(id: number): Promise<Stage4Field | null> {
  return Stage4Field.findByPk(id);
}

export async function updateFieldById(
  id: number,
  changes: FieldChanges,
  transaction: Transaction,
): Promise<void> {
  await Stage4Field.update(changes, { where: { id }, transaction });
}
