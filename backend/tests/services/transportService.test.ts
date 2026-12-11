import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/lib/errors.js';
import { Transport } from '../../src/models/transport.js';
import { TransportEvent } from '../../src/models/transportEvent.js';
import { Vehicle } from '../../src/models/vehicle.js';
import * as stopService from '../../src/services/stopService.js';
import * as transportService from '../../src/services/transportService.js';
import {
  createDriver,
  createLocation,
  createTenant,
  createTransport,
  createVehicle,
} from '../helpers/factories.js';

async function expectAppError(run: () => Promise<unknown>, status: number): Promise<AppError> {
  try {
    await run();
  } catch (error) {
    expect(error, 'expected an AppError').toBeInstanceOf(AppError);
    expect((error as AppError).statusCode).toBe(status);
    return error as AppError;
  }

  throw new Error(`Expected the call to fail with ${status}, but it succeeded`);
}

const DAY = 24 * 60 * 60 * 1000;
const future = (days: number) => new Date(Date.now() + days * DAY);

describe('createTransport', () => {
  it('creates a draft with a generated reference', async () => {
    const { company, dispatcher } = await createTenant();

    const transport = await transportService.createTransport(company.id, dispatcher.id, {});

    expect(transport.status).toBe('draft');
    expect(transport.reference).toMatch(/^TR-\d{4}-\d{4}$/);
  });

  it('numbers references sequentially within a company', async () => {
    const { company, dispatcher } = await createTenant();

    const first = await transportService.createTransport(company.id, dispatcher.id, {});
    const second = await transportService.createTransport(company.id, dispatcher.id, {});

    expect(second.reference).not.toBe(first.reference);
    expect(Number(second.reference.slice(-4))).toBe(Number(first.reference.slice(-4)) + 1);
  });

  it('restarts numbering per company — references are unique per tenant, not globally', async () => {
    const a = await createTenant();
    const b = await createTenant();

    const first = await transportService.createTransport(a.company.id, a.dispatcher.id, {});
    const other = await transportService.createTransport(b.company.id, b.dispatcher.id, {});

    expect(other.reference).toBe(first.reference);
  });

  it('survives concurrent creation without colliding — the advisory lock earns its place', async () => {
    const { company, dispatcher } = await createTenant();

    const created = await Promise.all(
      Array.from({ length: 8 }, () =>
        transportService.createTransport(company.id, dispatcher.id, {}),
      ),
    );

    const references = new Set(created.map((transport) => transport.reference));
    expect(references.size).toBe(8);
  });

  it('writes a creation event — a transport with no history is a bug', async () => {
    const { company, dispatcher } = await createTenant();

    const transport = await transportService.createTransport(company.id, dispatcher.id, {});
    const events = await TransportEvent.findAll({ where: { transportId: transport.id } });

    expect(events).toHaveLength(1);
    expect(events[0]!.eventType).toBe('created');
    expect(events[0]!.source).toBe('manual');
    expect(events[0]!.userId).toBe(dispatcher.id);
  });

  it('fails with 409 when the planned arrival is before the planned departure', async () => {
    const { company, dispatcher } = await createTenant();

    await expectAppError(
      () =>
        transportService.createTransport(company.id, dispatcher.id, {
          plannedDepartureAt: future(3),
          plannedArrivalAt: future(1),
        }),
      409,
    );
  });
});

describe('getTransport', () => {
  it('returns a transport in the caller’s company', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id);

    const found = await transportService.getTransport(company.id, transport.id);

    expect(found.id).toBe(transport.id);
  });

  it('fails with 404 — not 403 — for another company’s transport, so existence never leaks', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const theirs = await createTransport(b.company.id);

    await expectAppError(() => transportService.getTransport(a.company.id, theirs.id), 404);
  });

  it('hands the UI the allowed transitions from the backend table', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id, { status: 'draft' });

    const found = await transportService.getTransport(company.id, transport.id);

    expect(found.allowedTransitions).toEqual(['planned', 'cancelled']);
  });
});

describe('setTransportStatus', () => {
  async function plannableTransport(companyId: string, actorId: string) {
    const transport = await createTransport(companyId);
    const location = await createLocation(companyId);
    await stopService.addStop(companyId, actorId, transport.id, {
      locationId: location.id,
      stopType: 'delivery',
    });
    return transport;
  }

  it('moves draft → planned once the transport has a stop', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await plannableTransport(company.id, dispatcher.id);

    const updated = await transportService.setTransportStatus(
      company.id,
      dispatcher.id,
      transport.id,
      'planned',
    );

    expect(updated.status).toBe('planned');
  });

  it('fails to plan a transport with NO stops — "planned" would mean nothing', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);

    await expectAppError(
      () =>
        transportService.setTransportStatus(company.id, dispatcher.id, transport.id, 'planned'),
      409,
    );
  });

  it('fails on an illegal transition with 409', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'draft' });

    await expectAppError(
      () =>
        transportService.setTransportStatus(company.id, dispatcher.id, transport.id, 'completed'),
      409,
    );
  });

  it('fails to reach ready_for_dispatch without a vehicle and driver', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await plannableTransport(company.id, dispatcher.id);
    await transportService.setTransportStatus(company.id, dispatcher.id, transport.id, 'planned');

    await expectAppError(
      () =>
        transportService.setTransportStatus(
          company.id,
          dispatcher.id,
          transport.id,
          'ready_for_dispatch',
        ),
      409,
    );
  });

  it('fails to complete while a stop is still pending', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'unloading' });
    const location = await createLocation(company.id);
    await stopService.addStop(company.id, dispatcher.id, transport.id, {
      locationId: location.id,
      stopType: 'delivery',
    });

    await expectAppError(
      () =>
        transportService.setTransportStatus(company.id, dispatcher.id, transport.id, 'completed'),
      409,
    );
  });

  it('writes an event alongside every status change, in the same breath', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await plannableTransport(company.id, dispatcher.id);

    await transportService.setTransportStatus(company.id, dispatcher.id, transport.id, 'planned');

    const events = await TransportEvent.findAll({
      where: { transportId: transport.id, eventType: 'status_changed' },
    });

    expect(events).toHaveLength(1);
    expect(events[0]!.metadata).toMatchObject({ fromStatus: 'draft', toStatus: 'planned' });
    expect(events[0]!.userId).toBe(dispatcher.id);
  });

  it('fails for another company’s transport with 404', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const theirs = await createTransport(b.company.id);

    await expectAppError(
      () => transportService.setTransportStatus(a.company.id, a.dispatcher.id, theirs.id, 'planned'),
      404,
    );
  });

  it('leaves the status untouched when the change is refused', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'draft' });

    await expectAppError(
      () =>
        transportService.setTransportStatus(company.id, dispatcher.id, transport.id, 'completed'),
      409,
    );

    const reloaded = await Transport.findOne({ where: { id: transport.id } });
    expect(reloaded!.status).toBe('draft');
  });
});

describe('setTransportAssignment', () => {
  it('assigns a free vehicle and marks it assigned', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, {
      plannedDepartureAt: future(1),
      plannedArrivalAt: future(2),
    });
    const vehicle = await createVehicle(company.id);

    const updated = await transportService.setTransportAssignment(
      company.id,
      dispatcher.id,
      transport.id,
      { vehicleId: vehicle.id },
    );

    expect(updated.vehicle?.id).toBe(vehicle.id);

    const reloaded = await Vehicle.findOne({ where: { id: vehicle.id } });
    expect(reloaded!.status).toBe('assigned');
  });

  it('fails when the vehicle already holds an overlapping transport', async () => {
    const { company, dispatcher } = await createTenant();
    const vehicle = await createVehicle(company.id);

    const first = await createTransport(company.id, {
      plannedDepartureAt: future(1),
      plannedArrivalAt: future(3),
    });
    await transportService.setTransportAssignment(company.id, dispatcher.id, first.id, {
      vehicleId: vehicle.id,
    });

    const second = await createTransport(company.id, {
      plannedDepartureAt: future(2),
      plannedArrivalAt: future(4),
    });

    const error = await expectAppError(
      () =>
        transportService.setTransportAssignment(company.id, dispatcher.id, second.id, {
          vehicleId: vehicle.id,
        }),
      409,
    );

    expect(error.message).toContain(first.reference);
  });

  it('allows the same vehicle on windows that are provably disjoint', async () => {
    const { company, dispatcher } = await createTenant();
    const vehicle = await createVehicle(company.id);

    const first = await createTransport(company.id, {
      plannedDepartureAt: future(1),
      plannedArrivalAt: future(2),
    });
    await transportService.setTransportAssignment(company.id, dispatcher.id, first.id, {
      vehicleId: vehicle.id,
    });

    const second = await createTransport(company.id, {
      plannedDepartureAt: future(5),
      plannedArrivalAt: future(6),
    });

    const updated = await transportService.setTransportAssignment(
      company.id,
      dispatcher.id,
      second.id,
      { vehicleId: vehicle.id },
    );

    expect(updated.vehicle?.id).toBe(vehicle.id);
  });

  it('treats an UNKNOWN window as a clash — disjoint must be proven, not assumed', async () => {
    const { company, dispatcher } = await createTenant();
    const vehicle = await createVehicle(company.id);

    const scheduled = await createTransport(company.id, {
      plannedDepartureAt: future(1),
      plannedArrivalAt: future(2),
    });
    await transportService.setTransportAssignment(company.id, dispatcher.id, scheduled.id, {
      vehicleId: vehicle.id,
    });

    const undated = await createTransport(company.id);

    await expectAppError(
      () =>
        transportService.setTransportAssignment(company.id, dispatcher.id, undated.id, {
          vehicleId: vehicle.id,
        }),
      409,
    );
  });

  it('does not clash with a COMPLETED transport — a finished journey blocks nothing', async () => {
    const { company, dispatcher } = await createTenant();
    const vehicle = await createVehicle(company.id);

    await createTransport(company.id, {
      status: 'completed',
      vehicleId: vehicle.id,
      plannedDepartureAt: future(1),
      plannedArrivalAt: future(3),
    });

    const next = await createTransport(company.id, {
      plannedDepartureAt: future(2),
      plannedArrivalAt: future(4),
    });

    const updated = await transportService.setTransportAssignment(
      company.id,
      dispatcher.id,
      next.id,
      { vehicleId: vehicle.id },
    );

    expect(updated.vehicle?.id).toBe(vehicle.id);
  });

  it('fails on a vehicle in maintenance', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);
    const vehicle = await createVehicle(company.id, { status: 'maintenance' });

    await expectAppError(
      () =>
        transportService.setTransportAssignment(company.id, dispatcher.id, transport.id, {
          vehicleId: vehicle.id,
        }),
      409,
    );
  });

  it('fails on a driver whose licence has expired', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);
    const driver = await createDriver(company.id, { licenceExpiresOn: '2020-01-01' });

    await expectAppError(
      () =>
        transportService.setTransportAssignment(company.id, dispatcher.id, transport.id, {
          driverId: driver.id,
        }),
      409,
    );
  });

  it('fails with 404 when the vehicle belongs to another company', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const transport = await createTransport(a.company.id);
    const theirVehicle = await createVehicle(b.company.id);

    await expectAppError(
      () =>
        transportService.setTransportAssignment(a.company.id, a.dispatcher.id, transport.id, {
          vehicleId: theirVehicle.id,
        }),
      404,
    );
  });

  it('releases the vehicle back to available when it is unassigned', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);
    const vehicle = await createVehicle(company.id);

    await transportService.setTransportAssignment(company.id, dispatcher.id, transport.id, {
      vehicleId: vehicle.id,
    });
    await transportService.setTransportAssignment(company.id, dispatcher.id, transport.id, {
      vehicleId: null,
    });

    const reloaded = await Vehicle.findOne({ where: { id: vehicle.id } });
    expect(reloaded!.status).toBe('available');
  });
});

describe('setTransportCondition — delay and exception are flags, never statuses', () => {
  it('reports a delay without touching the lifecycle status', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    const updated = await transportService.setTransportCondition(
      company.id,
      dispatcher.id,
      transport.id,
      'report_delay',
      'Border queue',
    );

    expect(updated.status).toBe('in_transit');
    expect(updated.isDelayed).toBe(true);
    expect(updated.delayReason).toBe('Border queue');
  });

  it('fails to report a delay with no reason', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    await expectAppError(
      () =>
        transportService.setTransportCondition(
          company.id,
          dispatcher.id,
          transport.id,
          'report_delay',
          null,
        ),
      400,
    );
  });

  it('fails to report a delay that is already reported', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, {
      status: 'in_transit',
      isDelayed: true,
      delayReason: 'Already late',
    });

    await expectAppError(
      () =>
        transportService.setTransportCondition(
          company.id,
          dispatcher.id,
          transport.id,
          'report_delay',
          'Again',
        ),
      409,
    );
  });

  it('clears a delay and leaves both events in history', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    await transportService.setTransportCondition(
      company.id,
      dispatcher.id,
      transport.id,
      'report_delay',
      'Border queue',
    );
    const cleared = await transportService.setTransportCondition(
      company.id,
      dispatcher.id,
      transport.id,
      'clear_delay',
    );

    expect(cleared.isDelayed).toBe(false);

    const events = await TransportEvent.findAll({
      where: { transportId: transport.id },
      order: [['occurredAt', 'ASC']],
    });
    const types = events.map((event) => event.eventType);
    expect(types).toContain('delay_reported');
    expect(types).toContain('delay_cleared');
  });

  it('fails on a terminal transport — its conditions are settled', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'completed' });

    await expectAppError(
      () =>
        transportService.setTransportCondition(
          company.id,
          dispatcher.id,
          transport.id,
          'report_delay',
          'Too late',
        ),
      409,
    );
  });
});

describe('updateTransport', () => {
  it('edits general fields on a live transport', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);

    const updated = await transportService.updateTransport(
      company.id,
      dispatcher.id,
      transport.id,
      { description: 'Spare parts run' },
    );

    expect(updated.description).toBe('Spare parts run');
  });

  it('fails to edit a completed transport, pointing at a correction event instead', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'completed' });

    await expectAppError(
      () =>
        transportService.updateTransport(company.id, dispatcher.id, transport.id, {
          description: 'Rewriting history',
        }),
      409,
    );
  });

  it('fails to edit a cancelled transport', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'cancelled' });

    await expectAppError(
      () =>
        transportService.updateTransport(company.id, dispatcher.id, transport.id, {
          description: 'Nope',
        }),
      409,
    );
  });
});

describe('listTransports', () => {
  it('returns only the caller’s company, paginated', async () => {
    const a = await createTenant();
    const b = await createTenant();

    await createTransport(a.company.id, { reference: 'TR-MINE-0001' });
    await createTransport(b.company.id, { reference: 'TR-THEIRS-0001' });

    const result = await transportService.listTransports(a.company.id, {
      page: 1,
      pageSize: 50,
      sort: 'reference',
      direction: 'asc',
    });

    const references = result.data.map((transport) => transport.reference);
    expect(references).toContain('TR-MINE-0001');
    expect(references).not.toContain('TR-THEIRS-0001');
    expect(result.meta.total).toBe(1);
  });

  it('filters by a set of statuses', async () => {
    const { company } = await createTenant();
    await createTransport(company.id, { status: 'in_transit' });
    await createTransport(company.id, { status: 'draft' });

    const result = await transportService.listTransports(company.id, {
      page: 1,
      pageSize: 50,
      sort: 'reference',
      direction: 'asc',
      status: ['in_transit'],
    });

    expect(result.data).toHaveLength(1);
    expect(result.data[0]!.status).toBe('in_transit');
  });
});
