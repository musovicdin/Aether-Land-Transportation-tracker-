import { afterAll, beforeAll } from 'vitest';

import { refuseGeminiCalls } from './gemini.js';
import { closeDatabase, connectTestDatabase, resetDatabase } from './db.js';

beforeAll(async () => {
  await connectTestDatabase();
  await resetDatabase();

  refuseGeminiCalls();
});

afterAll(async () => {
  await closeDatabase();
});
