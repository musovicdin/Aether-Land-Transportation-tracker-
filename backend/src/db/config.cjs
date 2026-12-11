const path = require('node:path');

require('dotenv').config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), override: true, quiet: true });

const base = {
  dialect: 'postgres',
  seederStorage: 'sequelize',
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'aether',
  username: process.env.DB_USER || 'aether',
  password: process.env.DB_PASSWORD || 'aether',
};

module.exports = {
  development: base,
  test: { ...base, database: `${base.database}_test` },
  production: base,
};
