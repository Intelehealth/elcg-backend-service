'use strict';

const { toBundleLocale } = require('../seed-data/locale.cjs');

/**
 * The bundle's `locale` entry, unpublished, so the next publish ships it: the active
 * master-data languages, in display order, and the default settings.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface) {
    const rows = await queryInterface.sequelize.query(
      'SELECT code, name, native_name, is_active FROM mst_language ORDER BY display_order, name',
      { type: queryInterface.sequelize.QueryTypes.SELECT },
    );
    const languages = rows
      .filter((row) => Boolean(row.is_active))
      .map((row) => ({ code: row.code, name: row.name, nativeName: row.native_name }));
    const now = new Date();
    const value = JSON.stringify(toBundleLocale(languages));
    await queryInterface.bulkInsert('dic_config', [
      {
        key: 'locale',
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
    await queryInterface.bulkDelete('dic_config', { key: 'locale' });
  },
};
