import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/lib/errors.js';
import { TransportStop } from '../../src/models/transportStop.js';
import * as stopService from '../../src/services/stopService.js';
import { createLocation, createTenant, createTransport } from '../helpers/factories.js';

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

let routeCounter = 0;

async function routeOf(companyId: string, actorId: string, count: number, status = 'draft') {
  routeCounter += 1;
  const prefix = `R${routeCounter}`;

  const transport = await createTransport(companyId, {
    status: status as never,
    actualDepartureAt: status === 'draft' ? null : new Date(),
  });

  const names: string[] = [];
  let stops: Awaited<ReturnType<typeof stopService.addStop>> = [];

  for (let i = 0; i < count; i += 1) {
    const name = `${prefix} Stop ${i + 1}`;
    names.push(name);
    const location = await createLocation(companyId, { name });
    stops = await stopService.addStop(companyId, actorId, transport.id, {
      locationId: location.id,
      stopType: 'delivery',
    });
  }

  return { transport, stops, names };
}

describe('addStop', () => {
  it('appends stops with contiguous 1-based sequences', async () => {
    const { company, dispatcher } = await createTenant();
    const { stops } = await routeOf(company.id, dispatcher.id, 3);

    expect(stops.map((stop) => stop.sequence)).toEqual([1, 2, 3]);
  });

  it('returns the WHOLE route, because adding renumbers siblings', async () => {
    const { company, dispatcher } = await createTenant();
    const { stops } = await routeOf(company.id, dispatcher.id, 2);

    expect(stops).toHaveLength(2);
  });

  it('inserts at a given position and renumbers the rest', async () => {
    const { company, dispatcher } = await createTenant();
    const { transport } = await routeOf(company.id, dispatcher.id, 2);
    const location = await createLocation(company.id, { name: 'Inserted' });

    const stops = await stopService.addStop(company.id, dispatcher.id, transport.id, {
      locationId: location.id,
      stopType: 'pickup',
      position: 1,
    });

    expect(stops.map((stop) => stop.sequence)).toEqual([1, 2, 3]);
    expect(stops[0]!.location?.name).toBe('Inserted');
  });

  it('fails on a location in another company', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const transport = await createTransport(a.company.id);
    const theirLocation = await createLocation(b.company.id);

    await expectAppError(
      () =>
        stopService.addStop(a.company.id, a.dispatcher.id, transport.id, {
          locationId: theirLocation.id,
          stopType: 'delivery',
        }),
      404,
    );
  });

  it('fails on a DEACTIVATED location — which is why locations deactivate instead of deleting', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);
    const retired = await createLocation(company.id, { isActive: false });

    await expectAppError(
      () =>
        stopService.addStop(company.id, dispatcher.id, transport.id, {
          locationId: retired.id,
          stopType: 'delivery',
        }),
      409,
    );
  });

  it('fails on a terminal transport', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'completed' });
    const location = await createLocation(company.id);

    await expectAppError(
      () =>
        stopService.addStop(company.id, dispatcher.id, transport.id, {
          locationId: location.id,
          stopType: 'delivery',
        }),
      409,
    );
  });
});

describe('reorderStops', () => {
  it('takes the COMPLETE new order and applies it', async () => {
    const { company, dispatcher } = await createTenant();
    const { transport, stops } = await routeOf(company.id, dispatcher.id, 3);

    const reversed = [stops[2]!.id, stops[1]!.id, stops[0]!.id];
    const reordered = await stopService.reorderStops(
      company.id,
      dispatcher.id,
      transport.id,
      reversed,
    );

    expect(reordered.map((stop) => stop.id)).toEqual(reversed);
    expect(reordered.map((stop) => stop.sequence)).toEqual([1, 2, 3]);
  });

  it('fails on a PARTIAL order — two dispatchers dragging rows must not interleave', async () => {
    const { company, dispatcher } = await createTenant();
    const { transport, stops } = await routeOf(company.id, dispatcher.id, 3);

    await expectAppError(
      () =>
        stopService.reorderStops(company.id, dispatcher.id, transport.id, [
          stops[0]!.id,
          stops[1]!.id,
        ]),
      400,
    );
  });

  it('fails when a served stop would move — the timeline already recorded going there', async () => {
    const { company, dispatcher } = await createTenant();
    const { transport, stops } = await routeOf(company.id, dispatcher.id, 2, 'in_transit');

    await stopService.setStopStatus(
      company.id,
      dispatcher.id,
      transport.id,
      stops[0]!.id,
      'arrived',
    );
    await stopService.setStopStatus(
      company.id,
      dispatcher.id,
      transport.id,
      stops[0]!.id,
      'completed',
    );

    await expectAppError(
      () =>
        stopService.reorderStops(company.id, dispatcher.id, transport.id, [
          stops[1]!.id,
          stops[0]!.id,
        ]),
      409,
    );
  });
});

describe('removeStop', () => {
  it('removes a pending stop and closes the gap in the sequence', async () => {
    const { company, dispatcher } = await createTenant();
    const { transport, stops } = await routeOf(company.id, dispatcher.id, 3);

    const remaining = await stopService.removeStop(
      company.id,
      dispatcher.id,
      transport.id,
      stops[0]!.id,
    );

    expect(remaining).toHaveLength(2);
    expect(remaining.map((stop) => stop.sequence)).toEqual([1, 2]);
  });

  it('fails to remove a stop that has already been served', async () => {
    const { company, dispatcher } = await createTenant();
    const { transport, stops } = await routeOf(company.id, dispatcher.id, 2, 'in_transit');

    await stopService.setStopStatus(
      company.id,
      dispatcher.id,
      transport.id,
      stops[0]!.id,
      'arrived',
    );

    await expectAppError(
      () => stopService.removeStop(company.id, dispatcher.id, transport.id, stops[0]!.id),
      409,
    );
  });

  it('fails to remove the LAST stop unless the transport is back in draft', async () => {
    const { company, dispatcher } = await createTenant();
    const { transport, stops } = await routeOf(company.id, dispatcher.id, 1);
    await transport.update({ status: 'planned' });

    await expectAppError(
      () => stopService.removeStop(company.id, dispatcher.id, transport.id, stops[0]!.id),
      409,
    );
  });

  it('fails with 404 for a stop belonging to a SIBLING transport in the same company', async () => {
    const { company, dispatcher } = await createTenant();
    const mine = await routeOf(company.id, dispatcher.id, 2);
    const other = await routeOf(company.id, dispatcher.id, 2);

    await expectAppError(
      () =>
        stopService.removeStop(company.id, dispatcher.id, mine.transport.id, other.stops[0]!.id),
      404,
    );
  });
});

describe('setStopStatus — stops are served in order', () => {
  it('advances pending → arrived → completed once the transport has departed', async () => {
    const { company, dispatcher } = await createTenant();
    const { transport, stops } = await routeOf(company.id, dispatcher.id, 2, 'in_transit');

    const arrived = await stopService.setStopStatus(
      company.id,
      dispatcher.id,
      transport.id,
      stops[0]!.id,
      'arrived',
    );
    expect(arrived[0]!.status).toBe('arrived');

    const served = await stopService.setStopStatus(
      company.id,
      dispatcher.id,
      transport.id,
      stops[0]!.id,
      'completed',
    );
    expect(served[0]!.status).toBe('completed');
  });

  it('fails to work stop 2 while stop 1 is still pending — otherwise "ordered" is decoration', async () => {
    const { company, dispatcher } = await createTenant();
    const { transport, stops } = await routeOf(company.id, dispatcher.id, 2, 'in_transit');

    await expectAppError(
      () =>
        stopService.setStopStatus(
          company.id,
          dispatcher.id,
          transport.id,
          stops[1]!.id,
          'arrived',
        ),
      409,
    );
  });

  it('fails before the transport has actually departed, not merely when it was planned to', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, {
      status: 'dispatched',
      actualDepartureAt: null,
    });
    const location = await createLocation(company.id);
    const stops = await stopService.addStop(company.id, dispatcher.id, transport.id, {
      locationId: location.id,
      stopType: 'delivery',
    });

    await expectAppError(
      () =>
        stopService.setStopStatus(
          company.id,
          dispatcher.id,
          transport.id,
          stops[0]!.id,
          'arrived',
        ),
      409,
    );
  });

  it('fails to rewind a completed stop', async () => {
    const { company, dispatcher } = await createTenant();
    const { transport, stops } = await routeOf(company.id, dispatcher.id, 1, 'in_transit');

    await stopService.setStopStatus(company.id, dispatcher.id, transport.id, stops[0]!.id, 'arrived');
    await stopService.setStopStatus(
      company.id,
      dispatcher.id,
      transport.id,
      stops[0]!.id,
      'completed',
    );

    await expectAppError(
      () =>
        stopService.setStopStatus(
          company.id,
          dispatcher.id,
          transport.id,
          stops[0]!.id,
          'arrived',
        ),
      409,
    );
  });
});

describe('route summaries', () => {
  it('derives origin and destination from the first and last stop', async () => {
    const { company, dispatcher } = await createTenant();
    const { transport, names } = await routeOf(company.id, dispatcher.id, 3);

    const summaries = await stopService.routeSummariesFor(company.id, [transport.id]);
    const route = summaries.get(transport.id)!;

    expect(route.stopCount).toBe(3);
    expect(route.origin?.name).toBe(names[0]);
    expect(route.destination?.name).toBe(names[2]);
  });

  it('returns an empty route for a transport with no stops, rather than throwing', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id);

    const summaries = await stopService.routeSummariesFor(company.id, [transport.id]);

    expect(summaries.get(transport.id)?.stopCount).toBe(0);
  });

  it('never reaches across companies', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const theirs = await routeOf(b.company.id, b.dispatcher.id, 2);

    const summaries = await stopService.routeSummariesFor(a.company.id, [theirs.transport.id]);

    expect(summaries.get(theirs.transport.id)?.stopCount).toBe(0);
  });
});

describe('the database backs the sequence invariant', () => {
  it('keeps (transport_id, sequence) unique', async () => {
    const { company, dispatcher } = await createTenant();
    const { transport, stops } = await routeOf(company.id, dispatcher.id, 2);
    const first = await TransportStop.findOne({ where: { id: stops[0]!.id } });

    await expect(first!.update({ sequence: 2 })).rejects.toThrow();

    const reloaded = await TransportStop.findOne({ where: { id: stops[0]!.id } });
    expect(reloaded!.sequence).toBe(1);
    expect(transport.id).toBeTruthy();
  });
});
