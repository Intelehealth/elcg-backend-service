'use strict';

const {
  PATIENT_REGISTRATION_SECTIONS,
  PATIENT_REGISTRATION_DEFAULTS,
  toBundleRegistration,
} = require('../seed-data/patient-registration.cjs');
const { toBaseline } = require('../seed-data/baseline.cjs');

/**
 * The bundle's `screens.registration` entry, unpublished, so the next publish ships the
 * default registration.
 * Its baseline, the seeded rows, is what Discard Changes goes back to before the first
 * publish. @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const value = JSON.stringify(toBundleRegistration());
    await queryInterface.bulkInsert('dic_config', [
      {
        key: 'screens.registration',
        value,
        type: 'json',
        default_value: value,
        baseline: toBaseline(PATIENT_REGISTRATION_SECTIONS, PATIENT_REGISTRATION_DEFAULTS),
        published: false,
        created_at: now,
        updated_at: now,
      },
    ]);
  },
  async down(queryInterface) {
    await queryInterface.bulkDelete('dic_config', { key: 'screens.registration' });
  },
};
