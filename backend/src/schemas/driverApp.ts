import { z } from 'zod';

import {
  DRIVER_CONDITIONS,
  DRIVER_SETTABLE_STATUSES,
  DRIVER_STOP_STATUSES,
} from '../services/driverAppService.js';

export const driverStatusSchema = z.object({
  params: z.object({ transportId: z.string().uuid() }),
  body: z.object({
    status: z.enum(DRIVER_SETTABLE_STATUSES),
  }),
});

export const driverStopStatusSchema = z.object({
  params: z.object({
    transportId: z.string().uuid(),
    stopId: z.string().uuid(),
  }),
  body: z.object({
    status: z.enum(DRIVER_STOP_STATUSES),
  }),
});

export const driverConditionSchema = z.object({
  params: z.object({ transportId: z.string().uuid() }),
  body: z.object({
    action: z.enum(DRIVER_CONDITIONS),
    reason: z.string().trim().min(3, 'Say briefly what happened').max(500),
  }),
});

export type DriverStatusInput = z.infer<typeof driverStatusSchema>;
export type DriverStopStatusInput = z.infer<typeof driverStopStatusSchema>;
export type DriverConditionInput = z.infer<typeof driverConditionSchema>;
