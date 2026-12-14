'use strict';

/**
 * Config bundle entries, ported from IH `dic_config`. `value` is MEDIUMTEXT (IH: TEXT)
 * because the theme entry carries the help tour JSON, which can pass TEXT's 64 KB.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('dic_config', {
      id:            { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      key:           { type: Sequelize.STRING(100), allowNull: false, unique: true },
      value:         { type: Sequelize.TEXT('medium'), allowNull: true },
      type:          { type: Sequelize.ENUM('string', 'number', 'boolean', 'array', 'json'), allowNull: false },
      default_value: { type: Sequelize.TEXT('medium'), allowNull: true },
      published:     { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      created_at:    { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at:    { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      deleted_at:    { type: Sequelize.DATE, allowNull: true },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('dic_config');
  },
};
