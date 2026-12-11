import { randomUUID } from 'node:crypto';

import { sequelize } from '../../src/db/index.js';
import * as transportEventService from '../../src/services/transportEventService.js';

import { Company } from '../../src/models/company.js';
import { CompanyMembership, type CompanyRole } from '../../src/models/companyMembership.js';
import { Driver } from '../../src/models/driver.js';
import { Location } from '../../src/models/location.js';
import { Transport } from '../../src/models/transport.js';
import { TransportStop } from '../../src/models/transportStop.js';
import { User } from '../../src/models/user.js';
import { Vehicle } from '../../src/models/vehicle.js';
import { hashPassword } from '../../src/lib/password.js';
import { hashPin } from '../../src/lib/pin.js';

export const TEST_PASSWORD = 'Password123!';

export const TEST_PIN = '419207';

const unique = () => randomUUID().slice(0, 8);

export async function createCompany(
  overrides: Partial<{ name: string; slug: string; timezone: string; isActive: boolean }> = {},
): Promise<Company> {
  const id = unique();

  return Company.create({
    name: overrides.name ?? `Company ${id}`,
    slug: overrides.slug ?? `company-${id}`,
    timezone: overrides.timezone ?? 'Europe/Sarajevo',
    isActive: overrides.isActive ?? true,
  });
}

export async function createUser(
  overrides: Partial<{ email: string; password: string; firstName: string; lastName: string }> = {},
): Promise<User> {
  const id = unique();

  return User.create({
    email: overrides.email ?? `user-${id}@test.local`,
    passwordHash: await hashPassword(overrides.password ?? TEST_PASSWORD),
    firstName: overrides.firstName ?? 'Test',
    lastName: overrides.lastName ?? `User ${id}`,
    isActive: true,
  });
}

export async function createMembership(
  companyId: string,
  userId: string,
  role: CompanyRole = 'company_admin',
): Promise<CompanyMembership> {
  return CompanyMembership.create({ companyId, userId, role, isActive: true });
}

export type Tenant = {
  company: Company;
  admin: User;
  dispatcher: User;
  viewer: User;
};

export async function createTenant(
  overrides: Partial<{ name: string; timezone: string }> = {},
): Promise<Tenant> {
  const company = await createCompany(overrides);

  const [admin, dispatcher, viewer] = await Promise.all([
    createUser({ firstName: 'Ada' }),
    createUser({ firstName: 'Dino' }),
    createUser({ firstName: 'Vera' }),
  ]);

  await Promise.all([
    createMembership(company.id, admin.id, 'company_admin'),
    createMembership(company.id, dispatcher.id, 'dispatcher'),
    createMembership(company.id, viewer.id, 'viewer'),
  ]);

  return { company, admin, dispatcher, viewer };
}

export async function createLocation(
  companyId: string,
  overrides: Partial<{
    name: string;
    city: string;
    isActive: boolean;
    latitude: string | null;
    longitude: string | null;
  }> = {},
): Promise<Location> {
  const id = unique();

  return Location.create({
    companyId,
    name: overrides.name ?? `Location ${id}`,
    locationType: 'warehouse',
    addressLine: 'Testna ulica 1',
    city: overrides.city ?? 'Sarajevo',
    country: 'BA',
    isActive: overrides.isActive ?? true,
    latitude: overrides.latitude ?? null,
    longitude: overrides.longitude ?? null,
  });
}

export async function createStop(
  companyId: string,
  transportId: string,
  locationId: string,
  overrides: Partial<{
    sequence: number;
    stopType: TransportStop['stopType'];
    status: TransportStop['status'];
  }> = {},
): Promise<TransportStop> {
  return TransportStop.create({
    companyId,
    transportId,
    locationId,
    sequence: overrides.sequence ?? 1,
    stopType: overrides.stopType ?? 'delivery',
    status: overrides.status ?? 'pending',
  });
}

export async function createVehicle(
  companyId: string,
  overrides: Partial<{ plate: string; status: string }> = {},
): Promise<Vehicle> {
  const id = unique();

  return Vehicle.create({
    companyId,
    plate: overrides.plate ?? `T-${id}`,
    vehicleType: 'truck',
    status: (overrides.status ?? 'available') as Vehicle['status'],
    capacityWeightKg: '24000.00',
  });
}

const nextYear = () => {
  const date = new Date();
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  return date.toISOString().slice(0, 10);
};

export async function createDriver(
  companyId: string,
  overrides: Partial<{ lastName: string; status: string; licenceExpiresOn: string }> = {},
): Promise<Driver> {
  const id = unique();

  return Driver.create({
    companyId,
    firstName: 'Driver',
    lastName: overrides.lastName ?? id,
    phone: '+38761000000',
    licenceNumber: `LIC-${id}`,
    licenceCategory: 'C+E',
    licenceExpiresOn: overrides.licenceExpiresOn ?? nextYear(),
    status: (overrides.status ?? 'available') as Driver['status'],
  });
}

let referenceCounter = 0;

export async function createTransport(
  companyId: string,
  overrides: Partial<{
    reference: string;
    status: Transport['status'];
    vehicleId: string | null;
    driverId: string | null;
    createdByUserId: string | null;
    plannedDepartureAt: Date | null;
    plannedArrivalAt: Date | null;
    actualDepartureAt: Date | null;
    actualArrivalAt: Date | null;
    isDelayed: boolean;
    delayReason: string | null;
  }> = {},
): Promise<Transport> {
  referenceCounter += 1;

  return Transport.create({
    companyId,
    reference: overrides.reference ?? `TR-TEST-${String(referenceCounter).padStart(4, '0')}`,
    status: overrides.status ?? 'draft',
    vehicleId: overrides.vehicleId ?? null,
    driverId: overrides.driverId ?? null,
    createdByUserId: overrides.createdByUserId ?? null,
    plannedDepartureAt: overrides.plannedDepartureAt ?? null,
    plannedArrivalAt: overrides.plannedArrivalAt ?? null,
    actualDepartureAt: overrides.actualDepartureAt ?? null,
    actualArrivalAt: overrides.actualArrivalAt ?? null,
    isDelayed: overrides.isDelayed ?? false,
    delayReason: overrides.delayReason ?? null,
  });
}

export async function recordEvent(
  companyId: string,
  input: Parameters<typeof transportEventService.recordTransportEvent>[1],
) {
  return sequelize.transaction((tx) =>
    transportEventService.recordTransportEvent(companyId, input, tx),
  );
}

export type DriverAccount = {
  driver: Driver;
  user: User;
};

export async function createDriverAccount(
  companyId: string,
  overrides: Partial<{
    pin: string;
    email: string;
    lastName: string;
    status: string;
    licenceExpiresOn: string;
  }> = {},
): Promise<DriverAccount> {
  const driver = await createDriver(companyId, {
    ...(overrides.lastName ? { lastName: overrides.lastName } : {}),
    ...(overrides.status ? { status: overrides.status } : {}),
    ...(overrides.licenceExpiresOn ? { licenceExpiresOn: overrides.licenceExpiresOn } : {}),
  });

  const user = await User.create({
    email: overrides.email ?? `driver-${unique()}@test.local`,
    passwordHash: await hashPassword(randomUUID() + randomUUID()),
    pinHash: await hashPin(overrides.pin ?? TEST_PIN),
    firstName: driver.firstName,
    lastName: driver.lastName,
    isActive: true,
  });

  await createMembership(companyId, user.id, 'driver');
  await driver.update({ userId: user.id });

  return { driver, user };
}
