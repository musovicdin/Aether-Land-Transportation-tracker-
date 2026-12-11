import type { BadgeTone } from '../components/Badge'
import type {
  DeliveryDiscrepancyType,
  OperationKind,
  StopStatus,
  StopType,
  TransportEventType,
  TransportPriority,
  TransportStatus,
} from '../types/transports'

export const TRANSPORT_STATUS_LABELS: Record<TransportStatus, string> = {
  draft: 'Draft',
  planned: 'Planned',
  ready_for_dispatch: 'Ready for dispatch',
  loading: 'Loading',
  dispatched: 'Dispatched',
  in_transit: 'In transit',
  arrived: 'Arrived',
  unloading: 'Unloading',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export const TRANSPORT_STATUS_TONES: Record<TransportStatus, BadgeTone> = {
  draft: 'outline',
  planned: 'gray',
  ready_for_dispatch: 'sky',
  loading: 'violet',
  dispatched: 'indigo',
  in_transit: 'brand',
  arrived: 'teal',
  unloading: 'teal',
  completed: 'success',
  cancelled: 'error-outline',
}

export const TRANSPORT_PRIORITY_LABELS: Record<TransportPriority, string> = {
  normal: 'Normal',
  high: 'High',
  urgent: 'Urgent',
}

export const TRANSPORT_PRIORITY_TONES: Record<TransportPriority, BadgeTone> = {
  normal: 'gray',
  high: 'indigo',
  urgent: 'error',
}

export const TRANSITION_LABELS: Record<TransportStatus, string> = {
  draft: 'Back to draft',
  planned: 'Mark planned',
  ready_for_dispatch: 'Ready for dispatch',
  loading: 'Start loading',
  dispatched: 'Confirm dispatch',
  in_transit: 'In transit',
  arrived: 'Record arrival',
  unloading: 'Start unloading',
  completed: 'Complete',
  cancelled: 'Cancel transport',
}

export const EVENT_LABELS: Record<TransportEventType, string> = {
  created: 'Transport created',
  updated: 'Details updated',
  status_changed: 'Status changed',
  vehicle_assigned: 'Vehicle assigned',
  vehicle_unassigned: 'Vehicle removed',
  driver_assigned: 'Driver assigned',
  driver_unassigned: 'Driver removed',
  delay_reported: 'Delay reported',
  delay_cleared: 'Delay cleared',
  exception_reported: 'Exception reported',
  exception_resolved: 'Exception resolved',
  cancelled: 'Transport cancelled',
  departed: 'Departed',
  arrived: 'Arrived',
  position_reported: 'Position reported',
  stop_added: 'Stop added',
  stop_removed: 'Stop removed',
  stops_reordered: 'Route reordered',
  stop_updated: 'Stop updated',
  stop_arrived: 'Arrived at stop',
  stop_in_progress: 'Work started at stop',
  stop_completed: 'Stop served',
  loading_started: 'Loading started',
  loading_completed: 'Loading completed',
  unloading_started: 'Unloading started',
  unloading_completed: 'Unloading completed',
}

export function formatDecimal(value: string | null, unit?: string | null): string | null {
  if (!value) return null

  const trimmed = value.includes('.') ? value.replace(/\.?0+$/, '') : value

  return unit ? `${trimmed} ${unit}` : trimmed
}

export function describeCargo(transport: {
  cargoWeightKg: string | null
  cargoQuantity: string | null
  cargoUnit: string | null
}): string | null {
  const parts = [
    formatDecimal(transport.cargoWeightKg, 'kg'),
    formatDecimal(transport.cargoQuantity, transport.cargoUnit ?? 'units'),
  ].filter(Boolean)

  return parts.length > 0 ? parts.join(' · ') : null
}

export const STOP_TYPE_LABELS: Record<StopType, string> = {
  pickup: 'Pickup',
  delivery: 'Delivery',
  both: 'Pickup & delivery',
}

export const STOP_STATUS_LABELS: Record<StopStatus, string> = {
  pending: 'Pending',
  arrived: 'Arrived',
  in_progress: 'In progress',
  completed: 'Completed',
}

export const STOP_STATUS_TONES: Record<StopStatus, BadgeTone> = {
  pending: 'gray',
  arrived: 'teal',
  in_progress: 'violet',
  completed: 'success',
}

export const STOP_TRANSITION_LABELS: Record<StopStatus, string> = {
  pending: 'Reset',
  arrived: 'Record arrival',
  in_progress: 'Start work',
  completed: 'Mark served',
}

export function describeRoute(route: {
  origin: { name: string } | null
  destination: { name: string } | null
  stopCount: number
}): string | null {
  const { origin, destination } = route

  if (!origin) return null
  if (!destination || origin.name === destination.name) return origin.name

  return `${origin.name} → ${destination.name}`
}

export const OPERATION_LABELS: Record<OperationKind, string> = {
  loading: 'Loading',
  unloading: 'Unloading',
}

export const OPERATION_START_LABELS: Record<OperationKind, string> = {
  loading: 'Record loading',
  unloading: 'Record unloading',
}

export const OPERATION_FINISH_LABELS: Record<OperationKind, string> = {
  loading: 'Finish loading',
  unloading: 'Finish unloading',
}

export const DISCREPANCY_LABELS: Record<DeliveryDiscrepancyType, string> = {
  damaged: 'Damaged',
  missing: 'Missing',
  excess: 'Excess',
  other: 'Other',
}

export function formatDuration(minutes: number | null): string | null {
  if (minutes === null) return null
  if (minutes < 60) return `${minutes}m`

  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60

  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`
}

export function describeOperationCargo(operation: {
  weightKg: string | null
  quantity: string | null
  quantityUnit: string | null
}): string | null {
  const parts = [
    formatDecimal(operation.weightKg, 'kg'),
    formatDecimal(operation.quantity, operation.quantityUnit ?? 'units'),
  ].filter(Boolean)

  return parts.length > 0 ? parts.join(' · ') : null
}
