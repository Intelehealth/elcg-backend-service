'use strict';

/**
 * Branding settings, ported from IH `theme_config` with the `platform` column IH added
 * later. `value` is MEDIUMTEXT (IH: TEXT) for the help tour JSON.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('theme_config', {
      id:            { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      key:           { type: Sequelize.STRING(100), allowNull: false, unique: true },
      value:         { type: Sequelize.TEXT('medium'), allowNull: true },
      default_value: { type: Sequelize.TEXT('medium'), allowNull: false },
      platform:      { type: Sequelize.ENUM('Mobile', 'Webapp', 'Both'), allowNull: true },
      created_at:    { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at:    { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('theme_config');
  },
};
