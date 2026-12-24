'use strict';

const {
  VISIT_DETAILS_SECTIONS,
  VISIT_DETAILS_DEFAULTS,
  toBundleVisitDetails,
} = require('../seed-data/visit-details.cjs');
const { toBaseline } = require('../seed-data/baseline.cjs');

/**
 * The bundle's `screens.visitDetails` entry, unpublished, so the next publish ships the
 * default visit details.
 * Its baseline, the seeded rows, is what Discard Changes goes back to before the first
 * publish. @type {import('sequelize-cli').Migration}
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
        baseline: toBaseline(VISIT_DETAILS_SECTIONS, VISIT_DETAILS_DEFAULTS),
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
