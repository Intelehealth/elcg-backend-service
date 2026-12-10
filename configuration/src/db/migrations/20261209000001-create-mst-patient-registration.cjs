'use strict';

/**
 * Patient registration fields, ported from IH `mst_patient_registration` with the
 * `validations` and `platform` columns IH added later. `section` has no `Other`: eZazi
 * registers Personal and Address only. `label` is new (label per language).
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('mst_patient_registration', {
      id:           { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      name:         { type: Sequelize.STRING(100), allowNull: false, unique: true },
      key:          { type: Sequelize.STRING(100), allowNull: false, unique: true },
      section:      { type: Sequelize.ENUM('Personal', 'Address'), allowNull: false },
      is_mandatory: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      is_editable:  { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      is_enabled:   { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      is_locked:    { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      validations:  { type: Sequelize.JSON, allowNull: true },
      label:        { type: Sequelize.JSON, allowNull: true },
      platform:     { type: Sequelize.ENUM('Mobile', 'Webapp', 'Both'), allowNull: true },
      created_at:   { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at:   { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      deleted_at:   { type: Sequelize.DATE, allowNull: true },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('mst_patient_registration');
  },
};
