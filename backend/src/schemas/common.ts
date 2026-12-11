import { z } from 'zod';

function isRealCalendarDate(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const isoDateString = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .refine(isRealCalendarDate, { message: 'Not a real calendar date' });

const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/;

export const isoDateTime = z
  .string()
  .trim()
  .regex(DATE_TIME, 'Use an ISO-8601 timestamp with an offset, e.g. 2026-12-10T08:30:00Z')
  .refine((value) => isRealCalendarDate(value.slice(0, 10)), {
    message: 'Not a real calendar date',
  })
  .transform((value) => new Date(value));

export const decimalString = z
  .string()
  .trim()
  .regex(/^\d{1,9}([.,]\d{1,3})?$/, 'Enter a number, e.g. 24000 or 24000.5')
  .transform((value) => value.replace(',', '.'));
