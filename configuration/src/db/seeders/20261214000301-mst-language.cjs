'use strict';

const { randomUUID } = require('crypto');
const { LANGUAGE_DEFAULTS } = require('../seed-data/locale.cjs');

/**
 * The master-data languages the config lists (English, Hindi, Nepali), so `locale.languages`
 * starts as the config has it. A code that already exists is left as it is.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface) {
    const now = new Date();
    await queryInterface.bulkInsert(
      'mst_language',
      LANGUAGE_DEFAULTS.map((language) => ({
        id: randomUUID(),
        code: language.code,
        name: language.name,
        native_name: language.nativeName,
        display_order: language.displayOrder,
        is_active: true,
        created_at: now,
        updated_at: now,
      })),
      { ignoreDuplicates: true },
    );
  },
  /* Master data may have had these languages before; undoing leaves them in place. */
  async down() {},
};
