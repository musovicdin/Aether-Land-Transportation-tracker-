import { Op, type Transaction } from 'sequelize';

import { AppError } from '../lib/errors.js';
import { CompanyMembership } from '../models/companyMembership.js';
import { LoadingRecord } from '../models/loadingRecord.js';
import type { TransportStop } from '../models/transportStop.js';
import {
  UnloadingRecord,
  type DeliveryDiscrepancyType,
} from '../models/unloadingRecord.js';
import { User } from '../models/user.js';
import { recordTransportEvent } from './transportEventService.js';
import type { OperationKind } from './transportLifecycle.js';

const KINDS = {
  loading: { started: 'loading_started', completed: 'loading_completed', label: 'Loading' },
  unloading: {
    started: 'unloading_started',
    completed: 'unloading_completed',
    label: 'Unloading',
  },
} as const;

type CargoOperationRecord = LoadingRecord | UnloadingRecord;

const RESPONSIBLE_INCLUDE = [
  { model: User, as: 'responsible', attributes: ['id', 'firstName', 'lastName'] },
];

export type OperationView = {
  id: string;
  kind: OperationKind;
  startedAt: string;
  completedAt: string | null;
  durationMinutes: number | null;
  responsible: { id: string; firstName: string; lastName: string } | null;
  weightKg: string | null;
  quantity: string | null;
  quantityUnit: string | null;
  confirmed: boolean;
  notes: string | null;
  discrepancyType: DeliveryDiscrepancyType | null;
  discrepancyNotes: string | null;
};

export type StopOperations = {
  loading: OperationView | null;
  unloading: OperationView | null;
};

export const NO_OPERATIONS: StopOperations = { loading: null, unloading: null };

function durationOf(record: CargoOperationRecord): number | null {
  if (!record.completedAt) return null;

  const minutes = (record.completedAt.getTime() - record.startedAt.getTime()) / 60_000;
  return Math.max(0, Math.round(minutes));
}

function toView(kind: OperationKind, record: CargoOperationRecord): OperationView {
  const { responsible } = record;

  const discrepancy =
    record instanceof UnloadingRecord
      ? {
          discrepancyType: record.discrepancyType ?? null,
          discrepancyNotes: record.discrepancyNotes ?? null,
        }
      : { discrepancyType: null, discrepancyNotes: null };

  return {
    id: record.id,
    kind,
    startedAt: record.startedAt.toISOString(),
    completedAt: record.completedAt?.toISOString() ?? null,
    durationMinutes: durationOf(record),
    responsible: responsible
      ? { id: responsible.id, firstName: responsible.firstName, lastName: responsible.lastName }
      : null,
    weightKg: record.weightKg ?? null,
    quantity: record.quantity ?? null,
    quantityUnit: record.quantityUnit ?? null,
    confirmed: record.confirmed,
    notes: record.notes ?? null,
    ...discrepancy,
  };
}

async function findRecord(
  companyId: string,
  kind: OperationKind,
  stopId: string,
  transaction?: Transaction,
): Promise<CargoOperationRecord | null> {
  const where = { companyId, transportStopId: stopId };

  return kind === 'loading'
    ? LoadingRecord.findOne({ where, include: RESPONSIBLE_INCLUDE, transaction })
    : UnloadingRecord.findOne({ where, include: RESPONSIBLE_INCLUDE, transaction });
}

export async function operationsForStops(
  companyId: string,
  stopIds: string[],
  transaction?: Transaction,
): Promise<Map<string, StopOperations>> {
  const byStop = new Map<string, StopOperations>();
  if (stopIds.length === 0) return byStop;

  for (const stopId of stopIds) byStop.set(stopId, { loading: null, unloading: null });

  const where = { companyId, transportStopId: { [Op.in]: stopIds } };
  const loadings = await LoadingRecord.findAll({
    where,
    include: RESPONSIBLE_INCLUDE,
    transaction,
  });
  const unloadings = await UnloadingRecord.findAll({
    where,
    include: RESPONSIBLE_INCLUDE,
    transaction,
  });

  for (const record of loadings) {
    const entry = byStop.get(record.transportStopId);
    if (entry) entry.loading = toView('loading', record);
  }

  for (const record of unloadings) {
    const entry = byStop.get(record.transportStopId);
    if (entry) entry.unloading = toView('unloading', record);
  }

  return byStop;
}

export async function openOperationsAt(
  companyId: string,
  stopId: string,
  transaction: Transaction,
): Promise<OperationKind[]> {
  const where = { companyId, transportStopId: stopId, completedAt: null };

  const loading = await LoadingRecord.findOne({ where, attributes: ['id'], transaction });
  const unloading = await UnloadingRecord.findOne({ where, attributes: ['id'], transaction });

  const open: OperationKind[] = [];
  if (loading) open.push('loading');
  if (unloading) open.push('unloading');
  return open;
}

export type OperationDetails = {
  responsibleUserId?: string;
  weightKg?: string | null;
  quantity?: string | null;
  quantityUnit?: string | null;
  confirmed?: boolean;
  notes?: string | null;
  discrepancyType?: DeliveryDiscrepancyType | null;
  discrepancyNotes?: string | null;
};

export type StartOperationInput = OperationDetails & {
  startedAt?: Date;
  completedAt?: Date;
};

export type CompleteOperationInput = OperationDetails & { completedAt?: Date };

function chosen<T>(given: T | undefined, current: T): T {
  return given === undefined ? current : given;
}

function trimmed(given: string | null | undefined, current: string | null): string | null {
  if (given === undefined) return current;
  return given?.trim() || null;
}

function assertOrder(startedAt: Date, completedAt: Date, label: string): void {
  if (completedAt.getTime() < startedAt.getTime()) {
    throw new AppError(409, `${label} cannot finish before it started.`);
  }
}

async function resolveResponsible(
  companyId: string,
  fallbackUserId: string,
  requestedUserId: string | undefined,
  transaction: Transaction,
): Promise<string> {
  if (!requestedUserId || requestedUserId === fallbackUserId) return fallbackUserId;

  const membership = await CompanyMembership.findOne({
    where: { companyId, userId: requestedUserId, isActive: true },
    attributes: ['id'],
    transaction,
  });

  if (!membership) throw new AppError(404, 'Responsible user not found');
  return requestedUserId;
}

function startedMetadata(kind: OperationKind, stop: TransportStop) {
  return {
    kind,
    sequence: stop.sequence,
    locationName: stop.location?.name ?? null,
  };
}

function completedMetadata(kind: OperationKind, stop: TransportStop, record: CargoOperationRecord) {
  const view = toView(kind, record);

  return {
    ...startedMetadata(kind, stop),
    durationMinutes: view.durationMinutes,
    confirmed: view.confirmed,
    weightKg: view.weightKg,
    quantity: view.quantity,
    quantityUnit: view.quantityUnit,
    discrepancyType: view.discrepancyType,
  };
}

export async function openOperation(
  companyId: string,
  kind: OperationKind,
  actorId: string,
  stop: TransportStop,
  input: StartOperationInput,
  transaction: Transaction,
): Promise<void> {
  const { started, completed, label } = KINDS[kind];

  const existing = await findRecord(companyId, kind, stop.id, transaction);
  if (existing) {
    throw new AppError(
      409,
      existing.completedAt
        ? `${label} at stop ${stop.sequence} is already recorded. Correct it with a new event instead.`
        : `${label} at stop ${stop.sequence} is already under way.`,
    );
  }

  const completedAt = input.completedAt ?? null;
  const startedAt = input.startedAt ?? completedAt ?? new Date();
  if (completedAt) assertOrder(startedAt, completedAt, label);

  const responsibleUserId = await resolveResponsible(
    companyId,
    actorId,
    input.responsibleUserId,
    transaction,
  );

  const shared = {
    companyId,
    transportId: stop.transportId,
    transportStopId: stop.id,
    responsibleUserId,
    startedAt,
    completedAt,
    weightKg: input.weightKg ?? null,
    quantity: input.quantity ?? null,
    quantityUnit: trimmed(input.quantityUnit, null),
    confirmed: input.confirmed ?? false,
    notes: trimmed(input.notes, null),
  };

  const record =
    kind === 'loading'
      ? await LoadingRecord.create(shared, { transaction })
      : await UnloadingRecord.create(
          {
            ...shared,
            discrepancyType: input.discrepancyType ?? null,
            discrepancyNotes: trimmed(input.discrepancyNotes, null),
          },
          { transaction },
        );

  await recordTransportEvent(
    companyId,
    {
      transportId: stop.transportId,
      transportStopId: stop.id,
      eventType: started,
      userId: actorId,
      locationId: stop.locationId,
      metadata: startedMetadata(kind, stop),
      occurredAt: startedAt,
    },
    transaction,
  );

  if (completedAt) {
    await recordTransportEvent(
      companyId,
      {
        transportId: stop.transportId,
        transportStopId: stop.id,
        eventType: completed,
        userId: actorId,
        locationId: stop.locationId,
        metadata: completedMetadata(kind, stop, record),
        occurredAt: completedAt,
      },
      transaction,
    );
  }
}

export async function closeOperation(
  companyId: string,
  kind: OperationKind,
  actorId: string,
  stop: TransportStop,
  input: CompleteOperationInput,
  transaction: Transaction,
): Promise<void> {
  const { completed, label } = KINDS[kind];

  const record = await findRecord(companyId, kind, stop.id, transaction);
  if (!record) {
    throw new AppError(409, `No ${label.toLowerCase()} has been started at stop ${stop.sequence}.`);
  }

  if (record.completedAt) {
    throw new AppError(409, `${label} at stop ${stop.sequence} is already completed.`);
  }

  const completedAt = input.completedAt ?? new Date();
  assertOrder(record.startedAt, completedAt, label);

  const responsibleUserId = await resolveResponsible(
    companyId,
    record.responsibleUserId,
    input.responsibleUserId,
    transaction,
  );

  const shared = {
    completedAt,
    responsibleUserId,
    weightKg: chosen(input.weightKg, record.weightKg),
    quantity: chosen(input.quantity, record.quantity),
    quantityUnit: trimmed(input.quantityUnit, record.quantityUnit),
    confirmed: chosen(input.confirmed, record.confirmed),
    notes: trimmed(input.notes, record.notes),
  };

  if (record instanceof UnloadingRecord) {
    await record.update(
      {
        ...shared,
        discrepancyType: chosen(input.discrepancyType, record.discrepancyType),
        discrepancyNotes: trimmed(input.discrepancyNotes, record.discrepancyNotes),
      },
      { transaction },
    );
  } else {
    await record.update(shared, { transaction });
  }

  await recordTransportEvent(
    companyId,
    {
      transportId: stop.transportId,
      transportStopId: stop.id,
      eventType: completed,
      userId: actorId,
      locationId: stop.locationId,
      metadata: completedMetadata(kind, stop, record),
      occurredAt: completedAt,
    },
    transaction,
  );
}
