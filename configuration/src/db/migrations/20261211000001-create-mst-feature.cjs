'use strict';

/**
 * App features switched on or off, ported from IH `mst_features` with the `platform`
 * column IH added later. `settings` is new: fixed per-feature settings published next
 * to `isEnabled` (`viewLcg.paperSize`).
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('mst_feature', {
      id:         { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      key:        { type: Sequelize.STRING(100), allowNull: false, unique: true },
      name:       { type: Sequelize.STRING(100), allowNull: false },
      is_enabled: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      settings:   { type: Sequelize.JSON, allowNull: true },
      platform:   { type: Sequelize.ENUM('Mobile', 'Webapp', 'Both'), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      deleted_at: { type: Sequelize.DATE, allowNull: true },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('mst_feature');
  },
};
