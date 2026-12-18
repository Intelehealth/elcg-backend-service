'use strict';

/**
 * Visit details, shaped for the eZazi Phase 1 config (`screens.visitDetails.sections`):
 *
 * - `mst_visit_details_section`: the sections (Admission, Obstetric history, Labour
 *   details), each with a label per language and an on / off switch, published with them.
 * - `mst_visit_details`: the fields; `section` is the section's key. `validation`,
 *   `settings` (`multiSelect`, `source`, `defaultValue`, `derivation`) and `options` are
 *   published as the config shows them.
 *
 * `is_editable`: whether a saved answer can be changed later. `parent_key` / `parent_value`:
 * the field and option value that reveal a dependent field (published nested in that
 * option's `children`); null for a top-level field.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('mst_visit_details_section', {
      id:         { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      key:        { type: Sequelize.STRING(50), allowNull: false, unique: true },
      label:      { type: Sequelize.JSON, allowNull: true },
      is_enabled: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });

    await queryInterface.createTable('mst_visit_details', {
      id:           { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      name:         { type: Sequelize.STRING(100), allowNull: false, unique: true },
      key:          { type: Sequelize.STRING(100), allowNull: false, unique: true },
      section:      { type: Sequelize.STRING(50), allowNull: false },
      input_type:   { type: Sequelize.STRING(50), allowNull: false },
      is_mandatory: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      is_editable:  { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      is_enabled:   { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      is_locked:    { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      validation:   { type: Sequelize.JSON, allowNull: true },
      settings:     { type: Sequelize.JSON, allowNull: true },
      options:      { type: Sequelize.JSON, allowNull: true },
      label:        { type: Sequelize.JSON, allowNull: true },
      parent_key:   { type: Sequelize.STRING(100), allowNull: true },
      parent_value: { type: Sequelize.STRING(200), allowNull: true },
      platform:     { type: Sequelize.ENUM('Mobile', 'Webapp', 'Both'), allowNull: true },
      created_at:   { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at:   { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      deleted_at:   { type: Sequelize.DATE, allowNull: true },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('mst_visit_details');
    await queryInterface.dropTable('mst_visit_details_section');
  },
};
