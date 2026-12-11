import { Op } from 'sequelize';

import { AppError } from '../lib/errors.js';
import { licenceStatus, type LicenceStatus } from '../lib/licence.js';
import { Driver } from '../models/driver.js';
import { Location } from '../models/location.js';
import {
  TERMINAL_TRANSPORT_STATUSES,
  Transport,
  type TransportStatus,
} from '../models/transport.js';
import {
  TransportStop,
  type StopStatus,
  type StopType,
} from '../models/transportStop.js';
import { Vehicle } from '../models/vehicle.js';
import { setStopStatus } from './stopService.js';
import {
  type ConditionAction,
  setTransportCondition,
  setTransportStatus,
} from './transportService.js';
import { allowedStopTransitions, allowedTransitions } from './transportLifecycle.js';

export const DRIVER_SETTABLE_STATUSES = [
  'in_transit',
  'arrived',
  'loading',
  'unloading',
  'completed',
] as const;
export type DriverSettableStatus = (typeof DRIVER_SETTABLE_STATUSES)[number];

export const DRIVER_STOP_STATUSES = ['arrived', 'completed'] as const;
export type DriverStopStatus = (typeof DRIVER_STOP_STATUSES)[number];

export const DRIVER_CONDITIONS = ['report_delay', 'report_exception'] as const;
export type DriverCondition = (typeof DRIVER_CONDITIONS)[number];

export type DriverProfileView = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  licenceNumber: string;
  licenceCategory: string;
  licenceExpiresOn: string;
  licenceStatus: LicenceStatus;
};

export type DriverStopView = {
  id: string;
  sequence: number;
  stopType: StopType;
  status: StopStatus;
  plannedArrivalAt: string | null;
  location: {
    name: string;
    city: string;
    addressLine: string | null;
    contactName: string | null;
    contactPhone: string | null;
  };
  allowedStatuses: DriverStopStatus[];
};

export type DriverTransportView = {
  id: string;
  reference: string;
  status: TransportStatus;
  isDelayed: boolean;
  delayReason: string | null;
  hasException: boolean;
  exceptionReason: string | null;
  plannedDepartureAt: string | null;
  plannedArrivalAt: string | null;
  actualDepartureAt: string | null;
  cargoDescription: string | null;
  cargoWeightKg: string | null;
  cargoQuantity: string | null;
  cargoUnit: string | null;
  cargoHandling: string | null;
  vehicle: { id: string; plate: string; brand: string | null; model: string | null } | null;
  stops: DriverStopView[];
  allowedStatuses: DriverSettableStatus[];
  nextStopId: string | null;
};

export type DriverWorkView = {
  driver: DriverProfileView;
  transports: DriverTransportView[];
};

const iso = (value: Date | null | undefined): string | null => value?.toISOString() ?? null;

export async function myDriverRecord(companyId: string, userId: string): Promise<Driver> {
  const driver = await Driver.findOne({ where: { companyId, userId } });

  if (!driver) {
    throw new AppError(404, 'This account is not linked to a driver record');
  }

  return driver;
}

function profileOf(driver: Driver): DriverProfileView {
  return {
    id: driver.id,
    firstName: driver.firstName,
    lastName: driver.lastName,
    phone: driver.phone,
    licenceNumber: driver.licenceNumber,
    licenceCategory: driver.licenceCategory,
    licenceExpiresOn: driver.licenceExpiresOn,
    licenceStatus: licenceStatus(driver.licenceExpiresOn),
  };
}

function stopViewOf(stop: TransportStop, actionable: boolean): DriverStopView {
  const location = stop.location;

  return {
    id: stop.id,
    sequence: stop.sequence,
    stopType: stop.stopType,
    status: stop.status,
    plannedArrivalAt: iso(stop.plannedArrivalAt),
    location: {
      name: location?.name ?? 'Unknown location',
      city: location?.city ?? '',
      addressLine: location?.addressLine ?? null,
      contactName: location?.contactName ?? null,
      contactPhone: location?.contactPhone ?? null,
    },
    allowedStatuses: actionable
      ? allowedStopTransitions(stop.status).filter((next): next is DriverStopStatus =>
          (DRIVER_STOP_STATUSES as readonly string[]).includes(next),
        )
      : [],
  };
}

function transportViewOf(transport: Transport): DriverTransportView {
  const stops = [...(transport.stops ?? [])].sort((a, b) => a.sequence - b.sequence);
  const nextStop = stops.find((stop) => stop.status !== 'completed') ?? null;

  const departed = Boolean(transport.actualDepartureAt);

  return {
    id: transport.id,
    reference: transport.reference,
    status: transport.status,
    isDelayed: transport.isDelayed,
    delayReason: transport.delayReason ?? null,
    hasException: transport.hasException,
    exceptionReason: transport.exceptionReason ?? null,
    plannedDepartureAt: iso(transport.plannedDepartureAt),
    plannedArrivalAt: iso(transport.plannedArrivalAt),
    actualDepartureAt: iso(transport.actualDepartureAt),
    cargoDescription: transport.cargoDescription ?? null,
    cargoWeightKg: transport.cargoWeightKg ?? null,
    cargoQuantity: transport.cargoQuantity ?? null,
    cargoUnit: transport.cargoUnit ?? null,
    cargoHandling: transport.cargoHandling ?? null,
    vehicle: transport.vehicle
      ? {
          id: transport.vehicle.id,
          plate: transport.vehicle.plate,
          brand: transport.vehicle.brand ?? null,
          model: transport.vehicle.model ?? null,
        }
      : null,
    stops: stops.map((stop) => stopViewOf(stop, departed && stop.id === nextStop?.id)),
    allowedStatuses: allowedTransitions(transport.status).filter(
      (next): next is DriverSettableStatus =>
        (DRIVER_SETTABLE_STATUSES as readonly string[]).includes(next),
    ),
    nextStopId: nextStop?.id ?? null,
  };
}

export async function getMyWork(companyId: string, userId: string): Promise<DriverWorkView> {
  const driver = await myDriverRecord(companyId, userId);

  const transports = await Transport.findAll({
    where: {
      companyId,
      driverId: driver.id,
      status: { [Op.notIn]: [...TERMINAL_TRANSPORT_STATUSES] },
    },
    include: [
      { model: Vehicle, as: 'vehicle' },
      {
        model: TransportStop,
        as: 'stops',
        include: [{ model: Location, as: 'location' }],
      },
    ],
    order: [
      ['plannedDepartureAt', 'ASC'],
      ['reference', 'ASC'],
    ],
  });

  return {
    driver: profileOf(driver),
    transports: transports.map(transportViewOf),
  };
}

async function assertMine(companyId: string, driverId: string, transportId: string): Promise<void> {
  const mine = await Transport.findOne({
    where: { id: transportId, companyId, driverId },
    attributes: ['id'],
  });

  if (!mine) throw new AppError(404, 'Transport not found');
}

export async function setMyTransportStatus(
  companyId: string,
  userId: string,
  transportId: string,
  next: DriverSettableStatus,
): Promise<DriverWorkView> {
  const driver = await myDriverRecord(companyId, userId);
  await assertMine(companyId, driver.id, transportId);

  await setTransportStatus(companyId, userId, transportId, next);

  return getMyWork(companyId, userId);
}

export async function setMyStopStatus(
  companyId: string,
  userId: string,
  transportId: string,
  stopId: string,
  next: DriverStopStatus,
): Promise<DriverWorkView> {
  const driver = await myDriverRecord(companyId, userId);
  await assertMine(companyId, driver.id, transportId);

  await setStopStatus(companyId, userId, transportId, stopId, next);

  return getMyWork(companyId, userId);
}

export async function reportMyCondition(
  companyId: string,
  userId: string,
  transportId: string,
  action: DriverCondition,
  reason: string,
): Promise<DriverWorkView> {
  const driver = await myDriverRecord(companyId, userId);
  await assertMine(companyId, driver.id, transportId);

  await setTransportCondition(companyId, userId, transportId, action as ConditionAction, reason);

  return getMyWork(companyId, userId);
}
