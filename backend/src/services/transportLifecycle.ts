import { AppError } from '../lib/errors.js';
import { TRANSPORT_STATUSES, type TransportStatus } from '../models/transport.js';
import type { StopStatus, StopType } from '../models/transportStop.js';

const TRANSITIONS: Record<TransportStatus, readonly TransportStatus[]> = {
  draft: ['planned', 'cancelled'],
  planned: ['ready_for_dispatch', 'draft', 'cancelled'],
  ready_for_dispatch: ['loading', 'cancelled'],
  loading: ['dispatched', 'in_transit', 'cancelled'],
  dispatched: ['in_transit', 'cancelled'],
  in_transit: ['arrived', 'cancelled'],
  arrived: ['loading', 'unloading', 'in_transit', 'cancelled'],
  unloading: ['in_transit', 'completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function canTransition(from: TransportStatus, to: TransportStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function allowedTransitions(from: TransportStatus): readonly TransportStatus[] {
  return TRANSITIONS[from];
}

export const ACTIVE_STATUSES: readonly TransportStatus[] = [
  'loading',
  'dispatched',
  'in_transit',
  'arrived',
  'unloading',
];

export function isTransportStatus(value: string): value is TransportStatus {
  return (TRANSPORT_STATUSES as readonly string[]).includes(value);
}

export function assertTransition(from: TransportStatus, to: TransportStatus): void {
  if (from === to) {
    throw new AppError(409, `This transport is already ${from}`);
  }

  if (!canTransition(from, to)) {
    const allowed = TRANSITIONS[from];
    throw new AppError(
      409,
      allowed.length === 0
        ? `A ${from} transport is final and cannot change status`
        : `A ${from} transport cannot become ${to}. Allowed: ${allowed.join(', ')}`,
    );
  }
}

const STOP_TRANSITIONS: Record<StopStatus, readonly StopStatus[]> = {
  pending: ['arrived'],
  arrived: ['in_progress', 'completed'],
  in_progress: ['completed'],
  completed: [],
};

export function allowedStopTransitions(from: StopStatus): readonly StopStatus[] {
  return STOP_TRANSITIONS[from];
}

export function assertStopTransition(from: StopStatus, to: StopStatus): void {
  if (from === to) {
    throw new AppError(409, `This stop is already ${from}`);
  }

  if (!STOP_TRANSITIONS[from].includes(to)) {
    const allowed = STOP_TRANSITIONS[from];
    throw new AppError(
      409,
      allowed.length === 0
        ? 'A completed stop cannot change status'
        : `A ${from} stop cannot become ${to}. Allowed: ${allowed.join(', ')}`,
    );
  }
}

export const STOP_STATUS_EVENTS = {
  arrived: 'stop_arrived',
  in_progress: 'stop_in_progress',
  completed: 'stop_completed',
} as const;

export const ADVANCEABLE_STOP_STATUSES = ['arrived', 'in_progress', 'completed'] as const;
export type AdvanceableStopStatus = keyof typeof STOP_STATUS_EVENTS;

export const OPERATION_KINDS = ['loading', 'unloading'] as const;
export type OperationKind = (typeof OPERATION_KINDS)[number];

const STOP_TYPE_OPERATIONS: Record<StopType, readonly OperationKind[]> = {
  pickup: ['loading'],
  delivery: ['unloading'],
  both: ['loading', 'unloading'],
};

export function allowedOperationsFor(stopType: StopType): readonly OperationKind[] {
  return STOP_TYPE_OPERATIONS[stopType];
}
