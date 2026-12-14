'use strict';

const { toBundleStage3 } = require('../seed-data/stage3.cjs');

/**
 * The bundle's `screens.stage3` entry, unpublished, so the next publish ships the default
 * Stage 3 form. @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const value = JSON.stringify(toBundleStage3());
    await queryInterface.bulkInsert('dic_config', [
      {
        key: 'screens.stage3',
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
    await queryInterface.bulkDelete('dic_config', { key: 'screens.stage3' });
  },
};
