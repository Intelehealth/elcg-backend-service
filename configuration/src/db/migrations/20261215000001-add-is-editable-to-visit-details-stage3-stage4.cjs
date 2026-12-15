'use strict';

/**
 * `isEditable` for visit details, Stage 3 and Stage 4 fields: whether a saved answer can be
 * changed later, as patient registration has it. Every field starts editable.
 *
 * On a database seeded before this migration, the bundle entries (`dic_config`) are
 * rewritten too, so they publish `isEditable: true` after `isMandatory` as the services
 * now build them. Their `published` flag is left as it is: the apps already read a missing
 * `isEditable` as editable, so the published bundle means the same. On a new database the
 * entries do not exist yet; the seeders write them with `isEditable`.
 *
 * @type {import('sequelize-cli').Migration}
 */
const TABLES = ['mst_visit_details', 'mst_stage3', 'mst_stage4'];

/** `screens.visitDetails` has `fields`; the two stages have `sections[].fields`. */
const BUNDLE_KEYS = ['screens.visitDetails', 'screens.stage3', 'screens.stage4'];

/**
 * The field with `isEditable` right after `isMandatory` (property order is published): its
 * own value if it has one, otherwise `true`.
 */
function withIsEditable(field) {
  const isEditable = typeof field.isEditable === 'boolean' ? field.isEditable : true;
  const out = {};
  for (const [name, value] of Object.entries(field)) {
    if (name === 'isEditable') continue;
    out[name] = value;
    if (name === 'isMandatory') out.isEditable = isEditable;
  }
  if (!('isEditable' in out)) out.isEditable = isEditable;
  return out;
}

function withoutIsEditable(field) {
  const { isEditable: _dropped, ...rest } = field;
  return rest;
}

/** One stored entry (a JSON string) with every field passed through `change`. */
function rewrite(stored, change) {
  if (stored === null || stored === undefined) return stored;
  const entry = JSON.parse(stored);
  if (Array.isArray(entry.fields)) {
    entry.fields = entry.fields.map(change);
  }
  if (Array.isArray(entry.sections)) {
    entry.sections = entry.sections.map((section) => ({
      ...section,
      fields: (section.fields ?? []).map(change),
    }));
  }
  return JSON.stringify(entry);
}

async function rewriteBundleEntries(queryInterface, change) {
  await queryInterface.sequelize.transaction(async (transaction) => {
    const [rows] = await queryInterface.sequelize.query(
      'SELECT id, value, default_value FROM dic_config WHERE `key` IN (?)',
      { replacements: [BUNDLE_KEYS], transaction },
    );
    for (const row of rows) {
      await queryInterface.sequelize.query(
        'UPDATE dic_config SET value = ?, default_value = ? WHERE id = ?',
        {
          replacements: [rewrite(row.value, change), rewrite(row.default_value, change), row.id],
          transaction,
        },
      );
    }
  });
}

module.exports = {
  async up(queryInterface, Sequelize) {
    for (const table of TABLES) {
      await queryInterface.addColumn(table, 'is_editable', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true,
        after: 'is_mandatory',
      });
    }
    await rewriteBundleEntries(queryInterface, withIsEditable);
  },
  async down(queryInterface) {
    await rewriteBundleEntries(queryInterface, withoutIsEditable);
    for (const table of TABLES) {
      await queryInterface.removeColumn(table, 'is_editable');
    }
  },
  /* For the migration's test, which runs the data step only (SQLite cannot drop these columns). */
  rewriteBundleEntries,
  withIsEditable,
  withoutIsEditable,
};
