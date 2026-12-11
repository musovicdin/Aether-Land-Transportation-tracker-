import { keccak256, toUtf8Bytes } from 'ethers';

export const ANCHOR_PAYLOAD_VERSION = 1;

const PAYLOAD_DOMAIN = `aether/event-payload/v${ANCHOR_PAYLOAD_VERSION}`;
const TRANSPORT_REF_DOMAIN = `aether/transport-ref/v${ANCHOR_PAYLOAD_VERSION}`;
const EVENT_REF_DOMAIN = `aether/event-ref/v${ANCHOR_PAYLOAD_VERSION}`;

export type AnchorableEvent = {
  id: string;
  companyId: string;
  transportId: string;
  transportStopId: string | null;
  eventType: string;
  source: string;
  userId: string | null;
  locationId: string | null;
  latitude: string | null;
  longitude: string | null;
  metadata: Record<string, unknown>;
  occurredAt: Date;
  createdAt: Date;
};

function id(value: string): string {
  return value.toLowerCase();
}

export function canonicalJson(value: unknown): string {
  if (value === null) return 'null';

  if (typeof value === 'boolean') return value ? 'true' : 'false';

  if (typeof value === 'string') return JSON.stringify(value);

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error(`Cannot hash a non-finite number: ${value}`);
    }

    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`;
  }

  if (isPlainObject(value)) {
    const keys = Object.keys(value).sort();
    const pairs = keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);

    return `{${pairs.join(',')}}`;
  }

  throw new Error(`Cannot hash a ${describe(value)} — metadata must be plain JSON`);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;

  const proto = Object.getPrototypeOf(value);

  return proto === Object.prototype || proto === null;
}

function describe(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value instanceof Date) return 'Date (serialise it to an ISO string first)';

  return typeof value;
}

export function canonicalEventPayload(event: AnchorableEvent): string {
  const body = canonicalJson({
    v: ANCHOR_PAYLOAD_VERSION,
    eventId: id(event.id),
    companyId: id(event.companyId),
    transportId: id(event.transportId),
    transportStopId: event.transportStopId === null ? null : id(event.transportStopId),
    eventType: event.eventType,
    source: event.source,
    userId: event.userId === null ? null : id(event.userId),
    locationId: event.locationId === null ? null : id(event.locationId),
    latitude: event.latitude,
    longitude: event.longitude,
    metadata: event.metadata,
    occurredAt: event.occurredAt.toISOString(),
    recordedAt: event.createdAt.toISOString(),
  });

  return `${PAYLOAD_DOMAIN}\n${body}`;
}

export function eventHash(event: AnchorableEvent): string {
  return keccak256(toUtf8Bytes(canonicalEventPayload(event)));
}

export function transportRef(companyId: string, transportId: string): string {
  return keccak256(toUtf8Bytes(`${TRANSPORT_REF_DOMAIN}\n${id(companyId)}\n${id(transportId)}`));
}

export function eventRef(companyId: string, eventId: string): string {
  return keccak256(toUtf8Bytes(`${EVENT_REF_DOMAIN}\n${id(companyId)}\n${id(eventId)}`));
}
