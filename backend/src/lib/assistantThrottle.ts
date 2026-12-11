import { AppError } from './errors.js';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;

export class AssistantThrottle {
  private readonly calls: number[] = [];

  constructor(
    private readonly rpmLimit: number,
    private readonly rpdLimit: number,
  ) {}

  private prune(now: number): void {
    while (this.calls.length > 0 && now - this.calls[0]! >= DAY_MS) this.calls.shift();
  }

  private countSince(now: number, windowMs: number): number {
    return this.calls.filter((at) => now - at < windowMs).length;
  }

  assertCapacity(cost: number, now = Date.now()): void {
    this.prune(now);

    if (this.countSince(now, DAY_MS) + cost > this.rpdLimit) {
      throw new AppError(
        429,
        "The assistant's daily request allowance is used up. It resets over the next 24 hours.",
      );
    }

    if (this.countSince(now, MINUTE_MS) + cost > this.rpmLimit) {
      throw new AppError(429, 'The assistant is busy. Try again in a few seconds.');
    }
  }

  record(now = Date.now()): void {
    this.prune(now);
    this.calls.push(now);
  }

  reset(): void {
    this.calls.length = 0;
  }

  usage(now = Date.now()): { lastMinute: number; lastDay: number; rpmLimit: number; rpdLimit: number } {
    this.prune(now);

    return {
      lastMinute: this.countSince(now, MINUTE_MS),
      lastDay: this.countSince(now, DAY_MS),
      rpmLimit: this.rpmLimit,
      rpdLimit: this.rpdLimit,
    };
  }
}
