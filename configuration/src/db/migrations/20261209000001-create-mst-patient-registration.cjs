'use strict';

/**
 * Patient registration, ported from IH `mst_patient_registration` and shaped for the
 * eZazi Phase 1 config (`screens.registration.sections`):
 *
 * - `mst_patient_registration_section`: the sections (`personal`, `address`), each with a
 *   label per language and an on / off switch.
 * - `mst_patient_registration`: the fields. `is_hierarchy_level` puts an address field in
 *   `addressHierarchy.levels` instead of `fields`. `options` holds a choice list (gender),
 *   `settings` the field-level settings published next to `validation` (`captureMode`,
 *   `derivedFrom`, `source`, `defaultValue`, `hideWhenSingleOption`). `is_editable` is null
 *   for fields the setting does not apply to (gender, address hierarchy levels).
 *   `sort_order` is the order the fields render in, as the config lists them.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const timestamps = {
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    };

    await queryInterface.createTable('mst_patient_registration_section', {
      id:         { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      key:        { type: Sequelize.STRING(50), allowNull: false, unique: true },
      label:      { type: Sequelize.JSON, allowNull: true },
      is_enabled: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      is_locked:  { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      ...timestamps,
    });

    await queryInterface.createTable('mst_patient_registration', {
      id:                 { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      name:               { type: Sequelize.STRING(100), allowNull: false, unique: true },
      key:                { type: Sequelize.STRING(100), allowNull: false, unique: true },
      section:            { type: Sequelize.STRING(50), allowNull: false },
      sort_order:         { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      input_type:         { type: Sequelize.STRING(50), allowNull: false },
      is_hierarchy_level: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      is_mandatory:       { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      is_editable:        { type: Sequelize.BOOLEAN, allowNull: true },
      is_enabled:         { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      is_locked:          { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      validation:         { type: Sequelize.JSON, allowNull: true },
      options:            { type: Sequelize.JSON, allowNull: true },
      settings:           { type: Sequelize.JSON, allowNull: true },
      label:              { type: Sequelize.JSON, allowNull: true },
      platform:           { type: Sequelize.ENUM('Mobile', 'Webapp', 'Both'), allowNull: true },
      ...timestamps,
      deleted_at:         { type: Sequelize.DATE, allowNull: true },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('mst_patient_registration');
    await queryInterface.dropTable('mst_patient_registration_section');
  },
};
