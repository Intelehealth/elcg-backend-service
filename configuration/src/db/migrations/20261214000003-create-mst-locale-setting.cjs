'use strict';

/**
 * Deployment-wide locale settings, one row per setting (`defaultLanguage`, `calendar`,
 * `dateFormat`, `timeFormat`, `temperatureUnit`); a value may be null. Published as the
 * bundle's `locale` object, with `languages` built from the active master-data languages.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('mst_locale_setting', {
      id:            { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      key:           { type: Sequelize.STRING(50), allowNull: false, unique: true },
      value:         { type: Sequelize.STRING(100), allowNull: true },
      default_value: { type: Sequelize.STRING(100), allowNull: true },
      created_at:    { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at:    { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('mst_locale_setting');
  },
};
