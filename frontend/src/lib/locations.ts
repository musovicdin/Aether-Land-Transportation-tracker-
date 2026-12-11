import type { BadgeTone } from '../components/Badge'
import type { LocationType } from '../types/locations'

export const LOCATION_TYPE_LABELS: Record<LocationType, string> = {
  factory: 'Factory',
  warehouse: 'Warehouse',
  distribution_center: 'Distribution centre',
  market: 'Market / retail',
  customer: 'Customer site',
  other: 'Other',
}

export const LOCATION_TYPE_TONE: BadgeTone = 'gray'

export function formatAddress(location: {
  addressLine: string
  city: string
  postalCode: string | null
  country: string
}): string {
  return [location.addressLine, location.postalCode, location.city, location.country]
    .filter(Boolean)
    .join(', ')
}
