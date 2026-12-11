import { createApp } from './app.js';
import { assertDatabaseConnection, initModels } from './db/index.js';
import { env } from './env.js';
import { startAnchorWorker } from './services/anchorService.js';

async function main(): Promise<void> {
  initModels();
  await assertDatabaseConnection();
  console.log(`[db] connected to ${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME}`);

  startAnchorWorker();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`[api] listening on http://localhost:${env.PORT}`);
  });

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      console.log(`\n[api] ${signal} received, shutting down`);
      server.close(() => process.exit(0));
    });
  }
}

main().catch((error) => {
  console.error('[api] failed to start', error);
  process.exit(1);
});
