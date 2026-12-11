import { Op, type Order, type WhereOptions } from 'sequelize';

import { AppError } from '../lib/errors.js';
import { pageMeta, paginationOffset, type Paginated } from '../lib/pagination.js';
import { Location, type LocationType } from '../models/location.js';

export type LocationView = {
  id: string;
  name: string;
  locationType: LocationType;
  addressLine: string;
  city: string;
  postalCode: string | null;
  country: string;
  contactName: string | null;
  contactPhone: string | null;
  notes: string | null;
  latitude: string | null;
  longitude: string | null;
  isActive: boolean;
  createdAt: string;
};

function toView(location: Location): LocationView {
  return {
    id: location.id,
    name: location.name,
    locationType: location.locationType,
    addressLine: location.addressLine,
    city: location.city,
    postalCode: location.postalCode ?? null,
    country: location.country,
    contactName: location.contactName ?? null,
    contactPhone: location.contactPhone ?? null,
    notes: location.notes ?? null,
    latitude: location.latitude ?? null,
    longitude: location.longitude ?? null,
    isActive: location.isActive,
    createdAt: location.createdAt.toISOString(),
  };
}

const SORTABLE = {
  name: 'name',
  city: 'city',
  locationType: 'locationType',
  createdAt: 'createdAt',
} as const;

export type LocationSort = keyof typeof SORTABLE;

export type ListLocationsOptions = {
  page: number;
  pageSize: number;
  search?: string;
  locationType?: LocationType;
  isActive?: boolean;
  sort: LocationSort;
  direction: 'asc' | 'desc';
};

export async function listLocations(
  companyId: string,
  options: ListLocationsOptions,
): Promise<Paginated<LocationView>> {
  const where: WhereOptions = { companyId };

  if (options.locationType) {
    Object.assign(where, { locationType: options.locationType });
  }
  if (options.isActive !== undefined) {
    Object.assign(where, { isActive: options.isActive });
  }
  if (options.search) {
    const term = `%${options.search.trim()}%`;
    Object.assign(where, {
      [Op.or]: [
        { name: { [Op.iLike]: term } },
        { city: { [Op.iLike]: term } },
        { addressLine: { [Op.iLike]: term } },
      ],
    });
  }

  const order: Order = [
    [SORTABLE[options.sort], options.direction.toUpperCase()],
    ['id', 'ASC'],
  ];

  const { rows, count } = await Location.findAndCountAll({
    where,
    order,
    limit: options.pageSize,
    offset: paginationOffset(options.page, options.pageSize),
  });

  return {
    data: rows.map(toView),
    meta: pageMeta(count, options.page, options.pageSize),
  };
}

export async function getLocation(companyId: string, locationId: string): Promise<LocationView> {
  const location = await Location.findOne({ where: { id: locationId, companyId } });
  if (!location) throw new AppError(404, 'Location not found');
  return toView(location);
}

export type LocationInput = {
  name: string;
  locationType: LocationType;
  addressLine: string;
  city: string;
  postalCode?: string | null;
  country: string;
  contactName?: string | null;
  contactPhone?: string | null;
  notes?: string | null;
  latitude?: string | null;
  longitude?: string | null;
};

function normalise(input: Partial<LocationInput>) {
  return {
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    ...(input.locationType !== undefined ? { locationType: input.locationType } : {}),
    ...(input.addressLine !== undefined ? { addressLine: input.addressLine.trim() } : {}),
    ...(input.city !== undefined ? { city: input.city.trim() } : {}),
    ...(input.postalCode !== undefined
      ? { postalCode: input.postalCode?.trim() || null }
      : {}),
    ...(input.country !== undefined ? { country: input.country.trim().toUpperCase() } : {}),
    ...(input.contactName !== undefined
      ? { contactName: input.contactName?.trim() || null }
      : {}),
    ...(input.contactPhone !== undefined
      ? { contactPhone: input.contactPhone?.trim() || null }
      : {}),
    ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
    ...(input.latitude !== undefined ? { latitude: input.latitude || null } : {}),
    ...(input.longitude !== undefined ? { longitude: input.longitude || null } : {}),
  };
}

async function assertNameFree(
  companyId: string,
  name: string,
  excludeId?: string,
): Promise<void> {
  const clash = await Location.findOne({
    where: {
      companyId,
      name: { [Op.iLike]: name.trim() },
      ...(excludeId ? { id: { [Op.ne]: excludeId } } : {}),
    },
  });

  if (clash) {
    throw new AppError(409, 'A location with that name already exists in this company');
  }
}

export async function createLocation(
  companyId: string,
  input: LocationInput,
): Promise<LocationView> {
  await assertNameFree(companyId, input.name);

  const location = await Location.create({
    companyId,
    name: input.name.trim(),
    locationType: input.locationType,
    addressLine: input.addressLine.trim(),
    city: input.city.trim(),
    postalCode: input.postalCode?.trim() || null,
    country: input.country.trim().toUpperCase(),
    contactName: input.contactName?.trim() || null,
    contactPhone: input.contactPhone?.trim() || null,
    notes: input.notes?.trim() || null,
    latitude: input.latitude || null,
    longitude: input.longitude || null,
  });

  return toView(location);
}

export async function updateLocation(
  companyId: string,
  locationId: string,
  changes: Partial<LocationInput>,
): Promise<LocationView> {
  const location = await Location.findOne({ where: { id: locationId, companyId } });
  if (!location) throw new AppError(404, 'Location not found');

  if (changes.name !== undefined) {
    await assertNameFree(companyId, changes.name, location.id);
  }

  await location.update(normalise(changes));
  return toView(location);
}

export async function setLocationActive(
  companyId: string,
  locationId: string,
  isActive: boolean,
): Promise<LocationView> {
  const location = await Location.findOne({ where: { id: locationId, companyId } });
  if (!location) throw new AppError(404, 'Location not found');

  await location.update({ isActive });
  return toView(location);
}
