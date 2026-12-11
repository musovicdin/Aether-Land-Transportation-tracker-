import { hash, verify } from '@node-rs/argon2';

export const PIN_LENGTH = 6;
export const PIN_PATTERN = /^\d{6}$/;

export const PIN_MAX_ATTEMPTS = 5;

export const PIN_LOCK_MINUTES = 15;

const FORBIDDEN_PINS = new Set([
  '000000', '111111', '222222', '333333', '444444',
  '555555', '666666', '777777', '888888', '999999',
  '123456', '654321', '012345', '543210', '121212',
]);

export function isForbiddenPin(pin: string): boolean {
  return FORBIDDEN_PINS.has(pin);
}

export function hashPin(plain: string): Promise<string> {
  return hash(plain);
}

export async function verifyPin(storedHash: string, plain: string): Promise<boolean> {
  try {
    return await verify(storedHash, plain);
  } catch {
    return false;
  }
}

export function lockUntil(from: Date = new Date()): Date {
  return new Date(from.getTime() + PIN_LOCK_MINUTES * 60_000);
}
