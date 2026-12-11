import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/lib/errors.js';
import { TransportEvent } from '../../src/models/transportEvent.js';
import * as transportEventService from '../../src/services/transportEventService.js';
import { createTenant, createTransport, recordEvent } from '../helpers/factories.js';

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

describe('recordPosition — manual and GPS share one format', () => {
  it('records a GPS fix with no actor', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    await transportEventService.recordPosition(company.id, transport.id, {
      latitude: '43.856430',
      longitude: '18.413029',
      source: 'gps',
      userId: null,
    });

    const event = await TransportEvent.findOne({
      where: { transportId: transport.id, eventType: 'position_reported' },
    });

    expect(event!.source).toBe('gps');
    expect(event!.userId).toBeNull();
    expect(event!.latitude).toBe('43.856430');
  });

  it('forces userId to null for GPS even if one is supplied — a telematics box is not an actor', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    await transportEventService.recordPosition(company.id, transport.id, {
      latitude: '43.856430',
      longitude: '18.413029',
      source: 'gps',
      userId: dispatcher.id,
    });

    const event = await TransportEvent.findOne({
      where: { transportId: transport.id, eventType: 'position_reported' },
    });

    expect(event!.userId).toBeNull();
  });

  it('records a manual position WITH the actor (PRD §9.11)', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    await transportEventService.recordPosition(company.id, transport.id, {
      latitude: '44.772182',
      longitude: '17.191000',
      source: 'manual',
      userId: dispatcher.id,
    });

    const event = await TransportEvent.findOne({
      where: { transportId: transport.id, eventType: 'position_reported' },
    });

    expect(event!.source).toBe('manual');
    expect(event!.userId).toBe(dispatcher.id);
  });

  it('fails on a manual position with no actor', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    await expectAppError(
      () =>
        transportEventService.recordPosition(company.id, transport.id, {
          latitude: '44.772182',
          longitude: '17.191000',
          source: 'manual',
          userId: null,
        }),
      400,
    );
  });

  it('fails with 404 for another company’s transport', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const theirs = await createTransport(b.company.id, { status: 'in_transit' });

    await expectAppError(
      () =>
        transportEventService.recordPosition(a.company.id, theirs.id, {
          latitude: '44.0',
          longitude: '17.0',
          source: 'gps',
          userId: null,
        }),
      404,
    );
  });
});

describe('latestPositionFor', () => {
  it('returns the most recent fix, not the first', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    await transportEventService.recordPosition(company.id, transport.id, {
      latitude: '44.000000',
      longitude: '17.000000',
      source: 'gps',
      userId: null,
      occurredAt: new Date(Date.now() - 60_000),
    });
    await transportEventService.recordPosition(company.id, transport.id, {
      latitude: '45.000000',
      longitude: '18.000000',
      source: 'gps',
      userId: null,
      occurredAt: new Date(),
    });

    const position = await transportEventService.latestPositionFor(company.id, transport.id);

    expect(position?.latitude).toBe('45.000000');
  });

  it('returns null when nothing has been reported', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id);

    expect(await transportEventService.latestPositionFor(company.id, transport.id)).toBeNull();
  });

  it('never returns another company’s position', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const theirs = await createTransport(b.company.id, { status: 'in_transit' });

    await transportEventService.recordPosition(b.company.id, theirs.id, {
      latitude: '45.000000',
      longitude: '18.000000',
      source: 'gps',
      userId: null,
    });

    expect(await transportEventService.latestPositionFor(a.company.id, theirs.id)).toBeNull();
  });

  it('resolves many transports in one query', async () => {
    const { company } = await createTenant();
    const first = await createTransport(company.id, { status: 'in_transit' });
    const second = await createTransport(company.id, { status: 'in_transit' });

    await transportEventService.recordPosition(company.id, first.id, {
      latitude: '44.100000',
      longitude: '17.100000',
      source: 'gps',
      userId: null,
    });

    const positions = await transportEventService.latestPositionsFor(company.id, [
      first.id,
      second.id,
    ]);

    expect(positions.get(first.id)?.latitude).toBe('44.100000');
    expect(positions.has(second.id)).toBe(false);
  });
});

describe('listTransportEvents hides the GPS flood by default', () => {
  async function transportWithPositions(count: number) {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id, { status: 'in_transit' });

    await recordEvent(company.id, {
      transportId: transport.id,
      eventType: 'departed',
      userId: dispatcher.id,
    });

    for (let i = 0; i < count; i += 1) {
      await transportEventService.recordPosition(company.id, transport.id, {
        latitude: `44.${String(100000 + i)}`,
        longitude: '17.100000',
        source: 'gps',
        userId: null,
      });
    }

    return { company, transport };
  }

  it('excludes position events and reports how many it hid', async () => {
    const { company, transport } = await transportWithPositions(5);

    const result = await transportEventService.listTransportEvents(company.id, transport.id, {
      page: 1,
      pageSize: 50,
    });

    expect(result.data.every((event) => event.eventType !== 'position_reported')).toBe(true);
    expect(result.meta.hiddenPositions).toBe(5);
  });

  it('includes them on request — the history is filtered in the view, never in the table', async () => {
    const { company, transport } = await transportWithPositions(5);

    const result = await transportEventService.listTransportEvents(company.id, transport.id, {
      page: 1,
      pageSize: 50,
      includePositions: true,
    });

    const positions = result.data.filter((event) => event.eventType === 'position_reported');
    expect(positions).toHaveLength(5);
  });

  it('reports zero hidden positions when there are none', async () => {
    const { company, dispatcher } = await createTenant();
    const transport = await createTransport(company.id);
    await recordEvent(company.id, {
      transportId: transport.id,
      eventType: 'created',
      userId: dispatcher.id,
    });

    const result = await transportEventService.listTransportEvents(company.id, transport.id, {
      page: 1,
      pageSize: 50,
    });

    expect(result.meta.hiddenPositions).toBe(0);
  });

  it('fails with 404 for another company’s transport', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const theirs = await createTransport(b.company.id);

    await expectAppError(
      () =>
        transportEventService.listTransportEvents(a.company.id, theirs.id, {
          page: 1,
          pageSize: 50,
        }),
      404,
    );
  });
});

describe('history is append-only', () => {
  it('never updates or deletes an event anywhere in the services', async () => {
    const { readdir, readFile } = await import('node:fs/promises');
    const path = await import('node:path');

    const dir = path.resolve(import.meta.dirname, '../../src/services');
    const files = (await readdir(dir)).filter((name) => name.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(0);

    const offenders: string[] = [];
    for (const name of files) {
      const source = await readFile(path.join(dir, name), 'utf8');
      if (/TransportEvent\.(update|destroy)\(/.test(source)) offenders.push(name);
    }

    expect(offenders).toEqual([]);
  });
});
