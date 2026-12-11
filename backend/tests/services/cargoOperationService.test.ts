import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/lib/errors.js';
import { LoadingRecord } from '../../src/models/loadingRecord.js';
import { UnloadingRecord } from '../../src/models/unloadingRecord.js';
import * as stopService from '../../src/services/stopService.js';
import {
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

let seq = 0;

async function arrivedStop(stopType: 'pickup' | 'delivery' | 'both') {
  seq += 1;
  const tenant = await createTenant();
  const { company, dispatcher } = tenant;

  const vehicle = await createVehicle(company.id);
  const transport = await createTransport(company.id, {
    status: 'in_transit',
    vehicleId: vehicle.id,
    actualDepartureAt: new Date(),
  });

  const location = await createLocation(company.id, { name: `Cargo ${seq}` });
  const stops = await stopService.addStop(company.id, dispatcher.id, transport.id, {
    locationId: location.id,
    stopType,
  });

  const arrived = await stopService.setStopStatus(
    company.id,
    dispatcher.id,
    transport.id,
    stops[0]!.id,
    'arrived',
  );

  return { tenant, transport, stop: arrived[0]!, vehicle };
}

describe('allowedOperations comes from the backend, so the UI keeps no map', () => {
  it('a pickup stop offers loading only', async () => {
    const { stop } = await arrivedStop('pickup');
    expect(stop.allowedOperations).toEqual(['loading']);
  });

  it('a delivery stop offers unloading only', async () => {
    const { stop } = await arrivedStop('delivery');
    expect(stop.allowedOperations).toEqual(['unloading']);
  });

  it('a both stop offers each', async () => {
    const { stop } = await arrivedStop('both');
    expect(stop.allowedOperations).toEqual(['loading', 'unloading']);
  });
});

describe('startStopOperation', () => {
  it('records a loading at a pickup stop and advances the stop to in_progress', async () => {
    const { tenant, transport, stop } = await arrivedStop('pickup');

    const route = await stopService.startStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'loading',
      {},
    );

    expect(route[0]!.status).toBe('in_progress');
    expect(route[0]!.loading).toBeTruthy();
    expect(route[0]!.loading?.completedAt).toBeNull();
  });

  it('fails to UNLOAD at a pickup stop — the stop type decides', async () => {
    const { tenant, transport, stop } = await arrivedStop('pickup');

    await expectAppError(
      () =>
        stopService.startStopOperation(
          tenant.company.id,
          tenant.dispatcher.id,
          transport.id,
          stop.id,
          'unloading',
          {},
        ),
      409,
    );
  });

  it('fails to start the same operation twice', async () => {
    const { tenant, transport, stop } = await arrivedStop('pickup');

    await stopService.startStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'loading',
      {},
    );

    await expectAppError(
      () =>
        stopService.startStopOperation(
          tenant.company.id,
          tenant.dispatcher.id,
          transport.id,
          stop.id,
          'loading',
          {},
        ),
      409,
    );
  });

  it('fails without a vehicle — there is nothing to load onto', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, {
      status: 'in_transit',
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

    await expectAppError(
      () =>
        stopService.startStopOperation(
          company.id,
          dispatcher.id,
          transport.id,
          arrived[0]!.id,
          'loading',
          {},
        ),
      409,
    );
  });

  it('allows loading the ORIGIN stop before departure — PRD §5.1 loads before it leaves', async () => {
    const { company, dispatcher } = await createTenant();
    const vehicle = await createVehicle(company.id);
    const transport = await createTransport(company.id, {
      status: 'ready_for_dispatch',
      vehicleId: vehicle.id,
      actualDepartureAt: null,
    });
    const location = await createLocation(company.id);
    const stops = await stopService.addStop(company.id, dispatcher.id, transport.id, {
      locationId: location.id,
      stopType: 'pickup',
    });

    const route = await stopService.startStopOperation(
      company.id,
      dispatcher.id,
      transport.id,
      stops[0]!.id,
      'loading',
      {},
    );

    expect(route[0]!.loading).toBeTruthy();
  });

  it('records a finished operation in one call when completedAt is supplied', async () => {
    const { tenant, transport, stop } = await arrivedStop('pickup');

    const route = await stopService.startStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'loading',
      { completedAt: new Date() },
    );

    expect(route[0]!.loading?.completedAt).toBeTruthy();
  });
});

describe('completeStopOperation', () => {
  it('finishes an open operation and derives the duration on read', async () => {
    const { tenant, transport, stop } = await arrivedStop('delivery');
    const startedAt = new Date(Date.now() - 45 * 60 * 1000);

    await stopService.startStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'unloading',
      { startedAt },
    );

    const route = await stopService.completeStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'unloading',
      { confirmed: true },
    );

    expect(route[0]!.unloading?.completedAt).toBeTruthy();
    expect(route[0]!.unloading?.durationMinutes).toBeGreaterThanOrEqual(44);
  });

  it('fails to complete an operation that was never started', async () => {
    const { tenant, transport, stop } = await arrivedStop('delivery');

    await expectAppError(
      () =>
        stopService.completeStopOperation(
          tenant.company.id,
          tenant.dispatcher.id,
          transport.id,
          stop.id,
          'unloading',
          { confirmed: true },
        ),
      409,
    );
  });

  it('fails to complete twice — a recorded operation is history, not a draft', async () => {
    const { tenant, transport, stop } = await arrivedStop('delivery');

    await stopService.startStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'unloading',
      {},
    );
    await stopService.completeStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'unloading',
      { confirmed: true },
    );

    await expectAppError(
      () =>
        stopService.completeStopOperation(
          tenant.company.id,
          tenant.dispatcher.id,
          transport.id,
          stop.id,
          'unloading',
          { confirmed: true },
        ),
      409,
    );
  });

  it('keeps DECIMAL measurements as strings all the way back out', async () => {
    const { tenant, transport, stop } = await arrivedStop('pickup');

    await stopService.startStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'loading',
      {},
    );
    const route = await stopService.completeStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'loading',
      { confirmed: true, weightKg: '12500.50', quantity: '18.000', quantityUnit: 'pallets' },
    );

    expect(typeof route[0]!.loading?.weightKg).toBe('string');
    expect(route[0]!.loading?.weightKg).toBe('12500.50');
  });

  it('records a delivery discrepancy on an unloading', async () => {
    const { tenant, transport, stop } = await arrivedStop('delivery');

    await stopService.startStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'unloading',
      {},
    );
    const route = await stopService.completeStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'unloading',
      { confirmed: true, discrepancyType: 'damaged', discrepancyNotes: 'Two pallets crushed' },
    );

    expect(route[0]!.unloading?.discrepancyType).toBe('damaged');
  });
});

describe('a stop cannot be served with work still open', () => {
  it('fails to complete the stop while an operation has no finish time', async () => {
    const { tenant, transport, stop } = await arrivedStop('delivery');

    await stopService.startStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'unloading',
      {},
    );

    await expectAppError(
      () =>
        stopService.setStopStatus(
          tenant.company.id,
          tenant.dispatcher.id,
          transport.id,
          stop.id,
          'completed',
        ),
      409,
    );
  });

  it('succeeds once the operation is finished', async () => {
    const { tenant, transport, stop } = await arrivedStop('delivery');

    await stopService.startStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'unloading',
      {},
    );
    await stopService.completeStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'unloading',
      { confirmed: true },
    );

    const route = await stopService.setStopStatus(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'completed',
    );

    expect(route[0]!.status).toBe('completed');
  });
});

describe('one record of each kind per stop, enforced by the database', () => {
  it('rejects a second loading row for the same stop', async () => {
    const { tenant, transport, stop } = await arrivedStop('both');

    await stopService.startStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'loading',
      {},
    );

    await expect(
      LoadingRecord.create({
        companyId: tenant.company.id,
        transportId: transport.id,
        transportStopId: stop.id,
        startedAt: new Date(),
        responsibleUserId: tenant.dispatcher.id,
      }),
    ).rejects.toThrow();
  });

  it('allows one loading AND one unloading at a both stop', async () => {
    const { tenant, transport, stop } = await arrivedStop('both');

    await stopService.startStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'loading',
      { completedAt: new Date() },
    );
    const route = await stopService.startStopOperation(
      tenant.company.id,
      tenant.dispatcher.id,
      transport.id,
      stop.id,
      'unloading',
      {},
    );

    expect(route[0]!.loading).toBeTruthy();
    expect(route[0]!.unloading).toBeTruthy();

    const unloadings = await UnloadingRecord.count({ where: { transportStopId: stop.id } });
    expect(unloadings).toBe(1);
  });
});
