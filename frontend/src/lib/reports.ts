import type { ReportKey } from '../types/reports'

export const REPORT_LABELS: Record<ReportKey, string> = {
  'transport-history': 'History',
  delivery: 'Deliveries',
  delay: 'Delays',
  'vehicle-utilization': 'Vehicles',
  'driver-activity': 'Drivers',
  'status-distribution': 'Statuses',
  'loading-unloading': 'Loading',
}

export const NUMERIC_COLUMNS = new Set([
  'transports',
  'completed',
  'cancelled',
  'active',
  'count',
  'percentage',
  'minutes',
  'sequence',
])

export const ENUM_COLUMNS = new Set([
  'kind',
  'priority',
  'vehicleType',
  'stopType',
  'discrepancyType',
  'licenceCategory',
])

export function humanise(value: string): string {
  const spaced = value.replace(/_/g, ' ')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}
