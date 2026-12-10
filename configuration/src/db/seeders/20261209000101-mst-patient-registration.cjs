'use strict';

const { PATIENT_REGISTRATION_DEFAULTS } = require('../seed-data/patient-registration.cjs');

/** Default registration fields. See `seed-data/patient-registration.cjs`. @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    await queryInterface.bulkInsert(
      'mst_patient_registration',
      PATIENT_REGISTRATION_DEFAULTS.map((f) => ({
        name: f.name,
        key: f.key,
        section: f.section,
        is_mandatory: f.isMandatory,
        is_editable: f.isEditable,
        is_enabled: f.isEnabled,
        is_locked: f.isLocked,
        validations: f.validations === null ? null : JSON.stringify(f.validations),
        label: JSON.stringify(f.label),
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
  },
};
