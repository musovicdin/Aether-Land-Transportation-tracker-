import type { Express } from 'express';
import { beforeAll, describe, expect, it } from 'vitest';

import { anonymous, call, signIn, testApp, type HttpMethod } from '../helpers/api.js';
import {
  createLocation,
  createTenant,
  createTransport,
  createVehicle,
} from '../helpers/factories.js';

let app: Express;

beforeAll(() => {
  app = testApp();
});

describe('GET /api/transports', () => {
  it('returns the list envelope: { data, meta }, never a bare array', async () => {
    const { company, admin } = await createTenant();
    await createTransport(company.id);
    const agent = await signIn(app, admin.email);

    const response = await agent.get('/api/transports?page=1&pageSize=10');

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.meta).toMatchObject({ total: 1, page: 1, pageSize: 10 });
  });

  it('is readable by a viewer', async () => {
    const { viewer } = await createTenant();
    const agent = await signIn(app, viewer.email);

    expect((await agent.get('/api/transports?page=1&pageSize=10')).status).toBe(200);
  });

  it('fails with 401 when signed out', async () => {
    expect((await anonymous(app).get('/api/transports')).status).toBe(401);
  });

  it('rejects an unknown sort column instead of passing it to SQL', async () => {
    const { admin } = await createTenant();
    const agent = await signIn(app, admin.email);

    const response = await agent.get('/api/transports?page=1&pageSize=10&sort=; DROP TABLE');

    expect(response.status).toBe(400);
  });

  it('caps an absurd pageSize rather than trying to serve it', async () => {
    const { admin } = await createTenant();
    const agent = await signIn(app, admin.email);

    const response = await agent.get('/api/transports?page=1&pageSize=100000');

    expect([200, 400]).toContain(response.status);
    if (response.status === 200) expect(response.body.meta.pageSize).toBeLessThanOrEqual(100);
  });
});

describe('POST /api/transports', () => {
  it('lets a dispatcher create one', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent.post('/api/transports').send({ description: 'Parts run' });

    expect(response.status).toBe(201);
    expect(response.body.data.status).toBe('draft');
  });

  it('fails for a VIEWER with 403 — authentication is not authorization', async () => {
    const { viewer } = await createTenant();
    const agent = await signIn(app, viewer.email);

    const response = await agent.post('/api/transports').send({ description: 'Nope' });

    expect(response.status).toBe(403);
  });

  it('refuses a client-supplied companyId by ignoring it, never trusting it', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const agent = await signIn(app, a.dispatcher.email);

    const response = await agent
      .post('/api/transports')
      .send({ description: 'Smuggled', companyId: b.company.id });

    if (response.status === 201) {
      const theirs = await signIn(app, b.admin.email);
      const list = await theirs.get('/api/transports?page=1&pageSize=50');
      expect(list.body.meta.total).toBe(0);
    } else {
      expect(response.status).toBe(400);
    }
  });

  it('fails with 400 on a malformed timestamp with no offset (PRD §9.9)', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .post('/api/transports')
      .send({ plannedDepartureAt: '2026-12-10T08:30' });

    expect(response.status).toBe(400);
  });

  it('fails with 400 on an impossible calendar date', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .post('/api/transports')
      .send({ plannedDepartureAt: '2029-02-31T08:00:00Z' });

    expect(response.status).toBe(400);
  });
});

describe('GET /api/transports/:id', () => {
  it('returns one transport with its allowed transitions', async () => {
    const { company, admin } = await createTenant();
    const transport = await createTransport(company.id);
    const agent = await signIn(app, admin.email);

    const response = await agent.get(`/api/transports/${transport.id}`);

    expect(response.status).toBe(200);
    expect(response.body.data.allowedTransitions).toEqual(['planned', 'cancelled']);
  });

  it('fails with 404 for another company’s transport, never 403', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const theirs = await createTransport(b.company.id);
    const agent = await signIn(app, a.admin.email);

    const response = await agent.get(`/api/transports/${theirs.id}`);

    expect(response.status).toBe(404);
  });

  it('fails with 400 — not 500 — on a malformed uuid', async () => {
    const { admin } = await createTenant();
    const agent = await signIn(app, admin.email);

    expect((await agent.get('/api/transports/not-a-uuid')).status).toBe(400);
  });
});

describe('PATCH /api/transports/:id/status', () => {
  it('rejects an illegal transition with 409 and names the current status', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'draft' });
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .patch(`/api/transports/${transport.id}/status`)
      .send({ status: 'completed' });

    expect(response.status).toBe(409);
    expect(response.body.error).toContain('draft');
  });

  it('accepts every status value in the enum and lets the TABLE decide legality', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'draft' });
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .patch(`/api/transports/${transport.id}/status`)
      .send({ status: 'unloading' });

    expect(response.status).toBe(409);
  });

  it('fails with 400 on a status that is not a status at all', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .patch(`/api/transports/${transport.id}/status`)
      .send({ status: 'delayed' });

    expect(response.status).toBe(400);
  });

  it('fails for a viewer with 403', async () => {
    const { company, viewer } = await createTenant();
    const transport = await createTransport(company.id);
    const agent = await signIn(app, viewer.email);

    const response = await agent
      .patch(`/api/transports/${transport.id}/status`)
      .send({ status: 'cancelled' });

    expect(response.status).toBe(403);
  });

  it('cancels from any non-terminal status', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .patch(`/api/transports/${transport.id}/status`)
      .send({ status: 'cancelled', reason: 'Customer stood us down' });

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('cancelled');
  });
});

describe('PATCH /api/transports/:id/assignment', () => {
  it('assigns a vehicle', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);
    const vehicle = await createVehicle(company.id);
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .patch(`/api/transports/${transport.id}/assignment`)
      .send({ vehicleId: vehicle.id });

    expect(response.status).toBe(200);
    expect(response.body.data.vehicle.id).toBe(vehicle.id);
  });

  it('fails with 404 when the vehicle belongs to another company', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const transport = await createTransport(a.company.id);
    const theirVehicle = await createVehicle(b.company.id);
    const agent = await signIn(app, a.dispatcher.email);

    const response = await agent
      .patch(`/api/transports/${transport.id}/assignment`)
      .send({ vehicleId: theirVehicle.id });

    expect(response.status).toBe(404);
  });

  it('fails for a viewer with 403', async () => {
    const { company, viewer } = await createTenant();
    const transport = await createTransport(company.id);
    const vehicle = await createVehicle(company.id);
    const agent = await signIn(app, viewer.email);

    const response = await agent
      .patch(`/api/transports/${transport.id}/assignment`)
      .send({ vehicleId: vehicle.id });

    expect(response.status).toBe(403);
  });
});

describe('PATCH /api/transports/:id/condition', () => {
  it('reports a delay without changing the status', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .patch(`/api/transports/${transport.id}/condition`)
      .send({ action: 'report_delay', reason: 'Border queue' });

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('in_transit');
    expect(response.body.data.isDelayed).toBe(true);
  });

  it('fails with 400 when a delay is reported with no reason', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .patch(`/api/transports/${transport.id}/condition`)
      .send({ action: 'report_delay' });

    expect(response.status).toBe(400);
  });
});

describe('GET /api/transports/:id/events', () => {
  it('returns the timeline with its hidden-position count', async () => {
    const { company, dispatcher, admin } = await createTenant();
    const agent = await signIn(app, dispatcher.email);
    const created = await agent.post('/api/transports').send({});
    const transportId = created.body.data.id;

    const reader = await signIn(app, admin.email);
    const response = await reader.get(`/api/transports/${transportId}/events?page=1&pageSize=50`);

    expect(response.status).toBe(200);
    expect(response.body.meta.hiddenPositions).toBe(0);
    expect(response.body.data[0].eventType).toBe('created');
    expect(company.id).toBeTruthy();
  });
});

describe('the route tree is protected as a whole', () => {
  const PROTECTED: [HttpMethod, string][] = [
    ['get', '/api/transports'],
    ['post', '/api/transports'],
    ['get', '/api/vehicles'],
    ['get', '/api/drivers'],
    ['get', '/api/locations'],
    ['get', '/api/dashboard'],
    ['get', '/api/reports/delay'],
    ['get', '/api/members'],
    ['get', '/api/company'],
  ];

  it.each(PROTECTED)('%s %s is 401 without a session', async (method, path) => {
    const response = await call(anonymous(app), method, path);

    expect(response.status).toBe(401);
  });
});

describe('stops are nested under their transport', () => {
  it('404s a stop id that belongs to a sibling transport in the same company', async () => {
    const { company, dispatcher } = await createTenant();
    const mine = await createTransport(company.id);
    const other = await createTransport(company.id);
    const location = await createLocation(company.id);
    const agent = await signIn(app, dispatcher.email);

    const added = await agent
      .post(`/api/transports/${other.id}/stops`)
      .send({ locationId: location.id, stopType: 'delivery' });
    expect(added.status).toBe(201);

    const stopId = added.body.data[0].id;
    const response = await agent.patch(`/api/transports/${mine.id}/stops/${stopId}`).send({
      stopType: 'pickup',
    });

    expect(response.status).toBe(404);
  });
});
