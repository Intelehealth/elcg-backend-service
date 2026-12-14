import { Transaction } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { HttpError } from '@/middleware/error-handler';
import * as visitDetailsRepository from '@/modules/visit-details/visit-details.repository';
import * as configRepository from '@/modules/config/config.repository';
import * as auditTrailRepository from '@/modules/audit-trail/audit-trail.repository';
import { AUDIT_ACTIVITY, type AuditActivity } from '@/modules/audit-trail/audit-trail.model';
import { canonicalJson } from '@/utils/canonical-json';
import { assertActiveLanguages, type Label } from '@/utils/label';
import {
  CANT_UPDATE_ENABLED_IF_LOCKED,
  CANT_UPDATE_MANDATORY_IF_LOCKED,
  CONFIGURABLE_OPTION_FIELDS,
  FIELD_NOT_FOUND,
  FIELD_SETTINGS_SCHEMAS,
  FIELD_VALIDATION_SCHEMAS,
  VISIT_DETAILS_BUNDLE_KEY,
} from '@/modules/visit-details/visit-details.dto';
import type { AuditActor } from '@/modules/audit-trail/audit-trail.repository';
import type { VisitDetailsField } from '@/modules/visit-details/visit-details.model';
import type {
  FieldOption,
  FieldSettings,
  FieldValidation,
  VisitDetails,
  VisitDetailsAdminField,
  VisitDetailsFieldItem,
} from '@/modules/visit-details/visit-details.dto';

/** A field as published, in the config's property order. */
function toField(row: VisitDetailsField): VisitDetailsFieldItem {
  const field: VisitDetailsFieldItem = {
    key: row.key,
    label: row.label ?? null,
    inputType: row.inputType,
    isEnabled: Boolean(row.isEnabled),
    isMandatory: Boolean(row.isMandatory),
  };
  if (row.validation) field.validation = row.validation;
  Object.assign(field, row.settings ?? {});
  if (row.options) field.options = row.options;
  return field;
}

function toAdminField(row: VisitDetailsField): VisitDetailsAdminField {
  return {
    id: row.id,
    name: row.name,
    section: row.section,
    ...toField(row),
    isLocked: Boolean(row.isLocked),
    platform: row.platform,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function findFieldOrThrow(id: number): Promise<VisitDetailsField> {
  const field = await visitDetailsRepository.findById(id);
  if (!field) {
    throw new HttpError(404, 'FIELD_NOT_FOUND', FIELD_NOT_FOUND);
  }
  return field;
}

/**
 * Applies a change, rewrites the bundle's `screens.visitDetails` entry (unpublished) and
 * writes the audit entry, all in one transaction.
 */
async function saveChange(
  actor: AuditActor,
  activity: AuditActivity,
  description: string,
  apply: (transaction: Transaction) => Promise<void>,
): Promise<void> {
  await sequelize.transaction(async (transaction) => {
    await apply(transaction);
    const rows = await visitDetailsRepository.findAll(transaction);
    const bundle: VisitDetails<VisitDetailsFieldItem> = { fields: rows.map(toField) };
    await configRepository.updateConfigValue(
      VISIT_DETAILS_BUNDLE_KEY,
      JSON.stringify(bundle),
      transaction,
    );
    await auditTrailRepository.record(actor, activity, description, transaction);
  });
}

/** The visit details as published, each field with its admin details (`id`, `isLocked`, …). */
export async function getAll(): Promise<VisitDetails<VisitDetailsAdminField>> {
  return { fields: (await visitDetailsRepository.findAll()).map(toAdminField) };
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
    AUDIT_ACTIVITY.VISIT_DETAILS_FIELD_STATUS_UPDATED,
    `${isEnabled ? 'Enabled' : 'Disabled'} "${field.name}" visit details field.`,
    (transaction) => visitDetailsRepository.updateById(id, { isEnabled }, transaction),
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
    AUDIT_ACTIVITY.VISIT_DETAILS_FIELD_MANDATORY_STATUS_UPDATED,
    `"${field.name}" visit details field marked as ${isMandatory ? 'mandatory' : 'not mandatory'}.`,
    (transaction) => visitDetailsRepository.updateById(id, { isMandatory }, transaction),
  );
}

/**
 * Replaces a field's validation after checking it against its schema and guardrails.
 * Only Parity, Total abortions, Hospital ID and Bed number take one.
 */
export async function updateValidation(
  id: number,
  validation: FieldValidation,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  const schema = FIELD_VALIDATION_SCHEMAS[field.key];
  if (!schema) {
    throw new HttpError(
      400,
      'VALIDATION_NOT_CONFIGURABLE',
      `"${field.name}" validation cannot be changed`,
    );
  }

  const next = schema.parse(validation) as FieldValidation;
  if (canonicalJson(next) === canonicalJson(field.validation)) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.VISIT_DETAILS_FIELD_VALIDATION_UPDATED,
    `Old validation ${JSON.stringify(field.validation)} New validation ${JSON.stringify(next)} for "${field.name}" visit details field.`,
    (transaction) => visitDetailsRepository.updateById(id, { validation: next }, transaction),
  );
}

/**
 * Changes a field's settings: Hospital / Maternity's `defaultValue`. The given keys
 * replace the stored ones; fixed settings stay.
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
    AUDIT_ACTIVITY.VISIT_DETAILS_FIELD_SETTINGS_UPDATED,
    `Old settings ${JSON.stringify(field.settings)} New settings ${JSON.stringify(next)} for "${field.name}" visit details field.`,
    (transaction) => visitDetailsRepository.updateById(id, { settings: next }, transaction),
  );
}

/** Replaces a field's label per language. Only active master-data languages are accepted. */
export async function updateLabel(id: number, label: Label, actor: AuditActor): Promise<void> {
  const field = await findFieldOrThrow(id);
  await assertActiveLanguages(label);
  if (canonicalJson(label) === canonicalJson(field.label)) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.VISIT_DETAILS_FIELD_LABEL_UPDATED,
    `Old label ${JSON.stringify(field.label)} New label ${JSON.stringify(label)} for "${field.name}" visit details field.`,
    (transaction) => visitDetailsRepository.updateById(id, { label }, transaction),
  );
}

/** The field's options, when an admin may change them; refuses any other field. */
function configurableOptions(field: VisitDetailsField): FieldOption[] {
  if (!CONFIGURABLE_OPTION_FIELDS.has(field.key) || !field.options) {
    throw new HttpError(
      400,
      'OPTIONS_NOT_CONFIGURABLE',
      `"${field.name}" options cannot be changed`,
    );
  }
  return field.options;
}

/**
 * Shows / hides or relabels one existing option (adding and deleting are Phase 2).
 */
export async function updateOption(
  id: number,
  change: { value: string; isEnabled?: boolean; label?: Label },
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  const options = configurableOptions(field);
  const current = options.find((option) => option.value === change.value);
  if (!current) {
    throw new HttpError(404, 'OPTION_NOT_FOUND', `"${field.name}" has no option "${change.value}"`);
  }
  if (change.label) await assertActiveLanguages(change.label);

  const updated: FieldOption = {
    value: current.value,
    label: change.label ?? current.label,
    isEnabled: change.isEnabled ?? current.isEnabled,
  };
  if (canonicalJson(updated) === canonicalJson(current)) return;

  const next = options.map((option) => (option.value === change.value ? updated : option));
  await saveChange(
    actor,
    AUDIT_ACTIVITY.VISIT_DETAILS_OPTION_UPDATED,
    `Old option ${JSON.stringify(current)} New option ${JSON.stringify(updated)} for "${field.name}" visit details field.`,
    (transaction) => visitDetailsRepository.updateById(id, { options: next }, transaction),
  );
}

/** Reorders the options. `values` must list every existing option exactly once. */
export async function updateOptionOrder(
  id: number,
  values: string[],
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  const options = configurableOptions(field);
  const existing = options.map((option) => option.value);
  const sameSet =
    values.length === existing.length &&
    new Set(values).size === values.length &&
    values.every((value) => existing.includes(value));
  if (!sameSet) {
    throw new HttpError(
      400,
      'OPTION_ORDER_INVALID',
      'values must list every existing option exactly once',
    );
  }
  if (values.every((value, index) => value === existing[index])) return;

  const byValue = new Map(options.map((option) => [option.value, option]));
  const next = values.map((value) => byValue.get(value) as FieldOption);
  await saveChange(
    actor,
    AUDIT_ACTIVITY.VISIT_DETAILS_OPTION_ORDER_UPDATED,
    `Reordered the options of "${field.name}" visit details field.`,
    (transaction) => visitDetailsRepository.updateById(id, { options: next }, transaction),
  );
}
