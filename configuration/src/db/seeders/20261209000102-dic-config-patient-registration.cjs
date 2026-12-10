'use strict';

const { toBundlePatientRegistration } = require('../seed-data/patient-registration.cjs');

/**
 * The bundle's `patientRegistration` entry, unpublished, so the next publish ships the
 * default registration fields. @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const value = JSON.stringify(toBundlePatientRegistration());
    await queryInterface.bulkInsert('dic_config', [
      {
        key: 'patientRegistration',
        value,
        type: 'json',
        default_value: value,
        published: false,
        created_at: now,
        updated_at: now,
      },
    ]);
  },
  async down(queryInterface) {
    await queryInterface.bulkDelete('dic_config', { key: 'patientRegistration' });
  },
};
