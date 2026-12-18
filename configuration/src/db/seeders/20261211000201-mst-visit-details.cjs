'use strict';

const { VISIT_DETAILS_SECTIONS, VISIT_DETAILS_DEFAULTS } = require('../seed-data/visit-details.cjs');

const json = (value) => (value === null || value === undefined ? null : JSON.stringify(value));

/** Default visit details sections and fields. See `seed-data/visit-details.cjs`. @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    await queryInterface.bulkInsert(
      'mst_visit_details_section',
      VISIT_DETAILS_SECTIONS.map((s) => ({
        key: s.key,
        label: json(s.label),
        is_enabled: s.isEnabled,
        created_at: now,
        updated_at: now,
      })),
    );
    await queryInterface.bulkInsert(
      'mst_visit_details',
      VISIT_DETAILS_DEFAULTS.map((f) => ({
        name: f.name,
        key: f.key,
        section: f.section,
        input_type: f.inputType,
        is_mandatory: f.isMandatory,
        is_editable: f.isEditable,
        is_enabled: f.isEnabled,
        is_locked: f.isLocked,
        validation: json(f.validation),
        settings: json(f.settings),
        options: json(f.options),
        label: json(f.label),
        parent_key: f.parentKey,
        parent_value: f.parentValue,
        platform: f.platform,
        created_at: now,
        updated_at: now,
      })),
    );
  },
  async down(queryInterface) {
    await queryInterface.bulkDelete('mst_visit_details', {
      key: VISIT_DETAILS_DEFAULTS.map(({ key }) => key),
    });
    await queryInterface.bulkDelete('mst_visit_details_section', {
      key: VISIT_DETAILS_SECTIONS.map(({ key }) => key),
    });
  },
};
