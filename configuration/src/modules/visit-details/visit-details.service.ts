import { Transaction } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { HttpError } from '@/middleware/error-handler';
import * as visitDetailsRepository from '@/modules/visit-details/visit-details.repository';
import * as configRepository from '@/modules/config/config.repository';
import { discardSectionChanges } from '@/modules/config/config.service';
import * as auditTrailRepository from '@/modules/audit-trail/audit-trail.repository';
import { AUDIT_ACTIVITY, type AuditActivity } from '@/modules/audit-trail/audit-trail.model';
import { canonicalJson } from '@/utils/canonical-json';
import { nestChildren } from '@/utils/dependent-fields';
import { assertActiveLanguages, type Label } from '@/utils/label';
import { changeOption, reorderOptions, type OptionChange } from '@/utils/field-options';
import {
  CANT_UPDATE_ENABLED_IF_LOCKED,
  CANT_UPDATE_MANDATORY_IF_LOCKED,
  CONFIGURABLE_OPTION_FIELDS,
  FIELD_NOT_FOUND,
  FIELD_VALIDATION_SCHEMAS,
  PARITY_VS_AGE,
  VISIT_DETAILS_BUNDLE_KEY,
} from '@/modules/visit-details/visit-details.dto';
import type { AuditActor } from '@/modules/audit-trail/audit-trail.repository';
import type {
  VisitDetailsField,
  VisitDetailsSection,
} from '@/modules/visit-details/visit-details.model';
import type {
  FieldOption,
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
    isEditable: Boolean(row.isEditable),
  };
  if (row.validation) field.validation = row.validation;
  Object.assign(field, row.settings ?? {});
  if (row.options) field.options = row.options;
  return field;
}

/**
 * The sections in order, each with its fields in order and every dependent field under the
 * option of its parent that reveals it; then the parity-vs-age rule.
 */
function toVisitDetails<F extends VisitDetailsFieldItem>(
  sections: VisitDetailsSection[],
  rows: VisitDetailsField[],
  toItem: (row: VisitDetailsField) => F,
): VisitDetails<F> {
  return {
    sections: sections.map((section) => ({
      key: section.key,
      label: section.label ?? null,
      isEnabled: Boolean(section.isEnabled),
      fields: nestChildren(
        rows
          .filter((row) => row.section === section.key)
          .map((row) => ({
            link: { parentKey: row.parentKey ?? null, parentValue: row.parentValue ?? null },
            item: toItem(row),
          })),
      ),
    })),
    parityVsAge: PARITY_VS_AGE,
  };
}

async function findSectionsAndFields(
  transaction?: Transaction,
): Promise<[VisitDetailsSection[], VisitDetailsField[]]> {
  return Promise.all([
    visitDetailsRepository.findAllSections(transaction),
    visitDetailsRepository.findAll(transaction),
  ]);
}

function toAdminField(row: VisitDetailsField): VisitDetailsAdminField {
  return {
    id: row.id,
    name: row.name,
    section: row.section,
    ...toField(row),
    isLocked: Boolean(row.isLocked),
    parentKey: row.parentKey ?? null,
    parentValue: row.parentValue ?? null,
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
 * The bundle's `screens.visitDetails` entry as the tables give it now (JSON text).
 */
export async function buildBundleValue(transaction?: Transaction): Promise<string> {
  const [sections, rows] = await findSectionsAndFields(transaction);
  return JSON.stringify(toVisitDetails(sections, rows, toField));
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
    await configRepository.updateConfigValue(
      VISIT_DETAILS_BUNDLE_KEY,
      await buildBundleValue(transaction),
      transaction,
    );
    await auditTrailRepository.record(actor, activity, description, transaction);
  });
}

/** The visit details as published, each field with its admin details (`id`, `isLocked`, …). */
export async function getAll(): Promise<VisitDetails<VisitDetailsAdminField>> {
  const [sections, rows] = await findSectionsAndFields();
  return toVisitDetails(sections, rows, toAdminField);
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
 * Whether a saved answer can be changed later. Not limited by `isLocked`, as in patient
 * registration: a locked field is always shown, but may still be read-only once saved.
 */
export async function updateIsEditable(
  id: number,
  isEditable: boolean,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  if (Boolean(field.isEditable) === isEditable) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.VISIT_DETAILS_FIELD_EDITABLE_STATUS_UPDATED,
    `"${field.name}" visit details field marked as ${isEditable ? 'editable' : 'not editable'}.`,
    (transaction) => visitDetailsRepository.updateById(id, { isEditable }, transaction),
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

/** Shows / hides or relabels one existing option (adding and deleting are Phase 2). */
export async function updateOption(
  id: number,
  change: OptionChange,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  const result = changeOption(configurableOptions(field), change, field.name);
  if (change.label) await assertActiveLanguages(change.label);
  if (!result) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.VISIT_DETAILS_OPTION_UPDATED,
    `Old option ${JSON.stringify(result.before)} New option ${JSON.stringify(result.after)} for "${field.name}" visit details field.`,
    (transaction) =>
      visitDetailsRepository.updateById(id, { options: result.options }, transaction),
  );
}

/** Reorders the options. `values` must list every existing option exactly once. */
export async function updateOptionOrder(
  id: number,
  values: string[],
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  const next = reorderOptions(configurableOptions(field), values);
  if (!next) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.VISIT_DETAILS_OPTION_ORDER_UPDATED,
    `Reordered the options of "${field.name}" visit details field.`,
    (transaction) => visitDetailsRepository.updateById(id, { options: next }, transaction),
  );
}

/**
 * Discard Changes: the fields back to the last published version, or to the seeded ones
 * before the first publish (see `discardSectionChanges`).
 */
export async function discardChanges(actor: AuditActor): Promise<void> {
  await discardSectionChanges(
    VISIT_DETAILS_BUNDLE_KEY,
    buildBundleValue,
    actor,
    'Discarded the unpublished pregnancy details changes.',
  );
}
