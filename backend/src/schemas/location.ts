import { z } from 'zod';

import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '../lib/pagination.js';
import { LOCATION_TYPES } from '../models/location.js';

const locationType = z.enum(LOCATION_TYPES);

const coordinate = (max: number, label: string) =>
  z
    .string()
    .trim()
    .regex(/^-?\d{1,3}([.,]\d{1,6})?$/, `Enter a ${label}, e.g. 43.856300`)
    .transform((value) => value.replace(',', '.'))
    .refine((value) => Math.abs(Number(value)) <= max, {
      message: `A ${label} is between -${max} and ${max}`,
    });

function coordinatesArePaired(body: {
  latitude?: string | null;
  longitude?: string | null;
}): boolean {
  const hasLatitude = body.latitude !== undefined;
  const hasLongitude = body.longitude !== undefined;

  if (hasLatitude !== hasLongitude) return false;
  if (!hasLatitude) return true;

  return (body.latitude === null) === (body.longitude === null);
}

const PAIRED = {
  message: 'Give both a latitude and a longitude, or neither',
  path: ['longitude'],
};

export const listLocationsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().positive().max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
    search: z.string().trim().max(120).optional(),
    locationType: locationType.optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    sort: z.enum(['name', 'city', 'locationType', 'createdAt']).default('name'),
    direction: z.enum(['asc', 'desc']).default('asc'),
  }),
});

const bodyShape = {
  name: z.string().trim().min(1, 'Name is required').max(120),
  locationType,
  addressLine: z.string().trim().min(1, 'Address is required').max(200),
  city: z.string().trim().min(1, 'City is required').max(120),
  postalCode: z.string().trim().max(32).optional().nullable(),
  country: z
    .string()
    .trim()
    .length(2, 'Use a 2-letter country code')
    .regex(/^[A-Za-z]{2}$/, 'Use a 2-letter country code'),
  contactName: z.string().trim().max(120).optional().nullable(),
  contactPhone: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  latitude: coordinate(90, 'latitude').optional().nullable(),
  longitude: coordinate(180, 'longitude').optional().nullable(),
};

export const createLocationSchema = z.object({
  body: z.object(bodyShape).refine(coordinatesArePaired, PAIRED),
});

export const updateLocationSchema = z.object({
  params: z.object({ locationId: z.uuid() }),
  body: z
    .object(bodyShape)
    .partial()
    .refine((body) => Object.keys(body).length > 0, {
      message: 'Provide at least one field to update',
    })
    .refine(coordinatesArePaired, PAIRED),
});

export const locationIdSchema = z.object({ params: z.object({ locationId: z.uuid() }) });

export const setLocationActiveSchema = z.object({
  params: z.object({ locationId: z.uuid() }),
  body: z.object({ isActive: z.boolean() }),
});

export type ListLocationsRequest = z.infer<typeof listLocationsSchema>;
export type CreateLocationRequest = z.infer<typeof createLocationSchema>;
export type UpdateLocationRequest = z.infer<typeof updateLocationSchema>;
export type SetLocationActiveRequest = z.infer<typeof setLocationActiveSchema>;
