import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/lib/errors.js';
import { TRANSPORT_STATUSES, TERMINAL_TRANSPORT_STATUSES } from '../../src/models/transport.js';
import { STOP_STATUSES, STOP_TYPES } from '../../src/models/transportStop.js';
import {
  allowedOperationsFor,
  allowedStopTransitions,
  allowedTransitions,
  assertStopTransition,
  assertTransition,
  canTransition,
  isTransportStatus,
} from '../../src/services/transportLifecycle.js';

describe('transport lifecycle', () => {
  describe('the happy path is walkable end to end', () => {
    const PATH = [
      'draft',
      'planned',
      'ready_for_dispatch',
      'loading',
      'dispatched',
      'in_transit',
      'arrived',
      'unloading',
      'completed',
    ] as const;

    it('allows every step of draft → completed', () => {
      for (let i = 0; i < PATH.length - 1; i += 1) {
        const from = PATH[i]!;
        const to = PATH[i + 1]!;

        expect(canTransition(from, to), `${from} → ${to} should be allowed`).toBe(true);
        expect(() => assertTransition(from, to)).not.toThrow();
      }
    });
  });

  describe('illegal moves are refused', () => {
    it('refuses draft → completed, the classic skip', () => {
      expect(canTransition('draft', 'completed')).toBe(false);
      expect(() => assertTransition('draft', 'completed')).toThrow(AppError);
    });

    it('names the current status in the error, so a raced client can explain itself', () => {
      try {
        assertTransition('draft', 'completed');
        expect.unreachable('the transition should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).statusCode).toBe(409);
        expect((error as AppError).message).toContain('draft');
      }
    });

    it('refuses a transition to the status it is already in', () => {
      expect(() => assertTransition('in_transit', 'in_transit')).toThrow(/already in_transit/);
    });

    it('refuses going backwards from in_transit to planned', () => {
      expect(canTransition('in_transit', 'planned')).toBe(false);
    });
  });

  describe('terminal statuses are terminal', () => {
    it.each(TERMINAL_TRANSPORT_STATUSES)('%s accepts no further transitions', (terminal) => {
      expect(allowedTransitions(terminal)).toHaveLength(0);

      for (const target of TRANSPORT_STATUSES) {
        expect(canTransition(terminal, target), `${terminal} → ${target}`).toBe(false);
        expect(() => assertTransition(terminal, target)).toThrow(AppError);
      }
    });
  });

  describe('cancellation', () => {
    const nonTerminal = TRANSPORT_STATUSES.filter(
      (status) => !TERMINAL_TRANSPORT_STATUSES.includes(status as never),
    );

    it.each(nonTerminal)('is reachable from %s', (status) => {
      expect(canTransition(status, 'cancelled')).toBe(true);
    });
  });

  describe('allowedTransitions is what the API hands the UI', () => {
    it.each(TRANSPORT_STATUSES)('returns only legal moves for %s', (status) => {
      for (const target of allowedTransitions(status)) {
        expect(canTransition(status, target)).toBe(true);
      }
    });

    it('never offers a self-transition, which assertTransition would reject', () => {
      for (const status of TRANSPORT_STATUSES) {
        expect(allowedTransitions(status)).not.toContain(status);
      }
    });
  });

  describe('isTransportStatus', () => {
    it('accepts a real status', () => {
      expect(isTransportStatus('in_transit')).toBe(true);
    });

    it('rejects a plausible invention', () => {
      expect(isTransportStatus('delayed')).toBe(false);
      expect(isTransportStatus('IN_TRANSIT')).toBe(false);
      expect(isTransportStatus('')).toBe(false);
    });
  });
});

describe('stop lifecycle', () => {
  it('walks pending → arrived → in_progress → completed', () => {
    expect(() => assertStopTransition('pending', 'arrived')).not.toThrow();
    expect(() => assertStopTransition('arrived', 'in_progress')).not.toThrow();
    expect(() => assertStopTransition('in_progress', 'completed')).not.toThrow();
  });

  it('allows skipping the in_progress step — a stop with nothing to do is just served', () => {
    expect(() => assertStopTransition('arrived', 'completed')).not.toThrow();
  });

  it('refuses pending → completed: a stop cannot be served before it is reached', () => {
    expect(() => assertStopTransition('pending', 'completed')).toThrow(AppError);
  });

  it('refuses rewinding a served stop', () => {
    expect(allowedStopTransitions('completed')).toHaveLength(0);

    for (const status of STOP_STATUSES) {
      expect(() => assertStopTransition('completed', status)).toThrow(AppError);
    }
  });

  it('refuses a self-transition', () => {
    expect(() => assertStopTransition('arrived', 'arrived')).toThrow(/already arrived/);
  });
});

describe('stop type decides which cargo operation belongs there', () => {
  it('a pickup loads and never unloads', () => {
    expect(allowedOperationsFor('pickup')).toEqual(['loading']);
  });

  it('a delivery unloads and never loads', () => {
    expect(allowedOperationsFor('delivery')).toEqual(['unloading']);
  });

  it('a both stop does either', () => {
    expect(allowedOperationsFor('both')).toEqual(['loading', 'unloading']);
  });

  it.each(STOP_TYPES)('%s always allows at least one operation', (stopType) => {
    expect(allowedOperationsFor(stopType).length).toBeGreaterThan(0);
  });
});
