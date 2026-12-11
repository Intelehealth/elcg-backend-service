'use strict';

const { toBundleFeatures } = require('../seed-data/features.cjs');

/**
 * The bundle's `features` entry, unpublished, so the next publish ships the default
 * features. @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const value = JSON.stringify(toBundleFeatures());
    await queryInterface.bulkInsert('dic_config', [
      {
        key: 'features',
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
    await queryInterface.bulkDelete('dic_config', { key: 'features' });
  },
};
