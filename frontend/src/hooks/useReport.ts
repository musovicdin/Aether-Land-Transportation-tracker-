import { useQuery } from '@tanstack/react-query'

import { api } from '../api'
import { zonedLocalToIso } from '../lib/datetime'
import type { ReportFilters, ReportKey, ReportView } from '../types/reports'

function toSearchParams(filters: ReportFilters, timeZone: string): string {
  const params = new URLSearchParams()

  if (filters.fromDate) {
    params.set('from', zonedLocalToIso(`${filters.fromDate}T00:00`, timeZone))
  }
  if (filters.toDate) {
    params.set('to', zonedLocalToIso(`${filters.toDate}T23:59:59`, timeZone))
  }

  if (filters.vehicleId) params.set('vehicleId', filters.vehicleId)
  if (filters.driverId) params.set('driverId', filters.driverId)
  if (filters.status) params.set('status', filters.status)
  if (filters.originLocationId) params.set('originLocationId', filters.originLocationId)
  if (filters.destinationLocationId) {
    params.set('destinationLocationId', filters.destinationLocationId)
  }

  return params.toString()
}

export function useReport(report: ReportKey, filters: ReportFilters, timeZone: string) {
  const search = toSearchParams(filters, timeZone)

  return useQuery({
    queryKey: ['report', report, search],
    queryFn: () => api<ReportView>(`/api/reports/${report}${search ? `?${search}` : ''}`),
    placeholderData: (previous) => previous,
  })
}
