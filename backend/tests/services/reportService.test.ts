import { describe, expect, it } from 'vitest';

import { REPORT_KEYS, type ReportKey } from '../../src/schemas/report.js';
import { runReport, type ReportView } from '../../src/services/reportService.js';
import * as stopService from '../../src/services/stopService.js';
import * as transportService from '../../src/services/transportService.js';
import {
  createDriver,
  createLocation,
  createTenant,
  createTransport,
  createVehicle,
  type Tenant,
} from '../helpers/factories.js';

const EMPTY = {};
const run = (companyId: string, report: ReportKey, query: Record<string, unknown> = EMPTY) =>
  runReport(companyId, report, query as never);

const stat = (view: ReportView, label: string) =>
  view.summary.find((entry) => entry.label === label)?.value;

const DAY = 24 * 60 * 60 * 1000;

async function populated(): Promise<{ tenant: Tenant; vehicleId: string; driverId: string }> {
  const tenant = await createTenant();
  const { company, dispatcher } = tenant;

  const vehicle = await createVehicle(company.id);
  await createVehicle(company.id);
  const driver = await createDriver(company.id);

  const transport = await createTransport(company.id, {
    status: 'in_transit',
    vehicleId: vehicle.id,
    driverId: driver.id,
    actualDepartureAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
    plannedDepartureAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
    plannedArrivalAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
  });

  const location = await createLocation(company.id);
  const stops = await stopService.addStop(company.id, dispatcher.id, transport.id, {
    locationId: location.id,
    stopType: 'delivery',
    plannedArrivalAt: new Date(Date.now() + 60 * 60 * 1000),
  });
  const arrived = await stopService.setStopStatus(
    company.id,
    dispatcher.id,
    transport.id,
    stops[0]!.id,
    'arrived',
  );

  await stopService.startStopOperation(
    company.id,
    dispatcher.id,
    transport.id,
    arrived[0]!.id,
    'unloading',
    { startedAt: new Date(Date.now() - 30 * 60 * 1000) },
  );
  await stopService.completeStopOperation(
    company.id,
    dispatcher.id,
    transport.id,
    arrived[0]!.id,
    'unloading',
    { confirmed: true },
  );

  await transportService.setTransportCondition(
    company.id,
    dispatcher.id,
    transport.id,
    'report_delay',
    'Border queue',
  );

  return { tenant, vehicleId: vehicle.id, driverId: driver.id };
}

describe('every report answers for an empty company', () => {
  it.each(REPORT_KEYS)('%s returns a well-formed, empty-but-valid view', async (report) => {
    const { company } = await createTenant();

    const view = await run(company.id, report);

    expect(view.report).toBe(report);
    expect(view.title).toBeTruthy();
    expect(view.dateField).toBeTruthy();
    expect(view.columns.length).toBeGreaterThan(0);
    expect(view.summary.length).toBeGreaterThanOrEqual(3);
    expect(view.truncated).toBe(false);
    expect(view.rowCount).toBe(view.rows.length);
    expect(() => new Date(view.generatedAt).toISOString()).not.toThrow();
  });
});

describe('every report declares columns its rows actually carry', () => {
  it.each(REPORT_KEYS)('%s', async (report) => {
    const { tenant } = await populated();

    const view = await run(tenant.company.id, report);
    if (view.rows.length === 0) return;

    for (const column of view.columns) {
      expect(view.rows[0], `column "${column.key}" is missing from the row`).toHaveProperty(
        column.key,
      );
    }
  });
});

describe('transport history', () => {
  it('lists the company’s transports with planned and actual times', async () => {
    const { tenant } = await populated();

    const view = await run(tenant.company.id, 'transport-history');

    expect(view.rowCount).toBe(1);
    expect(view.rows[0]).toHaveProperty('plannedDepartureAt');
    expect(view.rows[0]).toHaveProperty('actualArrivalAt');
  });

  it('narrows to a single status when filtered', async () => {
    const { company } = await createTenant();
    await createTransport(company.id, { status: 'completed' });
    await createTransport(company.id, { status: 'draft' });

    const view = await run(company.id, 'transport-history', { status: 'completed' });

    expect(view.rowCount).toBe(1);
    expect(view.rows[0]!['status']).toBe('completed');
  });

  it('returns nothing for a date range that predates the data', async () => {
    const { tenant } = await populated();

    const view = await run(tenant.company.id, 'transport-history', {
      from: new Date('2000-01-01T00:00:00Z'),
      to: new Date('2000-12-31T00:00:00Z'),
    });

    expect(view.rowCount).toBe(0);
    expect(stat(view, 'Transports')).toBe('0');
  });
});

describe('delivery report', () => {
  it('reports one row per completed unloading, with its timestamp', async () => {
    const { tenant } = await populated();

    const view = await run(tenant.company.id, 'delivery');

    expect(view.rowCount).toBe(1);
    expect(view.rows[0]!['deliveredAt']).toBeTruthy();
    expect(view.dateField).toBe('Delivery completed');
  });

  it('judges on time against the stop’s PLANNED arrival', async () => {
    const { tenant } = await populated();

    const view = await run(tenant.company.id, 'delivery');

    expect(view.rows[0]!['onTime']).toBe(true);
    expect(stat(view, 'On time')).toBe('1');
    expect(stat(view, 'Late')).toBe('0');
  });

  it('ignores an unloading that was started but never finished', async () => {
    const tenant = await createTenant();
    const { company, dispatcher } = tenant;
    const vehicle = await createVehicle(company.id);
    const transport = await createTransport(company.id, {
      status: 'in_transit',
      vehicleId: vehicle.id,
      actualDepartureAt: new Date(),
    });
    const location = await createLocation(company.id);
    const stops = await stopService.addStop(company.id, dispatcher.id, transport.id, {
      locationId: location.id,
      stopType: 'delivery',
    });
    const arrived = await stopService.setStopStatus(
      company.id,
      dispatcher.id,
      transport.id,
      stops[0]!.id,
      'arrived',
    );
    await stopService.startStopOperation(
      company.id,
      dispatcher.id,
      transport.id,
      arrived[0]!.id,
      'unloading',
      {},
    );

    const view = await run(company.id, 'delivery');

    expect(view.rowCount).toBe(0);
  });
});

describe('delay report', () => {
  it('reports an OPEN delay as ongoing, measured to now', async () => {
    const { tenant } = await populated();

    const view = await run(tenant.company.id, 'delay');

    expect(view.rowCount).toBe(1);
    expect(view.rows[0]!['ongoing']).toBe(true);
    expect(view.rows[0]!['clearedAt']).toBeNull();
    expect(view.rows[0]!['reason']).toBe('Border queue');
    expect(stat(view, 'Still delayed')).toBe('1');
  });

  it('pairs a cleared delay and measures its duration', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    await transportService.setTransportCondition(
      company.id,
      dispatcher.id,
      transport.id,
      'report_delay',
      'Snow',
    );
    await transportService.setTransportCondition(
      company.id,
      dispatcher.id,
      transport.id,
      'clear_delay',
    );

    const view = await run(company.id, 'delay');

    expect(view.rowCount).toBe(1);
    expect(view.rows[0]!['ongoing']).toBe(false);
    expect(view.rows[0]!['clearedAt']).toBeTruthy();
    expect(typeof view.rows[0]!['minutes']).toBe('number');
  });

  it('counts two delays on one transport as two periods, one transport', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    for (const reason of ['First', 'Second']) {
      await transportService.setTransportCondition(
        company.id,
        dispatcher.id,
        transport.id,
        'report_delay',
        reason,
      );
      await transportService.setTransportCondition(
        company.id,
        dispatcher.id,
        transport.id,
        'clear_delay',
      );
    }

    const view = await run(company.id, 'delay');

    expect(stat(view, 'Delay periods')).toBe('2');
    expect(stat(view, 'Transports affected')).toBe('1');
  });
});

describe('vehicle utilization', () => {
  it('lists UNUSED vehicles too — the question is which of the fleet is idle', async () => {
    const { tenant, vehicleId } = await populated();

    const view = await run(tenant.company.id, 'vehicle-utilization');

    expect(view.rowCount).toBe(2);
    expect(stat(view, 'Used')).toBe('1');
    expect(stat(view, 'Unused')).toBe('1');

    const used = view.rows.find((row) => row['id'] === vehicleId);
    expect(used!['transports']).toBe(1);
  });

  it('narrows to one vehicle when filtered', async () => {
    const { tenant, vehicleId } = await populated();

    const view = await run(tenant.company.id, 'vehicle-utilization', { vehicleId });

    expect(view.rowCount).toBe(1);
    expect(view.rows[0]!['id']).toBe(vehicleId);
  });
});

describe('driver activity', () => {
  it('tallies assignments per driver', async () => {
    const { tenant, driverId } = await populated();

    const view = await run(tenant.company.id, 'driver-activity');
    const row = view.rows.find((entry) => entry['id'] === driverId);

    expect(row!['transports']).toBe(1);
    expect(row!['active']).toBe(1);
    expect(row!['completed']).toBe(0);
  });
});

describe('status distribution', () => {
  it('returns all ten statuses with shares summing to 100', async () => {
    const { company } = await createTenant();
    await createTransport(company.id, { status: 'draft' });
    await createTransport(company.id, { status: 'completed' });

    const view = await run(company.id, 'status-distribution');

    expect(view.rows).toHaveLength(10);
    const total = view.rows.reduce((sum, row) => sum + Number(row['percentage']), 0);
    expect(total).toBeCloseTo(100, 1);
  });

  it('reports 0.0% everywhere rather than dividing by zero', async () => {
    const { company } = await createTenant();

    const view = await run(company.id, 'status-distribution');

    expect(view.rows.every((row) => row['percentage'] === '0.0')).toBe(true);
  });
});

describe('loading / unloading report', () => {
  it('merges both record types and averages each separately', async () => {
    const { tenant } = await populated();

    const view = await run(tenant.company.id, 'loading-unloading');

    expect(view.rowCount).toBe(1);
    expect(view.rows[0]!['kind']).toBe('unloading');
    expect(stat(view, 'Unloadings')).toBe('1');
    expect(stat(view, 'Loadings')).toBe('0');
    expect(stat(view, 'Average loading')).toBe('—');
  });

  it('counts an open operation but gives it no duration', async () => {
    const tenant = await createTenant();
    const { company, dispatcher } = tenant;
    const vehicle = await createVehicle(company.id);
    const transport = await createTransport(company.id, {
      status: 'in_transit',
      vehicleId: vehicle.id,
      actualDepartureAt: new Date(),
    });
    const location = await createLocation(company.id);
    const stops = await stopService.addStop(company.id, dispatcher.id, transport.id, {
      locationId: location.id,
      stopType: 'pickup',
    });
    const arrived = await stopService.setStopStatus(
      company.id,
      dispatcher.id,
      transport.id,
      stops[0]!.id,
      'arrived',
    );
    await stopService.startStopOperation(
      company.id,
      dispatcher.id,
      transport.id,
      arrived[0]!.id,
      'loading',
      {},
    );

    const view = await run(company.id, 'loading-unloading');

    expect(view.rowCount).toBe(1);
    expect(view.rows[0]!['minutes']).toBeNull();
    expect(stat(view, 'Still open')).toBe('1');
  });
});

describe('every report is tenant-scoped (PRD §9.13)', () => {
  it.each(REPORT_KEYS)('%s never returns another company’s rows', async (report) => {
    const { tenant } = await populated();
    const outsider = await createTenant();

    const view = await run(outsider.company.id, report);

    const counted = view.rows.reduce(
      (sum, row) => sum + Number(row['count'] ?? row['transports'] ?? 0),
      0,
    );
    expect(counted).toBe(0);
    expect(JSON.stringify(view.rows)).not.toContain(tenant.company.id);
  });
});

describe('the date range filters the column each report names', () => {
  it('uses the delivery’s completion time, not the transport’s schedule', async () => {
    const { tenant } = await populated();

    const inRange = await run(tenant.company.id, 'delivery', {
      from: new Date(Date.now() - DAY),
      to: new Date(Date.now() + DAY),
    });
    const outOfRange = await run(tenant.company.id, 'delivery', {
      from: new Date(Date.now() + DAY),
      to: new Date(Date.now() + 2 * DAY),
    });

    expect(inRange.rowCount).toBe(1);
    expect(outOfRange.rowCount).toBe(0);
  });
});
