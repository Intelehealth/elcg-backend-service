import { Transaction } from 'sequelize';
import { Stage3Field, Stage3Section } from '@/modules/stage3/stage3.model';

type FieldChanges = Partial<
  Pick<Stage3Field, 'isEnabled' | 'isMandatory' | 'isEditable' | 'options' | 'label'>
>;

/** Every field in seed order, which is the order the apps render them in. */
export async function findAllFields(transaction?: Transaction): Promise<Stage3Field[]> {
  return Stage3Field.findAll({ order: [['id', 'ASC']], transaction });
}

/** Every section in seed order. */
export async function findAllSections(transaction?: Transaction): Promise<Stage3Section[]> {
  return Stage3Section.findAll({ order: [['id', 'ASC']], transaction });
}

export async function findFieldById(id: number): Promise<Stage3Field | null> {
  return Stage3Field.findByPk(id);
}

export async function updateFieldById(
  id: number,
  changes: FieldChanges,
  transaction: Transaction,
): Promise<void> {
  await Stage3Field.update(changes, { where: { id }, transaction });
}
