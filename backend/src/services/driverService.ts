import { Op, type Order, type WhereOptions } from 'sequelize';

import { AppError } from '../lib/errors.js';
import {
  isoDaysFromToday,
  licenceStatus,
  todayIso,
  type LicenceStatus,
} from '../lib/licence.js';
import { pageMeta, paginationOffset, type Paginated } from '../lib/pagination.js';
import {
  Driver,
  LICENCE_EXPIRY_WARNING_DAYS,
  type DriverStatus,
  type UserSettableDriverStatus,
} from '../models/driver.js';

export type DriverView = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  licenceNumber: string;
  licenceCategory: string;
  licenceExpiresOn: string;
  licenceStatus: LicenceStatus;
  status: DriverStatus;
  notes: string | null;
  hasAccount: boolean;
  createdAt: string;
};

function toView(driver: Driver): DriverView {
  return {
    id: driver.id,
    firstName: driver.firstName,
    lastName: driver.lastName,
    phone: driver.phone,
    email: driver.email ?? null,
    licenceNumber: driver.licenceNumber,
    licenceCategory: driver.licenceCategory,
    licenceExpiresOn: driver.licenceExpiresOn,
    licenceStatus: licenceStatus(driver.licenceExpiresOn),
    status: driver.status,
    notes: driver.notes ?? null,
    hasAccount: Boolean(driver.userId),
    createdAt: driver.createdAt.toISOString(),
  };
}

const SORTABLE = {
  lastName: 'lastName',
  licenceExpiresOn: 'licenceExpiresOn',
  status: 'status',
  createdAt: 'createdAt',
} as const;

export type DriverSort = keyof typeof SORTABLE;

export type ListDriversOptions = {
  page: number;
  pageSize: number;
  search?: string;
  status?: DriverStatus;
  licence?: LicenceStatus;
  sort: DriverSort;
  direction: 'asc' | 'desc';
};

function licenceWhere(licence: LicenceStatus): WhereOptions {
  const today = todayIso();
  const warnUntil = isoDaysFromToday(LICENCE_EXPIRY_WARNING_DAYS);

  if (licence === 'expired') {
    return { licenceExpiresOn: { [Op.lt]: today } };
  }
  if (licence === 'expiring_soon') {
    return { licenceExpiresOn: { [Op.gte]: today, [Op.lte]: warnUntil } };
  }
  return { licenceExpiresOn: { [Op.gt]: warnUntil } };
}

export async function listDrivers(
  companyId: string,
  options: ListDriversOptions,
): Promise<Paginated<DriverView>> {
  const where: WhereOptions = { companyId };

  if (options.status) Object.assign(where, { status: options.status });
  if (options.licence) Object.assign(where, licenceWhere(options.licence));

  if (options.search) {
    const term = `%${options.search.trim()}%`;
    Object.assign(where, {
      [Op.or]: [
        { firstName: { [Op.iLike]: term } },
        { lastName: { [Op.iLike]: term } },
        { phone: { [Op.iLike]: term } },
        { licenceNumber: { [Op.iLike]: term } },
      ],
    });
  }

  const order: Order = [
    [SORTABLE[options.sort], options.direction.toUpperCase()],
    ['id', 'ASC'],
  ];

  const { rows, count } = await Driver.findAndCountAll({
    where,
    order,
    limit: options.pageSize,
    offset: paginationOffset(options.page, options.pageSize),
  });

  return { data: rows.map(toView), meta: pageMeta(count, options.page, options.pageSize) };
}

export async function getDriver(companyId: string, driverId: string): Promise<DriverView> {
  const driver = await Driver.findOne({ where: { id: driverId, companyId } });
  if (!driver) throw new AppError(404, 'Driver not found');
  return toView(driver);
}

export type DriverInput = {
  firstName: string;
  lastName: string;
  phone: string;
  email?: string | null;
  licenceNumber: string;
  licenceCategory: string;
  licenceExpiresOn: string;
  notes?: string | null;
  status?: UserSettableDriverStatus;
};

function normaliseLicence(licenceNumber: string): string {
  return licenceNumber.trim().toUpperCase().replace(/\s+/g, '');
}

async function assertLicenceFree(
  companyId: string,
  licenceNumber: string,
  excludeId?: string,
): Promise<void> {
  const clash = await Driver.findOne({
    where: {
      companyId,
      licenceNumber: { [Op.iLike]: normaliseLicence(licenceNumber) },
      ...(excludeId ? { id: { [Op.ne]: excludeId } } : {}),
    },
  });

  if (clash) {
    throw new AppError(409, 'A driver with that licence number already exists');
  }
}

export async function createDriver(companyId: string, input: DriverInput): Promise<DriverView> {
  await assertLicenceFree(companyId, input.licenceNumber);

  const driver = await Driver.create({
    companyId,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    phone: input.phone.trim(),
    email: input.email?.trim() || null,
    licenceNumber: normaliseLicence(input.licenceNumber),
    licenceCategory: input.licenceCategory.trim().toUpperCase(),
    licenceExpiresOn: input.licenceExpiresOn,
    status: input.status ?? 'available',
    notes: input.notes?.trim() || null,
  });

  return toView(driver);
}

export async function updateDriver(
  companyId: string,
  driverId: string,
  changes: Partial<Omit<DriverInput, 'status'>>,
): Promise<DriverView> {
  const driver = await Driver.findOne({ where: { id: driverId, companyId } });
  if (!driver) throw new AppError(404, 'Driver not found');

  if (changes.licenceNumber !== undefined) {
    await assertLicenceFree(companyId, changes.licenceNumber, driver.id);
  }

  await driver.update({
    ...(changes.firstName !== undefined ? { firstName: changes.firstName.trim() } : {}),
    ...(changes.lastName !== undefined ? { lastName: changes.lastName.trim() } : {}),
    ...(changes.phone !== undefined ? { phone: changes.phone.trim() } : {}),
    ...(changes.email !== undefined ? { email: changes.email?.trim() || null } : {}),
    ...(changes.licenceNumber !== undefined
      ? { licenceNumber: normaliseLicence(changes.licenceNumber) }
      : {}),
    ...(changes.licenceCategory !== undefined
      ? { licenceCategory: changes.licenceCategory.trim().toUpperCase() }
      : {}),
    ...(changes.licenceExpiresOn !== undefined
      ? { licenceExpiresOn: changes.licenceExpiresOn }
      : {}),
    ...(changes.notes !== undefined ? { notes: changes.notes?.trim() || null } : {}),
  });

  return toView(driver);
}

export async function setDriverStatus(
  companyId: string,
  driverId: string,
  status: UserSettableDriverStatus,
): Promise<DriverView> {
  const driver = await Driver.findOne({ where: { id: driverId, companyId } });
  if (!driver) throw new AppError(404, 'Driver not found');

  if (driver.status === 'assigned') {
    throw new AppError(
      409,
      'This driver is assigned to an active transport. Release them there first.',
    );
  }

  await driver.update({ status });
  return toView(driver);
}
