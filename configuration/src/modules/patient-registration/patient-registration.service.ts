import { Transaction } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { HttpError } from '@/middleware/error-handler';
import * as patientRegistrationRepository from '@/modules/patient-registration/patient-registration.repository';
import * as configRepository from '@/modules/config/config.repository';
import { discardSectionChanges } from '@/modules/config/config.service';
import * as auditTrailRepository from '@/modules/audit-trail/audit-trail.repository';
import { AUDIT_ACTIVITY, type AuditActivity } from '@/modules/audit-trail/audit-trail.model';
import { canonicalJson } from '@/utils/canonical-json';
import { assertActiveLanguages } from '@/utils/label';
import {
  CANT_UPDATE_ENABLED_IF_LOCKED,
  CANT_UPDATE_MANDATORY_IF_LOCKED,
  FIELD_NOT_FOUND,
  FIELD_SETTINGS_SCHEMAS,
  FIELD_VALIDATION_SCHEMAS,
  FOLLOWS_FIELD,
  PATIENT_REGISTRATION_BUNDLE_KEY,
  PR_KEY,
  BELOW_MIN_AGE,
} from '@/modules/patient-registration/patient-registration.dto';
import type { AuditActor } from '@/modules/audit-trail/audit-trail.repository';
import type {
  PatientRegistrationField,
  PatientRegistrationSection,
} from '@/modules/patient-registration/patient-registration.model';
import type {
  AgeValidation,
  DateOfBirthValidation,
  FieldLabel,
  FieldSettings,
  FieldValidation,
  Registration,
  RegistrationAdminField,
  RegistrationField,
  RegistrationSection,
} from '@/modules/patient-registration/patient-registration.dto';

/** A field as published, in the config's property order. */
function toField(row: PatientRegistrationField): RegistrationField {
  const field: RegistrationField = {
    key: row.key,
    label: row.label ?? null,
    inputType: row.inputType,
    isEnabled: Boolean(row.isEnabled),
    isMandatory: Boolean(row.isMandatory),
  };
  if (row.isEditable !== null && row.isEditable !== undefined) {
    field.isEditable = Boolean(row.isEditable);
  }
  if (row.validation) field.validation = row.validation;
  if (row.options) field.options = row.options;
  return { ...field, ...(row.settings ?? {}) };
}

function toAdminField(row: PatientRegistrationField): RegistrationAdminField {
  return {
    id: row.id,
    name: row.name,
    ...toField(row),
    isLocked: Boolean(row.isLocked),
    platform: row.platform,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * The fields grouped into their sections, in seed order. Address hierarchy levels go in
 * the section's `addressHierarchy.levels`, every other field in `fields`.
 */
function toRegistration<F>(
  sections: PatientRegistrationSection[],
  rows: PatientRegistrationField[],
  toItem: (row: PatientRegistrationField) => F,
): Registration<F> {
  return {
    sections: sections.map((section) => {
      const inSection = rows.filter((row) => row.section === section.key);
      const levels = inSection.filter((row) => row.isHierarchyLevel).map(toItem);
      const out: RegistrationSection<F> = {
        key: section.key,
        label: section.label ?? null,
        isEnabled: Boolean(section.isEnabled),
        ...(levels.length ? { addressHierarchy: { levels } } : {}),
        fields: inSection.filter((row) => !row.isHierarchyLevel).map(toItem),
      };
      return out;
    }),
  };
}

async function findFieldOrThrow(id: number): Promise<PatientRegistrationField> {
  const field = await patientRegistrationRepository.findFieldById(id);
  if (!field) {
    throw new HttpError(404, 'FIELD_NOT_FOUND', FIELD_NOT_FOUND);
  }
  return field;
}

/**
 * The bundle's `screens.registration` entry as the tables give it now (JSON text).
 */
export async function buildBundleValue(transaction?: Transaction): Promise<string> {
  const [sections, rows] = await Promise.all([
    patientRegistrationRepository.findAllSections(transaction),
    patientRegistrationRepository.findAllFields(transaction),
  ]);
  return JSON.stringify(toRegistration(sections, rows, toField));
}

/**
 * Applies a change, rewrites the bundle's `screens.registration` entry (unpublished) and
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
    await configRepository.updateConfigValue(
      PATIENT_REGISTRATION_BUNDLE_KEY,
      await buildBundleValue(transaction),
      transaction,
    );
    await auditTrailRepository.record(actor, activity, description, transaction);
  });
}

/** The registration as published, each field with its admin details (`id`, `isLocked`, …). */
export async function getAll(): Promise<Registration<RegistrationAdminField>> {
  const [sections, rows] = await Promise.all([
    patientRegistrationRepository.findAllSections(),
    patientRegistrationRepository.findAllFields(),
  ]);
  return toRegistration(sections, rows, toAdminField);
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
    (transaction) => patientRegistrationRepository.updateFieldById(id, { isEnabled }, transaction),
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
    (transaction) => patientRegistrationRepository.updateFieldById(id, { isMandatory }, transaction),
  );
}

/**
 * Whether a field can be changed after registration. Not limited by `isLocked`, as in IH.
 * Gender and the address hierarchy levels publish a fixed value (the Phase 1 config's) that
 * admins cannot change.
 */
export async function updateIsEditable(
  id: number,
  isEditable: boolean,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  if (
    field.isEditable === null ||
    field.isEditable === undefined ||
    field.isHierarchyLevel ||
    field.key === PR_KEY.GENDER
  ) {
    throw new HttpError(
      400,
      'EDITABLE_NOT_APPLICABLE',
      `"${field.name}" has a fixed editable setting`,
    );
  }
  if (Boolean(field.isEditable) === isEditable) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.PATIENT_REGISTRATION_FIELD_EDITABLE_STATUS_UPDATED,
    `"${field.name}" patient registration field marked as ${isEditable ? 'editable' : 'not editable'}.`,
    (transaction) => patientRegistrationRepository.updateFieldById(id, { isEditable }, transaction),
  );
}

/**
 * Replaces a field's validation after checking it against its schema and guardrails.
 * Only Date of birth, Age, Mobile and Postal code take one. Mobile's is copied to
 * Alternate Mobile. Date of birth and Age share the minimum age: a change to either
 * (`maxDate.value` = -`min`) updates the other.
 */
export async function updateValidation(
  id: number,
  validation: FieldValidation,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  const parent = FOLLOWS_FIELD[field.key];
  if (parent) {
    throw new HttpError(
      400,
      'FIELD_FOLLOWS_PARENT',
      `"${field.name}" takes its validation from "${parent}"`,
    );
  }
  const schema = FIELD_VALIDATION_SCHEMAS[field.key];
  if (!schema) {
    throw new HttpError(
      400,
      'VALIDATION_NOT_CONFIGURABLE',
      `"${field.name}" validation cannot be changed`,
    );
  }

  const next = schema.parse(validation) as FieldValidation;
  if ((field.key === PR_KEY.DATE_OF_BIRTH || field.key === PR_KEY.AGE) && !next.belowMinAge) {
    next.belowMinAge = field.validation?.belowMinAge ?? BELOW_MIN_AGE;
  }
  if (canonicalJson(next) === canonicalJson(field.validation)) return;

  const linked = await linkedAgeChange(field.key, next);

  await saveChange(
    actor,
    AUDIT_ACTIVITY.PATIENT_REGISTRATION_FIELD_VALIDATION_UPDATED,
    `Old validation ${JSON.stringify(field.validation)} New validation ${JSON.stringify(next)} for "${field.name}" patient registration field.`,
    async (transaction) => {
      await patientRegistrationRepository.updateFieldById(id, { validation: next }, transaction);
      if (field.key === PR_KEY.MOBILE_NUMBER) {
        await patientRegistrationRepository.updateFieldByKey(
          PR_KEY.ALTERNATE_MOBILE_NUMBER,
          { validation: next },
          transaction,
        );
      }
      if (linked) {
        await patientRegistrationRepository.updateFieldByKey(
          linked.key,
          { validation: linked.validation },
          transaction,
        );
      }
    },
  );
}

/**
 * Date of birth and Age share the minimum age. Returns the other field's updated
 * validation for a change to one of them, or null. Refuses a minimum age that is not
 * below Age's maximum.
 */
async function linkedAgeChange(
  key: string,
  next: FieldValidation,
): Promise<{ key: string; validation: FieldValidation } | null> {
  if (key === PR_KEY.DATE_OF_BIRTH) {
    const age = await patientRegistrationRepository.findFieldByKey(PR_KEY.AGE);
    const current = age?.validation as AgeValidation | null | undefined;
    if (!current) return null;
    const minAge = -(next as DateOfBirthValidation).maxDate.value;
    if (minAge >= current.max) {
      throw new HttpError(
        400,
        'VALIDATION_ERROR',
        `The minimum age (${minAge}) must be below Age's maximum (${current.max})`,
      );
    }
    return {
      key: PR_KEY.AGE,
      validation: { ...current, min: minAge, belowMinAge: next.belowMinAge },
    };
  }
  if (key === PR_KEY.AGE) {
    const dob = await patientRegistrationRepository.findFieldByKey(PR_KEY.DATE_OF_BIRTH);
    const current = dob?.validation as DateOfBirthValidation | null | undefined;
    if (!current) return null;
    const minAge = (next as AgeValidation).min;
    return {
      key: PR_KEY.DATE_OF_BIRTH,
      validation: {
        ...current,
        maxDate: { ...current.maxDate, value: -minAge },
        belowMinAge: next.belowMinAge,
      },
    };
  }
  return null;
}

/**
 * Changes a field's settings: Date of birth's `captureMode`, Country's `defaultValue` and
 * `hideWhenSingleOption`. The given keys replace the stored ones; fixed settings stay.
 */
export async function updateSettings(
  id: number,
  settings: FieldSettings,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  const schema = FIELD_SETTINGS_SCHEMAS[field.key];
  if (!schema) {
    throw new HttpError(
      400,
      'SETTINGS_NOT_CONFIGURABLE',
      `"${field.name}" settings cannot be changed`,
    );
  }

  const next = { ...(field.settings ?? {}), ...(schema.parse(settings) as FieldSettings) };
  if (canonicalJson(next) === canonicalJson(field.settings)) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.PATIENT_REGISTRATION_FIELD_SETTINGS_UPDATED,
    `Old settings ${JSON.stringify(field.settings)} New settings ${JSON.stringify(next)} for "${field.name}" patient registration field.`,
    (transaction) => patientRegistrationRepository.updateFieldById(id, { settings: next }, transaction),
  );
}

/** Replaces a field's label per language. Only active master-data languages are accepted. */
export async function updateLabel(id: number, label: FieldLabel, actor: AuditActor): Promise<void> {
  const field = await findFieldOrThrow(id);
  await assertActiveLanguages(label);
  if (canonicalJson(label) === canonicalJson(field.label)) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.PATIENT_REGISTRATION_FIELD_LABEL_UPDATED,
    `Old label ${JSON.stringify(field.label)} New label ${JSON.stringify(label)} for "${field.name}" patient registration field.`,
    (transaction) => patientRegistrationRepository.updateFieldById(id, { label }, transaction),
  );
}

/**
 * Discard Changes: the fields back to the last published version, or to the seeded ones
 * before the first publish (see `discardSectionChanges`).
 */
export async function discardChanges(actor: AuditActor): Promise<void> {
  await discardSectionChanges(
    PATIENT_REGISTRATION_BUNDLE_KEY,
    buildBundleValue,
    actor,
    'Discarded the unpublished patient registration changes.',
  );
}
