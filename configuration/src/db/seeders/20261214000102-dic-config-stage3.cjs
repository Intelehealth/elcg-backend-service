'use strict';

const {
  STAGE3_SECTIONS,
  STAGE3_DEFAULTS,
  toBundleStage3,
} = require('../seed-data/stage3.cjs');
const { toBaseline } = require('../seed-data/baseline.cjs');

/**
 * The bundle's `screens.stage3` entry, unpublished, so the next publish ships the default
 * Stage 3 form.
 * Its baseline, the seeded rows, is what Discard Changes goes back to before the first
 * publish. @type {import('sequelize-cli').Migration}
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
        baseline: toBaseline(STAGE3_SECTIONS, STAGE3_DEFAULTS),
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
