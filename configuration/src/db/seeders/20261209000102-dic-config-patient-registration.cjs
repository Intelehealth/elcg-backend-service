'use strict';

const { toBundleRegistration } = require('../seed-data/patient-registration.cjs');

/**
 * The bundle's `screens.registration` entry, unpublished, so the next publish ships the
 * default registration. @type {import('sequelize-cli').Migration}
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
