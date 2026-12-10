import { Transaction } from 'sequelize';
import { MstLanguage } from '@/db/models/mst-language.model';
import { PatientRegistrationField } from '@/modules/patient-registration/patient-registration.model';

type FieldChanges = Partial<
  Pick<
    PatientRegistrationField,
    'isEnabled' | 'isMandatory' | 'isEditable' | 'validations' | 'label'
  >
>;

/** Every field in seed order, which is the order the apps render them in. */
export async function findAll(transaction?: Transaction): Promise<PatientRegistrationField[]> {
  return PatientRegistrationField.findAll({ order: [['id', 'ASC']], transaction });
}

export async function findById(id: number): Promise<PatientRegistrationField | null> {
  return PatientRegistrationField.findByPk(id);
}

export async function updateById(
  id: number,
  changes: FieldChanges,
  transaction: Transaction,
): Promise<void> {
  await PatientRegistrationField.update(changes, { where: { id }, transaction });
}

export async function updateByKey(
  key: string,
  changes: FieldChanges,
  transaction: Transaction,
): Promise<void> {
  await PatientRegistrationField.update(changes, { where: { key }, transaction });
}

/** Codes of the active languages in master data: the languages a label may carry. */
export async function findActiveLanguageCodes(): Promise<string[]> {
  const rows = await MstLanguage.findAll({ attributes: ['code'], where: { isActive: true } });
  return rows.map((row) => row.code);
}
