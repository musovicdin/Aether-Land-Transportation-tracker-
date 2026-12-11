import type { Express } from 'express';
import { beforeAll, describe, expect, it } from 'vitest';

import { anonymous, signIn, signInWithPin, testApp } from '../helpers/api.js';
import {
  createDriverAccount,
  createLocation,
  createStop,
  createTenant,
  createTransport,
} from '../helpers/factories.js';

let app: Express;

beforeAll(() => {
  app = testApp();
});

describe('GET /api/driver/work', () => {
  it('gives the driver profile, assignments and route in one request', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);
    const location = await createLocation(company.id);

    const transport = await createTransport(company.id, {
      reference: 'TR-DRV-0001',
      status: 'in_transit',
      driverId: driver.id,
      actualDepartureAt: new Date(),
    });
    await createStop(company.id, transport.id, location.id, { sequence: 1 });

    const agent = await signInWithPin(app, user.email);
    const response = await agent.get('/api/driver/work');

    expect(response.status).toBe(200);
    expect(Object.keys(response.body.data).sort()).toEqual(['driver', 'transports']);
    expect(response.body.data.transports[0].reference).toBe('TR-DRV-0001');
    expect(response.body.data.transports[0].stops[0].location.name).toBe(location.name);
  });

  it('is 401 for an anonymous caller', async () => {
    const response = await anonymous(app).get('/api/driver/work');

    expect(response.status).toBe(401);
  });

  it('returns an empty list rather than an error when nothing is assigned', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);

    const agent = await signInWithPin(app, user.email);
    const response = await agent.get('/api/driver/work');

    expect(response.status).toBe(200);
    expect(response.body.data.transports).toEqual([]);
  });
});

describe('the driver surface is only for drivers', () => {
  it('refuses admin, dispatcher and viewer with 403', async () => {
    const { admin, dispatcher, viewer } = await createTenant();

    for (const office of [admin, dispatcher, viewer]) {
      const agent = await signIn(app, office.email);
      const response = await agent.get('/api/driver/work');

      expect(response.status).toBe(403);
    }
  });
});

describe('a driver cannot reach the office API', () => {
  const forbidden: Array<[string, string]> = [
    ['get', '/api/transports'],
    ['get', '/api/locations'],
    ['get', '/api/vehicles'],
    ['get', '/api/drivers'],
    ['get', '/api/dashboard'],
    ['get', '/api/members'],
    ['get', '/api/tracking/fleet'],
    ['get', '/api/reports/transport-history'],
  ];

  it('is refused on every office endpoint', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);
    const agent = await signInWithPin(app, user.email);

    for (const [, path] of forbidden) {
      const response = await agent.get(path);

      expect(response.status, `${path} should refuse a driver`).toBe(403);
      expect(response.body.data, `${path} must not return data`).toBeUndefined();
    }
  });

  it('cannot create a transport', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);
    const agent = await signInWithPin(app, user.email);

    const response = await agent.post('/api/transports').send({ priority: 'normal' });

    expect(response.status).toBe(403);
  });
});

describe('PATCH /api/driver/transports/:id/status', () => {
  it('confirms departure and moves the transport', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);

    const transport = await createTransport(company.id, {
      status: 'dispatched',
      driverId: driver.id,
    });

    const agent = await signInWithPin(app, user.email);
    const response = await agent
      .patch(`/api/driver/transports/${transport.id}/status`)
      .send({ status: 'in_transit' });

    expect(response.status).toBe(200);
    expect(response.body.data.transports[0].status).toBe('in_transit');
  });

  it('rejects cancelled with a 400 at the edge', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);

    const transport = await createTransport(company.id, {
      status: 'in_transit',
      driverId: driver.id,
    });

    const agent = await signInWithPin(app, user.email);
    const response = await agent
      .patch(`/api/driver/transports/${transport.id}/status`)
      .send({ status: 'cancelled' });

    expect(response.status).toBe(400);

    const { Transport } = await import('../../src/models/transport.js');
    const reloaded = await Transport.findOne({ where: { id: transport.id } });

    expect(reloaded?.status).toBe('in_transit');
  });

  it('rejects a planning status with a 400', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);

    const transport = await createTransport(company.id, {
      status: 'draft',
      driverId: driver.id,
    });

    const agent = await signInWithPin(app, user.email);

    for (const status of ['draft', 'planned', 'ready_for_dispatch', 'dispatched']) {
      const response = await agent
        .patch(`/api/driver/transports/${transport.id}/status`)
        .send({ status });

      expect(response.status, `${status} must not be a driver's to set`).toBe(400);
    }
  });

  it('is 404 for a colleague’s transport, never 403', async () => {
    const { company } = await createTenant();
    const mine = await createDriverAccount(company.id, { lastName: 'Mine' });
    const theirs = await createDriverAccount(company.id, { lastName: 'Theirs' });

    const transport = await createTransport(company.id, {
      status: 'in_transit',
      driverId: theirs.driver.id,
    });

    const agent = await signInWithPin(app, mine.user.email);
    const response = await agent
      .patch(`/api/driver/transports/${transport.id}/status`)
      .send({ status: 'arrived' });

    expect(response.status).toBe(404);
    expect(response.status).not.toBe(403);
  });
});

describe('POST /api/driver/transports/:id/condition', () => {
  it('reports a delay with a reason', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);

    const transport = await createTransport(company.id, {
      status: 'in_transit',
      driverId: driver.id,
    });

    const agent = await signInWithPin(app, user.email);
    const response = await agent
      .post(`/api/driver/transports/${transport.id}/condition`)
      .send({ action: 'report_delay', reason: 'Road closed at Konjic' });

    expect(response.status).toBe(200);
    expect(response.body.data.transports[0].isDelayed).toBe(true);
    expect(response.body.data.transports[0].delayReason).toBe('Road closed at Konjic');
  });

  it('refuses a delay with no reason', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);

    const transport = await createTransport(company.id, {
      status: 'in_transit',
      driverId: driver.id,
    });

    const agent = await signInWithPin(app, user.email);
    const response = await agent
      .post(`/api/driver/transports/${transport.id}/condition`)
      .send({ action: 'report_delay' });

    expect(response.status).toBe(400);
  });

  it('does not let a driver clear a delay they reported', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);

    const transport = await createTransport(company.id, {
      status: 'in_transit',
      driverId: driver.id,
      isDelayed: true,
      delayReason: 'Snow',
    });

    const agent = await signInWithPin(app, user.email);
    const response = await agent
      .post(`/api/driver/transports/${transport.id}/condition`)
      .send({ action: 'clear_delay', reason: 'Moving again' });

    expect(response.status).toBe(400);
  });
});

describe('a driver drives a two-stop route end to end', () => {
  it('departs, serves both stops and finishes', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);
    const [pickup, delivery] = await Promise.all([
      createLocation(company.id, { name: `Depot ${Date.now()}` }),
      createLocation(company.id, { name: `Market ${Date.now()}` }),
    ]);

    const transport = await createTransport(company.id, {
      status: 'dispatched',
      driverId: driver.id,
    });
    const first = await createStop(company.id, transport.id, pickup.id, {
      sequence: 1,
      stopType: 'pickup',
    });
    const second = await createStop(company.id, transport.id, delivery.id, {
      sequence: 2,
      stopType: 'delivery',
    });

    const agent = await signInWithPin(app, user.email);
    const status = (next: string) =>
      agent.patch(`/api/driver/transports/${transport.id}/status`).send({ status: next });
    const stopStatus = (stopId: string, next: string) =>
      agent
        .patch(`/api/driver/transports/${transport.id}/stops/${stopId}/status`)
        .send({ status: next });

    expect((await status('in_transit')).status).toBe(200);
    expect((await status('arrived')).status).toBe(200);
    expect((await stopStatus(first.id, 'arrived')).status).toBe(200);
    expect((await stopStatus(first.id, 'completed')).status).toBe(200);

    expect((await status('in_transit')).status).toBe(200);
    expect((await status('arrived')).status).toBe(200);
    expect((await stopStatus(second.id, 'arrived')).status).toBe(200);
    expect((await stopStatus(second.id, 'completed')).status).toBe(200);

    expect((await status('unloading')).status).toBe(200);

    const finished = await status('completed');

    expect(finished.status).toBe(200);
    expect(finished.body.data.transports).toEqual([]);
  });

  it('refuses to finish with a stop still unserved', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);
    const location = await createLocation(company.id);

    const transport = await createTransport(company.id, {
      status: 'dispatched',
      driverId: driver.id,
    });
    await createStop(company.id, transport.id, location.id, { sequence: 1 });

    const agent = await signInWithPin(app, user.email);
    await agent.patch(`/api/driver/transports/${transport.id}/status`).send({ status: 'in_transit' });
    await agent.patch(`/api/driver/transports/${transport.id}/status`).send({ status: 'arrived' });

    const response = await agent
      .patch(`/api/driver/transports/${transport.id}/status`)
      .send({ status: 'unloading' })
      .then(() =>
        agent.patch(`/api/driver/transports/${transport.id}/status`).send({ status: 'completed' }),
      );

    expect(response.status).toBe(409);
  });

  it('refuses to serve stop 2 before stop 1', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);
    const location = await createLocation(company.id);

    const transport = await createTransport(company.id, {
      status: 'in_transit',
      driverId: driver.id,
      actualDepartureAt: new Date(),
    });
    await createStop(company.id, transport.id, location.id, { sequence: 1 });
    const second = await createStop(company.id, transport.id, location.id, { sequence: 2 });

    const agent = await signInWithPin(app, user.email);
    const response = await agent
      .patch(`/api/driver/transports/${transport.id}/stops/${second.id}/status`)
      .send({ status: 'arrived' });

    expect(response.status).toBe(409);
  });
});
