/**
 * sequelize-cli configuration (migrations + seeders only).
 *
 * The runtime connection lives in `src/db/sequelize.ts`; the CLI cannot read the
 * TypeScript module, so it reads the same env vars here. Keep the two in sync.
 */
require('dotenv').config();

const common = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME || 'elcg_configuration',
  username: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  dialect: 'mysql',
  define: { underscored: true, timestamps: true },
  logging: false,

  /*
   * Record which seeders ran (table `SequelizeData`), so `npm run seed` is safe to
   * repeat. The default ('none') re-runs every seeder and fails on the unique keys.
   */
  seederStorage: 'sequelize',
};

module.exports = {
  development: common,
  test: common,
  production: common,
};
