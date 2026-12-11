import { describe, expect, it } from 'vitest';

import { getDashboard } from '../../src/services/dashboardService.js';
import { dayRangeIn } from '../../src/lib/zonedTime.js';
import {
  createDriver,
  createTenant,
  createTransport,
  createVehicle,
  recordEvent,
} from '../helpers/factories.js';

const DAY = 24 * 60 * 60 * 1000;

describe('dashboard metrics', () => {
  it('counts active, upcoming and delayed separately', async () => {
    const { company } = await createTenant();

    await createTransport(company.id, { status: 'in_transit' });
    await createTransport(company.id, { status: 'loading' });
    await createTransport(company.id, { status: 'planned' });
    await createTransport(company.id, { status: 'draft' });
    await createTransport(company.id, { status: 'arrived', isDelayed: true });

    const view = await getDashboard(company.id);

    expect(view.metrics.active).toBe(3);
    expect(view.metrics.upcoming).toBe(1);
    expect(view.metrics.delayed).toBe(1);
  });

  it('excludes a terminal transport from the delayed metric — a finished journey is not late', async () => {
    const { company } = await createTenant();
    await createTransport(company.id, { status: 'completed', isDelayed: true });

    const view = await getDashboard(company.id);

    expect(view.metrics.delayed).toBe(0);
  });

  it('keeps the delayed TABLE in step with the delayed METRIC', async () => {
    const { company } = await createTenant();
    await createTransport(company.id, { status: 'in_transit', isDelayed: true });
    await createTransport(company.id, { status: 'cancelled', isDelayed: true });

    const view = await getDashboard(company.id);

    expect(view.delayedTransports).toHaveLength(view.metrics.delayed);
  });

  it('counts a transport completed today in the COMPANY zone, not UTC', async () => {
    const { company } = await createTenant({ timezone: 'Pacific/Kiritimati' });
    const { start } = dayRangeIn('Pacific/Kiritimati');

    await createTransport(company.id, {
      status: 'completed',
      actualArrivalAt: new Date(start.getTime() + 60_000),
    });

    const view = await getDashboard(company.id);

    expect(view.timeZone).toBe('Pacific/Kiritimati');
    expect(view.metrics.completedToday).toBe(1);
  });

  it('does not count a transport completed yesterday', async () => {
    const { company } = await createTenant();
    const { start } = dayRangeIn('Europe/Sarajevo');

    await createTransport(company.id, {
      status: 'completed',
      actualArrivalAt: new Date(start.getTime() - 60_000),
    });

    const view = await getDashboard(company.id);

    expect(view.metrics.completedToday).toBe(0);
  });

  it('counts free vehicles and drivers', async () => {
    const { company } = await createTenant();
    await createVehicle(company.id, { status: 'available' });
    await createVehicle(company.id, { status: 'available' });
    await createVehicle(company.id, { status: 'maintenance' });
    await createDriver(company.id, { status: 'available' });
    await createDriver(company.id, { status: 'on_leave' });

    const view = await getDashboard(company.id);

    expect(view.metrics.availableVehicles).toBe(2);
    expect(view.metrics.availableDrivers).toBe(1);
  });
});

describe('status distribution', () => {
  it('returns all ten statuses, zeros included, so a chart never reshapes', async () => {
    const { company } = await createTenant();
    await createTransport(company.id, { status: 'draft' });

    const view = await getDashboard(company.id);

    expect(view.statusDistribution).toHaveLength(10);
    expect(view.statusDistribution.find((row) => row.status === 'draft')?.count).toBe(1);
    expect(view.statusDistribution.find((row) => row.status === 'unloading')?.count).toBe(0);
  });
});

describe('recent activity', () => {
  it('excludes GPS fixes, which would otherwise be the only thing on the list', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    const events = await import('../../src/services/transportEventService.js');
    await recordEvent(company.id, {
      transportId: transport.id,
      eventType: 'departed',
      userId: dispatcher.id,
    });
    for (let i = 0; i < 6; i += 1) {
      await events.recordPosition(company.id, transport.id, {
        latitude: '44.100000',
        longitude: '17.100000',
        source: 'gps',
        userId: null,
      });
    }

    const view = await getDashboard(company.id);

    expect(view.recentActivity.length).toBeGreaterThan(0);
    expect(view.recentActivity.every((entry) => entry.eventType !== 'position_reported')).toBe(true);
  });
});

describe('every dashboard number is tenant-scoped (PRD §9.13)', () => {
  it('never counts another company’s transports, vehicles or drivers', async () => {
    const a = await createTenant();
    const b = await createTenant();

    await createTransport(b.company.id, { status: 'in_transit' });
    await createTransport(b.company.id, { status: 'planned' });
    await createVehicle(b.company.id, { status: 'available' });
    await createDriver(b.company.id, { status: 'available' });

    const view = await getDashboard(a.company.id);

    expect(view.metrics.active).toBe(0);
    expect(view.metrics.upcoming).toBe(0);
    expect(view.metrics.availableVehicles).toBe(0);
    expect(view.metrics.availableDrivers).toBe(0);
    expect(view.activeTransports).toHaveLength(0);
    expect(view.recentActivity).toHaveLength(0);
  });

  it('shows an empty company zeroes rather than failing', async () => {
    const { company } = await createTenant();

    const view = await getDashboard(company.id);

    expect(view.metrics.active).toBe(0);
    expect(view.statusDistribution).toHaveLength(10);
    expect(view.activeTransports).toEqual([]);
  });
});

describe('upcoming departures', () => {
  it('orders by the soonest planned departure', async () => {
    const { company } = await createTenant();
    const later = await createTransport(company.id, {
      status: 'planned',
      plannedDepartureAt: new Date(Date.now() + 5 * DAY),
    });
    const sooner = await createTransport(company.id, {
      status: 'planned',
      plannedDepartureAt: new Date(Date.now() + 1 * DAY),
    });

    const view = await getDashboard(company.id);
    const order = view.upcomingDepartures.map((transport) => transport.id);

    expect(order.indexOf(sooner.id)).toBeLessThan(order.indexOf(later.id));
  });
});
