'use strict';

const { STAGE3_SECTIONS, STAGE3_DEFAULTS } = require('../seed-data/stage3.cjs');

const json = (value) => (value === null || value === undefined ? null : JSON.stringify(value));

/** Default Stage 3 sections and fields. See `seed-data/stage3.cjs`. @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    await queryInterface.bulkInsert(
      'mst_stage3_section',
      STAGE3_SECTIONS.map((s) => ({
        key: s.key,
        label: json(s.label),
        is_enabled: s.isEnabled,
        settings: json(s.settings),
        created_at: now,
        updated_at: now,
      })),
    );
    await queryInterface.bulkInsert(
      'mst_stage3',
      STAGE3_DEFAULTS.map((f) => ({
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
    await queryInterface.bulkDelete('mst_stage3', { key: STAGE3_DEFAULTS.map(({ key }) => key) });
    await queryInterface.bulkDelete('mst_stage3_section', {
      key: STAGE3_SECTIONS.map(({ key }) => key),
    });
  },
};
