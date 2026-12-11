export type TransportStatus =
  | 'draft'
  | 'planned'
  | 'ready_for_dispatch'
  | 'loading'
  | 'dispatched'
  | 'in_transit'
  | 'arrived'
  | 'unloading'
  | 'completed'
  | 'cancelled'

export type DriverSettableStatus = 'in_transit' | 'arrived' | 'loading' | 'unloading' | 'completed'

export type StopStatus = 'pending' | 'arrived' | 'in_progress' | 'completed'
export type StopType = 'pickup' | 'delivery' | 'both'
export type DriverStopStatus = 'arrived' | 'completed'
export type LicenceStatus = 'valid' | 'expiring_soon' | 'expired'

export type DriverStop = {
  id: string
  sequence: number
  stopType: StopType
  status: StopStatus
  plannedArrivalAt: string | null
  location: {
    name: string
    city: string
    addressLine: string | null
    contactName: string | null
    contactPhone: string | null
  }
  allowedStatuses: DriverStopStatus[]
}

export type DriverTransport = {
  id: string
  reference: string
  status: TransportStatus
  isDelayed: boolean
  delayReason: string | null
  hasException: boolean
  exceptionReason: string | null
  plannedDepartureAt: string | null
  plannedArrivalAt: string | null
  actualDepartureAt: string | null
  cargoDescription: string | null
  cargoWeightKg: string | null
  cargoQuantity: string | null
  cargoUnit: string | null
  cargoHandling: string | null
  vehicle: { id: string; plate: string; brand: string | null; model: string | null } | null
  stops: DriverStop[]
  allowedStatuses: DriverSettableStatus[]
  nextStopId: string | null
}

export type DriverProfile = {
  id: string
  firstName: string
  lastName: string
  phone: string
  licenceNumber: string
  licenceCategory: string
  licenceExpiresOn: string
  licenceStatus: LicenceStatus
}

export type DriverWork = {
  driver: DriverProfile
  transports: DriverTransport[]
}

export type Session = {
  user: { id: string; email: string; firstName: string; lastName: string }
  company: { id: string; name: string; slug: string; timezone: string }
  role: string
  isPlatformAdmin: boolean
}
