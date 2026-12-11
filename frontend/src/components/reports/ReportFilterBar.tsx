import { useId } from 'react'

import { Button } from '../Button'
import { FilterSelect } from '../Toolbar'
import { useDrivers } from '../../hooks/useDrivers'
import { useLocations } from '../../hooks/useLocations'
import { useVehicles } from '../../hooks/useVehicles'
import { TRANSPORT_STATUS_LABELS } from '../../lib/transports'
import { EMPTY_REPORT_FILTERS, type ReportFilters } from '../../types/reports'
import { TRANSPORT_STATUSES, type TransportStatus } from '../../types/transports'

const PICKER_PAGE_SIZE = 100

function DateField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm whitespace-nowrap text-fg-muted">
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 rounded-lg border border-border bg-surface px-2.5 text-sm text-fg"
      />
    </div>
  )
}

export function ReportFilterBar({
  filters,
  onChange,
}: {
  filters: ReportFilters
  onChange: (filters: ReportFilters) => void
}) {
  const set = <K extends keyof ReportFilters>(key: K, value: ReportFilters[K]) =>
    onChange({ ...filters, [key]: value })

  const vehicles = useVehicles({
    page: 1,
    pageSize: PICKER_PAGE_SIZE,
    search: '',
    vehicleType: '',
    status: '',
    sort: 'plate',
    direction: 'asc',
  })

  const drivers = useDrivers({
    page: 1,
    pageSize: PICKER_PAGE_SIZE,
    search: '',
    status: '',
    licence: '',
    sort: 'lastName',
    direction: 'asc',
  })

  const locations = useLocations({
    page: 1,
    pageSize: PICKER_PAGE_SIZE,
    search: '',
    locationType: '',
    isActive: '',
    sort: 'name',
    direction: 'asc',
  })

  const dirty = Object.values(filters).some((value) => value !== '')

  return (
    <div className="flex flex-wrap items-center gap-3">
      <DateField label="From" value={filters.fromDate} onChange={(v) => set('fromDate', v)} />
      <DateField label="To" value={filters.toDate} onChange={(v) => set('toDate', v)} />

      <FilterSelect
        label="Status"
        value={filters.status}
        onChange={(value) => set('status', value as TransportStatus | '')}
      >
        <option value="">Any status</option>
        {TRANSPORT_STATUSES.map((status) => (
          <option key={status} value={status}>
            {TRANSPORT_STATUS_LABELS[status]}
          </option>
        ))}
      </FilterSelect>

      <FilterSelect
        label="Vehicle"
        value={filters.vehicleId}
        onChange={(value) => set('vehicleId', value)}
      >
        <option value="">Any vehicle</option>
        {vehicles.data?.data.map((vehicle) => (
          <option key={vehicle.id} value={vehicle.id}>
            {vehicle.plate}
          </option>
        ))}
      </FilterSelect>

      <FilterSelect
        label="Driver"
        value={filters.driverId}
        onChange={(value) => set('driverId', value)}
      >
        <option value="">Any driver</option>
        {drivers.data?.data.map((driver) => (
          <option key={driver.id} value={driver.id}>
            {driver.firstName} {driver.lastName}
          </option>
        ))}
      </FilterSelect>

      <FilterSelect
        label="Origin"
        value={filters.originLocationId}
        onChange={(value) => set('originLocationId', value)}
      >
        <option value="">Any origin</option>
        {locations.data?.data.map((location) => (
          <option key={location.id} value={location.id}>
            {location.name}
          </option>
        ))}
      </FilterSelect>

      <FilterSelect
        label="Destination"
        value={filters.destinationLocationId}
        onChange={(value) => set('destinationLocationId', value)}
      >
        <option value="">Any destination</option>
        {locations.data?.data.map((location) => (
          <option key={location.id} value={location.id}>
            {location.name}
          </option>
        ))}
      </FilterSelect>

      {dirty && (
        <Button variant="ghost" size="sm" onClick={() => onChange(EMPTY_REPORT_FILTERS)}>
          Clear filters
        </Button>
      )}
    </div>
  )
}
