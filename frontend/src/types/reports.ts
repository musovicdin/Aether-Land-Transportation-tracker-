import type { TransportStatus } from './transports'

export const REPORT_KEYS = [
  'transport-history',
  'delivery',
  'delay',
  'vehicle-utilization',
  'driver-activity',
  'status-distribution',
  'loading-unloading',
] as const

export type ReportKey = (typeof REPORT_KEYS)[number]

export type ReportColumn = { key: string; label: string }

export type ReportSummaryStat = { label: string; value: string }

export type ReportRow = Record<string, unknown>

export type ReportView = {
  report: ReportKey
  title: string
  description: string
  dateField: string
  columns: ReportColumn[]
  rows: ReportRow[]
  summary: ReportSummaryStat[]
  rowCount: number
  truncated: boolean
  generatedAt: string
}

export type ReportFilters = {
  fromDate: string
  toDate: string
  vehicleId: string
  driverId: string
  status: TransportStatus | ''
  originLocationId: string
  destinationLocationId: string
}

export const EMPTY_REPORT_FILTERS: ReportFilters = {
  fromDate: '',
  toDate: '',
  vehicleId: '',
  driverId: '',
  status: '',
  originLocationId: '',
  destinationLocationId: '',
}
