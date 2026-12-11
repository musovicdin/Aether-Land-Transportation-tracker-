import assert from 'node:assert/strict';
import { describe, it } from 'vitest';

import { dayRangeIn } from '../../src/lib/zonedTime.js';

describe('dayRangeIn', () => {
  it('bounds a UTC day exactly', () => {
    const { start, end } = dayRangeIn('UTC', new Date('2026-12-07T13:45:00Z'));

    assert.equal(start.toISOString(), '2026-12-07T00:00:00.000Z');
    assert.equal(end.toISOString(), '2026-12-08T00:00:00.000Z');
  });

  it('uses the company zone, not the server zone', () => {
    const { start, end } = dayRangeIn('Europe/Sarajevo', new Date('2026-12-07T13:45:00Z'));

    assert.equal(start.toISOString(), '2026-12-06T23:00:00.000Z');
    assert.equal(end.toISOString(), '2026-12-07T23:00:00.000Z');
  });

  it('puts a late-evening UTC instant on the NEXT local day where the zone is ahead', () => {
    const { start } = dayRangeIn('Europe/Sarajevo', new Date('2026-12-07T23:30:00Z'));

    assert.equal(start.toISOString(), '2026-12-07T23:00:00.000Z');
  });

  it('handles a zone behind UTC', () => {
    const { start, end } = dayRangeIn('America/New_York', new Date('2026-12-07T13:45:00Z'));

    assert.equal(start.toISOString(), '2026-12-07T05:00:00.000Z');
    assert.equal(end.toISOString(), '2026-12-08T05:00:00.000Z');
  });

  it('handles a half-hour offset', () => {
    const { start } = dayRangeIn('Asia/Kolkata', new Date('2026-12-07T13:45:00Z'));

    assert.equal(start.toISOString(), '2026-12-06T18:30:00.000Z');
  });

  it('is 23 hours long on the day the clocks go forward', () => {
    const { start, end } = dayRangeIn('Europe/Sarajevo', new Date('2027-03-28T12:00:00Z'));
    const hours = (end.getTime() - start.getTime()) / 3_600_000;

    assert.equal(hours, 23);
  });

  it('is 25 hours long on the day the clocks go back', () => {
    const { start, end } = dayRangeIn('Europe/Sarajevo', new Date('2027-10-31T12:00:00Z'));
    const hours = (end.getTime() - start.getTime()) / 3_600_000;

    assert.equal(hours, 25);
  });

  it('covers the instant it was asked about', () => {
    for (const zone of ['UTC', 'Europe/Sarajevo', 'America/New_York', 'Pacific/Auckland']) {
      for (const iso of ['2026-12-07T00:00:00Z', '2026-12-07T12:00:00Z', '2026-12-07T23:59:59Z']) {
        const at = new Date(iso);
        const { start, end } = dayRangeIn(zone, at);

        assert.ok(start <= at && at < end, `${zone} did not cover ${iso}`);
      }
    }
  });
});
