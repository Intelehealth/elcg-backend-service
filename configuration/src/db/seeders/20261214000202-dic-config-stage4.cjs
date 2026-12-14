'use strict';

const { toBundleStage4 } = require('../seed-data/stage4.cjs');

/**
 * The bundle's `screens.stage4` entry, unpublished, so the next publish ships the default
 * Stage 4 form. @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const value = JSON.stringify(toBundleStage4());
    await queryInterface.bulkInsert('dic_config', [
      {
        key: 'screens.stage4',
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
    await queryInterface.bulkDelete('dic_config', { key: 'screens.stage4' });
  },
};
