import { Transaction } from 'sequelize';
import {
  VisitDetailsField,
  VisitDetailsSection,
} from '@/modules/visit-details/visit-details.model';

type FieldChanges = Partial<
  Pick<
    VisitDetailsField,
    'isEnabled' | 'isMandatory' | 'isEditable' | 'validation' | 'options' | 'label'
  >
>;

/** Every field in seed order, which is the order the apps render them in. */
export async function findAll(transaction?: Transaction): Promise<VisitDetailsField[]> {
  return VisitDetailsField.findAll({ order: [['id', 'ASC']], transaction });
}

/** Every section in seed order. */
export async function findAllSections(transaction?: Transaction): Promise<VisitDetailsSection[]> {
  return VisitDetailsSection.findAll({ order: [['id', 'ASC']], transaction });
}

export async function findById(id: number): Promise<VisitDetailsField | null> {
  return VisitDetailsField.findByPk(id);
}

export async function updateById(
  id: number,
  changes: FieldChanges,
  transaction: Transaction,
): Promise<void> {
  await VisitDetailsField.update(changes, { where: { id }, transaction });
}
