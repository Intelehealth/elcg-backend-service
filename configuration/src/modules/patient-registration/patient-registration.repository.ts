import { Transaction } from 'sequelize';
import { MstLanguage } from '@/db/models/mst-language.model';
import {
  PatientRegistrationField,
  PatientRegistrationSection,
} from '@/modules/patient-registration/patient-registration.model';

type FieldChanges = Partial<
  Pick<
    PatientRegistrationField,
    'isEnabled' | 'isMandatory' | 'isEditable' | 'validation' | 'settings' | 'label'
  >
>;

/** Every field in seed order, which is the order the apps render them in. */
export async function findAllFields(transaction?: Transaction): Promise<PatientRegistrationField[]> {
  return PatientRegistrationField.findAll({ order: [['id', 'ASC']], transaction });
}

/** Every section in seed order. */
export async function findAllSections(
  transaction?: Transaction,
): Promise<PatientRegistrationSection[]> {
  return PatientRegistrationSection.findAll({ order: [['id', 'ASC']], transaction });
}

export async function findFieldById(id: number): Promise<PatientRegistrationField | null> {
  return PatientRegistrationField.findByPk(id);
}

export async function findFieldByKey(
  key: string,
  transaction?: Transaction,
): Promise<PatientRegistrationField | null> {
  return PatientRegistrationField.findOne({ where: { key }, transaction });
}

export async function updateFieldById(
  id: number,
  changes: FieldChanges,
  transaction: Transaction,
): Promise<void> {
  await PatientRegistrationField.update(changes, { where: { id }, transaction });
}

export async function updateFieldByKey(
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
