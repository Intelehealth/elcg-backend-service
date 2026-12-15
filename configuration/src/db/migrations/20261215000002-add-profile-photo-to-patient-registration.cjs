'use strict';

/**
 * Profile Photo for patient registration (the admin design's first Personal row), and
 * `sort_order` to render the fields in: new rows get the next id, so ordering by id would
 * put the photo last on a database seeded before this migration.
 *
 * On such a database this sets `sort_order` in the order below, adds the `profilePhoto` row
 * and adds the field to the bundle's `screens.registration` entry (marked unpublished, so
 * the next publish ships it). On a new database the tables are still empty here; the
 * seeders write the field and the order.
 *
 * The order and the field are written out here rather than read from the seed data, so
 * this migration does the same thing whatever the seed data becomes.
 *
 * @type {import('sequelize-cli').Migration}
 */
const FIELD_ORDER = [
  'profilePhoto',
  'firstName',
  'middleName',
  'lastName',
  'gender',
  'dateOfBirth',
  'age',
  'mobileNumber',
  'alternateMobileNumber',
  'country',
  'province',
  'district',
  'villageTownCity',
  'addressLine1',
  'addressLine2',
  'postalCode',
];

const PROFILE_PHOTO = {
  key: 'profilePhoto',
  name: 'Profile Photo',
  section: 'personal',
  label: { en: 'Profile Photo' },
  inputType: 'Image upload',
  isEnabled: true,
  isMandatory: false,
  isEditable: true,
  isLocked: false,
};

/** The field as the service publishes it. */
const PUBLISHED_PROFILE_PHOTO = {
  key: PROFILE_PHOTO.key,
  label: PROFILE_PHOTO.label,
  inputType: PROFILE_PHOTO.inputType,
  isEnabled: PROFILE_PHOTO.isEnabled,
  isMandatory: PROFILE_PHOTO.isMandatory,
  isEditable: PROFILE_PHOTO.isEditable,
};

const BUNDLE_KEY = 'screens.registration';

/** A stored `screens.registration` entry (JSON string) with its personal fields changed. */
function changePersonalFields(stored, change) {
  if (stored === null || stored === undefined) return stored;
  const entry = JSON.parse(stored);
  for (const section of entry.sections ?? []) {
    if (section.key === PROFILE_PHOTO.section) section.fields = change(section.fields ?? []);
  }
  return JSON.stringify(entry);
}

const addPhoto = (fields) =>
  fields.some((f) => f.key === PROFILE_PHOTO.key) ? fields : [PUBLISHED_PROFILE_PHOTO, ...fields];
const removePhoto = (fields) => fields.filter((f) => f.key !== PROFILE_PHOTO.key);

/** Everything but the column change; exported for the migration's test (SQLite cannot drop it). */
async function addData(queryInterface) {
  await queryInterface.sequelize.transaction(async (transaction) => {
    const query = (sql, replacements) =>
      queryInterface.sequelize.query(sql, { replacements, transaction });

    const [fields] = await query('SELECT `key` FROM mst_patient_registration', []);
    if (fields.length === 0) return;

    if (!fields.some((f) => f.key === PROFILE_PHOTO.key)) {
      const now = new Date();
      await queryInterface.bulkInsert(
        'mst_patient_registration',
        [
          {
            name: PROFILE_PHOTO.name,
            key: PROFILE_PHOTO.key,
            section: PROFILE_PHOTO.section,
            input_type: PROFILE_PHOTO.inputType,
            is_hierarchy_level: false,
            is_mandatory: PROFILE_PHOTO.isMandatory,
            is_editable: PROFILE_PHOTO.isEditable,
            is_enabled: PROFILE_PHOTO.isEnabled,
            is_locked: PROFILE_PHOTO.isLocked,
            label: JSON.stringify(PROFILE_PHOTO.label),
            platform: 'Mobile',
            created_at: now,
            updated_at: now,
          },
        ],
        { transaction },
      );
    }
    for (const [index, key] of FIELD_ORDER.entries()) {
      await query('UPDATE mst_patient_registration SET sort_order = ? WHERE `key` = ?', [
        index + 1,
        key,
      ]);
    }

    const [entries] = await query(
      'SELECT id, value, default_value FROM dic_config WHERE `key` = ?',
      [BUNDLE_KEY],
    );
    for (const entry of entries) {
      const value = changePersonalFields(entry.value, addPhoto);
      if (value === entry.value) continue;
      await query(
        'UPDATE dic_config SET value = ?, default_value = ?, published = ? WHERE id = ?',
        [value, changePersonalFields(entry.default_value, addPhoto), false, entry.id],
      );
    }
  });
}

async function removeData(queryInterface) {
  await queryInterface.sequelize.transaction(async (transaction) => {
    const query = (sql, replacements) =>
      queryInterface.sequelize.query(sql, { replacements, transaction });
    await query('DELETE FROM mst_patient_registration WHERE `key` = ?', [PROFILE_PHOTO.key]);
    const [entries] = await query(
      'SELECT id, value, default_value FROM dic_config WHERE `key` = ?',
      [BUNDLE_KEY],
    );
    for (const entry of entries) {
      await query('UPDATE dic_config SET value = ?, default_value = ? WHERE id = ?', [
        changePersonalFields(entry.value, removePhoto),
        changePersonalFields(entry.default_value, removePhoto),
        entry.id,
      ]);
    }
  });
}

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('mst_patient_registration', 'sort_order', {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0,
      after: 'section',
    });
    await addData(queryInterface);
  },
  async down(queryInterface) {
    await removeData(queryInterface);
    await queryInterface.removeColumn('mst_patient_registration', 'sort_order');
  },
  addData,
  removeData,
};
