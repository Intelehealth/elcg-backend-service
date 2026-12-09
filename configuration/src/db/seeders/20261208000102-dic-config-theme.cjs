'use strict';

const { toBundleThemeConfig } = require('../seed-data/theme-config.cjs');

/**
 * The bundle's `theme_config` entry, unpublished, so the first publish ships the
 * default branding. @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const value = JSON.stringify(toBundleThemeConfig());
    await queryInterface.bulkInsert('dic_config', [
      {
        key: 'theme_config',
        value,
        type: 'array',
        default_value: value,
        published: false,
        created_at: now,
        updated_at: now,
      },
    ]);
  },
  async down(queryInterface) {
    await queryInterface.bulkDelete('dic_config', { key: 'theme_config' });
  },
};
