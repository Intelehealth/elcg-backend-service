'use strict';

const { FEATURE_DEFAULTS } = require('../seed-data/features.cjs');

/** Default features. See `seed-data/features.cjs`. @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    await queryInterface.bulkInsert(
      'mst_feature',
      FEATURE_DEFAULTS.map((f) => ({
        key: f.key,
        name: f.name,
        is_enabled: f.isEnabled,
        settings: f.settings === null ? null : JSON.stringify(f.settings),
        platform: f.platform,
        created_at: now,
        updated_at: now,
      })),
    );
  },
  async down(queryInterface) {
    await queryInterface.bulkDelete('mst_feature', {
      key: FEATURE_DEFAULTS.map(({ key }) => key),
    });
  },
};
