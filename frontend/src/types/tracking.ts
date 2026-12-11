import type {
  StopStatus,
  StopType,
  TransportEventSource,
  TransportStatus,
} from './transports'

export type FleetStop = {
  id: string
  sequence: number
  stopType: StopType
  status: StopStatus
  location: {
    id: string
    name: string
    city: string
    latitude: string
    longitude: string
  }
}

export type FleetTransport = {
  id: string
  reference: string
  status: TransportStatus
  isDelayed: boolean
  hasException: boolean
  vehicle: { id: string; plate: string } | null
  driver: { id: string; firstName: string; lastName: string } | null
  position: {
    latitude: string
    longitude: string
    source: TransportEventSource
    occurredAt: string
    locationId: string | null
  } | null
  stops: FleetStop[]
  plannedArrivalAt: string | null
}

export type Fleet = {
  transports: FleetTransport[]
  unlocated: number
  generatedAt: string
}
