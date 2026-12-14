'use strict';

/**
 * Visit details fields (`screens.visitDetails` in the eZazi Phase 1 config). `validation`,
 * `settings` (`multiSelect`, `source`, `defaultValue`, `derivation`) and `options` are
 * published as the config shows them. `section` groups fields on the admin screen only.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('mst_visit_details', {
      id:           { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      name:         { type: Sequelize.STRING(100), allowNull: false, unique: true },
      key:          { type: Sequelize.STRING(100), allowNull: false, unique: true },
      section:      { type: Sequelize.STRING(50), allowNull: false },
      input_type:   { type: Sequelize.STRING(50), allowNull: false },
      is_mandatory: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      is_enabled:   { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      is_locked:    { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      validation:   { type: Sequelize.JSON, allowNull: true },
      settings:     { type: Sequelize.JSON, allowNull: true },
      options:      { type: Sequelize.JSON, allowNull: true },
      label:        { type: Sequelize.JSON, allowNull: true },
      platform:     { type: Sequelize.ENUM('Mobile', 'Webapp', 'Both'), allowNull: true },
      created_at:   { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at:   { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      deleted_at:   { type: Sequelize.DATE, allowNull: true },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('mst_visit_details');
  },
};
