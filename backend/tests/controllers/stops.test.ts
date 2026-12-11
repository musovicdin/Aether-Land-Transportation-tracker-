import type { Express } from 'express';
import { beforeAll, describe, expect, it } from 'vitest';

import { signIn, testApp } from '../helpers/api.js';
import { createLocation, createTenant, createTransport, createVehicle } from '../helpers/factories.js';

let app: Express;

beforeAll(() => {
  app = testApp();
});

let names = 0;
const uniqueLocation = (companyId: string) =>
  createLocation(companyId, { name: `Stops ${(names += 1)}` });

describe('POST /api/transports/:id/stops', () => {
  it('adds a stop and returns the WHOLE ordered route', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);
    const first = await uniqueLocation(company.id);
    const second = await uniqueLocation(company.id);
    const agent = await signIn(app, dispatcher.email);

    await agent
      .post(`/api/transports/${transport.id}/stops`)
      .send({ locationId: first.id, stopType: 'pickup' });

    const response = await agent
      .post(`/api/transports/${transport.id}/stops`)
      .send({ locationId: second.id, stopType: 'delivery' });

    expect(response.status).toBe(201);
    expect(response.body.data).toHaveLength(2);
    expect(response.body.data.map((stop: { sequence: number }) => stop.sequence)).toEqual([1, 2]);
  });

  it('hands the UI allowedOperations so it keeps no stop-type map', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);
    const location = await uniqueLocation(company.id);
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .post(`/api/transports/${transport.id}/stops`)
      .send({ locationId: location.id, stopType: 'pickup' });

    expect(response.body.data[0].allowedOperations).toEqual(['loading']);
  });

  it('fails for a viewer with 403', async () => {
    const { company, viewer } = await createTenant();
    const transport = await createTransport(company.id);
    const location = await uniqueLocation(company.id);
    const agent = await signIn(app, viewer.email);

    const response = await agent
      .post(`/api/transports/${transport.id}/stops`)
      .send({ locationId: location.id, stopType: 'delivery' });

    expect(response.status).toBe(403);
  });

  it('fails with 400 when no location is given — a stop with no place is not a stop', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .post(`/api/transports/${transport.id}/stops`)
      .send({ stopType: 'delivery' });

    expect(response.status).toBe(400);
  });

  it('fails with 400 on an invalid stop type', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);
    const location = await uniqueLocation(company.id);
    const agent = await signIn(app, dispatcher.email);

    const response = await agent
      .post(`/api/transports/${transport.id}/stops`)
      .send({ locationId: location.id, stopType: 'dropoff' });

    expect(response.status).toBe(400);
  });
});

describe('PATCH /api/transports/:id/stops/reorder', () => {
  it('reorders when given the complete order', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);
    const agent = await signIn(app, dispatcher.email);

    const ids: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const location = await uniqueLocation(company.id);
      const added = await agent
        .post(`/api/transports/${transport.id}/stops`)
        .send({ locationId: location.id, stopType: 'delivery' });
      ids.push(added.body.data.at(-1).id);
    }

    const reversed = [...ids].reverse();
    const response = await agent
      .patch(`/api/transports/${transport.id}/stops/reorder`)
      .send({ stopIds: reversed });

    expect(response.status).toBe(200);
    expect(response.body.data.map((stop: { id: string }) => stop.id)).toEqual(reversed);
  });

  it('fails with 400 on a partial order', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);
    const agent = await signIn(app, dispatcher.email);

    const location = await uniqueLocation(company.id);
    const added = await agent
      .post(`/api/transports/${transport.id}/stops`)
      .send({ locationId: location.id, stopType: 'delivery' });
    const other = await uniqueLocation(company.id);
    await agent
      .post(`/api/transports/${transport.id}/stops`)
      .send({ locationId: other.id, stopType: 'delivery' });

    const response = await agent
      .patch(`/api/transports/${transport.id}/stops/reorder`)
      .send({ stopIds: [added.body.data[0].id] });

    expect(response.status).toBe(400);
  });
});

describe('cargo operations through the API', () => {
  async function arrivedDeliveryStop() {
    const { company, dispatcher } = await createTenant();
    const vehicle = await createVehicle(company.id);
    const transport = await createTransport(company.id, {
      status: 'in_transit',
      vehicleId: vehicle.id,
      actualDepartureAt: new Date(),
    });
    const location = await uniqueLocation(company.id);
    const agent = await signIn(app, dispatcher.email);

    const added = await agent
      .post(`/api/transports/${transport.id}/stops`)
      .send({ locationId: location.id, stopType: 'delivery' });
    const stopId = added.body.data[0].id;

    await agent
      .patch(`/api/transports/${transport.id}/stops/${stopId}/status`)
      .send({ status: 'arrived' });

    return { agent, transportId: transport.id, stopId };
  }

  it('starts and completes an unloading, returning the whole route each time', async () => {
    const { agent, transportId, stopId } = await arrivedDeliveryStop();

    const started = await agent
      .post(`/api/transports/${transportId}/stops/${stopId}/unloading`)
      .send({});
    expect(started.status).toBe(201);
    expect(started.body.data[0].status).toBe('in_progress');

    const completed = await agent
      .post(`/api/transports/${transportId}/stops/${stopId}/unloading/completion`)
      .send({ confirmed: true });
    expect(completed.status).toBe(200);
    expect(completed.body.data[0].unloading.completedAt).toBeTruthy();
  });

  it('refuses a LOADING at a delivery stop with 409', async () => {
    const { agent, transportId, stopId } = await arrivedDeliveryStop();

    const response = await agent
      .post(`/api/transports/${transportId}/stops/${stopId}/loading`)
      .send({});

    expect(response.status).toBe(409);
  });

  it('refuses to serve the stop while the unloading is still open', async () => {
    const { agent, transportId, stopId } = await arrivedDeliveryStop();

    await agent.post(`/api/transports/${transportId}/stops/${stopId}/unloading`).send({});

    const response = await agent
      .patch(`/api/transports/${transportId}/stops/${stopId}/status`)
      .send({ status: 'completed' });

    expect(response.status).toBe(409);
  });

  it('requires notes when a delivery discrepancy is reported', async () => {
    const { agent, transportId, stopId } = await arrivedDeliveryStop();

    await agent.post(`/api/transports/${transportId}/stops/${stopId}/unloading`).send({});

    const response = await agent
      .post(`/api/transports/${transportId}/stops/${stopId}/unloading/completion`)
      .send({ confirmed: true, discrepancyType: 'damaged' });

    expect([400, 409]).toContain(response.status);
  });

  it('has no amend or delete endpoint for a recorded operation', async () => {
    const { agent, transportId, stopId } = await arrivedDeliveryStop();

    await agent.post(`/api/transports/${transportId}/stops/${stopId}/unloading`).send({});

    const amend = await agent
      .patch(`/api/transports/${transportId}/stops/${stopId}/unloading`)
      .send({ confirmed: true });
    const remove = await agent.delete(`/api/transports/${transportId}/stops/${stopId}/unloading`);

    expect([404, 405]).toContain(amend.status);
    expect([404, 405]).toContain(remove.status);
  });
});
