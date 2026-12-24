'use strict';

const {
  STAGE4_SECTIONS,
  STAGE4_DEFAULTS,
  toBundleStage4,
} = require('../seed-data/stage4.cjs');
const { toBaseline } = require('../seed-data/baseline.cjs');

/**
 * The bundle's `screens.stage4` entry, unpublished, so the next publish ships the default
 * Stage 4 form.
 * Its baseline, the seeded rows, is what Discard Changes goes back to before the first
 * publish. @type {import('sequelize-cli').Migration}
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
        baseline: toBaseline(STAGE4_SECTIONS, STAGE4_DEFAULTS),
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
