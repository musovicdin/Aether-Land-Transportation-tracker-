import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/helpers/setup.ts'],
    env: {
      NODE_ENV: 'test',
      DB_NAME: 'aether_test',
      BLOCKCHAIN_ENABLED: 'false',
      BLOCKCHAIN_RPC_URL: '',
      BLOCKCHAIN_PRIVATE_KEY: '',
      BLOCKCHAIN_CONTRACT_ADDRESS: '',

      ASSISTANT_ENABLED: 'true',
      GEMINI_API_KEY: 'test-key-never-sent',
    },
    fileParallelism: false,
    sequence: { concurrent: false },
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
