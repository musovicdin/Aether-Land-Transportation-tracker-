import { describe, expect, it } from 'vitest';

import { env } from '../../src/env.js';
import { createTenant, createTransport } from '../helpers/factories.js';
import { signIn, testApp } from '../helpers/api.js';

describe('test harness', () => {
  it('runs against the test database, never the development one', () => {
    expect(env.DB_NAME).toBe('aether_test');
    expect(env.DB_NAME.endsWith('_test')).toBe(true);
  });

  it('never has the blockchain layer enabled', () => {
    expect(env.BLOCKCHAIN_ENABLED).toBe(false);
  });

  it('builds a tenant with one user per role', async () => {
    const tenant = await createTenant();

    expect(tenant.company.id).toBeTruthy();
    expect(tenant.admin.email).not.toBe(tenant.dispatcher.email);
  });

  it('signs in through the real app and keeps the session cookie', async () => {
    const app = testApp();
    const { admin } = await createTenant();
    const agent = await signIn(app, admin.email);

    const response = await agent.get('/api/auth/me');

    expect(response.status).toBe(200);
    expect(response.body.data.user.email).toBe(admin.email);
  });

  it('gives each tenant its own data', async () => {
    const a = await createTenant();
    const b = await createTenant();

    await createTransport(a.company.id, { reference: 'TR-A-0001' });
    await createTransport(b.company.id, { reference: 'TR-B-0001' });

    const app = testApp();
    const agent = await signIn(app, a.admin.email);
    const response = await agent.get('/api/transports?page=1&pageSize=50');

    const references = response.body.data.map((t: { reference: string }) => t.reference);
    expect(references).toContain('TR-A-0001');
    expect(references).not.toContain('TR-B-0001');
  });
});
