import { z } from 'zod';

import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '../lib/pagination.js';
import {
  USER_SETTABLE_VEHICLE_STATUSES,
  VEHICLE_STATUSES,
  VEHICLE_TYPES,
} from '../models/vehicle.js';
import { decimalString } from './common.js';

const vehicleType = z.enum(VEHICLE_TYPES);

export const listVehiclesSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
    search: z.string().trim().max(120).optional(),
    vehicleType: vehicleType.optional(),
    status: z.enum(VEHICLE_STATUSES).optional(),
    sort: z.enum(['plate', 'vehicleType', 'status', 'createdAt']).default('plate'),
    direction: z.enum(['asc', 'desc']).default('asc'),
  }),
});

const bodyShape = {
  plate: z.string().trim().min(1, 'Registration plate is required').max(32),
  vehicleType,
  brand: z.string().trim().max(60).optional().nullable(),
  model: z.string().trim().max(60).optional().nullable(),
  capacityWeightKg: decimalString.optional().nullable(),
  capacityVolumeM3: decimalString.optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
};

export const createVehicleSchema = z.object({
  body: z.object({
    ...bodyShape,
    status: z.enum(USER_SETTABLE_VEHICLE_STATUSES).optional(),
  }),
});

export const updateVehicleSchema = z.object({
  params: z.object({ vehicleId: z.uuid() }),
  body: z
    .object(bodyShape)
    .partial()
    .refine((body) => Object.keys(body).length > 0, {
      message: 'Provide at least one field to update',
    }),
});

export const vehicleIdSchema = z.object({ params: z.object({ vehicleId: z.uuid() }) });

export const setVehicleStatusSchema = z.object({
  params: z.object({ vehicleId: z.uuid() }),
  body: z.object({
    status: z.enum(USER_SETTABLE_VEHICLE_STATUSES),
  }),
});

export type ListVehiclesRequest = z.infer<typeof listVehiclesSchema>;
export type CreateVehicleRequest = z.infer<typeof createVehicleSchema>;
export type UpdateVehicleRequest = z.infer<typeof updateVehicleSchema>;
export type SetVehicleStatusRequest = z.infer<typeof setVehicleStatusSchema>;
