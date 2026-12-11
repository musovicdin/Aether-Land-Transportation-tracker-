import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/lib/errors.js';
import { eventHash, eventRef, transportRef } from '../../src/lib/canonicalEvent.js';
import { BlockchainAnchor } from '../../src/models/blockchainAnchor.js';
import { TransportEvent } from '../../src/models/transportEvent.js';
import {
  ANCHORED_EVENT_TYPES,
  listTransportAnchors,
  verifyAnchor,
} from '../../src/services/anchorService.js';
import { createTenant, createTransport } from '../helpers/factories.js';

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

async function anchoredEvent(companyId: string, transportId: string) {
  const event = await TransportEvent.create({
    companyId,
    transportId,
    eventType: 'arrived',
    source: 'manual',
    userId: null,
    occurredAt: new Date(),
    metadata: { note: 'test' },
  });

  const fresh = (await TransportEvent.findOne({ where: { id: event.id } }))!;
  const hash = eventHash(fresh as never);

  const anchor = await BlockchainAnchor.create({
    companyId,
    transportId,
    transportEventId: fresh.id,
    payloadVersion: 1,
    eventHash: hash,
    transportRef: transportRef(companyId, transportId),
    eventRef: eventRef(companyId, fresh.id),
    status: 'confirmed',
    chainId: 11155111,
    contractAddress: '0xb659892dA589cf4Ea31695D90105c151d48C85FA',
    txHash: `0x${'1'.repeat(64)}`,
    blockNumber: '12285043',
    confirmedAt: new Date(),
  });

  return { event: fresh, anchor, hash };
}

describe('what gets anchored — milestones only', () => {
  it('anchors the facts a dispute turns on', () => {
    for (const type of [
      'departed',
      'arrived',
      'stop_completed',
      'loading_completed',
      'unloading_completed',
      'delay_reported',
      'delay_cleared',
      'exception_reported',
      'exception_resolved',
      'cancelled',
    ]) {
      expect(ANCHORED_EVENT_TYPES, type).toContain(type);
    }
  });

  it('does NOT anchor planning noise, assignments or half-finished operations', () => {
    for (const type of [
      'created',
      'updated',
      'vehicle_assigned',
      'driver_assigned',
      'stop_added',
      'stops_reordered',
      'loading_started',
      'unloading_started',
      'position_reported',
    ]) {
      expect(ANCHORED_EVENT_TYPES, type).not.toContain(type);
    }
  });

  it('does not anchor status_changed by type — completion is caught by STATUS instead', () => {
    expect(ANCHORED_EVENT_TYPES).not.toContain('status_changed');
  });
});

describe('listTransportAnchors', () => {
  it('returns an empty list for a transport with nothing anchored — the normal state', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id);

    const anchors = await listTransportAnchors(company.id, transport.id);

    expect(anchors).toEqual([]);
  });

  it('lists this transport’s anchors', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id);
    await anchoredEvent(company.id, transport.id);

    const anchors = await listTransportAnchors(company.id, transport.id);

    expect(anchors).toHaveLength(1);
    expect(anchors[0]!.status).toBe('confirmed');
  });

  it('fails with 404 for another company’s transport', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const theirs = await createTransport(b.company.id);
    await anchoredEvent(b.company.id, theirs.id);

    await expectAppError(() => listTransportAnchors(a.company.id, theirs.id), 404);
  });
});

describe('verifyAnchor', () => {
  it('reports "could not check" rather than "no anchor" when the chain is unreachable', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id);
    const { anchor } = await anchoredEvent(company.id, transport.id);

    const result = await verifyAnchor(company.id, transport.id, anchor.id);

    expect(result.databaseUnchanged).toBe(true);
    expect(result.chainChecked).toBe(false);
    expect(result.verified).toBe(false);
    expect(result.verdict.toLowerCase()).toContain('connection problem');
  });

  it('detects a row that changed after it was anchored', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id);
    const { anchor } = await anchoredEvent(company.id, transport.id);

    await anchor.update({ eventHash: `0x${'0'.repeat(64)}` });

    const result = await verifyAnchor(company.id, transport.id, anchor.id);

    expect(result.databaseUnchanged).toBe(false);
    expect(result.verified).toBe(false);
  });

  it('recomputes the digest from a fresh read, and it matches what was stored', async () => {
    const { company } = await createTenant();
    const transport = await createTransport(company.id);
    const { anchor, hash } = await anchoredEvent(company.id, transport.id);

    const result = await verifyAnchor(company.id, transport.id, anchor.id);

    expect(result.recomputedHash).toBe(hash);
    expect(result.anchor.eventHash).toBe(hash);
  });

  it('fails with 404 for an anchor in another company', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const theirs = await createTransport(b.company.id);
    const { anchor } = await anchoredEvent(b.company.id, theirs.id);

    await expectAppError(() => verifyAnchor(a.company.id, theirs.id, anchor.id), 404);
  });
});

describe('on-chain identifiers keep tenants apart on a public chain', () => {
  it('salts the transport reference with the company, so two tenants never share one', () => {
    const transportId = '11111111-1111-4111-8111-111111111111';

    const first = transportRef('22222222-2222-4222-8222-222222222222', transportId);
    const second = transportRef('33333333-3333-4333-8333-333333333333', transportId);

    expect(first).not.toBe(second);
  });

  it('publishes a hash, never an identifier', () => {
    const companyId = '22222222-2222-4222-8222-222222222222';
    const transportId = '11111111-1111-4111-8111-111111111111';

    const ref = transportRef(companyId, transportId);

    expect(ref).toMatch(/^0x[0-9a-f]{64}$/);
    expect(ref).not.toContain(companyId.slice(0, 8));
    expect(ref).not.toContain(transportId.slice(0, 8));
  });
});

describe('a test run never reaches the chain', () => {
  it('has no chain credentials configured, so nothing can dial out', async () => {
    const { buildRegistry } = await import('../../src/lib/transportRegistry.js');

    expect(buildRegistry()).toBeNull();
  });
});

describe('no request can bend the audit trail', () => {
  it('exposes no endpoint that creates, retries or deletes an anchor', async () => {
    const { readFile } = await import('node:fs/promises');
    const path = await import('node:path');

    const routes = await readFile(
      path.resolve(import.meta.dirname, '../../src/routes/transports.ts'),
      'utf8',
    );

    const anchorRoutes = routes
      .split('\n')
      .filter((line) => line.includes('anchor'))
      .join('\n');

    expect(anchorRoutes).not.toMatch(/transportRouter\.(post|patch|put|delete)/);
  });
});
