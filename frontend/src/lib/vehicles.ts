import type { BadgeTone } from '../components/Badge'
import type { VehicleStatus, VehicleType } from '../types/vehicles'

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  truck: 'Truck',
  tractor_unit: 'Tractor unit',
  van: 'Van',
  car: 'Car',
  other: 'Other',
}

export const VEHICLE_STATUS_LABELS: Record<VehicleStatus, string> = {
  available: 'Available',
  assigned: 'Assigned',
  maintenance: 'Maintenance',
  inactive: 'Inactive',
}

export const VEHICLE_STATUS_TONES: Record<VehicleStatus, BadgeTone> = {
  available: 'success',
  assigned: 'brand',
  maintenance: 'warning',
  inactive: 'gray',
}

export const VEHICLE_STATUS_HINTS: Record<VehicleStatus, string> = {
  available: 'Free to be assigned to a transport.',
  assigned: 'Held by an active transport. Released from the transport, not here.',
  maintenance: 'Off the road. Will not appear as available for assignment.',
  inactive: 'Retired or sold. Kept so past transports still resolve.',
}

export function formatCapacity(value: string | null, unit: string): string | null {
  if (!value) return null

  const trimmed = value.includes('.') ? value.replace(/\.?0+$/, '') : value

  return `${trimmed} ${unit}`
}

export function describeVehicle(vehicle: { brand: string | null; model: string | null }): string {
  return [vehicle.brand, vehicle.model].filter(Boolean).join(' ') || '—'
}
