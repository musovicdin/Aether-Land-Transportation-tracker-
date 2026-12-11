export const LOCATION_TYPES = [
  'factory',
  'warehouse',
  'distribution_center',
  'market',
  'customer',
  'other',
] as const

export type LocationType = (typeof LOCATION_TYPES)[number]

export type Location = {
  id: string
  name: string
  locationType: LocationType
  addressLine: string
  city: string
  postalCode: string | null
  country: string
  contactName: string | null
  contactPhone: string | null
  notes: string | null
  latitude: string | null
  longitude: string | null
  isActive: boolean
  createdAt: string
}

export type LocationInput = {
  name: string
  locationType: LocationType
  addressLine: string
  city: string
  postalCode?: string | null
  country: string
  contactName?: string | null
  contactPhone?: string | null
  notes?: string | null
  latitude?: string | null
  longitude?: string | null
}

export type LocationSort = 'name' | 'city' | 'locationType' | 'createdAt'

export type LocationQuery = {
  page: number
  pageSize: number
  search: string
  locationType: LocationType | ''
  isActive: '' | 'true' | 'false'
  sort: LocationSort
  direction: 'asc' | 'desc'
}
