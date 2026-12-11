import { describe, expect, it } from 'vitest';

import { AssistantThrottle } from '../../src/lib/assistantThrottle.js';
import { AppError } from '../../src/lib/errors.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * 60 * 1000;

const T0 = 1_765_000_000_000;

describe('AssistantThrottle', () => {
  it('allows requests while both ceilings have room', () => {
    const throttle = new AssistantThrottle(15, 500);

    expect(() => throttle.assertCapacity(2, T0)).not.toThrow();
  });

  it('refuses the whole question when the minute ceiling cannot fit its cost', () => {
    const throttle = new AssistantThrottle(4, 500);

    for (let i = 0; i < 3; i += 1) throttle.record(T0);

    expect(() => throttle.assertCapacity(2, T0)).toThrowError(AppError);
    expect(() => throttle.assertCapacity(1, T0)).not.toThrow();
  });

  it('frees minute capacity once the window rolls past', () => {
    const throttle = new AssistantThrottle(2, 500);
    throttle.record(T0);
    throttle.record(T0);

    expect(() => throttle.assertCapacity(1, T0)).toThrowError(AppError);
    expect(() => throttle.assertCapacity(2, T0 + MINUTE)).not.toThrow();
  });

  it('refuses on the daily ceiling even when the minute is clear', () => {
    const throttle = new AssistantThrottle(15, 10);

    for (let i = 0; i < 10; i += 1) throttle.record(T0 + i * MINUTE * 10);

    const later = T0 + 10 * MINUTE * 10;
    expect(throttle.usage(later).lastMinute).toBe(0);
    expect(() => throttle.assertCapacity(1, later)).toThrowError(
      /daily request allowance is used up/,
    );
  });

  it('distinguishes the two ceilings in the message, because the fix differs', () => {
    const minute = new AssistantThrottle(1, 500);
    minute.record(T0);
    expect(() => minute.assertCapacity(1, T0)).toThrowError(/try again in a few seconds/i);

    const day = new AssistantThrottle(15, 1);
    day.record(T0);
    expect(() => day.assertCapacity(1, T0)).toThrowError(/daily request allowance/i);
  });

  it('frees daily capacity on a rolling 24 hours', () => {
    const throttle = new AssistantThrottle(15, 1);
    throttle.record(T0);

    expect(() => throttle.assertCapacity(1, T0 + DAY - 1)).toThrowError(AppError);
    expect(() => throttle.assertCapacity(1, T0 + DAY)).not.toThrow();
  });

  it('answers 429, so the controller needs no mapping', () => {
    const throttle = new AssistantThrottle(1, 1);
    throttle.record(T0);

    try {
      throttle.assertCapacity(1, T0);
      expect.unreachable('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).statusCode).toBe(429);
    }
  });

  it('counts a request that failed, because Google counted it too', () => {
    const throttle = new AssistantThrottle(15, 500);
    throttle.record(T0);

    expect(throttle.usage(T0).lastDay).toBe(1);
  });
});
