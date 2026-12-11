export const REFERENCE_PREFIX = 'TR';

const SEQUENCE_DIGITS = 4;

export function referencePrefixFor(date = new Date()): string {
  return `${REFERENCE_PREFIX}-${date.getUTCFullYear()}-`;
}

export function formatReference(prefix: string, sequence: number): string {
  return `${prefix}${String(sequence).padStart(SEQUENCE_DIGITS, '0')}`;
}

export function sequenceOf(reference: string, prefix: string): number {
  if (!reference.startsWith(prefix)) return 0;

  const tail = reference.slice(prefix.length);
  if (!/^\d+$/.test(tail)) return 0;

  return Number(tail);
}

export const REFERENCE_LOCK_NAMESPACE = 4201;

export function referenceLockKey(companyId: string): number {
  const hex = companyId.replace(/-/g, '').slice(0, 8);
  return Number.parseInt(hex, 16) | 0;
}
