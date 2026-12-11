export const VEHICLE_TYPES = ['truck', 'tractor_unit', 'van', 'car', 'other'] as const
export type VehicleType = (typeof VEHICLE_TYPES)[number]

export const VEHICLE_STATUSES = ['available', 'assigned', 'maintenance', 'inactive'] as const
export type VehicleStatus = (typeof VEHICLE_STATUSES)[number]

export const USER_SETTABLE_VEHICLE_STATUSES = ['available', 'maintenance', 'inactive'] as const
export type UserSettableVehicleStatus = (typeof USER_SETTABLE_VEHICLE_STATUSES)[number]

export type Vehicle = {
  id: string
  plate: string
  vehicleType: VehicleType
  brand: string | null
  model: string | null
  capacityWeightKg: string | null
  capacityVolumeM3: string | null
  status: VehicleStatus
  notes: string | null
  createdAt: string
}

export type VehicleInput = {
  plate: string
  vehicleType: VehicleType
  brand?: string | null
  model?: string | null
  capacityWeightKg?: string | null
  capacityVolumeM3?: string | null
  notes?: string | null
  status?: UserSettableVehicleStatus
}

export type VehicleSort = 'plate' | 'vehicleType' | 'status' | 'createdAt'

export type VehicleQuery = {
  page: number
  pageSize: number
  search: string
  vehicleType: VehicleType | ''
  status: VehicleStatus | ''
  sort: VehicleSort
  direction: 'asc' | 'desc'
}
