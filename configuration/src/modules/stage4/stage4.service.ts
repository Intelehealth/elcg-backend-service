import { Transaction } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { HttpError } from '@/middleware/error-handler';
import * as stage4Repository from '@/modules/stage4/stage4.repository';
import * as configRepository from '@/modules/config/config.repository';
import { discardSectionChanges } from '@/modules/config/config.service';
import * as auditTrailRepository from '@/modules/audit-trail/audit-trail.repository';
import { AUDIT_ACTIVITY, type AuditActivity } from '@/modules/audit-trail/audit-trail.model';
import { canonicalJson } from '@/utils/canonical-json';
import { nestChildren } from '@/utils/dependent-fields';
import { assertActiveLanguages, type Label } from '@/utils/label';
import { changeOption, type OptionChange } from '@/utils/field-options';
import {
  STORED_TEMPERATURE_UNIT,
  convertTemperatureText,
  fromStored,
  toStored,
  type TemperatureUnit,
} from '@/utils/temperature';
import * as localeRepository from '@/modules/locale/locale.repository';
import {
  CANT_UPDATE_ENABLED_IF_LOCKED,
  CANT_UPDATE_IF_FOLLOWS_PARENT,
  CANT_UPDATE_MANDATORY_IF_LOCKED,
  FIELD_NOT_FOUND,
  OPTION_RULES,
  STAGE4_BUNDLE_KEY,
  fieldRef,
  guardrailFor,
  rangeValidationSchema,
} from '@/modules/stage4/stage4.dto';
import type { AuditActor } from '@/modules/audit-trail/audit-trail.repository';
import type { Stage4Field, Stage4Section } from '@/modules/stage4/stage4.model';
import type {
  FieldValidation,
  Stage4,
  Stage4AdminField,
  Stage4FieldItem,
} from '@/modules/stage4/stage4.dto';

/** A label with every temperature written in it rewritten in `unit`. */
function labelIn(label: Label | null, unit: TemperatureUnit): Label | null {
  if (!label) return null;
  return Object.fromEntries(
    Object.entries(label).map(([code, text]) => [code, convertTemperatureText(text, unit)]),
  ) as Label;
}

/** A temperature field's stored (°F) validation, in `unit`. */
function temperatureValidationIn(validation: FieldValidation, unit: TemperatureUnit) {
  return {
    ...validation,
    min: fromStored(validation.min as number, unit),
    max: fromStored(validation.max as number, unit),
    unit,
  };
}

/** Temperature fields are the ones whose stored validation is in °F. */
function isTemperature(row: Stage4Field): boolean {
  return row.validation?.unit === STORED_TEMPERATURE_UNIT;
}

/**
 * A field as published, in the config's property order. Temperatures (range, alerts, input
 * type, temperatures written in labels) are given in the deployment's `unit`.
 */
function toField(row: Stage4Field, unit: TemperatureUnit): Stage4FieldItem {
  const field: Stage4FieldItem = {
    key: row.key,
    label: labelIn(row.label, unit),
    inputType: convertTemperatureText(row.inputType, unit),
    isEnabled: Boolean(row.isEnabled),
    isMandatory: Boolean(row.isMandatory),
    isEditable: Boolean(row.isEditable),
  };
  const temperature = isTemperature(row);
  if (row.validation) {
    field.validation = temperature ? temperatureValidationIn(row.validation, unit) : row.validation;
  }
  const settings = row.settings ?? {};
  const alert = settings.alert as Record<string, number | boolean> | undefined;
  Object.assign(
    field,
    temperature && alert
      ? {
          ...settings,
          alert: Object.fromEntries(
            Object.entries(alert).map(([name, value]) => [
              name,
              typeof value === 'number' ? fromStored(value, unit) : value,
            ]),
          ),
        }
      : settings,
  );
  if (row.options) {
    field.options = row.options.map((option) => ({
      ...option,
      label: labelIn(option.label, unit) as Label,
    }));
  }
  return field;
}

function toAdminField(row: Stage4Field, unit: TemperatureUnit): Stage4AdminField {
  const ref = fieldRef(row.section, row.key);
  return {
    id: row.id,
    name: row.name,
    ...toField(row, unit),
    isLocked: Boolean(row.isLocked),
    isMandatoryLocked: Boolean(row.isMandatoryLocked),
    followsParent: Boolean(row.followsParent),
    guardrail: guardrailFor(ref, unit),
    optionRule: (row.options && OPTION_RULES[ref]) || null,
    parentKey: row.parentKey ?? null,
    parentValue: row.parentValue ?? null,
    platform: row.platform,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The fields grouped into their sections, both in seed order. */
function toStage4<F extends Stage4FieldItem>(
  sections: Stage4Section[],
  rows: Stage4Field[],
  toItem: (row: Stage4Field) => F,
): Stage4<F> {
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

async function findFieldOrThrow(id: number): Promise<Stage4Field> {
  const field = await stage4Repository.findFieldById(id);
  if (!field) {
    throw new HttpError(404, 'FIELD_NOT_FOUND', FIELD_NOT_FOUND);
  }
  return field;
}

/** "Specify" / "Other" fields: their parent answer decides whether they show. */
function assertNotFollowingParent(field: Stage4Field): void {
  if (field.followsParent) {
    throw new HttpError(400, 'FIELD_FOLLOWS_PARENT', CANT_UPDATE_IF_FOLLOWS_PARENT);
  }
}

/**
 * The bundle's `screens.stage4` entry as the tables give it now (JSON text).
 * Temperatures are given in the deployment's unit.
 */
export async function buildBundleValue(transaction?: Transaction): Promise<string> {
  const [sections, rows, unit] = await Promise.all([
    stage4Repository.findAllSections(transaction),
    stage4Repository.findAllFields(transaction),
    localeRepository.findTemperatureUnit(transaction),
  ]);
  return JSON.stringify(toStage4(sections, rows, (row) => toField(row, unit)));
}

/**
 * Rewrites the bundle's `screens.stage4` entry (unpublished) in the deployment's temperature
 * unit. Also called by the locale module when the unit changes.
 */
export async function rebuildBundle(transaction: Transaction): Promise<void> {
  await configRepository.updateConfigValue(
    STAGE4_BUNDLE_KEY,
    await buildBundleValue(transaction),
    transaction,
  );
}

/**
 * Applies a change, rewrites the bundle's `screens.stage4` entry (unpublished) and writes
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
    await rebuildBundle(transaction);
    await auditTrailRepository.record(actor, activity, description, transaction);
  });
}

/** Stage 4 as published, each field with its admin details (locks, guardrail, …). */
export async function getAll(): Promise<Stage4<Stage4AdminField>> {
  const [sections, rows, unit] = await Promise.all([
    stage4Repository.findAllSections(),
    stage4Repository.findAllFields(),
    localeRepository.findTemperatureUnit(),
  ]);
  return toStage4(sections, rows, (row) => toAdminField(row, unit));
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
    AUDIT_ACTIVITY.STAGE4_FIELD_STATUS_UPDATED,
    `${isEnabled ? 'Enabled' : 'Disabled'} "${field.name}" stage 4 field.`,
    (transaction) => stage4Repository.updateFieldById(id, { isEnabled }, transaction),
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
    AUDIT_ACTIVITY.STAGE4_FIELD_MANDATORY_STATUS_UPDATED,
    `"${field.name}" stage 4 field marked as ${isMandatory ? 'mandatory' : 'not mandatory'}.`,
    (transaction) => stage4Repository.updateFieldById(id, { isMandatory }, transaction),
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
    AUDIT_ACTIVITY.STAGE4_FIELD_EDITABLE_STATUS_UPDATED,
    `"${field.name}" stage 4 field marked as ${isEditable ? 'editable' : 'not editable'}.`,
    (transaction) => stage4Repository.updateFieldById(id, { isEditable }, transaction),
  );
}

/**
 * Replaces a numeric field's entry range after checking it against the field's
 * guardrail. Temperatures are entered in the deployment's unit and stored in °F. Other
 * fields' validation is fixed.
 */
export async function updateValidation(
  id: number,
  validation: FieldValidation,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  const unit = await localeRepository.findTemperatureUnit();
  const guardrail = guardrailFor(fieldRef(field.section, field.key), unit);
  if (!guardrail) {
    throw new HttpError(
      400,
      'VALIDATION_NOT_CONFIGURABLE',
      `"${field.name}" validation cannot be changed`,
    );
  }

  const entered = rangeValidationSchema(guardrail).parse(validation) as FieldValidation;
  const temperature = isTemperature(field);
  const next = temperature
    ? {
        ...entered,
        min: toStored(entered.min as number, unit),
        max: toStored(entered.max as number, unit),
        unit: STORED_TEMPERATURE_UNIT,
      }
    : entered;
  if (canonicalJson(next) === canonicalJson(field.validation)) return;

  const before =
    temperature && field.validation
      ? temperatureValidationIn(field.validation, unit)
      : field.validation;
  await saveChange(
    actor,
    AUDIT_ACTIVITY.STAGE4_FIELD_VALIDATION_UPDATED,
    `Old validation ${JSON.stringify(before)} New validation ${JSON.stringify(entered)} for "${field.name}" stage 4 field.`,
    (transaction) => stage4Repository.updateFieldById(id, { validation: next }, transaction),
  );
}

/** Replaces a field's label per language; every field's label can change. */
export async function updateLabel(id: number, label: Label, actor: AuditActor): Promise<void> {
  const field = await findFieldOrThrow(id);
  await assertActiveLanguages(label);
  if (canonicalJson(label) === canonicalJson(field.label)) return;

  await saveChange(
    actor,
    AUDIT_ACTIVITY.STAGE4_FIELD_LABEL_UPDATED,
    `Old label ${JSON.stringify(field.label)} New label ${JSON.stringify(label)} for "${field.name}" stage 4 field.`,
    (transaction) => stage4Repository.updateFieldById(id, { label }, transaction),
  );
}

/**
 * Relabels one existing option, or shows / hides it where the field's rule allows. At
 * least one option stays shown; `isAlert` is kept.
 */
export async function updateOption(
  id: number,
  change: OptionChange,
  actor: AuditActor,
): Promise<void> {
  const field = await findFieldOrThrow(id);
  const rule = OPTION_RULES[fieldRef(field.section, field.key)];
  if (!rule || !field.options) {
    throw new HttpError(
      400,
      'OPTIONS_NOT_CONFIGURABLE',
      `"${field.name}" options cannot be changed`,
    );
  }
  const result = changeOption(field.options, change, field.name);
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
    AUDIT_ACTIVITY.STAGE4_OPTION_UPDATED,
    `Old option ${JSON.stringify(result.before)} New option ${JSON.stringify(result.after)} for "${field.name}" stage 4 field.`,
    (transaction) => stage4Repository.updateFieldById(id, { options: result.options }, transaction),
  );
}

/**
 * Discard Changes: the fields back to the last published version, or to the seeded ones
 * before the first publish (see `discardSectionChanges`).
 */
export async function discardChanges(actor: AuditActor): Promise<void> {
  await discardSectionChanges(
    STAGE4_BUNDLE_KEY,
    buildBundleValue,
    actor,
    'Discarded the unpublished Stage 4 changes.',
  );
}
