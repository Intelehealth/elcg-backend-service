'use strict';

/**
 * The eZazi Phase 1 config contract: `phase1-config.json` is an unchanged copy of
 * 'Phase 1 Config Response- Final -17-12-2026 RN.json'. Every seeded value the apps see
 * (labels, input types, validation, settings, options, flags, features) comes from it; the
 * seed files add only what admins see (names, locks, grouping).
 *
 * Not taken from it: `version` (each publish numbers the bundle), `publishedAt` /
 * `publishedBy` (set by each publish), `locale` (the languages come from master data,
 * Nepali included) and `profile` / `schemaVersion` (constants in the config module).
 */
const PHASE1_CONFIG = require('./phase1-config.json');

/**
 * A published field as table columns: `key`, `label`, `inputType`, the flags,
 * `validation`, `options` (without their `children`) and `settings` (every other property,
 * in the config's order). `isEditable` is null when the config does not give one.
 */
function toColumns(field) {
  const {
    key,
    label,
    inputType,
    isEnabled,
    isMandatory,
    isEditable,
    validation,
    options,
    ...settings
  } = field;
  return {
    key,
    label,
    inputType,
    isEnabled,
    isMandatory,
    isEditable: isEditable === undefined ? null : isEditable,
    validation: validation || null,
    options: options ? options.map(({ children, ...option }) => option) : null, // eslint-disable-line no-unused-vars
    settings: Object.keys(settings).length ? settings : null,
  };
}

/**
 * Every field of a published field list as columns, depth first: a field, then the fields
 * nested under its options, each with `parentKey` (the parent field) and `parentValue` (the
 * option that reveals it); nulls at the top level.
 */
function flattenFields(fields, parentKey = null, parentValue = null) {
  return fields.flatMap((field) => [
    { ...toColumns(field), parentKey, parentValue },
    ...(field.options || []).flatMap((option) =>
      flattenFields(option.children || [], field.key, option.value),
    ),
  ]);
}

/**
 * Puts each published field under its parent's option (`options[].children`), the way the
 * services do, and returns the top-level fields in order. `entries` is one section's
 * `{ item, parentKey, parentValue }` in field order; children keep that order. A field whose
 * parent or option is missing stays at the top level. Option lists are copied before
 * children are added, so the inputs are not changed.
 */
function nestChildren(entries) {
  const byKey = new Map(entries.map((entry) => [entry.item.key, entry.item]));
  const copied = new Set();
  const top = [];
  for (const { item, parentKey, parentValue } of entries) {
    const parent = parentKey ? byKey.get(parentKey) : undefined;
    const index =
      parent && parent.options ? parent.options.findIndex((o) => o.value === parentValue) : -1;
    if (index < 0) {
      top.push(item);
      continue;
    }
    if (!copied.has(parent)) {
      parent.options = parent.options.map((option) => ({ ...option }));
      copied.add(parent);
    }
    const option = parent.options[index];
    option.children = [...(option.children || []), item];
  }
  return top;
}

/** A section's own properties besides `key`, `label`, `isEnabled` and its field lists. */
function sectionSettings(section) {
  const { key, label, isEnabled, fields, addressHierarchy, ...settings } = section; // eslint-disable-line no-unused-vars
  return Object.keys(settings).length ? settings : null;
}

module.exports = { PHASE1_CONFIG, flattenFields, nestChildren, sectionSettings };
