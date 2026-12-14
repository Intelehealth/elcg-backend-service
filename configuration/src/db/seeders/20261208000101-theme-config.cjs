'use strict';

const { THEME_CONFIG_DEFAULTS, toStoredValue } = require('../seed-data/theme-config.cjs');

/** Default branding rows. See `seed-data/theme-config.cjs`. @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    await queryInterface.bulkInsert(
      'theme_config',
      THEME_CONFIG_DEFAULTS.map(({ key, value, platform }) => ({
        key,
        value: toStoredValue(value),
        default_value: toStoredValue(value),
        platform,
        created_at: now,
        updated_at: now,
      })),
    );
  },
  async down(queryInterface) {
    await queryInterface.bulkDelete('theme_config', {
      key: THEME_CONFIG_DEFAULTS.map(({ key }) => key),
    });
  },
};
