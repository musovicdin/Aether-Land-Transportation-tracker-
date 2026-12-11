import {
  Op,
  UniqueConstraintError,
  literal,
  type Order,
  type Transaction,
  type WhereOptions,
} from 'sequelize';

import { sequelize } from '../db/index.js';
import { AppError } from '../lib/errors.js';
import { licenceStatus } from '../lib/licence.js';
import { pageMeta, paginationOffset, type Paginated } from '../lib/pagination.js';
import {
  REFERENCE_LOCK_NAMESPACE,
  formatReference,
  referenceLockKey,
  referencePrefixFor,
  sequenceOf,
} from '../lib/transportReference.js';
import { Driver } from '../models/driver.js';
import { Location } from '../models/location.js';
import {
  TERMINAL_TRANSPORT_STATUSES,
  Transport,
  isTerminalStatus,
  type TransportPriority,
  type TransportStatus,
} from '../models/transport.js';
import { Vehicle } from '../models/vehicle.js';
import {
  EMPTY_ROUTE,
  routeProgress,
  routeSummariesFor,
  summariseRoute,
  type RouteSummary,
} from './stopService.js';
import { allowedTransitions, assertTransition } from './transportLifecycle.js';
import {
  latestPositionFor,
  latestPositionsFor,
  recordTransportEvent,
  type PositionView,
} from './transportEventService.js';
import { TransportStop } from '../models/transportStop.js';

export type TransportView = {
  id: string;
  reference: string;
  externalReference: string | null;
  description: string | null;
  priority: TransportPriority;
  status: TransportStatus;

  vehicle: { id: string; plate: string; vehicleType: string } | null;
  driver: { id: string; firstName: string; lastName: string; phone: string } | null;

  route: RouteSummary;

  lastPosition: PositionView | null;

  plannedDepartureAt: string | null;
  plannedArrivalAt: string | null;
  actualDepartureAt: string | null;
  actualArrivalAt: string | null;

  cargoDescription: string | null;
  cargoWeightKg: string | null;
  cargoQuantity: string | null;
  cargoUnit: string | null;
  cargoHandling: string | null;

  notes: string | null;

  isDelayed: boolean;
  delayReason: string | null;
  hasException: boolean;
  exceptionReason: string | null;
  cancellationReason: string | null;

  allowedTransitions: TransportStatus[];

  createdAt: string;
  updatedAt: string;
};

const iso = (value: Date | null | undefined): string | null => value?.toISOString() ?? null;

function toView(
  transport: Transport,
  route: RouteSummary = EMPTY_ROUTE,
  lastPosition: PositionView | null = null,
): TransportView {
  const { vehicle, driver } = transport;

  return {
    id: transport.id,
    reference: transport.reference,
    externalReference: transport.externalReference ?? null,
    description: transport.description ?? null,
    priority: transport.priority,
    status: transport.status,

    vehicle: vehicle
      ? { id: vehicle.id, plate: vehicle.plate, vehicleType: vehicle.vehicleType }
      : null,
    driver: driver
      ? {
          id: driver.id,
          firstName: driver.firstName,
          lastName: driver.lastName,
          phone: driver.phone,
        }
      : null,

    route,
    lastPosition,

    plannedDepartureAt: iso(transport.plannedDepartureAt),
    plannedArrivalAt: iso(transport.plannedArrivalAt),
    actualDepartureAt: iso(transport.actualDepartureAt),
    actualArrivalAt: iso(transport.actualArrivalAt),

    cargoDescription: transport.cargoDescription ?? null,
    cargoWeightKg: transport.cargoWeightKg ?? null,
    cargoQuantity: transport.cargoQuantity ?? null,
    cargoUnit: transport.cargoUnit ?? null,
    cargoHandling: transport.cargoHandling ?? null,

    notes: transport.notes ?? null,

    isDelayed: transport.isDelayed,
    delayReason: transport.delayReason ?? null,
    hasException: transport.hasException,
    exceptionReason: transport.exceptionReason ?? null,
    cancellationReason: transport.cancellationReason ?? null,

    allowedTransitions: [...allowedTransitions(transport.status)],

    createdAt: transport.createdAt.toISOString(),
    updatedAt: transport.updatedAt.toISOString(),
  };
}

const RESOURCE_INCLUDE = [
  { model: Vehicle, as: 'vehicle', attributes: ['id', 'plate', 'vehicleType'] },
  { model: Driver, as: 'driver', attributes: ['id', 'firstName', 'lastName', 'phone'] },
];

const WITH_ROUTE = [
  ...RESOURCE_INCLUDE,
  {
    model: TransportStop,
    as: 'stops',
    attributes: ['id', 'sequence', 'status', 'locationId'],
    include: [{ model: Location, as: 'location', attributes: ['id', 'name', 'city'] }],
  },
];

function viewOf(transport: Transport): TransportView {
  return toView(transport, summariseRoute(transport.stops ?? []));
}

async function readOf(companyId: string, transport: Transport): Promise<TransportView> {
  return toView(
    transport,
    summariseRoute(transport.stops ?? []),
    await latestPositionFor(companyId, transport.id),
  );
}

const SORTABLE = {
  reference: 'reference',
  plannedDepartureAt: 'plannedDepartureAt',
  plannedArrivalAt: 'plannedArrivalAt',
  status: 'status',
  priority: 'priority',
  createdAt: 'createdAt',
} as const;

export type TransportSort = keyof typeof SORTABLE;

export function stopAtEdgeSubquery(companyId: string, locationId: string, edge: 'MIN' | 'MAX') {
  const company = sequelize.escape(companyId);
  const location = sequelize.escape(locationId);

  return literal(`(
    SELECT s.transport_id FROM transport_stops s
     WHERE s.company_id = ${company}
       AND s.location_id = ${location}
       AND s.sequence = (
         SELECT ${edge}(inner_s.sequence) FROM transport_stops inner_s
          WHERE inner_s.transport_id = s.transport_id
       )
  )`);
}

export type ListTransportsOptions = {
  page: number;
  pageSize: number;
  search?: string;
  status?: TransportStatus | TransportStatus[];
  priority?: TransportPriority;
  vehicleId?: string;
  driverId?: string;
  delayed?: boolean;
  exception?: boolean;
  departureFrom?: Date;
  departureTo?: Date;
  originLocationId?: string;
  destinationLocationId?: string;
  sort: TransportSort;
  direction: 'asc' | 'desc';
};

export async function listTransports(
  companyId: string,
  options: ListTransportsOptions,
): Promise<Paginated<TransportView>> {
  const where: WhereOptions = { companyId };

  if (options.status) {
    Object.assign(where, {
      status: Array.isArray(options.status) ? { [Op.in]: options.status } : options.status,
    });
  }
  if (options.priority) Object.assign(where, { priority: options.priority });
  if (options.delayed !== undefined) Object.assign(where, { isDelayed: options.delayed });
  if (options.exception !== undefined) Object.assign(where, { hasException: options.exception });

  if (options.vehicleId) Object.assign(where, { vehicleId: options.vehicleId });
  if (options.driverId) Object.assign(where, { driverId: options.driverId });

  if (options.departureFrom || options.departureTo) {
    Object.assign(where, {
      plannedDepartureAt: {
        ...(options.departureFrom ? { [Op.gte]: options.departureFrom } : {}),
        ...(options.departureTo ? { [Op.lte]: options.departureTo } : {}),
      },
    });
  }

  if (options.originLocationId) {
    Object.assign(where, {
      id: { [Op.in]: stopAtEdgeSubquery(companyId, options.originLocationId, 'MIN') },
    });
  }

  if (options.destinationLocationId) {
    const destination = {
      id: { [Op.in]: stopAtEdgeSubquery(companyId, options.destinationLocationId, 'MAX') },
    };
    Object.assign(where, options.originLocationId ? { [Op.and]: [destination] } : destination);
  }

  if (options.search) {
    const term = `%${options.search.trim()}%`;
    Object.assign(where, {
      [Op.or]: [
        { reference: { [Op.iLike]: term } },
        { externalReference: { [Op.iLike]: term } },
        { description: { [Op.iLike]: term } },
      ],
    });
  }

  const order: Order = [
    [SORTABLE[options.sort], options.direction.toUpperCase()],
    ['id', 'ASC'],
  ];

  const { rows, count } = await Transport.findAndCountAll({
    where,
    include: RESOURCE_INCLUDE,
    order,
    limit: options.pageSize,
    offset: paginationOffset(options.page, options.pageSize),
  });

  const ids = rows.map((transport) => transport.id);
  const [routes, positions] = await Promise.all([
    routeSummariesFor(companyId, ids),
    latestPositionsFor(companyId, ids),
  ]);

  return {
    data: rows.map((transport) =>
      toView(
        transport,
        routes.get(transport.id) ?? EMPTY_ROUTE,
        positions.get(transport.id) ?? null,
      ),
    ),
    meta: pageMeta(count, options.page, options.pageSize),
  };
}

async function findTransport(
  companyId: string,
  transportId: string,
  transaction?: Transaction,
): Promise<Transport> {
  const transport = await Transport.findOne({
    where: { id: transportId, companyId },
    include: WITH_ROUTE,
    order: [[{ model: TransportStop, as: 'stops' }, 'sequence', 'ASC']],
    transaction,
  });

  if (!transport) throw new AppError(404, 'Transport not found');
  return transport;
}

export async function getTransport(
  companyId: string,
  transportId: string,
): Promise<TransportView> {
  return readOf(companyId, await findTransport(companyId, transportId));
}

type Window = { start: Date | null; end: Date | null };

function provablyDisjoint(a: Window, b: Window): boolean {
  if (!a.start || !a.end || !b.start || !b.end) return false;
  return a.end <= b.start || b.end <= a.start;
}

function windowOf(transport: {
  plannedDepartureAt: Date | null;
  plannedArrivalAt: Date | null;
}): Window {
  return { start: transport.plannedDepartureAt, end: transport.plannedArrivalAt };
}

type ResourceKey = 'vehicleId' | 'driverId';

function heldBy(key: ResourceKey, resourceId: string) {
  return key === 'vehicleId' ? { vehicleId: resourceId } : { driverId: resourceId };
}

async function assertResourceFree(
  companyId: string,
  key: ResourceKey,
  resourceId: string,
  excludeTransportId: string,
  window: Window,
  transaction: Transaction,
): Promise<void> {
  const holders = await Transport.findAll({
    where: {
      companyId,
      ...heldBy(key, resourceId),
      status: { [Op.notIn]: [...TERMINAL_TRANSPORT_STATUSES] },
      id: { [Op.ne]: excludeTransportId },
    },
    attributes: ['id', 'reference', 'plannedDepartureAt', 'plannedArrivalAt'],
    transaction,
  });

  const clash = holders.find((holder) => !provablyDisjoint(window, windowOf(holder)));
  if (!clash) return;

  const what = key === 'vehicleId' ? 'vehicle' : 'driver';
  const why = clash.plannedDepartureAt && clash.plannedArrivalAt && window.start && window.end
    ? 'their schedules overlap'
    : 'one of the two has no planned window, so they cannot be proven not to overlap';

  throw new AppError(
    409,
    `That ${what} is already assigned to transport ${clash.reference} and ${why}.`,
  );
}

async function lockAssignableVehicle(
  companyId: string,
  vehicleId: string,
  transaction: Transaction,
): Promise<Vehicle> {
  const vehicle = await Vehicle.findOne({
    where: { id: vehicleId, companyId },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (!vehicle) throw new AppError(404, 'Vehicle not found');

  if (vehicle.status === 'maintenance' || vehicle.status === 'inactive') {
    const label = vehicle.status === 'maintenance' ? 'in maintenance' : 'inactive';
    throw new AppError(409, `Vehicle ${vehicle.plate} is ${label} and cannot be assigned.`);
  }

  return vehicle;
}

async function lockAssignableDriver(
  companyId: string,
  driverId: string,
  transaction: Transaction,
): Promise<Driver> {
  const driver = await Driver.findOne({
    where: { id: driverId, companyId },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (!driver) throw new AppError(404, 'Driver not found');

  if (driver.status === 'on_leave' || driver.status === 'inactive') {
    const label = driver.status === 'on_leave' ? 'on leave' : 'inactive';
    throw new AppError(409, `${driver.firstName} ${driver.lastName} is ${label} and cannot be assigned.`);
  }

  if (licenceStatus(driver.licenceExpiresOn) === 'expired') {
    throw new AppError(
      409,
      `${driver.firstName} ${driver.lastName} has an expired licence and cannot be assigned.`,
    );
  }

  return driver;
}

async function releaseVehicle(
  companyId: string,
  vehicleId: string,
  excludeTransportId: string,
  transaction: Transaction,
): Promise<void> {
  const vehicle = await Vehicle.findOne({
    where: { id: vehicleId, companyId },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (!vehicle || vehicle.status !== 'assigned') return;
  if (await stillHeld(companyId, 'vehicleId', vehicleId, excludeTransportId, transaction)) return;

  await vehicle.update({ status: 'available' }, { transaction });
}

async function releaseDriver(
  companyId: string,
  driverId: string,
  excludeTransportId: string,
  transaction: Transaction,
): Promise<void> {
  const driver = await Driver.findOne({
    where: { id: driverId, companyId },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (!driver || driver.status !== 'assigned') return;
  if (await stillHeld(companyId, 'driverId', driverId, excludeTransportId, transaction)) return;

  await driver.update({ status: 'available' }, { transaction });
}

async function stillHeld(
  companyId: string,
  key: ResourceKey,
  resourceId: string,
  excludeTransportId: string,
  transaction: Transaction,
): Promise<boolean> {
  const count = await Transport.count({
    where: {
      companyId,
      ...heldBy(key, resourceId),
      status: { [Op.notIn]: [...TERMINAL_TRANSPORT_STATUSES] },
      id: { [Op.ne]: excludeTransportId },
    },
    transaction,
  });

  return count > 0;
}

export type TransportInput = {
  externalReference?: string | null;
  description?: string | null;
  priority?: TransportPriority;
  plannedDepartureAt?: Date | null;
  plannedArrivalAt?: Date | null;
  cargoDescription?: string | null;
  cargoWeightKg?: string | null;
  cargoQuantity?: string | null;
  cargoUnit?: string | null;
  cargoHandling?: string | null;
  notes?: string | null;
};

async function nextReference(companyId: string, transaction: Transaction): Promise<string> {
  await sequelize.query('SELECT pg_advisory_xact_lock($1, $2)', {
    bind: [REFERENCE_LOCK_NAMESPACE, referenceLockKey(companyId)],
    transaction,
  });

  const prefix = referencePrefixFor();

  const latest = await Transport.findOne({
    where: { companyId, reference: { [Op.like]: `${prefix}%` } },
    attributes: ['reference'],
    order: [['reference', 'DESC']],
    transaction,
  });

  const current = latest ? sequenceOf(latest.reference, prefix) : 0;
  return formatReference(prefix, current + 1);
}

const REFERENCE_ATTEMPTS = 3;

function assertWindowOrder(start: Date | null, end: Date | null): void {
  if (start && end && end < start) {
    throw new AppError(409, 'Planned arrival cannot be before planned departure.');
  }
}

export async function createTransport(
  companyId: string,
  actorId: string,
  input: TransportInput,
): Promise<TransportView> {
  assertWindowOrder(input.plannedDepartureAt ?? null, input.plannedArrivalAt ?? null);

  for (let attempt = 1; attempt <= REFERENCE_ATTEMPTS; attempt += 1) {
    try {
      return await sequelize.transaction(async (tx) => {
        const transport = await Transport.create(
          {
            companyId,
            reference: await nextReference(companyId, tx),
            externalReference: input.externalReference?.trim() || null,
            description: input.description?.trim() || null,
            priority: input.priority ?? 'normal',
            status: 'draft',
            plannedDepartureAt: input.plannedDepartureAt ?? null,
            plannedArrivalAt: input.plannedArrivalAt ?? null,
            cargoDescription: input.cargoDescription?.trim() || null,
            cargoWeightKg: input.cargoWeightKg ?? null,
            cargoQuantity: input.cargoQuantity ?? null,
            cargoUnit: input.cargoUnit?.trim() || null,
            cargoHandling: input.cargoHandling?.trim() || null,
            notes: input.notes?.trim() || null,
            createdByUserId: actorId,
          },
          { transaction: tx },
        );

        await recordTransportEvent(
          companyId,
          {
            transportId: transport.id,
            eventType: 'created',
            userId: actorId,
            metadata: { reference: transport.reference, status: transport.status },
          },
          tx,
        );

        return viewOf(transport);
      });
    } catch (error) {
      const lastAttempt = attempt === REFERENCE_ATTEMPTS;
      if (!(error instanceof UniqueConstraintError) || lastAttempt) throw error;
    }
  }

  throw new AppError(409, 'Could not allocate a transport reference. Try again.');
}

function assertEditable(transport: Transport): void {
  if (isTerminalStatus(transport.status)) {
    throw new AppError(
      409,
      `This transport is ${transport.status} and can no longer be edited. Record a correction as a new event instead.`,
    );
  }
}

function editableFields(changes: Partial<TransportInput>) {
  const text = (value: string | null | undefined) => value?.trim() || null;

  return {
    ...(changes.externalReference !== undefined
      ? { externalReference: text(changes.externalReference) }
      : {}),
    ...(changes.description !== undefined ? { description: text(changes.description) } : {}),
    ...(changes.priority !== undefined ? { priority: changes.priority } : {}),
    ...(changes.plannedDepartureAt !== undefined
      ? { plannedDepartureAt: changes.plannedDepartureAt }
      : {}),
    ...(changes.plannedArrivalAt !== undefined
      ? { plannedArrivalAt: changes.plannedArrivalAt }
      : {}),
    ...(changes.cargoDescription !== undefined
      ? { cargoDescription: text(changes.cargoDescription) }
      : {}),
    ...(changes.cargoWeightKg !== undefined ? { cargoWeightKg: changes.cargoWeightKg } : {}),
    ...(changes.cargoQuantity !== undefined ? { cargoQuantity: changes.cargoQuantity } : {}),
    ...(changes.cargoUnit !== undefined ? { cargoUnit: text(changes.cargoUnit) } : {}),
    ...(changes.cargoHandling !== undefined ? { cargoHandling: text(changes.cargoHandling) } : {}),
    ...(changes.notes !== undefined ? { notes: text(changes.notes) } : {}),
  };
}

export async function updateTransport(
  companyId: string,
  actorId: string,
  transportId: string,
  changes: Partial<TransportInput>,
): Promise<TransportView> {
  return sequelize.transaction(async (tx) => {
    const transport = await findTransport(companyId, transportId, tx);
    assertEditable(transport);

    const fields = editableFields(changes);
    const nextStart =
      changes.plannedDepartureAt !== undefined
        ? (changes.plannedDepartureAt ?? null)
        : transport.plannedDepartureAt;
    const nextEnd =
      changes.plannedArrivalAt !== undefined
        ? (changes.plannedArrivalAt ?? null)
        : transport.plannedArrivalAt;

    assertWindowOrder(nextStart, nextEnd);

    const windowMoved =
      changes.plannedDepartureAt !== undefined || changes.plannedArrivalAt !== undefined;

    if (windowMoved) {
      const window: Window = { start: nextStart, end: nextEnd };

      if (transport.vehicleId) {
        await assertResourceFree(companyId, 'vehicleId', transport.vehicleId, transport.id, window, tx);
      }
      if (transport.driverId) {
        await assertResourceFree(companyId, 'driverId', transport.driverId, transport.id, window, tx);
      }
    }

    await transport.update(fields, { transaction: tx });

    await recordTransportEvent(
      companyId,
      {
        transportId: transport.id,
        eventType: 'updated',
        userId: actorId,
        metadata: { fields: Object.keys(fields) },
      },
      tx,
    );

    return viewOf(await findTransport(companyId, transportId, tx));
  });
}

export type AssignmentInput = {
  vehicleId?: string | null;
  driverId?: string | null;
};

const PRE_DISPATCH_STATUSES: readonly TransportStatus[] = [
  'draft',
  'planned',
  'ready_for_dispatch',
];

export async function setTransportAssignment(
  companyId: string,
  actorId: string,
  transportId: string,
  input: AssignmentInput,
): Promise<TransportView> {
  return sequelize.transaction(async (tx) => {
    const transport = await findTransport(companyId, transportId, tx);
    assertEditable(transport);

    const window = windowOf(transport);
    const changingVehicle =
      input.vehicleId !== undefined && input.vehicleId !== (transport.vehicleId ?? null);
    const changingDriver =
      input.driverId !== undefined && input.driverId !== (transport.driverId ?? null);

    if (!changingVehicle && !changingDriver) return viewOf(transport);

    const clearing =
      (changingVehicle && input.vehicleId === null) || (changingDriver && input.driverId === null);

    if (clearing && !PRE_DISPATCH_STATUSES.includes(transport.status)) {
      throw new AppError(
        409,
        `This transport is ${transport.status}; its vehicle and driver cannot be removed. Swap them for another instead.`,
      );
    }

    if (changingVehicle) {
      if (input.vehicleId) {
        const vehicle = await lockAssignableVehicle(companyId, input.vehicleId, tx);
        await assertResourceFree(companyId, 'vehicleId', vehicle.id, transport.id, window, tx);

        if (transport.vehicleId) {
          await releaseVehicle(companyId, transport.vehicleId, transport.id, tx);
        }

        await vehicle.update({ status: 'assigned' }, { transaction: tx });
        await transport.update({ vehicleId: vehicle.id }, { transaction: tx });

        await recordTransportEvent(
          companyId,
          {
            transportId: transport.id,
            eventType: 'vehicle_assigned',
            userId: actorId,
            metadata: { vehicleId: vehicle.id, plate: vehicle.plate },
          },
          tx,
        );
      } else {
        const previousId = transport.vehicleId;
        await transport.update({ vehicleId: null }, { transaction: tx });
        if (previousId) await releaseVehicle(companyId, previousId, transport.id, tx);

        await recordTransportEvent(
          companyId,
          {
            transportId: transport.id,
            eventType: 'vehicle_unassigned',
            userId: actorId,
            metadata: { vehicleId: previousId },
          },
          tx,
        );
      }
    }

    if (changingDriver) {
      if (input.driverId) {
        const driver = await lockAssignableDriver(companyId, input.driverId, tx);
        await assertResourceFree(companyId, 'driverId', driver.id, transport.id, window, tx);

        if (transport.driverId) {
          await releaseDriver(companyId, transport.driverId, transport.id, tx);
        }

        await driver.update({ status: 'assigned' }, { transaction: tx });
        await transport.update({ driverId: driver.id }, { transaction: tx });

        await recordTransportEvent(
          companyId,
          {
            transportId: transport.id,
            eventType: 'driver_assigned',
            userId: actorId,
            metadata: { driverId: driver.id, name: `${driver.firstName} ${driver.lastName}` },
          },
          tx,
        );
      } else {
        const previousId = transport.driverId;
        await transport.update({ driverId: null }, { transaction: tx });
        if (previousId) await releaseDriver(companyId, previousId, transport.id, tx);

        await recordTransportEvent(
          companyId,
          {
            transportId: transport.id,
            eventType: 'driver_unassigned',
            userId: actorId,
            metadata: { driverId: previousId },
          },
          tx,
        );
      }
    }

    return viewOf(await findTransport(companyId, transportId, tx));
  });
}

async function assertStatusPreconditions(
  companyId: string,
  transport: Transport,
  next: TransportStatus,
  transaction: Transaction,
): Promise<void> {
  if (next === 'cancelled') return;

  if (next === 'ready_for_dispatch' && (!transport.vehicleId || !transport.driverId)) {
    throw new AppError(
      409,
      'Assign a vehicle and a driver before marking this transport ready for dispatch.',
    );
  }

  if (next === 'planned') {
    const { total } = await routeProgress(companyId, transport.id, transaction);
    if (total === 0) {
      throw new AppError(409, 'Add at least one stop before marking this transport planned.');
    }
  }

  if (next === 'completed') {
    const { total, completed } = await routeProgress(companyId, transport.id, transaction);

    if (total > 0 && completed < total) {
      throw new AppError(
        409,
        `${total - completed} of ${total} stops are not completed yet. Complete the route, or cancel the transport through the exception workflow.`,
      );
    }
  }
}

function actualTimestampFor(transport: Transport, next: TransportStatus, at: Date) {
  if ((next === 'dispatched' || next === 'in_transit') && !transport.actualDepartureAt) {
    return { actualDepartureAt: at };
  }

  if (next === 'completed' && !transport.actualArrivalAt) {
    return { actualArrivalAt: at };
  }

  return {};
}

export async function setTransportStatus(
  companyId: string,
  actorId: string,
  transportId: string,
  next: TransportStatus,
  reason?: string | null,
): Promise<TransportView> {
  return sequelize.transaction(async (tx) => {
    const transport = await findTransport(companyId, transportId, tx);
    const previous = transport.status;

    assertTransition(previous, next);
    await assertStatusPreconditions(companyId, transport, next, tx);

    const at = new Date();
    const hadDeparted = Boolean(transport.actualDepartureAt);

    await transport.update(
      {
        status: next,
        ...actualTimestampFor(transport, next, at),
        ...(next === 'cancelled' ? { cancellationReason: reason?.trim() || null } : {}),
      },
      { transaction: tx },
    );

    await recordTransportEvent(
      companyId,
      {
        transportId: transport.id,
        eventType: next === 'cancelled' ? 'cancelled' : 'status_changed',
        userId: actorId,
        metadata: {
          fromStatus: previous,
          toStatus: next,
          ...(reason?.trim() ? { reason: reason.trim() } : {}),
        },
        occurredAt: at,
      },
      tx,
    );

    const departedNow = (next === 'dispatched' || next === 'in_transit') && !hadDeparted;
    const leftAStop = previous === 'arrived' && next === 'in_transit';

    if (departedNow || leftAStop) {
      await recordTransportEvent(
        companyId,
        { transportId: transport.id, eventType: 'departed', userId: actorId, occurredAt: at },
        tx,
      );
    }

    if (next === 'arrived') {
      await recordTransportEvent(
        companyId,
        { transportId: transport.id, eventType: 'arrived', userId: actorId, occurredAt: at },
        tx,
      );
    }

    if (isTerminalStatus(next)) {
      if (transport.vehicleId) await releaseVehicle(companyId, transport.vehicleId, transport.id, tx);
      if (transport.driverId) await releaseDriver(companyId, transport.driverId, transport.id, tx);
    }

    return viewOf(await findTransport(companyId, transportId, tx));
  });
}

export type ConditionAction = 'report_delay' | 'clear_delay' | 'report_exception' | 'resolve_exception';

const CONDITION_EVENTS = {
  report_delay: 'delay_reported',
  clear_delay: 'delay_cleared',
  report_exception: 'exception_reported',
  resolve_exception: 'exception_resolved',
} as const;

export async function setTransportCondition(
  companyId: string,
  actorId: string,
  transportId: string,
  action: ConditionAction,
  reason?: string | null,
): Promise<TransportView> {
  return sequelize.transaction(async (tx) => {
    const transport = await findTransport(companyId, transportId, tx);

    if (isTerminalStatus(transport.status)) {
      throw new AppError(409, `This transport is ${transport.status}; its conditions are settled.`);
    }

    const isDelay = action === 'report_delay' || action === 'clear_delay';
    const reporting = action === 'report_delay' || action === 'report_exception';
    const current = isDelay ? transport.isDelayed : transport.hasException;

    if (current === reporting) {
      throw new AppError(
        409,
        isDelay
          ? `This transport is already marked ${reporting ? 'delayed' : 'on time'}.`
          : `This transport already has ${reporting ? 'an open exception' : 'no open exception'}.`,
      );
    }

    const text = reason?.trim() || null;

    if (reporting && !text) {
      throw new AppError(400, 'A reason is required.');
    }

    await transport.update(
      isDelay
        ? { isDelayed: reporting, delayReason: reporting ? text : null }
        : { hasException: reporting, exceptionReason: reporting ? text : null },
      { transaction: tx },
    );

    await recordTransportEvent(
      companyId,
      {
        transportId: transport.id,
        eventType: CONDITION_EVENTS[action],
        userId: actorId,
        metadata: reporting && text ? { reason: text } : {},
      },
      tx,
    );

    return viewOf(await findTransport(companyId, transportId, tx));
  });
}
