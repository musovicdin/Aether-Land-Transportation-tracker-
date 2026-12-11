import type { Express } from 'express';
import { beforeAll, describe, expect, it } from 'vitest';

import { anonymous, signIn, testApp } from '../helpers/api.js';
import { createTenant, createTransport, createVehicle } from '../helpers/factories.js';

let app: Express;

beforeAll(() => {
  app = testApp();
});

describe('GET /api/dashboard', () => {
  it('returns every metric, chart and table in ONE response', async () => {
    const { company, admin } = await createTenant();
    await createTransport(company.id, { status: 'in_transit' });
    await createVehicle(company.id);
    const agent = await signIn(app, admin.email);

    const response = await agent.get('/api/dashboard');

    expect(response.status).toBe(200);
    expect(Object.keys(response.body.data).sort()).toEqual([
      'activeTransports',
      'delayedTransports',
      'fleet',
      'metrics',
      'recentActivity',
      'statusDistribution',
      'timeZone',
      'upcomingDepartures',
    ]);
  });

  it('is readable by every role — a viewer’s job is looking at this', async () => {
    const { admin, dispatcher, viewer } = await createTenant();

    for (const user of [admin, dispatcher, viewer]) {
      const agent = await signIn(app, user.email);
      expect((await agent.get('/api/dashboard')).status, user.email).toBe(200);
    }
  });

  it('fails with 401 when signed out', async () => {
    expect((await anonymous(app).get('/api/dashboard')).status).toBe(401);
  });

  it('reports the company’s own time zone, which "today" is computed in', async () => {
    const { admin } = await createTenant({ timezone: 'Europe/Vienna' });
    const agent = await signIn(app, admin.email);

    const response = await agent.get('/api/dashboard');

    expect(response.body.data.timeZone).toBe('Europe/Vienna');
  });

  it('never shows one tenant another’s numbers', async () => {
    const a = await createTenant();
    const b = await createTenant();
    await createTransport(b.company.id, { status: 'in_transit' });
    await createVehicle(b.company.id);

    const agent = await signIn(app, a.admin.email);
    const response = await agent.get('/api/dashboard');

    expect(response.body.data.metrics.active).toBe(0);
    expect(response.body.data.metrics.availableVehicles).toBe(0);
    expect(response.body.data.activeTransports).toEqual([]);
  });

  it('takes no query parameters: the dashboard is "this company, right now"', async () => {
    const { admin } = await createTenant();
    const agent = await signIn(app, admin.email);

    const response = await agent.get('/api/dashboard?companyId=anything');

    expect(response.status).toBe(200);
  });
});
