'use strict';

/**
 * Configuration audit log, ported from IH `audit_trail`. `activity_type` is a string
 * (IH: ENUM), so a new module needs no ALTER TABLE.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('audit_trail', {
      id:            { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id:       { type: Sequelize.STRING(64), allowNull: false },
      user_name:     { type: Sequelize.STRING(255), allowNull: true },
      activity_type: { type: Sequelize.STRING(100), allowNull: false },
      description:   { type: Sequelize.TEXT, allowNull: true },
      created_at:    { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at:    { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('audit_trail', ['activity_type'], { name: 'idx_audit_trail_activity_type' });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('audit_trail');
  },
};
