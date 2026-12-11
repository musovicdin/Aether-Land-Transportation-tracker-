import { Client } from 'pg';

import { env } from '../env.js';

const TEST_DB = `${env.DB_NAME.replace(/_test$/, '')}_test`;

async function main(): Promise<void> {
  const client = new Client({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: 'postgres',
  });

  await client.connect();

  const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [TEST_DB]);

  if (existing.rowCount === 0) {
    if (!/^[a-z0-9_]+$/.test(TEST_DB)) throw new Error(`Unsafe database name: ${TEST_DB}`);
    await client.query(`CREATE DATABASE "${TEST_DB}" OWNER "${env.DB_USER}"`);
    console.log(`Created database ${TEST_DB}`);
  } else {
    console.log(`Database ${TEST_DB} already exists`);
  }

  await client.end();
}

await main();
