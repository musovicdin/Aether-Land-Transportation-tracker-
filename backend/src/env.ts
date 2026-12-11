import path from 'node:path';

import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../.env'), quiet: true });
dotenv.config({ path: path.resolve(import.meta.dirname, '../.env'), override: true, quiet: true });

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),

  DB_HOST: z.string().min(1).default('localhost'),
  DB_PORT: z.coerce.number().int().positive().default(5432),
  DB_NAME: z.string().min(1).default('aether'),
  DB_USER: z.string().min(1).default('aether'),
  DB_PASSWORD: z.string().min(1).default('aether'),

  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  DRIVER_APP_ORIGIN: z.string().default('http://localhost:5174'),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  AUTH_COOKIE_NAME: z.string().default('aether_session'),

  BLOCKCHAIN_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  BLOCKCHAIN_RPC_URL: z.string().url().optional(),
  BLOCKCHAIN_CHAIN_ID: z.coerce.number().int().positive().default(11155111),
  BLOCKCHAIN_PRIVATE_KEY: z
    .string()
    .regex(/^(0x)?[0-9a-fA-F]{64}$/, 'BLOCKCHAIN_PRIVATE_KEY must be a 32-byte hex key')
    .transform((value) => (value.startsWith('0x') ? value : `0x${value}`))
    .optional(),
  BLOCKCHAIN_CONTRACT_ADDRESS: z
    .string()
    .regex(/^0x[0-9a-fA-F]{40}$/, 'BLOCKCHAIN_CONTRACT_ADDRESS must be a 20-byte address')
    .optional(),

  ASSISTANT_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
  ASSISTANT_RPM_LIMIT: z.coerce.number().int().positive().default(15),
  ASSISTANT_RPD_LIMIT: z.coerce.number().int().positive().default(500),
});

const configured = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => value !== ''),
);

const parsed = schema
  .refine((value) => !value.BLOCKCHAIN_ENABLED || Boolean(value.BLOCKCHAIN_RPC_URL), {
    path: ['BLOCKCHAIN_RPC_URL'],
    message: 'required when BLOCKCHAIN_ENABLED is true',
  })
  .refine((value) => !value.BLOCKCHAIN_ENABLED || Boolean(value.BLOCKCHAIN_PRIVATE_KEY), {
    path: ['BLOCKCHAIN_PRIVATE_KEY'],
    message: 'required when BLOCKCHAIN_ENABLED is true',
  })
  .refine((value) => !value.BLOCKCHAIN_ENABLED || Boolean(value.BLOCKCHAIN_CONTRACT_ADDRESS), {
    path: ['BLOCKCHAIN_CONTRACT_ADDRESS'],
    message: 'required when BLOCKCHAIN_ENABLED is true — deploy the registry first',
  })
  .refine((value) => !value.ASSISTANT_ENABLED || Boolean(value.GEMINI_API_KEY), {
    path: ['GEMINI_API_KEY'],
    message: 'required when ASSISTANT_ENABLED is true — create one at https://aistudio.google.com/apikey',
  })
  .safeParse(configured);

if (!parsed.success) {
  console.error('Invalid environment variables:');
  console.error(z.treeifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
