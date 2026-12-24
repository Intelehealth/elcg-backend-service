'use strict';

const { PATIENT_REGISTRATION_SECTIONS, PATIENT_REGISTRATION_DEFAULTS } = require('../seed-data/patient-registration.cjs');
const { VISIT_DETAILS_SECTIONS, VISIT_DETAILS_DEFAULTS } = require('../seed-data/visit-details.cjs');
const { STAGE3_SECTIONS, STAGE3_DEFAULTS } = require('../seed-data/stage3.cjs');
const { STAGE4_SECTIONS, STAGE4_DEFAULTS } = require('../seed-data/stage4.cjs');
const { toBaseline } = require('../seed-data/baseline.cjs');

const BASELINES = [
  ['screens.registration', PATIENT_REGISTRATION_SECTIONS, PATIENT_REGISTRATION_DEFAULTS],
  ['screens.visitDetails', VISIT_DETAILS_SECTIONS, VISIT_DETAILS_DEFAULTS],
  ['screens.stage3', STAGE3_SECTIONS, STAGE3_DEFAULTS],
  ['screens.stage4', STAGE4_SECTIONS, STAGE4_DEFAULTS],
];

/**
 * Discard Changes for a database created before `dic_config.baseline` existed (the local
 * DB, the server's): adds the column, then gives each field section that was never
 * published its seeded rows as the baseline, what Discard goes back to before the first
 * publish. A published section gets its baseline at its next publish.
 *
 * Safe on a new database too: the create migration already has the column, and the
 * dic-config seeders already filled the baselines, so it changes nothing there.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable('dic_config');
    if (!columns.baseline) {
      await queryInterface.addColumn('dic_config', 'baseline', {
        type: Sequelize.TEXT('medium'),
        allowNull: true,
      });
    }
    for (const [key, sections, fields] of BASELINES) {
      await queryInterface.bulkUpdate(
        'dic_config',
        { baseline: toBaseline(sections, fields) },
        { key, publish_id: null, baseline: null },
      );
    }
  },

  /* The column belongs to the create migration, so it stays; only what this filled goes. */
  async down(queryInterface) {
    await queryInterface.bulkUpdate(
      'dic_config',
      { baseline: null },
      { key: BASELINES.map(([key]) => key), publish_id: null },
    );
  },
};
