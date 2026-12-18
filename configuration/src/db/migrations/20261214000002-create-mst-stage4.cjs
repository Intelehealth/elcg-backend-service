'use strict';

/**
 * Stage 4 (early postpartum monitoring) form, shaped for the eZazi Phase 1 config
 * (`screens.stage4.sections`):
 *
 * - `mst_stage4_section`: the sections (`womanMonitoring`, `newbornMonitoring`), each with a
 *   label per language, an on / off switch and `settings` published with it.
 * - `mst_stage4`: the fields. Keys repeat across sections, so `(section, key)` is unique.
 *   `is_locked`, `is_mandatory_locked` and `follows_parent` are the configurability
 *   matrix's locks. `validation`, `settings` (`alert`, `multiSelect`) and `options` are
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
    const timestamps = {
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    };

    await queryInterface.createTable('mst_stage4_section', {
      id:         { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      key:        { type: Sequelize.STRING(50), allowNull: false, unique: true },
      label:      { type: Sequelize.JSON, allowNull: true },
      is_enabled: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      settings:   { type: Sequelize.JSON, allowNull: true },
      ...timestamps,
    });

    await queryInterface.createTable('mst_stage4', {
      id:                  { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      name:                { type: Sequelize.STRING(100), allowNull: false, unique: true },
      key:                 { type: Sequelize.STRING(100), allowNull: false },
      section:             { type: Sequelize.STRING(50), allowNull: false },
      input_type:          { type: Sequelize.STRING(50), allowNull: false },
      is_mandatory:        { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      is_editable:         { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      is_enabled:          { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      is_locked:           { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      is_mandatory_locked: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      follows_parent:      { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      validation:          { type: Sequelize.JSON, allowNull: true },
      settings:            { type: Sequelize.JSON, allowNull: true },
      options:             { type: Sequelize.JSON, allowNull: true },
      label:               { type: Sequelize.JSON, allowNull: true },
      parent_key:          { type: Sequelize.STRING(100), allowNull: true },
      parent_value:        { type: Sequelize.STRING(200), allowNull: true },
      platform:            { type: Sequelize.ENUM('Mobile', 'Webapp', 'Both'), allowNull: true },
      ...timestamps,
      deleted_at:          { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex('mst_stage4', ['section', 'key'], {
      unique: true,
      name: 'mst_stage4_section_key',
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('mst_stage4');
    await queryInterface.dropTable('mst_stage4_section');
  },
};
