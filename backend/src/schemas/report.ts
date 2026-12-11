import { z } from 'zod';

import { TRANSPORT_STATUSES } from '../models/transport.js';
import { isoDateTime } from './common.js';

export const REPORT_KEYS = [
  'transport-history',
  'delivery',
  'delay',
  'vehicle-utilization',
  'driver-activity',
  'status-distribution',
  'loading-unloading',
] as const;

export type ReportKey = (typeof REPORT_KEYS)[number];

const reportQuery = z
  .object({
    from: isoDateTime.optional(),
    to: isoDateTime.optional(),
    vehicleId: z.uuid().optional(),
    driverId: z.uuid().optional(),
    status: z.enum(TRANSPORT_STATUSES).optional(),
    originLocationId: z.uuid().optional(),
    destinationLocationId: z.uuid().optional(),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: 'The end of the range must not be before its start',
    path: ['to'],
  });

export const runReportSchema = z.object({
  params: z.object({ report: z.enum(REPORT_KEYS) }),
  query: reportQuery,
});

export type RunReportRequest = z.infer<typeof runReportSchema>;
export type ReportQuery = RunReportRequest['query'];
