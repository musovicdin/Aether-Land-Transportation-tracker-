import { describe, expect, it } from 'vitest';

import {
  DRIVER_SETTABLE_STATUSES,
  getMyWork,
  myDriverRecord,
  setMyStopStatus,
  setMyTransportStatus,
} from '../../src/services/driverAppService.js';
import {
  createDriverAccount,
  createLocation,
  createStop,
  createTenant,
  createTransport,
  createUser,
  createMembership,
} from '../helpers/factories.js';

describe('whose work a driver can see', () => {
  it('returns my own non-terminal assignments', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);

    await createTransport(company.id, {
      reference: 'MINE-1',
      status: 'in_transit',
      driverId: driver.id,
    });

    const work = await getMyWork(company.id, user.id);

    expect(work.transports.map((t) => t.reference)).toEqual(['MINE-1']);
    expect(work.driver.id).toBe(driver.id);
  });

  it('does NOT return a colleague’s transport in the same company', async () => {
    const { company } = await createTenant();
    const mine = await createDriverAccount(company.id, { lastName: 'Mine' });
    const theirs = await createDriverAccount(company.id, { lastName: 'Theirs' });

    await createTransport(company.id, {
      reference: 'THEIRS-1',
      status: 'in_transit',
      driverId: theirs.driver.id,
    });

    const work = await getMyWork(company.id, mine.user.id);

    expect(work.transports).toHaveLength(0);
  });

  it('does not return another tenant’s transport', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const mine = await createDriverAccount(a.company.id);
    const other = await createDriverAccount(b.company.id);

    await createTransport(b.company.id, {
      reference: 'OTHER-TENANT',
      status: 'in_transit',
      driverId: other.driver.id,
    });

    const work = await getMyWork(a.company.id, mine.user.id);

    expect(work.transports).toHaveLength(0);
  });

  it('excludes an unassigned transport', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);

    await createTransport(company.id, { status: 'in_transit', driverId: null });

    expect((await getMyWork(company.id, user.id)).transports).toHaveLength(0);
  });

  it('excludes completed and cancelled journeys, keeps the live ones', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);

    for (const status of ['completed', 'cancelled'] as const) {
      await createTransport(company.id, {
        reference: `DONE-${status}`,
        status,
        driverId: driver.id,
      });
    }

    await createTransport(company.id, {
      reference: 'LIVE',
      status: 'planned',
      driverId: driver.id,
    });

    const work = await getMyWork(company.id, user.id);

    expect(work.transports.map((t) => t.reference)).toEqual(['LIVE']);
  });

  it('refuses an account with the driver role but no driver record', async () => {
    const { company } = await createTenant();
    const stranger = await createUser();
    await createMembership(company.id, stranger.id, 'driver');

    await expect(getMyWork(company.id, stranger.id)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('refuses a driver record from another company for the same user', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const { user } = await createDriverAccount(a.company.id);

    await expect(myDriverRecord(b.company.id, user.id)).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});

describe('what a driver is offered', () => {
  it('never offers cancelled, even though the lifecycle allows it', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);

    await createTransport(company.id, { status: 'in_transit', driverId: driver.id });

    const [transport] = (await getMyWork(company.id, user.id)).transports;

    expect(transport?.allowedStatuses).not.toContain('cancelled');
    expect(transport?.allowedStatuses).toContain('arrived');
  });

  it('offers nothing outside the driver allowlist', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);

    await createTransport(company.id, { status: 'arrived', driverId: driver.id });

    const [transport] = (await getMyWork(company.id, user.id)).transports;

    for (const status of transport?.allowedStatuses ?? []) {
      expect(DRIVER_SETTABLE_STATUSES).toContain(status);
    }
  });

  it('points at the first unserved stop and offers actions only there', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);
    const location = await createLocation(company.id);

    const transport = await createTransport(company.id, {
      status: 'in_transit',
      driverId: driver.id,
      actualDepartureAt: new Date(),
    });

    await createStop(company.id, transport.id, location.id, {
      sequence: 1,
      status: 'completed',
    });
    await createStop(company.id, transport.id, location.id, { sequence: 2, status: 'pending' });
    await createStop(company.id, transport.id, location.id, { sequence: 3, status: 'pending' });

    const [view] = (await getMyWork(company.id, user.id)).transports;
    const [first, second, third] = view!.stops;

    expect(view?.nextStopId).toBe(second?.id);
    expect(first?.allowedStatuses).toEqual([]);
    expect(second?.allowedStatuses).toEqual(['arrived']);
    expect(third?.allowedStatuses).toEqual([]);
  });

  it('offers no stop action before the transport has actually departed', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);
    const location = await createLocation(company.id);

    const transport = await createTransport(company.id, {
      status: 'loading',
      driverId: driver.id,
      actualDepartureAt: null,
    });

    await createStop(company.id, transport.id, location.id, { sequence: 1 });

    const [view] = (await getMyWork(company.id, user.id)).transports;

    expect(view?.stops[0]?.allowedStatuses).toEqual([]);
  });

  it('returns stops in sequence order even when created out of order', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);
    const location = await createLocation(company.id);

    const transport = await createTransport(company.id, {
      status: 'in_transit',
      driverId: driver.id,
    });

    await createStop(company.id, transport.id, location.id, { sequence: 3 });
    await createStop(company.id, transport.id, location.id, { sequence: 1 });
    await createStop(company.id, transport.id, location.id, { sequence: 2 });

    const [view] = (await getMyWork(company.id, user.id)).transports;

    expect(view?.stops.map((stop) => stop.sequence)).toEqual([1, 2, 3]);
  });

  it('carries the licence status so a driver can see it expiring', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id, { licenceExpiresOn: '2020-01-01' });

    const work = await getMyWork(company.id, user.id);

    expect(work.driver.licenceStatus).toBe('expired');
  });
});

describe('acting on someone else’s transport', () => {
  it('refuses a status change on a colleague’s transport with 404', async () => {
    const { company } = await createTenant();
    const mine = await createDriverAccount(company.id, { lastName: 'Mine' });
    const theirs = await createDriverAccount(company.id, { lastName: 'Theirs' });

    const transport = await createTransport(company.id, {
      status: 'in_transit',
      driverId: theirs.driver.id,
    });

    await expect(
      setMyTransportStatus(company.id, mine.user.id, transport.id, 'arrived'),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('refuses a stop change on a colleague’s transport with 404', async () => {
    const { company } = await createTenant();
    const mine = await createDriverAccount(company.id, { lastName: 'Mine' });
    const theirs = await createDriverAccount(company.id, { lastName: 'Theirs' });
    const location = await createLocation(company.id);

    const transport = await createTransport(company.id, {
      status: 'in_transit',
      driverId: theirs.driver.id,
      actualDepartureAt: new Date(),
    });
    const stop = await createStop(company.id, transport.id, location.id, { sequence: 1 });

    await expect(
      setMyStopStatus(company.id, mine.user.id, transport.id, stop.id, 'arrived'),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('refuses another tenant’s transport with 404', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const mine = await createDriverAccount(a.company.id);
    const other = await createDriverAccount(b.company.id);

    const transport = await createTransport(b.company.id, {
      status: 'in_transit',
      driverId: other.driver.id,
    });

    await expect(
      setMyTransportStatus(a.company.id, mine.user.id, transport.id, 'arrived'),
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('the lifecycle still owns the rules', () => {
  it('delegates, so an illegal transition is still a 409', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);

    const transport = await createTransport(company.id, {
      status: 'in_transit',
      driverId: driver.id,
    });

    await expect(
      setMyTransportStatus(company.id, user.id, transport.id, 'unloading'),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('records the USER as the actor on the event it writes', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);

    const transport = await createTransport(company.id, {
      status: 'in_transit',
      driverId: driver.id,
    });

    await setMyTransportStatus(company.id, user.id, transport.id, 'arrived');

    const { TransportEvent } = await import('../../src/models/transportEvent.js');
    const event = await TransportEvent.findOne({
      where: { companyId: company.id, transportId: transport.id, eventType: 'status_changed' },
      order: [['createdAt', 'DESC']],
    });

    expect(event?.userId).toBe(user.id);
    expect(event?.source).toBe('manual');
  });
});
