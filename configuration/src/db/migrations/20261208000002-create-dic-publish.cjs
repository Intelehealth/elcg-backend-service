'use strict';

/**
 * One row per published config bundle, ported from IH `dic_publish`. `path` is relative
 * to PUBLIC_DIR; the highest `id` is the current version.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('dic_publish', {
      id:         { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      name:       { type: Sequelize.STRING(255), allowNull: false },
      path:       { type: Sequelize.STRING(255), allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('dic_publish');
  },
};
