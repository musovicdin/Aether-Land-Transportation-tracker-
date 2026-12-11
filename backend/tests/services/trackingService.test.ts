import { describe, expect, it } from 'vitest';

import { getFleet } from '../../src/services/trackingService.js';
import {
  createDriver,
  createLocation,
  createStop,
  createTenant,
  createTransport,
  createVehicle,
  recordEvent,
} from '../helpers/factories.js';

const placed = (companyId: string, latitude: string, longitude: string, city = 'Sarajevo') =>
  createLocation(companyId, { latitude, longitude, city });

async function reportPosition(
  companyId: string,
  transportId: string,
  latitude: string,
  longitude: string,
  occurredAt = new Date(),
) {
  return recordEvent(companyId, {
    transportId,
    eventType: 'position_reported',
    source: 'gps',
    userId: null,
    latitude,
    longitude,
    occurredAt,
  });
}

describe('which transports reach the map', () => {
  it('includes every transport out on the road', async () => {
    const { company } = await createTenant();

    for (const status of ['loading', 'dispatched', 'in_transit', 'arrived', 'unloading'] as const) {
      await createTransport(company.id, { status });
    }

    const fleet = await getFleet(company.id);

    expect(fleet.transports).toHaveLength(5);
  });

  it('excludes transports that have not started or have finished', async () => {
    const { company } = await createTenant();

    for (const status of ['draft', 'planned', 'ready_for_dispatch', 'completed', 'cancelled'] as const) {
      await createTransport(company.id, { status });
    }

    const fleet = await getFleet(company.id);

    expect(fleet.transports).toEqual([]);
  });

  it('never returns another company’s transports', async () => {
    const mine = await createTenant();
    const theirs = await createTenant();

    await createTransport(mine.company.id, { status: 'in_transit', reference: 'MINE-1' });
    await createTransport(theirs.company.id, { status: 'in_transit', reference: 'THEIRS-1' });

    const fleet = await getFleet(mine.company.id);

    expect(fleet.transports.map((t) => t.reference)).toEqual(['MINE-1']);
  });
});

describe('positions', () => {
  it('reports the most recent fix, not the first', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    const earlier = new Date(Date.now() - 60_000);
    await reportPosition(company.id, transport.id, '43.856300', '18.413100', earlier);
    await reportPosition(company.id, transport.id, '44.203900', '17.906600');

    const fleet = await getFleet(company.id);

    expect(fleet.transports[0]?.position?.latitude).toBe('44.203900');
    expect(fleet.transports[0]?.position?.source).toBe('gps');
  });

  it('keeps coordinates as STRINGS — a DECIMAL must not round-trip through a float', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });
    await reportPosition(company.id, transport.id, '43.856300', '18.413100');

    const fleet = await getFleet(company.id);

    expect(fleet.transports[0]?.position?.latitude).toBe('43.856300');
    expect(typeof fleet.transports[0]?.position?.longitude).toBe('string');
  });

  it('keeps a transport that has never reported, and counts it as unlocated', async () => {
    const { company } = await createTenant();
    const seen = await createTransport(company.id, { status: 'in_transit', reference: 'SEEN' });
    await createTransport(company.id, { status: 'in_transit', reference: 'UNSEEN' });
    await reportPosition(company.id, seen.id, '43.856300', '18.413100');

    const fleet = await getFleet(company.id);

    expect(fleet.transports).toHaveLength(2);
    expect(fleet.unlocated).toBe(1);
    expect(fleet.transports.find((t) => t.reference === 'UNSEEN')?.position).toBeNull();
  });

  it('does not borrow another transport’s position', async () => {
    const { company } = await createTenant();
    const moving = await createTransport(company.id, { status: 'in_transit', reference: 'A' });
    await createTransport(company.id, { status: 'in_transit', reference: 'B' });
    await reportPosition(company.id, moving.id, '43.856300', '18.413100');

    const fleet = await getFleet(company.id);

    expect(fleet.transports.find((t) => t.reference === 'B')?.position).toBeNull();
  });
});

describe('the route drawn under the truck', () => {
  it('returns the stops in sequence order', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    const first = await placed(company.id, '43.856300', '18.413100');
    const second = await placed(company.id, '44.203900', '17.906600', 'Zenica');
    const third = await placed(company.id, '44.538200', '18.676100', 'Tuzla');

    await createStop(company.id, transport.id, third.id, { sequence: 3 });
    await createStop(company.id, transport.id, first.id, { sequence: 1 });
    await createStop(company.id, transport.id, second.id, { sequence: 2 });

    const fleet = await getFleet(company.id);

    expect(fleet.transports[0]?.stops.map((stop) => stop.sequence)).toEqual([1, 2, 3]);
    expect(fleet.transports[0]?.stops.map((stop) => stop.location.city)).toEqual([
      'Sarajevo',
      'Zenica',
      'Tuzla',
    ]);
  });

  it('omits a stop whose location has no coordinates, and keeps the rest', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    const known = await placed(company.id, '43.856300', '18.413100');
    const unplaced = await createLocation(company.id, { city: 'Nowhere' });

    await createStop(company.id, transport.id, known.id, { sequence: 1 });
    await createStop(company.id, transport.id, unplaced.id, { sequence: 2 });

    const fleet = await getFleet(company.id);

    expect(fleet.transports[0]?.stops).toHaveLength(1);
    expect(fleet.transports[0]?.stops[0]?.location.id).toBe(known.id);
  });

  it('gives a transport with no stops an empty route rather than failing', async () => {
    const { company } = await createTenant();
    await createTransport(company.id, { status: 'in_transit' });

    const fleet = await getFleet(company.id);

    expect(fleet.transports[0]?.stops).toEqual([]);
  });

  it('does not put one transport’s stops on another', async () => {
    const { company } = await createTenant();
    const mine = await createTransport(company.id, { status: 'in_transit', reference: 'A' });
    await createTransport(company.id, { status: 'in_transit', reference: 'B' });
    const location = await placed(company.id, '43.856300', '18.413100');

    await createStop(company.id, mine.id, location.id, { sequence: 1 });

    const fleet = await getFleet(company.id);

    expect(fleet.transports.find((t) => t.reference === 'B')?.stops).toEqual([]);
    expect(fleet.transports.find((t) => t.reference === 'A')?.stops).toHaveLength(1);
  });
});

describe('what the marker needs to label itself', () => {
  it('carries the vehicle, driver and conditions', async () => {
    const { company } = await createTenant();
    const vehicle = await createVehicle(company.id, { plate: 'A12-E-345' });
    const driver = await createDriver(company.id, { lastName: 'Hadzic' });

    await createTransport(company.id, {
      status: 'in_transit',
      vehicleId: vehicle.id,
      driverId: driver.id,
      isDelayed: true,
      delayReason: 'Border queue',
    });

    const [view] = (await getFleet(company.id)).transports;

    expect(view?.vehicle?.plate).toBe('A12-E-345');
    expect(view?.driver?.lastName).toBe('Hadzic');
    expect(view?.status).toBe('in_transit');
    expect(view?.isDelayed).toBe(true);
  });

  it('copes with an unassigned transport', async () => {
    const { company } = await createTenant();
    await createTransport(company.id, { status: 'loading' });

    const [view] = (await getFleet(company.id)).transports;

    expect(view?.vehicle).toBeNull();
    expect(view?.driver).toBeNull();
  });
});
