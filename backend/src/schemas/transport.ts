import { z } from 'zod';

import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '../lib/pagination.js';
import { TRANSPORT_PRIORITIES, TRANSPORT_STATUSES } from '../models/transport.js';
import { decimalString, isoDateTime } from './common.js';

const priority = z.enum(TRANSPORT_PRIORITIES);

const queryBoolean = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional();

export const listTransportsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
    search: z.string().trim().max(120).optional(),
    status: z.enum(TRANSPORT_STATUSES).optional(),
    priority: priority.optional(),
    vehicleId: z.uuid().optional(),
    driverId: z.uuid().optional(),
    delayed: queryBoolean,
    exception: queryBoolean,
    departureFrom: isoDateTime.optional(),
    departureTo: isoDateTime.optional(),
    originLocationId: z.uuid().optional(),
    destinationLocationId: z.uuid().optional(),
    sort: z
      .enum(['reference', 'plannedDepartureAt', 'status', 'priority', 'createdAt'])
      .default('createdAt'),
    direction: z.enum(['asc', 'desc']).default('desc'),
  }),
});

const bodyShape = {
  externalReference: z.string().trim().max(80).optional().nullable(),
  description: z.string().trim().max(200).optional().nullable(),
  priority: priority.optional(),
  plannedDepartureAt: isoDateTime.optional().nullable(),
  plannedArrivalAt: isoDateTime.optional().nullable(),
  cargoDescription: z.string().trim().max(200).optional().nullable(),
  cargoWeightKg: decimalString.optional().nullable(),
  cargoQuantity: decimalString.optional().nullable(),
  cargoUnit: z.string().trim().max(20).optional().nullable(),
  cargoHandling: z.string().trim().max(2000).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
};

export const createTransportSchema = z.object({ body: z.object(bodyShape) });

export const updateTransportSchema = z.object({
  params: z.object({ transportId: z.uuid() }),
  body: z
    .object(bodyShape)
    .partial()
    .refine((body) => Object.keys(body).length > 0, {
      message: 'Provide at least one field to update',
    }),
});

export const transportIdSchema = z.object({ params: z.object({ transportId: z.uuid() }) });

export const setAssignmentSchema = z.object({
  params: z.object({ transportId: z.uuid() }),
  body: z
    .object({
      vehicleId: z.uuid().nullable().optional(),
      driverId: z.uuid().nullable().optional(),
    })
    .refine((body) => body.vehicleId !== undefined || body.driverId !== undefined, {
      message: 'Provide a vehicleId or a driverId',
    }),
});

export const setTransportStatusSchema = z.object({
  params: z.object({ transportId: z.uuid() }),
  body: z.object({
    status: z.enum(TRANSPORT_STATUSES),
    reason: z.string().trim().max(2000).optional().nullable(),
  }),
});

export const setConditionSchema = z.object({
  params: z.object({ transportId: z.uuid() }),
  body: z.object({
    action: z.enum(['report_delay', 'clear_delay', 'report_exception', 'resolve_exception']),
    reason: z.string().trim().max(2000).optional().nullable(),
  }),
});

export const listTransportEventsSchema = z.object({
  params: z.object({ transportId: z.uuid() }),
  query: z.object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
    includePositions: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
  }),
});

export type ListTransportsRequest = z.infer<typeof listTransportsSchema>;
export type CreateTransportRequest = z.infer<typeof createTransportSchema>;
export type UpdateTransportRequest = z.infer<typeof updateTransportSchema>;
export type SetAssignmentRequest = z.infer<typeof setAssignmentSchema>;
export type SetTransportStatusRequest = z.infer<typeof setTransportStatusSchema>;
export type SetConditionRequest = z.infer<typeof setConditionSchema>;
export type ListTransportEventsRequest = z.infer<typeof listTransportEventsSchema>;
