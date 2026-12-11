import { Op, QueryTypes, type Transaction } from 'sequelize';

import { sequelize } from '../db/index.js';
import { pageMeta, paginationOffset, type Paginated } from '../lib/pagination.js';
import { AppError } from '../lib/errors.js';
import { Transport } from '../models/transport.js';
import {
  TransportEvent,
  type TransportEventSource,
  type TransportEventType,
} from '../models/transportEvent.js';
import { User } from '../models/user.js';

export type RecordEventInput = {
  transportId: string;
  transportStopId?: string | null;
  eventType: TransportEventType;
  source?: TransportEventSource;
  userId: string | null;
  locationId?: string | null;
  latitude?: string | null;
  longitude?: string | null;
  metadata?: Record<string, unknown>;
  occurredAt?: Date;
};

export async function recordTransportEvent(
  companyId: string,
  input: RecordEventInput,
  transaction: Transaction,
): Promise<TransportEvent> {
  return TransportEvent.create(
    {
      companyId,
      transportId: input.transportId,
      transportStopId: input.transportStopId ?? null,
      eventType: input.eventType,
      source: input.source ?? 'manual',
      userId: input.userId,
      locationId: input.locationId ?? null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      metadata: input.metadata ?? {},
      occurredAt: input.occurredAt ?? new Date(),
    },
    { transaction },
  );
}

export type TransportEventView = {
  id: string;
  transportStopId: string | null;
  eventType: TransportEventType;
  source: TransportEventSource;
  actor: { id: string; firstName: string; lastName: string } | null;
  locationId: string | null;
  latitude: string | null;
  longitude: string | null;
  metadata: Record<string, unknown>;
  occurredAt: string;
  createdAt: string;
};

function toView(event: TransportEvent): TransportEventView {
  const { user } = event;

  return {
    id: event.id,
    transportStopId: event.transportStopId ?? null,
    eventType: event.eventType,
    source: event.source,
    actor: user
      ? { id: user.id, firstName: user.firstName, lastName: user.lastName }
      : null,
    locationId: event.locationId ?? null,
    latitude: event.latitude ?? null,
    longitude: event.longitude ?? null,
    metadata: event.metadata ?? {},
    occurredAt: event.occurredAt.toISOString(),
    createdAt: event.createdAt.toISOString(),
  };
}

export async function listTransportEvents(
  companyId: string,
  transportId: string,
  options: { page: number; pageSize: number; includePositions?: boolean },
): Promise<Paginated<TransportEventView> & { meta: { hiddenPositions: number } }> {
  const transport = await Transport.findOne({
    where: { id: transportId, companyId },
    attributes: ['id'],
  });

  if (!transport) throw new AppError(404, 'Transport not found');

  const includePositions = options.includePositions ?? false;

  const hiddenPositions = includePositions
    ? 0
    : await TransportEvent.count({
        where: { companyId, transportId, eventType: 'position_reported' },
      });

  const { rows, count } = await TransportEvent.findAndCountAll({
    where: {
      companyId,
      transportId,
      ...(includePositions ? {} : { eventType: { [Op.ne]: 'position_reported' } }),
    },
    include: [{ model: User, as: 'user', attributes: ['id', 'firstName', 'lastName'] }],
    order: [
      ['occurredAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: options.pageSize,
    offset: paginationOffset(options.page, options.pageSize),
  });

  return {
    data: rows.map(toView),
    meta: { ...pageMeta(count, options.page, options.pageSize), hiddenPositions },
  };
}

export type PositionView = {
  latitude: string;
  longitude: string;
  source: TransportEventSource;
  occurredAt: string;
  locationId: string | null;
};

type PositionRow = {
  transport_id: string;
  latitude: string;
  longitude: string;
  source: TransportEventSource;
  occurred_at: Date;
  location_id: string | null;
};

export async function latestPositionsFor(
  companyId: string,
  transportIds: string[],
): Promise<Map<string, PositionView>> {
  if (transportIds.length === 0) return new Map();

  const rows = await sequelize.query<PositionRow>(
    `SELECT DISTINCT ON (transport_id)
            transport_id, latitude, longitude, source, occurred_at, location_id
       FROM transport_events
      WHERE company_id = :companyId
        AND transport_id IN (:transportIds)
        AND latitude IS NOT NULL
        AND longitude IS NOT NULL
      ORDER BY transport_id, occurred_at DESC, created_at DESC`,
    {
      replacements: { companyId, transportIds },
      type: QueryTypes.SELECT,
    },
  );

  return new Map(
    rows.map((row) => [
      row.transport_id,
      {
        latitude: row.latitude,
        longitude: row.longitude,
        source: row.source,
        occurredAt: row.occurred_at.toISOString(),
        locationId: row.location_id,
      },
    ]),
  );
}

export async function latestPositionFor(
  companyId: string,
  transportId: string,
): Promise<PositionView | null> {
  const positions = await latestPositionsFor(companyId, [transportId]);

  return positions.get(transportId) ?? null;
}

export async function recordPosition(
  companyId: string,
  transportId: string,
  position: {
    latitude: string;
    longitude: string;
    source: TransportEventSource;
    userId: string | null;
    occurredAt?: Date;
  },
): Promise<PositionView> {
  const transport = await Transport.findOne({
    where: { id: transportId, companyId },
    attributes: ['id', 'status'],
  });

  if (!transport) throw new AppError(404, 'Transport not found');

  if (position.source === 'manual' && !position.userId) {
    throw new AppError(400, 'A manually reported position must record who reported it.');
  }

  const occurredAt = position.occurredAt ?? new Date();

  await sequelize.transaction(async (tx) =>
    recordTransportEvent(
      companyId,
      {
        transportId,
        eventType: 'position_reported',
        source: position.source,
        userId: position.source === 'gps' ? null : position.userId,
        latitude: position.latitude,
        longitude: position.longitude,
        occurredAt,
      },
      tx,
    ),
  );

  return {
    latitude: position.latitude,
    longitude: position.longitude,
    source: position.source,
    occurredAt: occurredAt.toISOString(),
    locationId: null,
  };
}
