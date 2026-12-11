import { QueryTypes } from 'sequelize';

import { env } from '../../src/env.js';
import { initModels, sequelize } from '../../src/db/index.js';

let connected = false;

export async function connectTestDatabase(): Promise<void> {
  if (connected) return;

  if (!env.DB_NAME.endsWith('_test')) {
    throw new Error(
      `Refusing to run tests against "${env.DB_NAME}" — the test database name must end in _test.`,
    );
  }

  initModels();
  await sequelize.authenticate();
  connected = true;
}

async function tableNames(): Promise<string[]> {
  const rows = await sequelize.query<{ tablename: string }>(
    `SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND tablename NOT IN ('SequelizeMeta', 'SequelizeData')`,
    { type: QueryTypes.SELECT },
  );

  return rows.map((row) => row.tablename);
}

export async function resetDatabase(): Promise<void> {
  const tables = await tableNames();

  if (tables.length === 0) {
    throw new Error(
      'The test database has no tables. Run `npm run test:prepare -w backend` to create and migrate it.',
    );
  }

  const quoted = tables.map((name) => `"public"."${name}"`).join(', ');
  await sequelize.query(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`);
}

export async function closeDatabase(): Promise<void> {
  if (!connected) return;
  await sequelize.close();
  connected = false;
}
