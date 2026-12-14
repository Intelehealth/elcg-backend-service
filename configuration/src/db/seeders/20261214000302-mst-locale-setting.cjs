'use strict';

const { LOCALE_DEFAULTS } = require('../seed-data/locale.cjs');

/** Default locale settings. See `seed-data/locale.cjs`. @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    await queryInterface.bulkInsert(
      'mst_locale_setting',
      LOCALE_DEFAULTS.map(({ key, value }) => ({
        key,
        value,
        default_value: value,
        created_at: now,
        updated_at: now,
      })),
    );
  },
  async down(queryInterface) {
    await queryInterface.bulkDelete('mst_locale_setting', {
      key: LOCALE_DEFAULTS.map(({ key }) => key),
    });
  },
};
