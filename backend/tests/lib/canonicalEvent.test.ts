import assert from 'node:assert/strict';
import { describe, it } from 'vitest';

import {
  ANCHOR_PAYLOAD_VERSION,
  canonicalEventPayload,
  canonicalJson,
  eventHash,
  eventRef,
  transportRef,
  type AnchorableEvent,
} from '../../src/lib/canonicalEvent.js';

const COMPANY = '11111111-1111-4111-8111-111111111111';
const TRANSPORT = '22222222-2222-4222-8222-222222222222';

const event: AnchorableEvent = {
  id: '8b1a9953-4c2a-4f1e-9b4d-2f6c7a1e5d30',
  companyId: COMPANY,
  transportId: TRANSPORT,
  transportStopId: '33333333-3333-4333-8333-333333333333',
  eventType: 'unloading_completed',
  source: 'manual',
  userId: '44444444-4444-4444-8444-444444444444',
  locationId: '55555555-5555-4555-8555-555555555555',
  latitude: '44.772182',
  longitude: '17.191000',
  metadata: {
    quantity: '15.000',
    quantityUnit: 'pallets',
    discrepancyType: 'missing',
    durationMinutes: 75,
    sequence: 2,
    confirmed: true,
  },
  occurredAt: new Date('2026-12-05T09:30:00.000Z'),
  createdAt: new Date('2026-12-05T09:31:12.500Z'),
};

const GOLDEN_HASH = '0xf58d0f7b6e5fa03ce5002415377fd46bf40ac142afcfe03ff142226c54a93b58';

describe('canonicalJson', () => {
  it('sorts object keys, so JSONB key order cannot change the digest', () => {
    assert.equal(
      canonicalJson({ b: 1, a: 2, c: 3 }),
      canonicalJson({ c: 3, a: 2, b: 1 }),
    );
    assert.equal(canonicalJson({ b: 1, a: 2 }), '{"a":2,"b":1}');
  });

  it('sorts nested keys too', () => {
    const left = { outer: { z: 1, a: { y: 2, b: 3 } } };
    const right = { outer: { a: { b: 3, y: 2 }, z: 1 } };

    assert.equal(canonicalJson(left), canonicalJson(right));
  });

  it('preserves array order, because in an array the order IS the data', () => {
    assert.notEqual(canonicalJson(['a', 'b']), canonicalJson(['b', 'a']));
    assert.equal(canonicalJson([3, 1, 2]), '[3,1,2]');
  });

  it('distinguishes null from the string "null" and from absence', () => {
    assert.equal(canonicalJson({ a: null }), '{"a":null}');
    assert.notEqual(canonicalJson({ a: null }), canonicalJson({ a: 'null' }));
    assert.notEqual(canonicalJson({ a: null }), canonicalJson({}));
  });

  it('refuses a value JSON cannot represent rather than coercing it', () => {
    assert.throws(() => canonicalJson({ a: Number.NaN }), /non-finite/);
    assert.throws(() => canonicalJson({ a: Number.POSITIVE_INFINITY }), /non-finite/);
    assert.throws(() => canonicalJson({ a: undefined }), /plain JSON/);
    assert.throws(() => canonicalJson({ a: new Date() }), /ISO string/);
  });
});

describe('canonicalEventPayload', () => {
  it('is prefixed with its versioned domain tag and states its own version', () => {
    const payload = canonicalEventPayload(event);

    assert.ok(payload.startsWith(`aether/event-payload/v${ANCHOR_PAYLOAD_VERSION}\n`));
    assert.match(payload, /"v":1/);
  });

  it('serialises timestamps as ISO-8601 UTC, independent of the host zone', () => {
    const payload = canonicalEventPayload(event);

    assert.match(payload, /"occurredAt":"2026-12-05T09:30:00\.000Z"/);
    assert.match(payload, /"recordedAt":"2026-12-05T09:31:12\.500Z"/);
  });

  it('does not depend on how the Date object was constructed', () => {
    const sameInstant: AnchorableEvent = {
      ...event,
      occurredAt: new Date('2026-12-05T10:30:00.000+01:00'),
    };

    assert.equal(eventHash(sameInstant), eventHash(event));
  });

  it('keeps DECIMAL values as the strings Postgres returns', () => {
    assert.match(canonicalEventPayload(event), /"quantity":"15\.000"/);
    assert.match(canonicalEventPayload(event), /"latitude":"44\.772182"/);
  });
});

describe('eventHash', () => {
  it('matches the frozen golden digest', () => {
    assert.equal(eventHash(event), GOLDEN_HASH);
  });

  it('is stable across repeated calls and reordered metadata', () => {
    const reordered: AnchorableEvent = {
      ...event,
      metadata: {
        confirmed: true,
        sequence: 2,
        durationMinutes: 75,
        quantityUnit: 'pallets',
        quantity: '15.000',
        discrepancyType: 'missing',
      },
    };

    assert.equal(eventHash(reordered), GOLDEN_HASH);
  });

  it('is unchanged by an uppercase id, which must not derive a second digest', () => {
    assert.equal(eventHash({ ...event, id: event.id.toUpperCase() }), GOLDEN_HASH);
  });

  it('changes when any anchored field changes', () => {
    const mutations: Array<[string, Partial<AnchorableEvent>]> = [
      ['id', { id: '8b1a9953-4c2a-4f1e-9b4d-2f6c7a1e5d31' }],
      ['companyId', { companyId: '11111111-1111-4111-8111-111111111112' }],
      ['transportId', { transportId: '22222222-2222-4222-8222-222222222223' }],
      ['transportStopId', { transportStopId: null }],
      ['eventType', { eventType: 'loading_completed' }],
      ['source', { source: 'gps' }],
      ['userId', { userId: null }],
      ['locationId', { locationId: null }],
      ['latitude', { latitude: '44.772183' }],
      ['longitude', { longitude: null }],
      ['occurredAt', { occurredAt: new Date('2026-12-05T09:30:00.001Z') }],
      ['createdAt', { createdAt: new Date('2026-12-05T09:31:12.501Z') }],
      ['metadata value', { metadata: { ...event.metadata, quantity: '14.000' } }],
      ['metadata added key', { metadata: { ...event.metadata, extra: 1 } }],
      ['metadata removed key', { metadata: { quantity: '15.000' } }],
    ];

    for (const [label, change] of mutations) {
      assert.notEqual(
        eventHash({ ...event, ...change }),
        GOLDEN_HASH,
        `changing ${label} must change the digest`,
      );
    }
  });

  it('ignores a field that is not part of the anchored facts', () => {
    const withExtra = { ...event, updatedAt: new Date('2030-01-01T00:00:00.000Z') };

    assert.equal(eventHash(withExtra as AnchorableEvent), GOLDEN_HASH);
  });
});

describe('on-chain references', () => {
  it('matches the frozen golden references', () => {
    assert.equal(
      transportRef(COMPANY, TRANSPORT),
      '0x24ada40235936a132e2992e4ba81154ca34ed9364d70588fd1d2f7afcde62d0f',
    );
    assert.equal(
      eventRef(COMPANY, event.id),
      '0x7c2ab9a7927749be4434b962fcac940efcb22a2dec7ca4b40d053d2117da551e',
    );
  });

  it('separates its domains, so one kind of reference cannot be another', () => {
    const sameInputs = '66666666-6666-4666-8666-666666666666';

    assert.notEqual(transportRef(COMPANY, sameInputs), eventRef(COMPANY, sameInputs));
  });

  it('scopes references by company, so tenant isolation holds on chain', () => {
    const other = '99999999-9999-4999-8999-999999999999';

    assert.notEqual(transportRef(COMPANY, TRANSPORT), transportRef(other, TRANSPORT));
    assert.notEqual(eventRef(COMPANY, event.id), eventRef(other, event.id));
  });

  it('cannot be confused by a field boundary', () => {
    assert.notEqual(transportRef('ab', 'c'), transportRef('a', 'bc'));
  });

  it('produces a 32-byte value, which is what the contract stores', () => {
    assert.match(transportRef(COMPANY, TRANSPORT), /^0x[0-9a-f]{64}$/);
    assert.match(eventRef(COMPANY, event.id), /^0x[0-9a-f]{64}$/);
    assert.match(eventHash(event), /^0x[0-9a-f]{64}$/);
  });
});
