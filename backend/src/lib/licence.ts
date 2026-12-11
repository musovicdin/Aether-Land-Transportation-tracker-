import { LICENCE_EXPIRY_WARNING_DAYS } from '../models/driver.js';

export const LICENCE_STATUSES = ['valid', 'expiring_soon', 'expired'] as const;
export type LicenceStatus = (typeof LICENCE_STATUSES)[number];

export function todayIso(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function isoDaysFromToday(days: number, now = new Date()): string {
  const shifted = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

export function licenceStatus(
  expiresOn: string,
  now = new Date(),
): LicenceStatus {
  const today = todayIso(now);
  if (expiresOn < today) return 'expired';
  if (expiresOn <= isoDaysFromToday(LICENCE_EXPIRY_WARNING_DAYS, now)) return 'expiring_soon';
  return 'valid';
}
