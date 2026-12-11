import { Op, type Includeable, type WhereOptions } from 'sequelize';

import { Driver } from '../models/driver.js';
import { LoadingRecord } from '../models/loadingRecord.js';
import { Transport, TRANSPORT_STATUSES, type TransportStatus } from '../models/transport.js';
import { TransportEvent } from '../models/transportEvent.js';
import { TransportStop } from '../models/transportStop.js';
import { UnloadingRecord } from '../models/unloadingRecord.js';
import { Vehicle } from '../models/vehicle.js';
import type { ReportKey, ReportQuery } from '../schemas/report.js';
import { routeSummariesFor } from './stopService.js';
import { stopAtEdgeSubquery } from './transportService.js';

const ROW_LIMIT = 500;

export type ReportSummaryStat = { label: string; value: string };

export type ReportView = {
  report: ReportKey;
  title: string;
  description: string;
  dateField: string;
  columns: { key: string; label: string }[];
  rows: Record<string, unknown>[];
  summary: ReportSummaryStat[];
  rowCount: number;
  truncated: boolean;
  generatedAt: string;
};

function transportWhere(companyId: string, query: ReportQuery): WhereOptions {
  const where: WhereOptions = { companyId };

  if (query.status) Object.assign(where, { status: query.status });
  if (query.vehicleId) Object.assign(where, { vehicleId: query.vehicleId });
  if (query.driverId) Object.assign(where, { driverId: query.driverId });

  if (query.originLocationId) {
    Object.assign(where, {
      id: { [Op.in]: stopAtEdgeSubquery(companyId, query.originLocationId, 'MIN') },
    });
  }

  if (query.destinationLocationId) {
    const destination = {
      id: { [Op.in]: stopAtEdgeSubquery(companyId, query.destinationLocationId, 'MAX') },
    };
    Object.assign(where, query.originLocationId ? { [Op.and]: [destination] } : destination);
  }

  return where;
}

function rangeOps(query: ReportQuery): Record<symbol, Date> {
  const bounds: Record<symbol, Date> = {};
  if (query.from) bounds[Op.gte] = query.from;
  if (query.to) bounds[Op.lte] = query.to;

  return bounds;
}

function range(query: ReportQuery, column: string): WhereOptions {
  if (!query.from && !query.to) return {};

  return { [column]: rangeOps(query) };
}

function filteredTransport(companyId: string, query: ReportQuery): Includeable {
  return {
    model: Transport,
    as: 'transport',
    required: true,
    where: transportWhere(companyId, query),
    attributes: ['id', 'reference', 'status'],
  };
}

const VEHICLE_INCLUDE: Includeable = {
  model: Vehicle,
  as: 'vehicle',
  attributes: ['id', 'plate'],
  required: false,
};

const DRIVER_INCLUDE: Includeable = {
  model: Driver,
  as: 'driver',
  attributes: ['id', 'firstName', 'lastName'],
  required: false,
};

const STOP_INCLUDE: Includeable = {
  model: TransportStop,
  as: 'stop',
  attributes: ['id', 'sequence', 'stopType', 'plannedArrivalAt', 'actualArrivalAt'],
  required: true,
  include: [{ association: 'location', attributes: ['id', 'name', 'city'], required: false }],
};

const iso = (value: Date | null | undefined) => (value ? value.toISOString() : null);

const minutesBetween = (from: Date, to: Date) =>
  Math.max(0, Math.round((to.getTime() - from.getTime()) / 60_000));

function duration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

const average = (values: number[]) =>
  values.length === 0 ? null : Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);

const count = (value: number) => String(value);

function capped<T>(rows: T[]): { rows: T[]; truncated: boolean } {
  return rows.length > ROW_LIMIT
    ? { rows: rows.slice(0, ROW_LIMIT), truncated: true }
    : { rows, truncated: false };
}

const vehicleLabel = (transport: Transport) => transport.vehicle?.plate ?? null;

const driverLabel = (transport: Transport) =>
  transport.driver ? `${transport.driver.firstName} ${transport.driver.lastName}` : null;

async function transportHistory(companyId: string, query: ReportQuery): Promise<Partial<ReportView>> {
  const transports = await Transport.findAll({
    where: { ...transportWhere(companyId, query), ...range(query, 'plannedDepartureAt') },
    include: [VEHICLE_INCLUDE, DRIVER_INCLUDE],
    order: [
      ['plannedDepartureAt', 'DESC'],
      ['id', 'ASC'],
    ],
    limit: ROW_LIMIT + 1,
  });

  const { rows: page, truncated } = capped(transports);
  const routes = await routeSummariesFor(
    companyId,
    page.map((transport) => transport.id),
  );

  const rows = page.map((transport) => {
    const route = routes.get(transport.id);

    return {
      id: transport.id,
      reference: transport.reference,
      status: transport.status,
      priority: transport.priority,
      origin: route?.origin?.name ?? null,
      destination: route?.destination?.name ?? null,
      vehicle: vehicleLabel(transport),
      driver: driverLabel(transport),
      plannedDepartureAt: iso(transport.plannedDepartureAt),
      actualDepartureAt: iso(transport.actualDepartureAt),
      plannedArrivalAt: iso(transport.plannedArrivalAt),
      actualArrivalAt: iso(transport.actualArrivalAt),
      isDelayed: transport.isDelayed,
      hasException: transport.hasException,
    };
  });

  const byStatus = (status: TransportStatus) => page.filter((t) => t.status === status).length;

  return {
    dateField: 'Planned departure',
    columns: [
      { key: 'reference', label: 'Transport' },
      { key: 'status', label: 'Status' },
      { key: 'origin', label: 'Origin' },
      { key: 'destination', label: 'Destination' },
      { key: 'vehicle', label: 'Vehicle' },
      { key: 'driver', label: 'Driver' },
      { key: 'plannedDepartureAt', label: 'Planned departure' },
      { key: 'actualArrivalAt', label: 'Actual arrival' },
    ],
    rows,
    truncated,
    summary: [
      { label: 'Transports', value: count(page.length) },
      { label: 'Completed', value: count(byStatus('completed')) },
      { label: 'Cancelled', value: count(byStatus('cancelled')) },
      { label: 'Delayed', value: count(page.filter((t) => t.isDelayed).length) },
      { label: 'With exception', value: count(page.filter((t) => t.hasException).length) },
    ],
  };
}

async function deliveryReport(companyId: string, query: ReportQuery): Promise<Partial<ReportView>> {
  const records = await UnloadingRecord.findAll({
    where: {
      companyId,
      completedAt: { [Op.ne]: null, ...rangeOps(query) },
    },
    include: [filteredTransport(companyId, query), STOP_INCLUDE],
    order: [
      ['completedAt', 'DESC'],
      ['id', 'ASC'],
    ],
    limit: ROW_LIMIT + 1,
  });

  const { rows: page, truncated } = capped(records);

  let onTime = 0;
  let late = 0;
  let unknown = 0;

  const rows = page.map((record) => {
    const planned = record.stop?.plannedArrivalAt ?? null;
    const delivered = record.completedAt as Date;
    const punctual = planned === null ? null : delivered.getTime() <= planned.getTime();

    if (punctual === null) unknown += 1;
    else if (punctual) onTime += 1;
    else late += 1;

    return {
      id: record.id,
      transportId: record.transportId,
      reference: record.transport?.reference ?? null,
      location: record.stop?.location?.name ?? null,
      sequence: record.stop?.sequence ?? null,
      plannedArrivalAt: iso(planned),
      actualArrivalAt: iso(record.stop?.actualArrivalAt ?? null),
      deliveredAt: iso(delivered),
      onTime: punctual,
      confirmed: record.confirmed,
      discrepancyType: record.discrepancyType,
    };
  });

  return {
    dateField: 'Delivery completed',
    columns: [
      { key: 'reference', label: 'Transport' },
      { key: 'location', label: 'Delivered to' },
      { key: 'plannedArrivalAt', label: 'Planned arrival' },
      { key: 'deliveredAt', label: 'Delivered at' },
      { key: 'onTime', label: 'On time' },
      { key: 'confirmed', label: 'Confirmed' },
      { key: 'discrepancyType', label: 'Discrepancy' },
    ],
    rows,
    truncated,
    summary: [
      { label: 'Deliveries', value: count(page.length) },
      { label: 'On time', value: count(onTime) },
      { label: 'Late', value: count(late) },
      { label: 'No planned time', value: count(unknown) },
      {
        label: 'With discrepancy',
        value: count(page.filter((r) => r.discrepancyType !== null).length),
      },
    ],
  };
}

async function delayReport(companyId: string, query: ReportQuery): Promise<Partial<ReportView>> {
  const events = await TransportEvent.findAll({
    where: {
      companyId,
      eventType: { [Op.in]: ['delay_reported', 'delay_cleared'] },
      ...range(query, 'occurredAt'),
    },
    include: [filteredTransport(companyId, query)],
    order: [
      ['transportId', 'ASC'],
      ['occurredAt', 'ASC'],
      ['createdAt', 'ASC'],
    ],
  });

  const now = new Date();
  const periods: Record<string, unknown>[] = [];
  const open = new Map<string, TransportEvent>();

  for (const event of events) {
    if (event.eventType === 'delay_reported') {
      open.set(event.transportId, event);
      continue;
    }

    const reported = open.get(event.transportId);
    if (!reported) continue;
    open.delete(event.transportId);

    periods.push({
      id: reported.id,
      transportId: reported.transportId,
      reference: reported.transport?.reference ?? null,
      status: reported.transport?.status ?? null,
      reason: typeof reported.metadata.reason === 'string' ? reported.metadata.reason : null,
      reportedAt: iso(reported.occurredAt),
      clearedAt: iso(event.occurredAt),
      minutes: minutesBetween(reported.occurredAt, event.occurredAt),
      ongoing: false,
    });
  }

  for (const reported of open.values()) {
    periods.push({
      id: reported.id,
      transportId: reported.transportId,
      reference: reported.transport?.reference ?? null,
      status: reported.transport?.status ?? null,
      reason: typeof reported.metadata.reason === 'string' ? reported.metadata.reason : null,
      reportedAt: iso(reported.occurredAt),
      clearedAt: null,
      minutes: minutesBetween(reported.occurredAt, now),
      ongoing: true,
    });
  }

  periods.sort((a, b) => String(b['reportedAt']).localeCompare(String(a['reportedAt'])));

  const { rows, truncated } = capped(periods);
  const minutes = rows.map((row) => row['minutes'] as number);
  const longest = minutes.length === 0 ? null : Math.max(...minutes);
  const mean = average(minutes);

  return {
    dateField: 'Delay reported',
    columns: [
      { key: 'reference', label: 'Transport' },
      { key: 'status', label: 'Status' },
      { key: 'reason', label: 'Reason' },
      { key: 'reportedAt', label: 'Reported' },
      { key: 'clearedAt', label: 'Cleared' },
      { key: 'minutes', label: 'Duration' },
    ],
    rows,
    truncated,
    summary: [
      { label: 'Delay periods', value: count(rows.length) },
      {
        label: 'Transports affected',
        value: count(new Set(rows.map((row) => row['transportId'])).size),
      },
      { label: 'Still delayed', value: count(rows.filter((row) => row['ongoing']).length) },
      { label: 'Average delay', value: mean === null ? '—' : duration(mean) },
      { label: 'Longest delay', value: longest === null ? '—' : duration(longest) },
    ],
  };
}

type ResourceTally = {
  transports: number;
  completed: number;
  cancelled: number;
  active: number;
  lastUsedAt: Date | null;
};

const emptyTally = (): ResourceTally => ({
  transports: 0,
  completed: 0,
  cancelled: 0,
  active: 0,
  lastUsedAt: null,
});

const TERMINAL: readonly TransportStatus[] = ['completed', 'cancelled'];

async function tallyBy(
  companyId: string,
  query: ReportQuery,
  key: 'vehicleId' | 'driverId',
): Promise<Map<string, ResourceTally>> {
  const transports = await Transport.findAll({
    where: {
      ...transportWhere(companyId, query),
      [key]: { [Op.ne]: null },
      ...range(query, 'plannedDepartureAt'),
    },
    attributes: ['id', key, 'status', 'plannedDepartureAt', 'actualDepartureAt'],
  });

  const tallies = new Map<string, ResourceTally>();

  for (const transport of transports) {
    const id = transport[key];
    if (!id) continue;

    const tally = tallies.get(id) ?? emptyTally();
    tally.transports += 1;
    if (transport.status === 'completed') tally.completed += 1;
    if (transport.status === 'cancelled') tally.cancelled += 1;
    if (!TERMINAL.includes(transport.status)) tally.active += 1;

    const used = transport.actualDepartureAt ?? transport.plannedDepartureAt;
    if (used && (!tally.lastUsedAt || used > tally.lastUsedAt)) tally.lastUsedAt = used;

    tallies.set(id, tally);
  }

  return tallies;
}

async function vehicleUtilization(
  companyId: string,
  query: ReportQuery,
): Promise<Partial<ReportView>> {
  const [vehicles, tallies] = await Promise.all([
    Vehicle.findAll({
      where: query.vehicleId ? { companyId, id: query.vehicleId } : { companyId },
      order: [['plate', 'ASC']],
      limit: ROW_LIMIT + 1,
    }),
    tallyBy(companyId, query, 'vehicleId'),
  ]);

  const { rows: page, truncated } = capped(vehicles);

  const rows = page.map((vehicle) => {
    const tally = tallies.get(vehicle.id) ?? emptyTally();

    return {
      id: vehicle.id,
      plate: vehicle.plate,
      vehicleType: vehicle.vehicleType,
      status: vehicle.status,
      transports: tally.transports,
      completed: tally.completed,
      cancelled: tally.cancelled,
      active: tally.active,
      lastUsedAt: iso(tally.lastUsedAt),
    };
  });

  const assignments = rows.reduce((sum, row) => sum + (row.transports as number), 0);
  const used = rows.filter((row) => (row.transports as number) > 0).length;

  return {
    dateField: 'Planned departure',
    columns: [
      { key: 'plate', label: 'Vehicle' },
      { key: 'vehicleType', label: 'Type' },
      { key: 'status', label: 'Status' },
      { key: 'transports', label: 'Transports' },
      { key: 'completed', label: 'Completed' },
      { key: 'active', label: 'In progress' },
      { key: 'lastUsedAt', label: 'Last used' },
    ],
    rows,
    truncated,
    summary: [
      { label: 'Vehicles', value: count(rows.length) },
      { label: 'Used', value: count(used) },
      { label: 'Unused', value: count(rows.length - used) },
      { label: 'Assignments', value: count(assignments) },
      {
        label: 'Average per vehicle',
        value: rows.length === 0 ? '—' : (assignments / rows.length).toFixed(1),
      },
    ],
  };
}

async function driverActivity(companyId: string, query: ReportQuery): Promise<Partial<ReportView>> {
  const [drivers, tallies] = await Promise.all([
    Driver.findAll({
      where: query.driverId ? { companyId, id: query.driverId } : { companyId },
      order: [
        ['lastName', 'ASC'],
        ['firstName', 'ASC'],
      ],
      limit: ROW_LIMIT + 1,
    }),
    tallyBy(companyId, query, 'driverId'),
  ]);

  const { rows: page, truncated } = capped(drivers);

  const rows = page.map((driver) => {
    const tally = tallies.get(driver.id) ?? emptyTally();

    return {
      id: driver.id,
      driver: `${driver.firstName} ${driver.lastName}`,
      status: driver.status,
      licenceCategory: driver.licenceCategory,
      transports: tally.transports,
      completed: tally.completed,
      active: tally.active,
      lastAssignedAt: iso(tally.lastUsedAt),
    };
  });

  const assignments = rows.reduce((sum, row) => sum + (row.transports as number), 0);
  const active = rows.filter((row) => (row.transports as number) > 0).length;

  return {
    dateField: 'Planned departure',
    columns: [
      { key: 'driver', label: 'Driver' },
      { key: 'status', label: 'Status' },
      { key: 'licenceCategory', label: 'Licence' },
      { key: 'transports', label: 'Assigned' },
      { key: 'completed', label: 'Completed' },
      { key: 'active', label: 'In progress' },
      { key: 'lastAssignedAt', label: 'Last assigned' },
    ],
    rows,
    truncated,
    summary: [
      { label: 'Drivers', value: count(rows.length) },
      { label: 'With transports', value: count(active) },
      { label: 'Idle', value: count(rows.length - active) },
      { label: 'Assignments', value: count(assignments) },
      {
        label: 'Average per driver',
        value: rows.length === 0 ? '—' : (assignments / rows.length).toFixed(1),
      },
    ],
  };
}

async function statusDistribution(
  companyId: string,
  query: ReportQuery,
): Promise<Partial<ReportView>> {
  const transports = await Transport.findAll({
    where: { ...transportWhere(companyId, query), ...range(query, 'plannedDepartureAt') },
    attributes: ['id', 'status'],
  });

  const total = transports.length;

  const rows = TRANSPORT_STATUSES.map((status) => {
    const matching = transports.filter((transport) => transport.status === status).length;

    return {
      id: status,
      status,
      count: matching,
      percentage: total === 0 ? '0.0' : ((matching / total) * 100).toFixed(1),
    };
  });

  const inStatuses = (statuses: readonly TransportStatus[]) =>
    transports.filter((transport) => statuses.includes(transport.status)).length;

  return {
    dateField: 'Planned departure',
    columns: [
      { key: 'status', label: 'Status' },
      { key: 'count', label: 'Transports' },
      { key: 'percentage', label: 'Share' },
    ],
    rows,
    truncated: false,
    summary: [
      { label: 'Transports', value: count(total) },
      { label: 'Completed', value: count(inStatuses(['completed'])) },
      { label: 'Cancelled', value: count(inStatuses(['cancelled'])) },
      {
        label: 'In progress',
        value: count(total - inStatuses(TERMINAL)),
      },
    ],
  };
}

async function loadingUnloading(
  companyId: string,
  query: ReportQuery,
): Promise<Partial<ReportView>> {
  const where = { companyId, ...range(query, 'startedAt') };
  const include = [filteredTransport(companyId, query), STOP_INCLUDE, RESPONSIBLE_INCLUDE];

  const [loadings, unloadings] = await Promise.all([
    LoadingRecord.findAll({ where, include, limit: ROW_LIMIT + 1 }),
    UnloadingRecord.findAll({ where, include, limit: ROW_LIMIT + 1 }),
  ]);

  const shape = (record: LoadingRecord | UnloadingRecord, kind: 'loading' | 'unloading') => ({
    id: record.id,
    kind,
    transportId: record.transportId,
    reference: record.transport?.reference ?? null,
    location: record.stop?.location?.name ?? null,
    responsible: record.responsible
      ? `${record.responsible.firstName} ${record.responsible.lastName}`
      : null,
    startedAt: iso(record.startedAt),
    completedAt: iso(record.completedAt),
    minutes: record.completedAt ? minutesBetween(record.startedAt, record.completedAt) : null,
    confirmed: record.confirmed,
  });

  const merged = [
    ...loadings.map((record) => shape(record, 'loading')),
    ...unloadings.map((record) => shape(record, 'unloading')),
  ].sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));

  const { rows, truncated } = capped(merged);

  const minutesOf = (kind: 'loading' | 'unloading') =>
    rows
      .filter((row) => row.kind === kind && row.minutes !== null)
      .map((row) => row.minutes as number);

  const loadingMean = average(minutesOf('loading'));
  const unloadingMean = average(minutesOf('unloading'));

  return {
    dateField: 'Operation started',
    columns: [
      { key: 'reference', label: 'Transport' },
      { key: 'kind', label: 'Operation' },
      { key: 'location', label: 'Location' },
      { key: 'responsible', label: 'Responsible' },
      { key: 'startedAt', label: 'Started' },
      { key: 'completedAt', label: 'Completed' },
      { key: 'minutes', label: 'Duration' },
    ],
    rows,
    truncated,
    summary: [
      { label: 'Operations', value: count(rows.length) },
      { label: 'Loadings', value: count(rows.filter((row) => row.kind === 'loading').length) },
      { label: 'Unloadings', value: count(rows.filter((row) => row.kind === 'unloading').length) },
      { label: 'Average loading', value: loadingMean === null ? '—' : duration(loadingMean) },
      { label: 'Average unloading', value: unloadingMean === null ? '—' : duration(unloadingMean) },
      { label: 'Still open', value: count(rows.filter((row) => row.completedAt === null).length) },
    ],
  };
}

const RESPONSIBLE_INCLUDE: Includeable = {
  association: 'responsible',
  attributes: ['id', 'firstName', 'lastName'],
  required: false,
};

const REPORTS: Record<
  ReportKey,
  {
    title: string;
    description: string;
    run: (companyId: string, query: ReportQuery) => Promise<Partial<ReportView>>;
  }
> = {
  'transport-history': {
    title: 'Transport history',
    description: 'Every transport in the range, with planned and actual times side by side.',
    run: transportHistory,
  },
  delivery: {
    title: 'Delivery report',
    description: 'Completed deliveries and the time each one was finished.',
    run: deliveryReport,
  },
  delay: {
    title: 'Delay report',
    description: 'Reported delays and how long each one lasted.',
    run: delayReport,
  },
  'vehicle-utilization': {
    title: 'Vehicle utilization',
    description: 'How often each vehicle was assigned, including the ones that were not.',
    run: vehicleUtilization,
  },
  'driver-activity': {
    title: 'Driver activity',
    description: 'Transports assigned to and completed by each driver.',
    run: driverActivity,
  },
  'status-distribution': {
    title: 'Transport status report',
    description: 'How the transports in the range are distributed across the lifecycle.',
    run: statusDistribution,
  },
  'loading-unloading': {
    title: 'Loading / unloading report',
    description: 'Time spent on each loading and unloading operation.',
    run: loadingUnloading,
  },
};

export async function runReport(
  companyId: string,
  report: ReportKey,
  query: ReportQuery,
): Promise<ReportView> {
  const definition = REPORTS[report];
  const result = await definition.run(companyId, query);
  const rows = result.rows ?? [];

  return {
    report,
    title: definition.title,
    description: definition.description,
    dateField: result.dateField ?? '',
    columns: result.columns ?? [],
    rows,
    summary: result.summary ?? [],
    rowCount: rows.length,
    truncated: result.truncated ?? false,
    generatedAt: new Date().toISOString(),
  };
}
