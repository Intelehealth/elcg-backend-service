'use strict';

/**
 * Config bundle entries, ported from IH `dic_config`. `value` is MEDIUMTEXT (IH: TEXT)
 * because the theme entry carries the help tour JSON, which can pass TEXT's 64 KB.
 * `publish_id` is the `dic_publish` row (= bundle version) that shipped the key's current
 * value; null until the key is first published. `baseline` (field sections only) holds the
 * section's rows as the seed set them, then as the key's last publish shipped them: what
 * Discard Changes goes back to.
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
      baseline:      { type: Sequelize.TEXT('medium'), allowNull: true },
      published:     { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      publish_id:    { type: Sequelize.INTEGER, allowNull: true },
      created_at:    { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at:    { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      deleted_at:    { type: Sequelize.DATE, allowNull: true },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable('dic_config');
  },
};
