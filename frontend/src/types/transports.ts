import type { DriverStatus } from './drivers'
import type { VehicleStatus } from './vehicles'

export const TRANSPORT_STATUSES = [
  'draft',
  'planned',
  'ready_for_dispatch',
  'loading',
  'dispatched',
  'in_transit',
  'arrived',
  'unloading',
  'completed',
  'cancelled',
] as const

export type TransportStatus = (typeof TRANSPORT_STATUSES)[number]

export const TRANSPORT_PRIORITIES = ['normal', 'high', 'urgent'] as const
export type TransportPriority = (typeof TRANSPORT_PRIORITIES)[number]

export const STOP_TYPES = ['pickup', 'delivery', 'both'] as const
export type StopType = (typeof STOP_TYPES)[number]

export const STOP_STATUSES = ['pending', 'arrived', 'in_progress', 'completed'] as const
export type StopStatus = (typeof STOP_STATUSES)[number]

export const ADVANCEABLE_STOP_STATUSES = ['arrived', 'in_progress', 'completed'] as const
export type AdvanceableStopStatus = (typeof ADVANCEABLE_STOP_STATUSES)[number]

export const OPERATION_KINDS = ['loading', 'unloading'] as const
export type OperationKind = (typeof OPERATION_KINDS)[number]

export const DELIVERY_DISCREPANCY_TYPES = ['damaged', 'missing', 'excess', 'other'] as const
export type DeliveryDiscrepancyType = (typeof DELIVERY_DISCREPANCY_TYPES)[number]

export type CargoOperation = {
  id: string
  kind: OperationKind
  startedAt: string
  completedAt: string | null
  durationMinutes: number | null
  responsible: { id: string; firstName: string; lastName: string } | null
  weightKg: string | null
  quantity: string | null
  quantityUnit: string | null
  confirmed: boolean
  notes: string | null
  discrepancyType: DeliveryDiscrepancyType | null
  discrepancyNotes: string | null
}

export type CargoOperationInput = {
  startedAt?: string
  completedAt?: string
  responsibleUserId?: string
  weightKg?: string | null
  quantity?: string | null
  quantityUnit?: string | null
  confirmed?: boolean
  notes?: string | null
  discrepancyType?: DeliveryDiscrepancyType | null
  discrepancyNotes?: string | null
}

export type TransportStop = {
  id: string
  sequence: number
  stopType: StopType
  status: StopStatus
  location: {
    id: string
    name: string
    locationType: string
    city: string
    addressLine: string
    isActive: boolean
  } | null
  plannedArrivalAt: string | null
  plannedDepartureAt: string | null
  actualArrivalAt: string | null
  actualDepartureAt: string | null
  notes: string | null
  allowedTransitions: StopStatus[]
  loading: CargoOperation | null
  unloading: CargoOperation | null
  allowedOperations: OperationKind[]
}

export type StopInput = {
  locationId?: string
  stopType?: StopType
  position?: number
  plannedArrivalAt?: string | null
  plannedDepartureAt?: string | null
  notes?: string | null
}

export type RouteSummary = {
  stopCount: number
  completedStops: number
  origin: { id: string; name: string; city: string } | null
  destination: { id: string; name: string; city: string } | null
}

export type TransportEventType =
  | 'created'
  | 'updated'
  | 'status_changed'
  | 'vehicle_assigned'
  | 'vehicle_unassigned'
  | 'driver_assigned'
  | 'driver_unassigned'
  | 'delay_reported'
  | 'delay_cleared'
  | 'exception_reported'
  | 'exception_resolved'
  | 'cancelled'
  | 'departed'
  | 'arrived'
  | 'position_reported'
  | 'stop_added'
  | 'stop_removed'
  | 'stops_reordered'
  | 'stop_updated'
  | 'stop_arrived'
  | 'stop_in_progress'
  | 'stop_completed'
  | 'loading_started'
  | 'loading_completed'
  | 'unloading_started'
  | 'unloading_completed'

export type TransportEventSource = 'manual' | 'gps'

export type Transport = {
  id: string
  reference: string
  externalReference: string | null
  description: string | null
  priority: TransportPriority
  status: TransportStatus

  vehicle: { id: string; plate: string; vehicleType: string } | null
  driver: { id: string; firstName: string; lastName: string; phone: string } | null

  route: RouteSummary

  lastPosition: {
    latitude: string
    longitude: string
    source: TransportEventSource
    occurredAt: string
    locationId: string | null
  } | null

  plannedDepartureAt: string | null
  plannedArrivalAt: string | null
  actualDepartureAt: string | null
  actualArrivalAt: string | null

  cargoDescription: string | null
  cargoWeightKg: string | null
  cargoQuantity: string | null
  cargoUnit: string | null
  cargoHandling: string | null

  notes: string | null

  isDelayed: boolean
  delayReason: string | null
  hasException: boolean
  exceptionReason: string | null
  cancellationReason: string | null

  allowedTransitions: TransportStatus[]

  createdAt: string
  updatedAt: string
}

export type TransportEvent = {
  id: string
  transportStopId: string | null
  eventType: TransportEventType
  source: TransportEventSource
  actor: { id: string; firstName: string; lastName: string } | null
  locationId: string | null
  latitude: string | null
  longitude: string | null
  metadata: Record<string, unknown>
  occurredAt: string
  createdAt: string
}

export type TransportInput = {
  externalReference?: string | null
  description?: string | null
  priority?: TransportPriority
  plannedDepartureAt?: string | null
  plannedArrivalAt?: string | null
  cargoDescription?: string | null
  cargoWeightKg?: string | null
  cargoQuantity?: string | null
  cargoUnit?: string | null
  cargoHandling?: string | null
  notes?: string | null
}

export type ConditionAction =
  | 'report_delay'
  | 'clear_delay'
  | 'report_exception'
  | 'resolve_exception'

export type TransportSort =
  | 'reference'
  | 'plannedDepartureAt'
  | 'status'
  | 'priority'
  | 'createdAt'

export type TransportQuery = {
  page: number
  pageSize: number
  search: string
  status: TransportStatus | ''
  priority: TransportPriority | ''
  vehicleId: string
  driverId: string
  delayed: '' | 'true' | 'false'
  originLocationId: string
  destinationLocationId: string
  sort: TransportSort
  direction: 'asc' | 'desc'
}

export const ANCHOR_STATUSES = ['pending', 'submitted', 'confirmed', 'failed'] as const
export type AnchorStatus = (typeof ANCHOR_STATUSES)[number]

export type BlockchainAnchor = {
  id: string
  transportEventId: string
  eventType: TransportEventType
  occurredAt: string
  status: AnchorStatus
  payloadVersion: number
  eventHash: string
  eventRef: string
  transportRef: string
  chainId: number | null
  contractAddress: string | null
  txHash: string | null
  blockNumber: string | null
  blockTimestamp: string | null
  attempts: number
  lastError: string | null
  explorerUrl: string | null
}

export type AnchorVerification = {
  anchor: BlockchainAnchor
  payload: string
  recomputedHash: string
  databaseUnchanged: boolean
  chainChecked: boolean
  onChainHash: string | null
  onChainAnchoredAt: string | null
  verified: boolean
  verdict: string
}

export type StatusCount<T extends string> = { status: T; count: number }

export type DashboardActivity = {
  id: string
  eventType: TransportEventType
  occurredAt: string
  transport: { id: string; reference: string }
  actor: { id: string; firstName: string; lastName: string } | null
  metadata: Record<string, unknown>
}

export type Dashboard = {
  metrics: {
    active: number
    upcoming: number
    completedToday: number
    delayed: number
    availableVehicles: number
    availableDrivers: number
  }
  statusDistribution: StatusCount<TransportStatus>[]
  fleet: {
    vehicles: StatusCount<VehicleStatus>[]
    drivers: StatusCount<DriverStatus>[]
  }
  activeTransports: Transport[]
  upcomingDepartures: Transport[]
  delayedTransports: Transport[]
  recentActivity: DashboardActivity[]
  timeZone: string
}
