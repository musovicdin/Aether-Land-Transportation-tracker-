import type { Express } from 'express';
import { beforeAll, describe, expect, it } from 'vitest';

import { signIn, testApp } from '../helpers/api.js';
import {
  createDriver,
  createLocation,
  createTenant,
  createTransport,
  createVehicle,
} from '../helpers/factories.js';

let app: Express;

beforeAll(() => {
  app = testApp();
});

const location = (name: string) => ({
  name,
  locationType: 'warehouse',
  addressLine: 'Testna ulica 1',
  city: 'Sarajevo',
  country: 'BA',
});

describe('vehicles', () => {
  it('creates one as a dispatcher', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .post('/api/vehicles')
      .send({ plate: 'A99-X-111', vehicleType: 'truck' });

    expect(response.status).toBe(201);
    expect(response.body.data.status).toBe('available');
  });

  it('fails for a viewer with 403', async () => {
    const { viewer } = await createTenant();
    const agent = await signIn(app, viewer.email);

    const response = await agent
      .post('/api/vehicles')
      .send({ plate: 'B11-Y-222', vehicleType: 'van' });

    expect(response.status).toBe(403);
  });

  it('refuses to let a user SET status to assigned — that is the transport’s to write', async () => {
    const { company, dispatcher } = await createTenant();
    const vehicle = await createVehicle(company.id);
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .patch(`/api/vehicles/${vehicle.id}/status`)
      .send({ status: 'assigned' });

    expect(response.status).toBe(400);
  });

  it('allows FILTERING by assigned, which is only a read', async () => {
    const { admin } = await createTenant();
    const agent = await signIn(app, admin.email);

    const response = await agent.get('/api/vehicles?page=1&pageSize=10&status=assigned');

    expect(response.status).toBe(200);
  });

  it('refuses a status change while a transport holds the vehicle', async () => {
    const { company, dispatcher } = await createTenant();
    const vehicle = await createVehicle(company.id);
    const transport = await createTransport(company.id);
    const agent = await signIn(app, dispatcher.email);

    await agent.patch(`/api/transports/${transport.id}/assignment`).send({ vehicleId: vehicle.id });

    const response = await agent
      .patch(`/api/vehicles/${vehicle.id}/status`)
      .send({ status: 'maintenance' });

    expect(response.status).toBe(409);
  });

  it('keeps plates unique per company, but not globally', async () => {
    const a = await createTenant();
    const b = await createTenant();

    const first = await signIn(app, a.dispatcher.email);
    const second = await signIn(app, b.dispatcher.email);

    expect(
      (await first.post('/api/vehicles').send({ plate: 'SHARED-01', vehicleType: 'truck' }))
        .status,
    ).toBe(201);
    expect(
      (await second.post('/api/vehicles').send({ plate: 'SHARED-01', vehicleType: 'truck' }))
        .status,
    ).toBe(201);
    expect(
      (await first.post('/api/vehicles').send({ plate: 'SHARED-01', vehicleType: 'truck' }))
        .status,
    ).toBe(409);
  });

  it('keeps DECIMAL capacities as strings on the way back out', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .post('/api/vehicles')
      .send({ plate: 'C22-D-333', vehicleType: 'truck', capacityWeightKg: '24000.5' });

    expect(response.status).toBe(201);
    expect(typeof response.body.data.capacityWeightKg).toBe('string');
  });

  it('404s another company’s vehicle', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const theirs = await createVehicle(b.company.id);
    const agent = await signIn(app, a.admin.email);

    expect((await agent.get(`/api/vehicles/${theirs.id}`)).status).toBe(404);
  });
});

describe('drivers', () => {
  it('computes licence status on read rather than storing it', async () => {
    const { company, admin } = await createTenant();
    await createDriver(company.id, { licenceExpiresOn: '2020-01-01' });
    const agent = await signIn(app, admin.email);

    const response = await agent.get('/api/drivers?page=1&pageSize=10');

    expect(response.status).toBe(200);
    expect(response.body.data[0].licenceStatus).toBe('expired');
  });

  it('filters by licence status, and the counts add up to the unfiltered total', async () => {
    const { company, admin } = await createTenant();
    await createDriver(company.id, { licenceExpiresOn: '2020-01-01' });
    await createDriver(company.id);
    const agent = await signIn(app, admin.email);

    const all = await agent.get('/api/drivers?page=1&pageSize=50');
    const expired = await agent.get('/api/drivers?page=1&pageSize=50&licence=expired');
    const valid = await agent.get('/api/drivers?page=1&pageSize=50&licence=valid');
    const soon = await agent.get('/api/drivers?page=1&pageSize=50&licence=expiring_soon');

    expect(expired.body.meta.total + valid.body.meta.total + soon.body.meta.total).toBe(
      all.body.meta.total,
    );
  });

  it('fails with 400 on an impossible licence expiry date', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent.post('/api/drivers').send({
      firstName: 'Test',
      lastName: 'Driver',
      phone: '+38761000000',
      licenceNumber: 'LIC-X',
      licenceCategory: 'C',
      licenceExpiresOn: '2029-02-31',
    });

    expect(response.status).toBe(400);
  });

  it('fails for a viewer with 403', async () => {
    const { viewer } = await createTenant();
    const agent = await signIn(app, viewer.email);

    const response = await agent.post('/api/drivers').send({
      firstName: 'Test',
      lastName: 'Driver',
      phone: '+38761000000',
      licenceNumber: 'LIC-Y',
      licenceCategory: 'C',
      licenceExpiresOn: '2030-01-01',
    });

    expect(response.status).toBe(403);
  });
});

describe('locations', () => {
  it('creates one', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent.post('/api/locations').send(location('Zenica Plant'));

    expect(response.status).toBe(201);
    expect(response.body.data.isActive).toBe(true);
  });

  it('rejects a duplicate name in the same company with a clean 409, not a raw 500', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    expect((await agent.post('/api/locations').send(location('Depot'))).status).toBe(201);

    const duplicate = await agent.post('/api/locations').send(location('Depot'));
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toBeTruthy();
  });

  it('allows another company the same location name', async () => {
    const a = await createTenant();
    const b = await createTenant();

    const first = await signIn(app, a.dispatcher.email);
    const second = await signIn(app, b.dispatcher.email);

    expect((await first.post('/api/locations').send(location('Shared Depot'))).status).toBe(201);
    expect((await second.post('/api/locations').send(location('Shared Depot'))).status).toBe(201);
  });

  it('has NO delete endpoint — history would be orphaned (PRD §9.12)', async () => {
    const { company, dispatcher } = await createTenant();
    const existing = await createLocation(company.id);
    const agent = await signIn(app, dispatcher.email);

    const response = await agent.delete(`/api/locations/${existing.id}`);

    expect([404, 405]).toContain(response.status);
  });

  it('deactivates through its own endpoint instead', async () => {
    const { company, dispatcher } = await createTenant();
    const existing = await createLocation(company.id);
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .patch(`/api/locations/${existing.id}/active`)
      .send({ isActive: false });

    expect(response.status).toBe(200);
    expect(response.body.data.isActive).toBe(false);
  });

  it('fails with 400 on a country code that is not two letters', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .post('/api/locations')
      .send({ ...location('Bad Country'), country: 'BIH' });

    expect(response.status).toBe(400);
  });
});

describe('location coordinates', () => {
  it('accepts a location with no coordinates at all', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent.post('/api/locations').send(location('Unplaced Depot'));

    expect(response.status).toBe(201);
    expect(response.body.data.latitude).toBeNull();
    expect(response.body.data.longitude).toBeNull();
  });

  it('stores a southern/western (negative) coordinate', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent.post('/api/locations').send({
      ...location('Montevideo Yard'),
      latitude: '-34.901100',
      longitude: '-56.164500',
    });

    expect(response.status).toBe(201);
    expect(response.body.data.latitude).toBe('-34.901100');
  });

  it('returns coordinates as STRINGS, so a DECIMAL never round-trips through a float', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const { body } = await agent
      .post('/api/locations')
      .send({ ...location('Precise Depot'), latitude: '43.856300', longitude: '18.413100' });

    expect(typeof body.data.latitude).toBe('string');
    expect(body.data.latitude).toBe('43.856300');
  });

  it('normalises a comma decimal separator, like every other numeric field', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const { body } = await agent
      .post('/api/locations')
      .send({ ...location('Comma Depot'), latitude: '43,8563', longitude: '18,4131' });

    expect(body.data.latitude).toBe('43.856300');
  });

  it('refuses a latitude outside -90..90 with a 400', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .post('/api/locations')
      .send({ ...location('Impossible'), latitude: '95.000000', longitude: '18.413100' });

    expect(response.status).toBe(400);
  });

  it('refuses a longitude outside -180..180 with a 400', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .post('/api/locations')
      .send({ ...location('Impossible Too'), latitude: '43.856300', longitude: '200.000000' });

    expect(response.status).toBe(400);
  });

  it('refuses half a coordinate with a 400, not a 500 from the CHECK constraint', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .post('/api/locations')
      .send({ ...location('Half Placed'), latitude: '43.856300' });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/latitude and a longitude/i);
  });

  it('refuses a partial UPDATE that would leave half a coordinate behind', async () => {
    const { company, dispatcher } = await createTenant();
    const existing = await createLocation(company.id);
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .patch(`/api/locations/${existing.id}`)
      .send({ longitude: '18.413100' });

    expect(response.status).toBe(400);
  });

  it('clears both together', async () => {
    const { company, dispatcher } = await createTenant();
    const existing = await createLocation(company.id, {
      latitude: '43.856300',
      longitude: '18.413100',
    });
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .patch(`/api/locations/${existing.id}`)
      .send({ latitude: null, longitude: null });

    expect(response.status).toBe(200);
    expect(response.body.data.latitude).toBeNull();
    expect(response.body.data.longitude).toBeNull();
  });

  it('refuses clearing only one of the two', async () => {
    const { company, dispatcher } = await createTenant();
    const existing = await createLocation(company.id, {
      latitude: '43.856300',
      longitude: '18.413100',
    });
    const agent = await signIn(app, dispatcher.email);

    const response = await agent.patch(`/api/locations/${existing.id}`).send({ latitude: null });

    expect(response.status).toBe(400);
  });

  it('refuses text where a number belongs', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .post('/api/locations')
      .send({ ...location('Wordy'), latitude: 'north a bit', longitude: '18.413100' });

    expect(response.status).toBe(400);
  });
});

describe('members — admin only', () => {
  it('lets an admin list members', async () => {
    const { admin } = await createTenant();
    const agent = await signIn(app, admin.email);

    const response = await agent.get('/api/members');

    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeGreaterThanOrEqual(3);
  });

  it('fails for a dispatcher with 403', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    expect((await agent.get('/api/members')).status).toBe(403);
  });

  it('refuses an admin changing their OWN role — the last-admin safeguard', async () => {
    const { admin } = await createTenant();
    const agent = await signIn(app, admin.email);

    const members = await agent.get('/api/members');
    const own = members.body.data.find(
      (member: { userId: string }) => member.userId === admin.id,
    );

    const response = await agent
      .patch(`/api/members/${own.membershipId}`)
      .send({ role: 'viewer' });

    expect(response.status).toBe(409);
  });

  it('lets an admin change someone else’s role', async () => {
    const { admin, viewer } = await createTenant();
    const agent = await signIn(app, admin.email);

    const members = await agent.get('/api/members');
    const theirs = members.body.data.find(
      (member: { userId: string }) => member.userId === viewer.id,
    );

    const response = await agent
      .patch(`/api/members/${theirs.membershipId}`)
      .send({ role: 'dispatcher' });

    expect(response.status).toBe(200);
    expect(response.body.data.role).toBe('dispatcher');
  });

  it('404s a membership id from another company', async () => {
    const a = await createTenant();
    const b = await createTenant();

    const theirAdmin = await signIn(app, b.admin.email);
    const theirMembers = await theirAdmin.get('/api/members');
    const theirMembershipId = theirMembers.body.data[0].membershipId;

    const agent = await signIn(app, a.admin.email);
    const response = await agent.patch(`/api/members/${theirMembershipId}`).send({ role: 'viewer' });

    expect(response.status).toBe(404);
  });
});

describe('company profile', () => {
  it('refuses to change the slug — it is the stable key', async () => {
    const { admin, company } = await createTenant();
    const agent = await signIn(app, admin.email);

    const response = await agent.patch('/api/company').send({ slug: 'renamed' });

    expect([400, 200]).toContain(response.status);

    const after = await agent.get('/api/company');
    expect(after.body.data.slug).toBe(company.slug);
  });
});
