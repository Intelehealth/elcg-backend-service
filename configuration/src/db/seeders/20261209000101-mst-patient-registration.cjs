'use strict';

const {
  PATIENT_REGISTRATION_SECTIONS,
  PATIENT_REGISTRATION_DEFAULTS,
} = require('../seed-data/patient-registration.cjs');

const json = (value) => (value === null || value === undefined ? null : JSON.stringify(value));

/** Default registration sections and fields. See `seed-data/patient-registration.cjs`. @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    await queryInterface.bulkInsert(
      'mst_patient_registration_section',
      PATIENT_REGISTRATION_SECTIONS.map((s) => ({
        key: s.key,
        label: json(s.label),
        is_enabled: s.isEnabled,
        is_locked: s.isLocked,
        created_at: now,
        updated_at: now,
      })),
    );
    await queryInterface.bulkInsert(
      'mst_patient_registration',
      PATIENT_REGISTRATION_DEFAULTS.map((f) => ({
        name: f.name,
        key: f.key,
        section: f.section,
        sort_order: f.sortOrder,
        input_type: f.inputType,
        is_hierarchy_level: f.isHierarchyLevel,
        is_mandatory: f.isMandatory,
        is_editable: f.isEditable,
        is_enabled: f.isEnabled,
        is_locked: f.isLocked,
        validation: json(f.validation),
        options: json(f.options),
        settings: json(f.settings),
        label: json(f.label),
        platform: f.platform,
        created_at: now,
        updated_at: now,
      })),
    );
  },
  async down(queryInterface) {
    await queryInterface.bulkDelete('mst_patient_registration', {
      key: PATIENT_REGISTRATION_DEFAULTS.map(({ key }) => key),
    });
    await queryInterface.bulkDelete('mst_patient_registration_section', {
      key: PATIENT_REGISTRATION_SECTIONS.map(({ key }) => key),
    });
  },
};
