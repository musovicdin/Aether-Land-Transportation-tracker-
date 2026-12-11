import { Op, type Order, type WhereOptions } from 'sequelize';

import { AppError } from '../lib/errors.js';
import { pageMeta, paginationOffset, type Paginated } from '../lib/pagination.js';
import {
  Vehicle,
  type UserSettableVehicleStatus,
  type VehicleStatus,
  type VehicleType,
} from '../models/vehicle.js';

export type VehicleView = {
  id: string;
  plate: string;
  vehicleType: VehicleType;
  brand: string | null;
  model: string | null
  capacityWeightKg: string | null;
  capacityVolumeM3: string | null;
  status: VehicleStatus;
  notes: string | null;
  createdAt: string;
};

function toView(vehicle: Vehicle): VehicleView {
  return {
    id: vehicle.id,
    plate: vehicle.plate,
    vehicleType: vehicle.vehicleType,
    brand: vehicle.brand ?? null,
    model: vehicle.model ?? null,
    capacityWeightKg: vehicle.capacityWeightKg ?? null,
    capacityVolumeM3: vehicle.capacityVolumeM3 ?? null,
    status: vehicle.status,
    notes: vehicle.notes ?? null,
    createdAt: vehicle.createdAt.toISOString(),
  };
}

const SORTABLE = {
  plate: 'plate',
  vehicleType: 'vehicleType',
  status: 'status',
  createdAt: 'createdAt',
} as const;

export type VehicleSort = keyof typeof SORTABLE;

export type ListVehiclesOptions = {
  page: number;
  pageSize: number;
  search?: string;
  vehicleType?: VehicleType;
  status?: VehicleStatus;
  sort: VehicleSort;
  direction: 'asc' | 'desc';
};

export async function listVehicles(
  companyId: string,
  options: ListVehiclesOptions,
): Promise<Paginated<VehicleView>> {
  const where: WhereOptions = { companyId };

  if (options.vehicleType) Object.assign(where, { vehicleType: options.vehicleType });
  if (options.status) Object.assign(where, { status: options.status });

  if (options.search) {
    const term = `%${options.search.trim()}%`;
    Object.assign(where, {
      [Op.or]: [
        { plate: { [Op.iLike]: term } },
        { brand: { [Op.iLike]: term } },
        { model: { [Op.iLike]: term } },
      ],
    });
  }

  const order: Order = [
    [SORTABLE[options.sort], options.direction.toUpperCase()],
    ['id', 'ASC'],
  ];

  const { rows, count } = await Vehicle.findAndCountAll({
    where,
    order,
    limit: options.pageSize,
    offset: paginationOffset(options.page, options.pageSize),
  });

  return { data: rows.map(toView), meta: pageMeta(count, options.page, options.pageSize) };
}

export async function getVehicle(companyId: string, vehicleId: string): Promise<VehicleView> {
  const vehicle = await Vehicle.findOne({ where: { id: vehicleId, companyId } });
  if (!vehicle) throw new AppError(404, 'Vehicle not found');
  return toView(vehicle);
}

export type VehicleInput = {
  plate: string;
  vehicleType: VehicleType;
  brand?: string | null;
  model?: string | null;
  capacityWeightKg?: string | null;
  capacityVolumeM3?: string | null;
  notes?: string | null;
  status?: UserSettableVehicleStatus;
};

function normalisePlate(plate: string): string {
  return plate.trim().toUpperCase().replace(/\s+/g, ' ');
}

async function assertPlateFree(
  companyId: string,
  plate: string,
  excludeId?: string,
): Promise<void> {
  const clash = await Vehicle.findOne({
    where: {
      companyId,
      plate: { [Op.iLike]: normalisePlate(plate) },
      ...(excludeId ? { id: { [Op.ne]: excludeId } } : {}),
    },
  });

  if (clash) {
    throw new AppError(409, 'A vehicle with that registration plate already exists');
  }
}

export async function createVehicle(
  companyId: string,
  input: VehicleInput,
): Promise<VehicleView> {
  await assertPlateFree(companyId, input.plate);

  const vehicle = await Vehicle.create({
    companyId,
    plate: normalisePlate(input.plate),
    vehicleType: input.vehicleType,
    brand: input.brand?.trim() || null,
    model: input.model?.trim() || null,
    capacityWeightKg: input.capacityWeightKg || null,
    capacityVolumeM3: input.capacityVolumeM3 || null,
    status: input.status ?? 'available',
    notes: input.notes?.trim() || null,
  });

  return toView(vehicle);
}

export async function updateVehicle(
  companyId: string,
  vehicleId: string,
  changes: Partial<Omit<VehicleInput, 'status'>>,
): Promise<VehicleView> {
  const vehicle = await Vehicle.findOne({ where: { id: vehicleId, companyId } });
  if (!vehicle) throw new AppError(404, 'Vehicle not found');

  if (changes.plate !== undefined) {
    await assertPlateFree(companyId, changes.plate, vehicle.id);
  }

  await vehicle.update({
    ...(changes.plate !== undefined ? { plate: normalisePlate(changes.plate) } : {}),
    ...(changes.vehicleType !== undefined ? { vehicleType: changes.vehicleType } : {}),
    ...(changes.brand !== undefined ? { brand: changes.brand?.trim() || null } : {}),
    ...(changes.model !== undefined ? { model: changes.model?.trim() || null } : {}),
    ...(changes.capacityWeightKg !== undefined
      ? { capacityWeightKg: changes.capacityWeightKg || null }
      : {}),
    ...(changes.capacityVolumeM3 !== undefined
      ? { capacityVolumeM3: changes.capacityVolumeM3 || null }
      : {}),
    ...(changes.notes !== undefined ? { notes: changes.notes?.trim() || null } : {}),
  });

  return toView(vehicle);
}

export async function setVehicleStatus(
  companyId: string,
  vehicleId: string,
  status: UserSettableVehicleStatus,
): Promise<VehicleView> {
  const vehicle = await Vehicle.findOne({ where: { id: vehicleId, companyId } });
  if (!vehicle) throw new AppError(404, 'Vehicle not found');

  if (vehicle.status === 'assigned') {
    throw new AppError(
      409,
      'This vehicle is assigned to an active transport. Release it there first.',
    );
  }

  await vehicle.update({ status });
  return toView(vehicle);
}
