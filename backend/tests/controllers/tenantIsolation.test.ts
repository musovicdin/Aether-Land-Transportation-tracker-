import type { Express } from 'express';
import { beforeAll, describe, expect, it } from 'vitest';

import { call, signIn, signInWithPin, testApp, type HttpMethod } from '../helpers/api.js';
import {
  createDriver,
  createDriverAccount,
  createStop,
  createLocation,
  createTenant,
  createTransport,
  createVehicle,
  type Tenant,
} from '../helpers/factories.js';

let app: Express;

beforeAll(() => {
  app = testApp();
});

type Fixture = {
  tenant: Tenant;
  transportId: string;
  vehicleId: string;
  driverId: string;
  locationId: string;
  stopId: string;
};

async function fullyPopulated(): Promise<Fixture> {
  const tenant = await createTenant();
  const { company, dispatcher } = tenant;

  const vehicle = await createVehicle(company.id);
  const driver = await createDriver(company.id);
  const location = await createLocation(company.id);
  const transport = await createTransport(company.id, { vehicleId: vehicle.id });

  const agent = await signIn(app, dispatcher.email);
  const added = await agent
    .post(`/api/transports/${transport.id}/stops`)
    .send({ locationId: location.id, stopType: 'delivery' });

  return {
    tenant,
    transportId: transport.id,
    vehicleId: vehicle.id,
    driverId: driver.id,
    locationId: location.id,
    stopId: added.body.data[0].id,
  };
}

describe('reading another tenant’s record by id is 404, never 403 and never 200', () => {
  it('sweeps every single-record endpoint', async () => {
    const theirs = await fullyPopulated();
    const mine = await createTenant();
    const agent = await signIn(app, mine.admin.email);

    const paths = [
      `/api/transports/${theirs.transportId}`,
      `/api/vehicles/${theirs.vehicleId}`,
      `/api/drivers/${theirs.driverId}`,
      `/api/locations/${theirs.locationId}`,
      `/api/transports/${theirs.transportId}/stops`,
      `/api/transports/${theirs.transportId}/events?page=1&pageSize=10`,
      `/api/transports/${theirs.transportId}/anchors`,
    ];

    for (const path of paths) {
      const response = await agent.get(path);

      expect(response.status, `${path} should be 404`).toBe(404);
      expect(response.status, `${path} must not be 403`).not.toBe(403);
    }
  });
});

describe('writing to another tenant’s record is 404', () => {
  it('sweeps every mutating endpoint', async () => {
    const theirs = await fullyPopulated();
    const mine = await createTenant();
    const agent = await signIn(app, mine.dispatcher.email);
    const myVehicle = await createVehicle(mine.company.id);

    const attempts: [HttpMethod, string, Record<string, unknown>][] = [
      ['patch', `/api/transports/${theirs.transportId}`, { description: 'Hijacked' }],
      ['patch', `/api/transports/${theirs.transportId}/status`, { status: 'planned' }],
      ['patch', `/api/transports/${theirs.transportId}/assignment`, { vehicleId: myVehicle.id }],
      [
        'patch',
        `/api/transports/${theirs.transportId}/condition`,
        { action: 'report_delay', reason: 'x' },
      ],
      [
        'post',
        `/api/transports/${theirs.transportId}/stops`,
        { locationId: theirs.locationId, stopType: 'delivery' },
      ],
      ['patch', `/api/transports/${theirs.transportId}/stops/${theirs.stopId}`, { stopType: 'pickup' }],
      ['delete', `/api/transports/${theirs.transportId}/stops/${theirs.stopId}`, {}],
      ['patch', `/api/vehicles/${theirs.vehicleId}`, { plate: 'STOLEN-1' }],
      ['patch', `/api/vehicles/${theirs.vehicleId}/status`, { status: 'maintenance' }],
      ['patch', `/api/drivers/${theirs.driverId}`, { firstName: 'Stolen' }],
      ['patch', `/api/locations/${theirs.locationId}`, { name: 'Stolen Depot' }],
      ['patch', `/api/locations/${theirs.locationId}/active`, { isActive: false }],
    ];

    for (const [method, path, body] of attempts) {
      const response = await call(agent, method, path).send(body);

      expect(response.status, `${method.toUpperCase()} ${path} should be 404`).toBe(404);
    }
  });

  it('leaves the other tenant’s row completely untouched after a failed attempt', async () => {
    const theirs = await fullyPopulated();
    const mine = await createTenant();
    const agent = await signIn(app, mine.dispatcher.email);

    await agent.patch(`/api/vehicles/${theirs.vehicleId}`).send({ plate: 'STOLEN-1' });

    const owner = await signIn(app, theirs.tenant.admin.email);
    const after = await owner.get(`/api/vehicles/${theirs.vehicleId}`);

    expect(after.status).toBe(200);
    expect(after.body.data.plate).not.toBe('STOLEN-1');
  });
});

describe('a linked resource must belong to the same company (PRD §9.3)', () => {
  it('refuses another tenant’s vehicle, driver and location on my own transport', async () => {
    const theirs = await fullyPopulated();
    const mine = await createTenant();
    const myTransport = await createTransport(mine.company.id);
    const agent = await signIn(app, mine.dispatcher.email);

    const vehicle = await agent
      .patch(`/api/transports/${myTransport.id}/assignment`)
      .send({ vehicleId: theirs.vehicleId });
    expect(vehicle.status).toBe(404);

    const driver = await agent
      .patch(`/api/transports/${myTransport.id}/assignment`)
      .send({ driverId: theirs.driverId });
    expect(driver.status).toBe(404);

    const stop = await agent
      .post(`/api/transports/${myTransport.id}/stops`)
      .send({ locationId: theirs.locationId, stopType: 'delivery' });
    expect(stop.status).toBe(404);
  });
});

describe('list endpoints never spill across tenants', () => {
  it('returns only the caller’s rows, and counts only the caller’s rows', async () => {
    const theirs = await fullyPopulated();
    const mine = await createTenant();
    const agent = await signIn(app, mine.admin.email);

    const lists = [
      '/api/transports?page=1&pageSize=100',
      '/api/vehicles?page=1&pageSize=100',
      '/api/drivers?page=1&pageSize=100',
      '/api/locations?page=1&pageSize=100',
    ];

    for (const path of lists) {
      const response = await agent.get(path);

      expect(response.status).toBe(200);
      expect(response.body.meta.total, `${path} total`).toBe(0);
      expect(response.body.data, `${path} data`).toEqual([]);
      expect(JSON.stringify(response.body)).not.toContain(theirs.tenant.company.id);
    }
  });

  it('a search term that matches their data still returns nothing', async () => {
    const theirs = await fullyPopulated();
    const owner = await signIn(app, theirs.tenant.admin.email);
    const theirTransport = await owner.get(`/api/transports/${theirs.transportId}`);
    const reference = theirTransport.body.data.reference;

    const mine = await createTenant();
    const agent = await signIn(app, mine.admin.email);

    const response = await agent.get(
      `/api/transports?page=1&pageSize=50&search=${encodeURIComponent(reference)}`,
    );

    expect(response.body.meta.total).toBe(0);
  });
});

describe('aggregates leak as easily as a SELECT (PRD §9.13)', () => {
  it('the dashboard, the reports and the live map all see only the caller’s rows', async () => {
    const theirs = await fullyPopulated();
    const owner = await signIn(app, theirs.tenant.admin.email);

    await owner.patch(`/api/transports/${theirs.transportId}/status`).send({ status: 'planned' });

    const mine = await createTenant();
    const agent = await signIn(app, mine.admin.email);

    const dashboard = await agent.get('/api/dashboard');
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.metrics.active).toBe(0);
    expect(dashboard.body.data.activeTransports).toEqual([]);

    const report = await agent.get('/api/reports/transport-history');
    expect(report.status).toBe(200);
    expect(report.body.data.rows).toEqual([]);

    const fleet = await agent.get('/api/tracking/fleet');
    expect(fleet.status).toBe(200);
    expect(fleet.body.data.transports).toEqual([]);

    for (const response of [dashboard, report, fleet]) {
      expect(JSON.stringify(response.body)).not.toContain(theirs.transportId);
      expect(JSON.stringify(response.body)).not.toContain(theirs.tenant.company.id);
    }
  });
});

describe('a session is bound to one company', () => {
  it('a user with no membership in a company cannot act in it, whatever ids they hold', async () => {
    const theirs = await fullyPopulated();
    const outsider = await createTenant();
    const agent = await signIn(app, outsider.admin.email);

    const me = await agent.get('/api/auth/me');
    expect(me.body.data.company.id).toBe(outsider.company.id);
    expect(me.body.data.company.id).not.toBe(theirs.tenant.company.id);
  });
});

describe('the driver surface leaks neither across tenants nor between colleagues', () => {
  it('shows a driver their own run and nothing else', async () => {
    const theirs = await fullyPopulated();
    const mine = await createTenant();

    const me = await createDriverAccount(mine.company.id, { lastName: 'Me' });
    const colleague = await createDriverAccount(mine.company.id, { lastName: 'Colleague' });

    const location = await createLocation(mine.company.id);
    const ownTransport = await createTransport(mine.company.id, {
      reference: 'TR-OWN-0001',
      status: 'in_transit',
      driverId: me.driver.id,
    });
    await createStop(mine.company.id, ownTransport.id, location.id, { sequence: 1 });

    const colleagueTransport = await createTransport(mine.company.id, {
      reference: 'TR-COLLEAGUE-0001',
      status: 'in_transit',
      driverId: colleague.driver.id,
    });

    const agent = await signInWithPin(app, me.user.email);
    const work = await agent.get('/api/driver/work');

    expect(work.status).toBe(200);
    expect(work.body.data.transports.map((t: { reference: string }) => t.reference)).toEqual([
      'TR-OWN-0001',
    ]);

    const body = JSON.stringify(work.body);
    expect(body).not.toContain(colleagueTransport.id);
    expect(body).not.toContain('TR-COLLEAGUE-0001');
    expect(body).not.toContain(theirs.tenant.company.id);
    expect(body).not.toContain(theirs.transportId);
  });

  it('refuses to act on a colleague\u2019s or another tenant\u2019s transport with 404', async () => {
    const theirs = await fullyPopulated();
    const mine = await createTenant();

    const me = await createDriverAccount(mine.company.id, { lastName: 'Me' });
    const colleague = await createDriverAccount(mine.company.id, { lastName: 'Colleague' });

    const colleagueTransport = await createTransport(mine.company.id, {
      status: 'in_transit',
      driverId: colleague.driver.id,
    });

    const agent = await signInWithPin(app, me.user.email);

    for (const transportId of [colleagueTransport.id, theirs.transportId]) {
      const response = await agent
        .patch(`/api/driver/transports/${transportId}/status`)
        .send({ status: 'arrived' });

      expect(response.status).toBe(404);
      expect(response.status).not.toBe(403);
    }
  });

  it('keeps a driver out of every office endpoint', async () => {
    const mine = await createTenant();
    const me = await createDriverAccount(mine.company.id);
    const agent = await signInWithPin(app, me.user.email);

    const office: Array<[HttpMethod, string]> = [
      ['get', '/api/transports'],
      ['get', '/api/locations'],
      ['get', '/api/vehicles'],
      ['get', '/api/drivers'],
      ['get', '/api/dashboard'],
      ['get', '/api/reports/transport-history'],
      ['get', '/api/tracking/fleet'],
      ['get', '/api/members'],
      ['get', '/api/company'],
      ['post', '/api/assistant/ask'],
    ];

    for (const [method, path] of office) {
      const response = await call(agent, method, path);

      expect(response.status, `${path} must refuse a driver`).toBe(403);
      expect(response.body.data, `${path} must return no data`).toBeUndefined();
    }
  });
});
