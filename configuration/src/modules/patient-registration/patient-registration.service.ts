import { Transaction } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { HttpError } from '@/middleware/error-handler';
import * as patientRegistrationRepository from '@/modules/patient-registration/patient-registration.repository';
import * as configRepository from '@/modules/config/config.repository';
import * as auditTrailRepository from '@/modules/audit-trail/audit-trail.repository';
import { AUDIT_ACTIVITY, type AuditActivity } from '@/modules/audit-trail/audit-trail.model';
import {
  CANT_UPDATE_ENABLED_IF_LOCKED,
  CANT_UPDATE_MANDATORY_IF_LOCKED,
  FIELD_NOT_FOUND,
  FIELD_VALIDATION_SCHEMAS,
  FOLLOWS_FIELD,
  PATIENT_REGISTRATION_BUNDLE_KEY,
  PR_KEY,
} from '@/modules/patient-registration/patient-registration.dto';
import type { AuditActor } from '@/modules/audit-trail/audit-trail.repository';
import type { PatientRegistrationField } from '@/modules/patient-registration/patient-registration.model';
import type {
  DateOfBirthValidations,
  FieldLabel,
  FieldsBySection,
  FieldValidations,
  PatientRegistrationAdminField,
  PatientRegistrationBundleField,
} from '@/modules/patient-registration/patient-registration.dto';

/** JSON with object keys sorted, so two values compare equal whatever their key order. */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );
}

function toBundleField(row: PatientRegistrationField): PatientRegistrationBundleField {
  return {
    name: row.name,
    key: row.key,
    isMandatory: Boolean(row.isMandatory),
    isEditable: Boolean(row.isEditable),
    isEnabled: Boolean(row.isEnabled),
    validations: row.validations ?? null,
    label: row.label ?? null,
  };
}

function toAdminField(row: PatientRegistrationField): PatientRegistrationAdminField {
  return {
    id: row.id,
    ...toBundleField(row),
    isLocked: Boolean(row.isLocked),
    platform: row.platform,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Groups fields by lower-cased section (`personal`, `address`), keeping their order. */
function groupBySection<T>(
  rows: PatientRegistrationField[],
  toItem: (row: PatientRegistrationField) => T,
): FieldsBySection<T> {
  const grouped: FieldsBySection<T> = {};
  for (const row of rows) {
    const section = row.section.toLowerCase();
    (grouped[section] ??= []).push(toItem(row));
  }
  return grouped;
}

async function findFieldOrThrow(id: number): Promise<PatientRegistrationField> {
  const field = await patientRegistrationRepository.findById(id);
  if (!field) {
    throw new HttpError(404, 'FIELD_NOT_FOUND', FIELD_NOT_FOUND);
  }
  return field;
}

/**
 * Applies a change, rewrites the bundle's `patientRegistration` entry (unpublished) and
 * writes the audit entry, all in one transaction. The bundle is read inside the
 * transaction so it sees the change.
 */
async function saveChange(
  actor: AuditActor,
  activity: AuditActivity,
  description: string,
  apply: (transaction: Transaction) => Promise<void>,
): Promise<void> {
  await sequelize.transaction(async (transaction) => {
    await apply(transaction);
    const rows = await patientRegistrationRepository.findAll(transaction);
    await configRepository.updateConfigValue(
      PATIENT_REGISTRATION_BUNDLE_KEY,
      JSON.stringify(groupBySection(rows, toBundleField)),
      transaction,
    );
    await auditTrailRepository.record(actor, activity, description, transaction);
  });
}

/** Every field grouped by section, with the admin details (`id`, `isLocked`, …). */
export async function getAll(): Promise<FieldsBySection<PatientRegistrationAdminField>> {
  return groupBySection(await patientRegistrationRepository.findAll(), toAdminField);
}

/** Shows or hides a field. Locked fields cannot change; an unchanged value is a no-op. */
export async function updateIsEnabled(
  id: number,
  isEnabled: boolean,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  if (field.isLocked) {
    throw new HttpError(400, 'FIELD_LOCKED', CANT_UPDATE_ENABLED_IF_LOCKED);
  }
  if (Boolean(field.isEnabled) === isEnabled) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.PATIENT_REGISTRATION_FIELD_STATUS_UPDATED,
    `${isEnabled ? 'Enabled' : 'Disabled'} "${field.name}" patient registration field.`,
    (transaction) => patientRegistrationRepository.updateById(id, { isEnabled }, transaction),
  );
}

/** Makes a field mandatory or optional. Locked fields cannot change. */
export async function updateIsMandatory(
  id: number,
  isMandatory: boolean,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  if (field.isLocked) {
    throw new HttpError(400, 'FIELD_LOCKED', CANT_UPDATE_MANDATORY_IF_LOCKED);
  }
  if (Boolean(field.isMandatory) === isMandatory) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.PATIENT_REGISTRATION_FIELD_MANDATORY_STATUS_UPDATED,
    `"${field.name}" patient registration field marked as ${isMandatory ? 'mandatory' : 'not mandatory'}.`,
    (transaction) => patientRegistrationRepository.updateById(id, { isMandatory }, transaction),
  );
}

/** Whether a field can be changed after registration. Not limited by `isLocked`, as in IH. */
export async function updateIsEditable(
  id: number,
  isEditable: boolean,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  if (Boolean(field.isEditable) === isEditable) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.PATIENT_REGISTRATION_FIELD_EDITABLE_STATUS_UPDATED,
    `"${field.name}" patient registration field marked as ${isEditable ? 'editable' : 'not editable'}.`,
    (transaction) => patientRegistrationRepository.updateById(id, { isEditable }, transaction),
  );
}

/**
 * Replaces a field's validations after checking them against its schema and guardrails.
 * Only Date of birth, Mobile, Country and Postal code take them.
 * Mobile's digit range and calling code are copied to Alternate Mobile; Date of birth's
 * capture mode turns Age on (`age`, `either`) or off (`dob`).
 */
export async function updateValidations(
  id: number,
  validations: FieldValidations,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  const parent = FOLLOWS_FIELD[field.key];
  if (parent) {
    throw new HttpError(
      400,
      'FIELD_FOLLOWS_PARENT',
      `"${field.name}" takes its validations from "${parent}"`,
    );
  }
  const schema = FIELD_VALIDATION_SCHEMAS[field.key];
  if (!schema) {
    throw new HttpError(
      400,
      'VALIDATIONS_NOT_CONFIGURABLE',
      `"${field.name}" validations cannot be changed`,
    );
  }

  const next = schema.parse(validations) as FieldValidations;
  if (canonicalJson(next) === canonicalJson(field.validations)) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.PATIENT_REGISTRATION_FIELD_VALIDATION_UPDATED,
    `Old validation ${JSON.stringify(field.validations)} New validation ${JSON.stringify(next)} for "${field.name}" patient registration field.`,
    async (transaction) => {
      await patientRegistrationRepository.updateById(id, { validations: next }, transaction);
      if (field.key === PR_KEY.PHONE_NUMBER) {
        await patientRegistrationRepository.updateByKey(
          PR_KEY.ALTERNATE_PHONE_NUMBER,
          { validations: next },
          transaction,
        );
      }
      if (field.key === PR_KEY.DATE_OF_BIRTH) {
        const { captureMode } = next as DateOfBirthValidations;
        await patientRegistrationRepository.updateByKey(
          PR_KEY.AGE,
          { isEnabled: captureMode !== 'dob' },
          transaction,
        );
      }
    },
  );
}

/** Replaces a field's label per language. Only active master-data languages are accepted. */
export async function updateLabel(id: number, label: FieldLabel, actor: AuditActor): Promise<void> {
  const field = await findFieldOrThrow(id);
  const active = new Set(await patientRegistrationRepository.findActiveLanguageCodes());
  const unknown = Object.keys(label).filter((code) => !active.has(code));
  if (unknown.length) {
    throw new HttpError(
      400,
      'LABEL_LANGUAGE_NOT_SUPPORTED',
      `Not an active language: ${unknown.join(', ')}`,
    );
  }
  if (canonicalJson(label) === canonicalJson(field.label)) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.PATIENT_REGISTRATION_FIELD_LABEL_UPDATED,
    `Old label ${JSON.stringify(field.label)} New label ${JSON.stringify(label)} for "${field.name}" patient registration field.`,
    (transaction) => patientRegistrationRepository.updateById(id, { label }, transaction),
  );
}
