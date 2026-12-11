import { z } from 'zod';

import { ADVANCEABLE_STOP_STATUSES } from '../services/transportLifecycle.js';
import { DELIVERY_DISCREPANCY_TYPES } from '../models/unloadingRecord.js';
import { STOP_TYPES } from '../models/transportStop.js';
import { decimalString, isoDateTime } from './common.js';

const transportParam = { transportId: z.uuid() };
const stopParams = { ...transportParam, stopId: z.uuid() };

export const listStopsSchema = z.object({ params: z.object(transportParam) });

const stopBody = {
  stopType: z.enum(STOP_TYPES).optional(),
  plannedArrivalAt: isoDateTime.optional().nullable(),
  plannedDepartureAt: isoDateTime.optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
};

export const addStopSchema = z.object({
  params: z.object(transportParam),
  body: z.object({
    locationId: z.uuid(),
    position: z.coerce.number().int().positive().optional(),
    ...stopBody,
  }),
});

export const updateStopSchema = z.object({
  params: z.object(stopParams),
  body: z
    .object({ locationId: z.uuid(), ...stopBody })
    .partial()
    .refine((body) => Object.keys(body).length > 0, {
      message: 'Provide at least one field to update',
    }),
});

export const stopIdSchema = z.object({ params: z.object(stopParams) });

export const reorderStopsSchema = z.object({
  params: z.object(transportParam),
  body: z.object({
    stopIds: z.array(z.uuid()).min(1, 'Send the stops in their new order'),
  }),
});

export const setStopStatusSchema = z.object({
  params: z.object(stopParams),
  body: z.object({ status: z.enum(ADVANCEABLE_STOP_STATUSES) }),
});

export type AddStopRequest = z.infer<typeof addStopSchema>;
export type UpdateStopRequest = z.infer<typeof updateStopSchema>;
export type ReorderStopsRequest = z.infer<typeof reorderStopsSchema>;
export type SetStopStatusRequest = z.infer<typeof setStopStatusSchema>;

const operationDetails = {
  responsibleUserId: z.uuid().optional(),
  weightKg: decimalString.optional().nullable(),
  quantity: decimalString.optional().nullable(),
  quantityUnit: z.string().trim().max(20).optional().nullable(),
  confirmed: z.boolean().optional(),
  notes: z.string().trim().max(2000).optional().nullable(),
};

const startBody = {
  startedAt: isoDateTime.optional(),
  completedAt: isoDateTime.optional(),
  ...operationDetails,
};

const completeBody = { completedAt: isoDateTime.optional(), ...operationDetails };

const discrepancy = {
  discrepancyType: z.enum(DELIVERY_DISCREPANCY_TYPES).optional().nullable(),
  discrepancyNotes: z.string().trim().max(2000).optional().nullable(),
};

const explainsDiscrepancy = {
  message: 'Describe the discrepancy in discrepancyNotes',
  path: ['discrepancyNotes'],
};

function requiresExplanation(body: {
  discrepancyType?: string | null;
  discrepancyNotes?: string | null;
}): boolean {
  return !body.discrepancyType || Boolean(body.discrepancyNotes?.trim());
}

export const startLoadingSchema = z.object({
  params: z.object(stopParams),
  body: z.object(startBody),
});

export const completeLoadingSchema = z.object({
  params: z.object(stopParams),
  body: z.object(completeBody),
});

export const startUnloadingSchema = z.object({
  params: z.object(stopParams),
  body: z.object({ ...startBody, ...discrepancy }).refine(requiresExplanation, explainsDiscrepancy),
});

export const completeUnloadingSchema = z.object({
  params: z.object(stopParams),
  body: z
    .object({ ...completeBody, ...discrepancy })
    .refine(requiresExplanation, explainsDiscrepancy),
});

export type StartOperationRequest = z.infer<typeof startUnloadingSchema>;
export type CompleteOperationRequest = z.infer<typeof completeUnloadingSchema>;
