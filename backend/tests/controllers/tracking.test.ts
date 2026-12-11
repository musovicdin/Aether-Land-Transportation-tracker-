import type { Express } from 'express';
import { beforeAll, describe, expect, it } from 'vitest';

import { anonymous, signIn, testApp } from '../helpers/api.js';
import {
  createLocation,
  createStop,
  createTenant,
  createTransport,
  recordEvent,
} from '../helpers/factories.js';

let app: Express;

beforeAll(() => {
  app = testApp();
});

describe('GET /api/tracking/fleet', () => {
  it('returns the whole live view in one response', async () => {
    const { company, admin } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });
    await recordEvent(company.id, {
      transportId: transport.id,
      eventType: 'position_reported',
      source: 'gps',
      userId: null,
      latitude: '43.856300',
      longitude: '18.413100',
      occurredAt: new Date(),
    });

    const agent = await signIn(app, admin.email);
    const response = await agent.get('/api/tracking/fleet');

    expect(response.status).toBe(200);
    expect(Object.keys(response.body.data).sort()).toEqual([
      'generatedAt',
      'transports',
      'unlocated',
    ]);
    expect(response.body.data.transports[0].position.latitude).toBe('43.856300');
  });

  it('carries the plotted route with the truck', async () => {
    const { company, admin } = await createTenant();
    const transport = await createTransport(company.id, { status: 'dispatched' });
    const origin = await createLocation(company.id, {
      latitude: '43.856300',
      longitude: '18.413100',
    });
    const destination = await createLocation(company.id, {
      city: 'Zenica',
      latitude: '44.203900',
      longitude: '17.906600',
    });
    await createStop(company.id, transport.id, origin.id, { sequence: 1, stopType: 'pickup' });
    await createStop(company.id, transport.id, destination.id, { sequence: 2 });

    const agent = await signIn(app, admin.email);
    const { body } = await agent.get('/api/tracking/fleet');

    expect(body.data.transports[0].stops).toHaveLength(2);
    expect(body.data.transports[0].stops[0].location.longitude).toBe('18.413100');
  });

  it('is readable by every role — tracking is a viewer’s whole job', async () => {
    const { company, admin, dispatcher, viewer } = await createTenant();
    await createTransport(company.id, { status: 'in_transit' });

    for (const user of [admin, dispatcher, viewer]) {
      const agent = await signIn(app, user.email);
      expect((await agent.get('/api/tracking/fleet')).status, user.email).toBe(200);
    }
  });

  it('is 401 for anyone not signed in', async () => {
    const response = await anonymous(app).get('/api/tracking/fleet');

    expect(response.status).toBe(401);
  });

  it('returns an empty fleet rather than an error when nothing is moving', async () => {
    const { company, admin } = await createTenant();
    await createTransport(company.id, { status: 'draft' });

    const agent = await signIn(app, admin.email);
    const { status, body } = await agent.get('/api/tracking/fleet');

    expect(status).toBe(200);
    expect(body.data.transports).toEqual([]);
    expect(body.data.unlocated).toBe(0);
  });
});
