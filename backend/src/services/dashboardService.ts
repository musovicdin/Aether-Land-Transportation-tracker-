import { Op, col, fn, type Model, type ModelStatic } from 'sequelize';

import { dayRangeIn } from '../lib/zonedTime.js';
import { AppError } from '../lib/errors.js';
import { Company } from '../models/company.js';
import { Driver, DRIVER_STATUSES, type DriverStatus } from '../models/driver.js';
import { Transport, TRANSPORT_STATUSES, type TransportStatus } from '../models/transport.js';
import { TransportEvent, type TransportEventType } from '../models/transportEvent.js';
import { User } from '../models/user.js';
import { Vehicle, VEHICLE_STATUSES, type VehicleStatus } from '../models/vehicle.js';
import { ACTIVE_STATUSES } from './transportLifecycle.js';
import { listTransports, type TransportView } from './transportService.js';

const UPCOMING_STATUSES: readonly TransportStatus[] = ['planned', 'ready_for_dispatch'];

const TABLE_LIMIT = 8;
const ACTIVITY_LIMIT = 12;

export type StatusCount<T extends string> = { status: T; count: number };

export type ActivityView = {
  id: string;
  eventType: TransportEventType;
  occurredAt: string;
  transport: { id: string; reference: string };
  actor: { id: string; firstName: string; lastName: string } | null;
  metadata: Record<string, unknown>;
};

export type DashboardView = {
  metrics: {
    active: number;
    upcoming: number;
    completedToday: number;
    delayed: number;
    availableVehicles: number;
    availableDrivers: number;
  };
  statusDistribution: StatusCount<TransportStatus>[];
  fleet: {
    vehicles: StatusCount<VehicleStatus>[];
    drivers: StatusCount<DriverStatus>[];
  };
  activeTransports: TransportView[];
  upcomingDepartures: TransportView[];
  delayedTransports: TransportView[];
  recentActivity: ActivityView[];
  timeZone: string;
};

async function countByStatus<T extends string>(
  model: ModelStatic<Model>,
  companyId: string,
  all: readonly T[],
): Promise<StatusCount<T>[]> {
  const rows = (await model.findAll({
    where: { companyId },
    attributes: ['status', [fn('COUNT', col('id')), 'count']],
    group: ['status'],
    raw: true,
  })) as unknown as { status: T; count: string }[];

  const found = new Map(rows.map((row) => [row.status, Number(row.count)]));

  return all.map((status) => ({ status, count: found.get(status) ?? 0 }));
}

async function recentActivity(companyId: string): Promise<ActivityView[]> {
  const events = await TransportEvent.findAll({
    where: {
      companyId,
      eventType: { [Op.ne]: 'position_reported' },
    },
    include: [
      {
        model: Transport,
        as: 'transport',
        attributes: ['id', 'reference'],
        where: { companyId },
        required: true,
      },
      { model: User, as: 'user', attributes: ['id', 'firstName', 'lastName'] },
    ],
    order: [
      ['occurredAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: ACTIVITY_LIMIT,
  });

  return events.map((event) => ({
    id: event.id,
    eventType: event.eventType,
    occurredAt: event.occurredAt.toISOString(),
    transport: {
      id: event.transport?.id ?? event.transportId,
      reference: event.transport?.reference ?? '',
    },
    actor: event.user
      ? { id: event.user.id, firstName: event.user.firstName, lastName: event.user.lastName }
      : null,
    metadata: event.metadata ?? {},
  }));
}

export async function getDashboard(companyId: string): Promise<DashboardView> {
  const company = await Company.findOne({
    where: { id: companyId },
    attributes: ['id', 'timezone'],
  });

  if (!company) throw new AppError(404, 'Company not found');

  const timeZone = company.timezone;
  const { start, end } = dayRangeIn(timeZone);

  const page = { page: 1, pageSize: TABLE_LIMIT, search: '' } as const;

  const [
    active,
    upcoming,
    completedToday,
    delayed,
    statusDistribution,
    vehicles,
    drivers,
    activeTransports,
    upcomingDepartures,
    delayedTransports,
    activity,
  ] = await Promise.all([
    Transport.count({ where: { companyId, status: { [Op.in]: ACTIVE_STATUSES } } }),
    Transport.count({ where: { companyId, status: { [Op.in]: UPCOMING_STATUSES } } }),
    Transport.count({
      where: { companyId, status: 'completed', actualArrivalAt: { [Op.gte]: start, [Op.lt]: end } },
    }),
    Transport.count({
      where: {
        companyId,
        isDelayed: true,
        status: { [Op.notIn]: ['completed', 'cancelled'] as TransportStatus[] },
      },
    }),
    countByStatus(Transport, companyId, TRANSPORT_STATUSES),
    countByStatus(Vehicle, companyId, VEHICLE_STATUSES),
    countByStatus(Driver, companyId, DRIVER_STATUSES),
    listTransports(companyId, {
      ...page,
      status: [...ACTIVE_STATUSES],
      sort: 'plannedDepartureAt',
      direction: 'asc',
    }),
    listTransports(companyId, {
      ...page,
      status: [...UPCOMING_STATUSES],
      sort: 'plannedDepartureAt',
      direction: 'asc',
    }),
    listTransports(companyId, {
      ...page,
      delayed: true,
      sort: 'plannedArrivalAt',
      direction: 'asc',
    }),
    recentActivity(companyId),
  ]);

  const availableOf = <T extends string>(counts: StatusCount<T>[]): number =>
    counts.find((entry) => entry.status === 'available')?.count ?? 0;

  return {
    metrics: {
      active,
      upcoming,
      completedToday,
      delayed,
      availableVehicles: availableOf(vehicles),
      availableDrivers: availableOf(drivers),
    },
    statusDistribution,
    fleet: { vehicles, drivers },
    activeTransports: activeTransports.data,
    upcomingDepartures: upcomingDepartures.data,
    delayedTransports: delayedTransports.data.filter(
      (transport) => transport.status !== 'completed' && transport.status !== 'cancelled',
    ),
    recentActivity: activity,
    timeZone,
  };
}
