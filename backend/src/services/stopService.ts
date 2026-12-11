import { Op, type Transaction } from 'sequelize';

import { sequelize } from '../db/index.js';
import { AppError } from '../lib/errors.js';
import { Location } from '../models/location.js';
import { Transport, isTerminalStatus } from '../models/transport.js';
import {
  TransportStop,
  type StopStatus,
  type StopType,
} from '../models/transportStop.js';
import {
  STOP_STATUS_EVENTS,
  allowedOperationsFor,
  allowedStopTransitions,
  assertStopTransition,
  type AdvanceableStopStatus,
  type OperationKind,
} from './transportLifecycle.js';
import {
  NO_OPERATIONS,
  closeOperation,
  openOperation,
  openOperationsAt,
  operationsForStops,
  type CompleteOperationInput,
  type OperationView,
  type StartOperationInput,
  type StopOperations,
} from './cargoOperationService.js';
import { recordTransportEvent } from './transportEventService.js';

export type StopView = {
  id: string;
  sequence: number;
  stopType: StopType;
  status: StopStatus;
  location: {
    id: string;
    name: string;
    locationType: string;
    city: string;
    addressLine: string;
    isActive: boolean;
  } | null;
  plannedArrivalAt: string | null;
  plannedDepartureAt: string | null;
  actualArrivalAt: string | null;
  actualDepartureAt: string | null;
  notes: string | null;
  allowedTransitions: StopStatus[];
  loading: OperationView | null;
  unloading: OperationView | null;
  allowedOperations: OperationKind[];
};

const iso = (value: Date | null | undefined): string | null => value?.toISOString() ?? null;

export function toStopView(stop: TransportStop, operations: StopOperations): StopView {
  const { location } = stop;

  return {
    id: stop.id,
    sequence: stop.sequence,
    stopType: stop.stopType,
    status: stop.status,
    location: location
      ? {
          id: location.id,
          name: location.name,
          locationType: location.locationType,
          city: location.city,
          addressLine: location.addressLine,
          isActive: location.isActive,
        }
      : null,
    plannedArrivalAt: iso(stop.plannedArrivalAt),
    plannedDepartureAt: iso(stop.plannedDepartureAt),
    actualArrivalAt: iso(stop.actualArrivalAt),
    actualDepartureAt: iso(stop.actualDepartureAt),
    notes: stop.notes ?? null,
    allowedTransitions: [...allowedStopTransitions(stop.status)],
    loading: operations.loading,
    unloading: operations.unloading,
    allowedOperations: [...allowedOperationsFor(stop.stopType)],
  };
}

const LOCATION_INCLUDE = [
  {
    model: Location,
    as: 'location',
    attributes: ['id', 'name', 'locationType', 'city', 'addressLine', 'isActive'],
  },
];

async function findTransport(
  companyId: string,
  transportId: string,
  transaction?: Transaction,
  lock = false,
): Promise<Transport> {
  const transport = await Transport.findOne({
    where: { id: transportId, companyId },
    transaction,
    ...(lock && transaction ? { lock: transaction.LOCK.UPDATE } : {}),
  });

  if (!transport) throw new AppError(404, 'Transport not found');
  return transport;
}

async function loadStops(
  companyId: string,
  transportId: string,
  transaction?: Transaction,
): Promise<TransportStop[]> {
  return TransportStop.findAll({
    where: { companyId, transportId },
    include: LOCATION_INCLUDE,
    order: [['sequence', 'ASC']],
    transaction,
  });
}

async function routeViews(
  companyId: string,
  transportId: string,
  transaction?: Transaction,
): Promise<StopView[]> {
  const stops = await loadStops(companyId, transportId, transaction);
  const operations = await operationsForStops(
    companyId,
    stops.map((stop) => stop.id),
    transaction,
  );

  return stops.map((stop) => toStopView(stop, operations.get(stop.id) ?? NO_OPERATIONS));
}

export async function listStops(
  companyId: string,
  transportId: string,
): Promise<StopView[]> {
  await findTransport(companyId, transportId);
  return routeViews(companyId, transportId);
}

function assertRouteEditable(transport: Transport): void {
  if (isTerminalStatus(transport.status)) {
    throw new AppError(
      409,
      `This transport is ${transport.status}; its route is part of the record and cannot change.`,
    );
  }
}

async function requireRoutableLocation(
  companyId: string,
  locationId: string,
  transaction: Transaction,
): Promise<Location> {
  const location = await Location.findOne({
    where: { id: locationId, companyId },
    transaction,
  });

  if (!location) throw new AppError(404, 'Location not found');

  if (!location.isActive) {
    throw new AppError(409, `${location.name} is deactivated and cannot be added to a route.`);
  }

  return location;
}

export type StopInput = {
  locationId: string;
  stopType?: StopType;
  position?: number;
  plannedArrivalAt?: Date | null;
  plannedDepartureAt?: Date | null;
  notes?: string | null;
};

async function resequence(stops: TransportStop[], transaction: Transaction): Promise<void> {
  for (const [index, stop] of stops.entries()) {
    if (stop.sequence === index + 1) continue;
    await stop.update({ sequence: index + 1 }, { transaction });
  }
}

export async function addStop(
  companyId: string,
  actorId: string,
  transportId: string,
  input: StopInput,
): Promise<StopView[]> {
  return sequelize.transaction(async (tx) => {
    const transport = await findTransport(companyId, transportId, tx);
    assertRouteEditable(transport);

    const location = await requireRoutableLocation(companyId, input.locationId, tx);
    const existing = await loadStops(companyId, transportId, tx);

    const target = Math.min(Math.max(input.position ?? existing.length + 1, 1), existing.length + 1);

    const created = await TransportStop.create(
      {
        companyId,
        transportId,
        locationId: location.id,
        sequence: existing.length + 1,
        stopType: input.stopType ?? 'delivery',
        plannedArrivalAt: input.plannedArrivalAt ?? null,
        plannedDepartureAt: input.plannedDepartureAt ?? null,
        notes: input.notes?.trim() || null,
      },
      { transaction: tx },
    );

    const ordered = [...existing];
    ordered.splice(target - 1, 0, created);
    await resequence(ordered, tx);

    await recordTransportEvent(
      companyId,
      {
        transportId,
        transportStopId: created.id,
        eventType: 'stop_added',
        userId: actorId,
        locationId: location.id,
        metadata: { sequence: target, locationName: location.name, stopType: created.stopType },
      },
      tx,
    );

    return routeViews(companyId, transportId, tx);
  });
}

async function findStop(
  companyId: string,
  transportId: string,
  stopId: string,
  transaction: Transaction,
): Promise<TransportStop> {
  const stop = await TransportStop.findOne({
    where: { id: stopId, transportId, companyId },
    include: LOCATION_INCLUDE,
    transaction,
  });

  if (!stop) throw new AppError(404, 'Stop not found');
  return stop;
}

export async function updateStop(
  companyId: string,
  actorId: string,
  transportId: string,
  stopId: string,
  changes: Partial<Omit<StopInput, 'position'>>,
): Promise<StopView[]> {
  return sequelize.transaction(async (tx) => {
    const transport = await findTransport(companyId, transportId, tx);
    assertRouteEditable(transport);

    const stop = await findStop(companyId, transportId, stopId, tx);

    if (stop.status === 'completed') {
      throw new AppError(409, 'This stop is completed. Record a correction as a new event instead.');
    }

    const fields: Parameters<typeof stop.update>[0] = {};

    if (changes.locationId !== undefined && changes.locationId !== stop.locationId) {
      if (stop.status !== 'pending') {
        throw new AppError(409, `This stop is already ${stop.status}; its location cannot change.`);
      }
      const location = await requireRoutableLocation(companyId, changes.locationId, tx);
      Object.assign(fields, { locationId: location.id });
    }

    if (changes.stopType !== undefined) Object.assign(fields, { stopType: changes.stopType });
    if (changes.plannedArrivalAt !== undefined) {
      Object.assign(fields, { plannedArrivalAt: changes.plannedArrivalAt });
    }
    if (changes.plannedDepartureAt !== undefined) {
      Object.assign(fields, { plannedDepartureAt: changes.plannedDepartureAt });
    }
    if (changes.notes !== undefined) {
      Object.assign(fields, { notes: changes.notes?.trim() || null });
    }

    await stop.update(fields, { transaction: tx });

    await recordTransportEvent(
      companyId,
      {
        transportId,
        transportStopId: stop.id,
        eventType: 'stop_updated',
        userId: actorId,
        locationId: stop.locationId,
        metadata: { sequence: stop.sequence, fields: Object.keys(fields) },
      },
      tx,
    );

    return routeViews(companyId, transportId, tx);
  });
}

export async function removeStop(
  companyId: string,
  actorId: string,
  transportId: string,
  stopId: string,
): Promise<StopView[]> {
  return sequelize.transaction(async (tx) => {
    const transport = await findTransport(companyId, transportId, tx);
    assertRouteEditable(transport);

    const stop = await findStop(companyId, transportId, stopId, tx);

    if (stop.status !== 'pending') {
      throw new AppError(
        409,
        `This stop is already ${stop.status} and cannot be removed. Report an exception instead.`,
      );
    }

    const existing = await loadStops(companyId, transportId, tx);

    if (existing.length === 1 && transport.status !== 'draft') {
      throw new AppError(
        409,
        `A ${transport.status} transport must keep at least one stop. Move it back to draft first.`,
      );
    }

    const locationName = stop.location?.name ?? null;
    const { sequence } = stop;

    await stop.destroy({ transaction: tx });
    await resequence(
      existing.filter((candidate) => candidate.id !== stop.id),
      tx,
    );

    await recordTransportEvent(
      companyId,
      {
        transportId,
        eventType: 'stop_removed',
        userId: actorId,
        metadata: { sequence, locationName },
      },
      tx,
    );

    return routeViews(companyId, transportId, tx);
  });
}

export async function reorderStops(
  companyId: string,
  actorId: string,
  transportId: string,
  stopIds: string[],
): Promise<StopView[]> {
  return sequelize.transaction(async (tx) => {
    const transport = await findTransport(companyId, transportId, tx);
    assertRouteEditable(transport);

    const existing = await loadStops(companyId, transportId, tx);
    const byId = new Map(existing.map((stop) => [stop.id, stop]));

    if (stopIds.length !== existing.length || new Set(stopIds).size !== stopIds.length) {
      throw new AppError(400, 'Send every stop id exactly once, in the new order.');
    }

    const ordered = stopIds.map((id) => {
      const stop = byId.get(id);
      if (!stop) throw new AppError(404, 'Stop not found');
      return stop;
    });

    const misplaced = ordered.find(
      (stop, index) => stop.status !== 'pending' && stop.sequence !== index + 1,
    );

    if (misplaced) {
      throw new AppError(
        409,
        `Stop ${misplaced.sequence} is already ${misplaced.status} and cannot be moved. Only pending stops can be reordered.`,
      );
    }

    await resequence(ordered, tx);

    await recordTransportEvent(
      companyId,
      {
        transportId,
        eventType: 'stops_reordered',
        userId: actorId,
        metadata: { order: ordered.map((stop) => stop.location?.name ?? stop.locationId) },
      },
      tx,
    );

    return routeViews(companyId, transportId, tx);
  });
}

function stopTimestamps(stop: TransportStop, next: AdvanceableStopStatus, at: Date) {
  if (next === 'arrived' && !stop.actualArrivalAt) return { actualArrivalAt: at };
  if (next === 'completed' && !stop.actualDepartureAt) return { actualDepartureAt: at };
  return {};
}

export async function setStopStatus(
  companyId: string,
  actorId: string,
  transportId: string,
  stopId: string,
  next: AdvanceableStopStatus,
): Promise<StopView[]> {
  return sequelize.transaction(async (tx) => {
    const transport = await findTransport(companyId, transportId, tx);
    assertRouteEditable(transport);

    const stop = await findStop(companyId, transportId, stopId, tx);
    const previous = stop.status;

    assertStopTransition(previous, next);

    if (!transport.actualDepartureAt) {
      throw new AppError(
        409,
        'This transport has not departed yet. Confirm dispatch before working the route.',
      );
    }

    const earlierUnfinished = await TransportStop.findOne({
      where: {
        companyId,
        transportId,
        sequence: { [Op.lt]: stop.sequence },
        status: { [Op.ne]: 'completed' },
      },
      order: [['sequence', 'ASC']],
      transaction: tx,
    });

    if (earlierUnfinished) {
      throw new AppError(
        409,
        `Stop ${earlierUnfinished.sequence} is not completed yet. The route is served in order.`,
      );
    }

    if (next === 'completed') {
      const open = await openOperationsAt(companyId, stop.id, tx);

      if (open.length > 0) {
        throw new AppError(
          409,
          `Finish the ${open.join(' and ')} at stop ${stop.sequence} before completing it.`,
        );
      }
    }

    const at = new Date();
    await stop.update({ status: next, ...stopTimestamps(stop, next, at) }, { transaction: tx });

    await recordTransportEvent(
      companyId,
      {
        transportId,
        transportStopId: stop.id,
        eventType: STOP_STATUS_EVENTS[next],
        userId: actorId,
        locationId: stop.locationId,
        metadata: {
          sequence: stop.sequence,
          fromStatus: previous,
          toStatus: next,
          locationName: stop.location?.name ?? null,
        },
        occurredAt: at,
      },
      tx,
    );

    return routeViews(companyId, transportId, tx);
  });
}

function assertStopCanHoldOperation(
  transport: Transport,
  stop: TransportStop,
  kind: OperationKind,
): void {
  if (!allowedOperationsFor(stop.stopType).includes(kind)) {
    throw new AppError(
      409,
      `Stop ${stop.sequence} is a ${stop.stopType} stop, so ${kind} does not belong there. Change the stop type to 'both' if it is both.`,
    );
  }

  if (!transport.vehicleId) {
    throw new AppError(
      409,
      'Assign a vehicle before recording cargo operations — there is nothing to load onto.',
    );
  }

  if (stop.status === 'completed') {
    throw new AppError(
      409,
      `Stop ${stop.sequence} is completed. Record a correction as a new event instead.`,
    );
  }

  if (stop.status === 'pending' && !(stop.sequence === 1 && !transport.actualDepartureAt)) {
    throw new AppError(
      409,
      `Stop ${stop.sequence} has not been reached yet. Record the arrival first.`,
    );
  }
}

async function advanceStopToInProgress(
  companyId: string,
  actorId: string,
  stop: TransportStop,
  transaction: Transaction,
): Promise<void> {
  if (!allowedStopTransitions(stop.status).includes('in_progress')) return;

  const previous = stop.status;
  await stop.update({ status: 'in_progress' }, { transaction });

  await recordTransportEvent(
    companyId,
    {
      transportId: stop.transportId,
      transportStopId: stop.id,
      eventType: STOP_STATUS_EVENTS.in_progress,
      userId: actorId,
      locationId: stop.locationId,
      metadata: {
        sequence: stop.sequence,
        fromStatus: previous,
        toStatus: 'in_progress',
        locationName: stop.location?.name ?? null,
      },
    },
    transaction,
  );
}

export async function startStopOperation(
  companyId: string,
  actorId: string,
  transportId: string,
  stopId: string,
  kind: OperationKind,
  input: StartOperationInput,
): Promise<StopView[]> {
  return sequelize.transaction(async (tx) => {
    const transport = await findTransport(companyId, transportId, tx, true);
    assertRouteEditable(transport);

    const stop = await findStop(companyId, transportId, stopId, tx);
    assertStopCanHoldOperation(transport, stop, kind);

    await openOperation(companyId, kind, actorId, stop, input, tx);
    await advanceStopToInProgress(companyId, actorId, stop, tx);

    return routeViews(companyId, transportId, tx);
  });
}

export async function completeStopOperation(
  companyId: string,
  actorId: string,
  transportId: string,
  stopId: string,
  kind: OperationKind,
  input: CompleteOperationInput,
): Promise<StopView[]> {
  return sequelize.transaction(async (tx) => {
    const transport = await findTransport(companyId, transportId, tx, true);
    assertRouteEditable(transport);

    const stop = await findStop(companyId, transportId, stopId, tx);

    await closeOperation(companyId, kind, actorId, stop, input, tx);

    return routeViews(companyId, transportId, tx);
  });
}

export type RouteSummary = {
  stopCount: number;
  completedStops: number;
  origin: { id: string; name: string; city: string } | null;
  destination: { id: string; name: string; city: string } | null;
};

export const EMPTY_ROUTE: RouteSummary = {
  stopCount: 0,
  completedStops: 0,
  origin: null,
  destination: null,
};

export function summariseRoute(stops: TransportStop[]): RouteSummary {
  if (stops.length === 0) return EMPTY_ROUTE;

  const place = (stop: TransportStop | undefined) => {
    const location = stop?.location;
    return location ? { id: location.id, name: location.name, city: location.city } : null;
  };

  return {
    stopCount: stops.length,
    completedStops: stops.filter((stop) => stop.status === 'completed').length,
    origin: place(stops[0]),
    destination: place(stops[stops.length - 1]),
  };
}

export async function routeSummariesFor(
  companyId: string,
  transportIds: string[],
): Promise<Map<string, RouteSummary>> {
  const summaries = new Map<string, RouteSummary>();
  if (transportIds.length === 0) return summaries;

  const stops = await TransportStop.findAll({
    where: { companyId, transportId: { [Op.in]: transportIds } },
    include: LOCATION_INCLUDE,
    order: [['sequence', 'ASC']],
  });

  const grouped = new Map<string, TransportStop[]>();
  for (const stop of stops) {
    const bucket = grouped.get(stop.transportId);
    if (bucket) bucket.push(stop);
    else grouped.set(stop.transportId, [stop]);
  }

  for (const transportId of transportIds) {
    summaries.set(transportId, summariseRoute(grouped.get(transportId) ?? []));
  }

  return summaries;
}

export async function routeProgress(
  companyId: string,
  transportId: string,
  transaction: Transaction,
): Promise<{ total: number; completed: number }> {
  const stops = await TransportStop.findAll({
    where: { companyId, transportId },
    attributes: ['id', 'status'],
    transaction,
  });

  return {
    total: stops.length,
    completed: stops.filter((stop) => stop.status === 'completed').length,
  };
}
