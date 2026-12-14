'use strict';

const { toBundleVisitDetails } = require('../seed-data/visit-details.cjs');

/**
 * The bundle's `screens.visitDetails` entry, unpublished, so the next publish ships the
 * default visit details. @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const value = JSON.stringify(toBundleVisitDetails());
    await queryInterface.bulkInsert('dic_config', [
      {
        key: 'screens.visitDetails',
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
    await queryInterface.bulkDelete('dic_config', { key: 'screens.visitDetails' });
  },
};
