'use strict';

const { STAGE4_SECTIONS, STAGE4_DEFAULTS } = require('../seed-data/stage4.cjs');

const json = (value) => (value === null || value === undefined ? null : JSON.stringify(value));

/** Default Stage 4 sections and fields. See `seed-data/stage4.cjs`. @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    await queryInterface.bulkInsert(
      'mst_stage4_section',
      STAGE4_SECTIONS.map((s) => ({
        key: s.key,
        label: json(s.label),
        is_enabled: s.isEnabled,
        settings: json(s.settings),
        created_at: now,
        updated_at: now,
      })),
    );
    await queryInterface.bulkInsert(
      'mst_stage4',
      STAGE4_DEFAULTS.map((f) => ({
        name: f.name,
        key: f.key,
        section: f.section,
        input_type: f.inputType,
        is_mandatory: f.isMandatory,
        is_editable: f.isEditable,
        is_enabled: f.isEnabled,
        is_locked: f.isLocked,
        is_mandatory_locked: f.isMandatoryLocked,
        follows_parent: f.followsParent,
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
    await queryInterface.bulkDelete('mst_stage4', {
      section: STAGE4_SECTIONS.map(({ key }) => key),
    });
    await queryInterface.bulkDelete('mst_stage4_section', {
      key: STAGE4_SECTIONS.map(({ key }) => key),
    });
  },
};
