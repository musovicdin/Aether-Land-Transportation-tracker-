import type { BadgeTone } from '../components/Badge'
import type { DriverStatus, LicenceStatus } from '../types/drivers'

export const DRIVER_STATUS_LABELS: Record<DriverStatus, string> = {
  available: 'Available',
  assigned: 'Assigned',
  on_leave: 'On leave',
  inactive: 'Inactive',
}

export const DRIVER_STATUS_TONES: Record<DriverStatus, BadgeTone> = {
  available: 'success',
  assigned: 'brand',
  on_leave: 'warning',
  inactive: 'gray',
}

export const LICENCE_STATUS_LABELS: Record<LicenceStatus, string> = {
  valid: 'Valid',
  expiring_soon: 'Expiring soon',
  expired: 'Expired',
}

export const LICENCE_STATUS_TONES: Record<LicenceStatus, BadgeTone> = {
  valid: 'gray',
  expiring_soon: 'warning',
  expired: 'error',
}

export function driverFullName(driver: { firstName: string; lastName: string }): string {
  return `${driver.firstName} ${driver.lastName}`
}
