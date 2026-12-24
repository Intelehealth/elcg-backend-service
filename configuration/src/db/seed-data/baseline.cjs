'use strict';

/**
 * A field section's baseline (`dic_config.baseline`): what Discard Changes puts its rows
 * back to. The seeders store the seeded rows; each publish then stores the rows it shipped.
 * Only the columns an admin can change are kept (null where a row or table has none), each
 * row named by its key (fields by section and key), so the baseline still fits after the
 * tables are seeded again.
 *
 * Mirrors `snapshotRows` in `src/modules/config/section-tables.ts`; the module tests
 * check the two agree.
 */

const SECTION_COLUMNS = ['label', 'isEnabled', 'settings'];
const FIELD_COLUMNS = [
  'label',
  'isEnabled',
  'isMandatory',
  'isEditable',
  'validation',
  'options',
  'settings',
];

function pick(item, columns) {
  const out = {};
  for (const column of columns) out[column] = item[column] ?? null;
  return out;
}

/** The baseline JSON text for seeded `sections` and `fields`. */
function toBaseline(sections, fields) {
  return JSON.stringify({
    sections: sections.map((s) => ({ key: s.key, ...pick(s, SECTION_COLUMNS) })),
    fields: fields.map((f) => ({ section: f.section, key: f.key, ...pick(f, FIELD_COLUMNS) })),
  });
}

module.exports = { SECTION_COLUMNS, FIELD_COLUMNS, toBaseline };
