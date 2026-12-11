import { z } from 'zod';

import { LICENCE_STATUSES } from '../lib/licence.js';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '../lib/pagination.js';
import { DRIVER_STATUSES, USER_SETTABLE_DRIVER_STATUSES } from '../models/driver.js';
import { isoDateString } from './common.js';

export const listDriversSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
    search: z.string().trim().max(120).optional(),
    status: z.enum(DRIVER_STATUSES).optional(),
    licence: z.enum(LICENCE_STATUSES).optional(),
    sort: z.enum(['lastName', 'licenceExpiresOn', 'status', 'createdAt']).default('lastName'),
    direction: z.enum(['asc', 'desc']).default('asc'),
  }),
});

const bodyShape = {
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().min(1, 'Last name is required').max(80),
  phone: z.string().trim().min(1, 'Phone number is required').max(40),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email address')])
    .optional()
    .nullable(),
  licenceNumber: z.string().trim().min(1, 'Licence number is required').max(40),
  licenceCategory: z.string().trim().min(1, 'Licence category is required').max(40),
  licenceExpiresOn: isoDateString,
  notes: z.string().trim().max(2000).optional().nullable(),
};

export const createDriverSchema = z.object({
  body: z.object({
    ...bodyShape,
    status: z.enum(USER_SETTABLE_DRIVER_STATUSES).optional(),
  }),
});

export const updateDriverSchema = z.object({
  params: z.object({ driverId: z.uuid() }),
  body: z
    .object(bodyShape)
    .partial()
    .refine((body) => Object.keys(body).length > 0, {
      message: 'Provide at least one field to update',
    }),
});

export const driverIdSchema = z.object({ params: z.object({ driverId: z.uuid() }) });

export const setDriverStatusSchema = z.object({
  params: z.object({ driverId: z.uuid() }),
  body: z.object({ status: z.enum(USER_SETTABLE_DRIVER_STATUSES) }),
});

export type ListDriversRequest = z.infer<typeof listDriversSchema>;
export type CreateDriverRequest = z.infer<typeof createDriverSchema>;
export type UpdateDriverRequest = z.infer<typeof updateDriverSchema>;
export type SetDriverStatusRequest = z.infer<typeof setDriverStatusSchema>;
