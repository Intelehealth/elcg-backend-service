import { Transaction } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { HttpError } from '@/middleware/error-handler';
import * as stage3Repository from '@/modules/stage3/stage3.repository';
import * as configRepository from '@/modules/config/config.repository';
import { discardSectionChanges } from '@/modules/config/config.service';
import * as auditTrailRepository from '@/modules/audit-trail/audit-trail.repository';
import { AUDIT_ACTIVITY, type AuditActivity } from '@/modules/audit-trail/audit-trail.model';
import { canonicalJson } from '@/utils/canonical-json';
import { nestChildren } from '@/utils/dependent-fields';
import { assertActiveLanguages, type Label } from '@/utils/label';
import {
  changeOption,
  reorderOptions,
  type FieldOption,
  type OptionChange,
} from '@/utils/field-options';
import {
  CANT_UPDATE_ENABLED_IF_LOCKED,
  CANT_UPDATE_IF_FOLLOWS_PARENT,
  CANT_UPDATE_MANDATORY_IF_LOCKED,
  FIELD_NOT_FOUND,
  OPTION_RULES,
  STAGE3_BUNDLE_KEY,
} from '@/modules/stage3/stage3.dto';
import type { AuditActor } from '@/modules/audit-trail/audit-trail.repository';
import type { Stage3Field, Stage3Section } from '@/modules/stage3/stage3.model';
import type {
  OptionRule,
  Stage3,
  Stage3AdminField,
  Stage3FieldItem,
} from '@/modules/stage3/stage3.dto';

/** A field as published, in the config's property order. */
function toField(row: Stage3Field): Stage3FieldItem {
  const field: Stage3FieldItem = {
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

function toAdminField(row: Stage3Field): Stage3AdminField {
  return {
    id: row.id,
    name: row.name,
    ...toField(row),
    isLocked: Boolean(row.isLocked),
    isMandatoryLocked: Boolean(row.isMandatoryLocked),
    followsParent: Boolean(row.followsParent),
    optionRule: (row.options && OPTION_RULES[row.key]) || null,
    parentKey: row.parentKey ?? null,
    parentValue: row.parentValue ?? null,
    platform: row.platform,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The fields grouped into their sections, both in seed order. */
function toStage3<F extends Stage3FieldItem>(
  sections: Stage3Section[],
  rows: Stage3Field[],
  toItem: (row: Stage3Field) => F,
): Stage3<F> {
  return {
    sections: sections.map((section) => ({
      key: section.key,
      label: section.label ?? null,
      isEnabled: Boolean(section.isEnabled),
      ...(section.settings ?? {}),
      fields: nestChildren(
        rows
          .filter((row) => row.section === section.key)
          .map((row) => ({
            link: { parentKey: row.parentKey ?? null, parentValue: row.parentValue ?? null },
            item: toItem(row),
          })),
      ),
    })),
  };
}

async function findFieldOrThrow(id: number): Promise<Stage3Field> {
  const field = await stage3Repository.findFieldById(id);
  if (!field) {
    throw new HttpError(404, 'FIELD_NOT_FOUND', FIELD_NOT_FOUND);
  }
  return field;
}

/** "Other (specify)"-style fields: their parent answer decides whether they show. */
function assertNotFollowingParent(field: Stage3Field): void {
  if (field.followsParent) {
    throw new HttpError(400, 'FIELD_FOLLOWS_PARENT', CANT_UPDATE_IF_FOLLOWS_PARENT);
  }
}

/**
 * The bundle's `screens.stage3` entry as the tables give it now (JSON text).
 */
export async function buildBundleValue(transaction?: Transaction): Promise<string> {
  const [sections, rows] = await Promise.all([
    stage3Repository.findAllSections(transaction),
    stage3Repository.findAllFields(transaction),
  ]);
  return JSON.stringify(toStage3(sections, rows, toField));
}

/**
 * Applies a change, rewrites the bundle's `screens.stage3` entry (unpublished) and writes
 * the audit entry, all in one transaction.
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
      STAGE3_BUNDLE_KEY,
      await buildBundleValue(transaction),
      transaction,
    );
    await auditTrailRepository.record(actor, activity, description, transaction);
  });
}

/** Stage 3 as published, each field with its admin details (`id`, locks, option rule, …). */
export async function getAll(): Promise<Stage3<Stage3AdminField>> {
  const [sections, rows] = await Promise.all([
    stage3Repository.findAllSections(),
    stage3Repository.findAllFields(),
  ]);
  return toStage3(sections, rows, toAdminField);
}

/** Shows or hides a field. Locked and follows-parent fields cannot change. */
export async function updateIsEnabled(
  id: number,
  isEnabled: boolean,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  assertNotFollowingParent(field);
  if (field.isLocked) {
    throw new HttpError(400, 'FIELD_LOCKED', CANT_UPDATE_ENABLED_IF_LOCKED);
  }
  if (Boolean(field.isEnabled) === isEnabled) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.STAGE3_FIELD_STATUS_UPDATED,
    `${isEnabled ? 'Enabled' : 'Disabled'} "${field.name}" stage 3 field.`,
    (transaction) => stage3Repository.updateFieldById(id, { isEnabled }, transaction),
  );
}

/** Makes a field mandatory or optional. Mandatory-locked and follows-parent fields cannot. */
export async function updateIsMandatory(
  id: number,
  isMandatory: boolean,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  assertNotFollowingParent(field);
  if (field.isMandatoryLocked) {
    throw new HttpError(400, 'FIELD_LOCKED', CANT_UPDATE_MANDATORY_IF_LOCKED);
  }
  if (Boolean(field.isMandatory) === isMandatory) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.STAGE3_FIELD_MANDATORY_STATUS_UPDATED,
    `"${field.name}" stage 3 field marked as ${isMandatory ? 'mandatory' : 'not mandatory'}.`,
    (transaction) => stage3Repository.updateFieldById(id, { isMandatory }, transaction),
  );
}

/**
 * Whether a saved answer can be changed later. Not limited by the locks, as in patient
 * registration. Follows-parent fields cannot: they go with their parent answer.
 */
export async function updateIsEditable(
  id: number,
  isEditable: boolean,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  assertNotFollowingParent(field);
  if (Boolean(field.isEditable) === isEditable) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.STAGE3_FIELD_EDITABLE_STATUS_UPDATED,
    `"${field.name}" stage 3 field marked as ${isEditable ? 'editable' : 'not editable'}.`,
    (transaction) => stage3Repository.updateFieldById(id, { isEditable }, transaction),
  );
}

/** Replaces a field's label per language; every field's label can change. */
export async function updateLabel(id: number, label: Label, actor: AuditActor): Promise<void> {
  const field = await findFieldOrThrow(id);
  await assertActiveLanguages(label);
  if (canonicalJson(label) === canonicalJson(field.label)) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.STAGE3_FIELD_LABEL_UPDATED,
    `Old label ${JSON.stringify(field.label)} New label ${JSON.stringify(label)} for "${field.name}" stage 3 field.`,
    (transaction) => stage3Repository.updateFieldById(id, { label }, transaction),
  );
}

/** The field's options and what may be done with them; refuses fields with fixed options. */
function configurableOptions(field: Stage3Field): { options: FieldOption[]; rule: OptionRule } {
  const rule = OPTION_RULES[field.key];
  if (!rule || !field.options) {
    throw new HttpError(
      400,
      'OPTIONS_NOT_CONFIGURABLE',
      `"${field.name}" options cannot be changed`,
    );
  }
  return { options: field.options, rule };
}

/**
 * Relabels one existing option, or shows / hides it where the field's rule allows. At
 * least one option stays shown.
 */
export async function updateOption(
  id: number,
  change: OptionChange,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  const { options, rule } = configurableOptions(field);
  const result = changeOption(options, change, field.name);
  if (change.label) await assertActiveLanguages(change.label);
  if (!result) return;

  if (result.after.isEnabled !== result.before.isEnabled && !rule.hide) {
    throw new HttpError(
      400,
      'OPTION_HIDE_NOT_ALLOWED',
      `"${field.name}" options can be relabelled only`,
    );
  }
  if (!result.options.some((option) => option.isEnabled)) {
    throw new HttpError(400, 'LAST_OPTION', `"${field.name}" needs at least one option shown`);
  }

  await saveChange(
    actor,
    AUDIT_ACTIVITY.STAGE3_OPTION_UPDATED,
    `Old option ${JSON.stringify(result.before)} New option ${JSON.stringify(result.after)} for "${field.name}" stage 3 field.`,
    (transaction) => stage3Repository.updateFieldById(id, { options: result.options }, transaction),
  );
}

/** Reorders the options where the field's rule allows. */
export async function updateOptionOrder(
  id: number,
  values: string[],
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  const { options, rule } = configurableOptions(field);
  if (!rule.reorder) {
    throw new HttpError(
      400,
      'OPTION_REORDER_NOT_ALLOWED',
      `"${field.name}" options cannot be reordered`,
    );
  }
  const next = reorderOptions(options, values);
  if (!next) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.STAGE3_OPTION_ORDER_UPDATED,
    `Reordered the options of "${field.name}" stage 3 field.`,
    (transaction) => stage3Repository.updateFieldById(id, { options: next }, transaction),
  );
}

/**
 * Discard Changes: the fields back to the last published version, or to the seeded ones
 * before the first publish (see `discardSectionChanges`).
 */
export async function discardChanges(actor: AuditActor): Promise<void> {
  await discardSectionChanges(
    STAGE3_BUNDLE_KEY,
    buildBundleValue,
    actor,
    'Discarded the unpublished Stage 3 changes.',
  );
}
