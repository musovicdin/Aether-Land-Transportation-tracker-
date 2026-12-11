import { Pencil, Plus, Truck } from 'lucide-react'
import { useState } from 'react'

import { ApiError } from '../api'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { DataTable, type Column } from '../components/DataTable'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import { FilterSelect, Toolbar } from '../components/Toolbar'
import { VehicleFormModal } from '../components/vehicles/VehicleFormModal'
import { useAuth } from '../hooks/useAuth'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useSetVehicleStatus, useVehicles } from '../hooks/useVehicles'
import {
  VEHICLE_STATUS_LABELS,
  VEHICLE_STATUS_TONES,
  VEHICLE_TYPE_LABELS,
  describeVehicle,
  formatCapacity,
} from '../lib/vehicles'
import {
  USER_SETTABLE_VEHICLE_STATUSES,
  VEHICLE_STATUSES,
  VEHICLE_TYPES,
  type UserSettableVehicleStatus,
  type Vehicle,
  type VehicleQuery,
  type VehicleStatus,
  type VehicleType,
} from '../types/vehicles'

const INITIAL: VehicleQuery = {
  page: 1,
  pageSize: 10,
  search: '',
  vehicleType: '',
  status: '',
  sort: 'plate',
  direction: 'asc',
}

export function VehiclesPage() {
  const { hasRole } = useAuth()
  const canWrite = hasRole('company_admin', 'dispatcher')

  const [query, setQuery] = useState<VehicleQuery>(INITIAL)
  const [searchInput, setSearchInput] = useState('')
  const debouncedSearch = useDebouncedValue(searchInput, 300)

  const [editing, setEditing] = useState<Vehicle | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const vehicles = useVehicles({ ...query, search: debouncedSearch })
  const setStatus = useSetVehicleStatus()

  function handleSearch(value: string) {
    setSearchInput(value)
    setQuery((previous) => (previous.page === 1 ? previous : { ...previous, page: 1 }))
  }

  function patchQuery(changes: Partial<VehicleQuery>) {
    setQuery((previous) => ({ ...previous, ...changes, page: changes.page ?? 1 }))
  }

  async function changeStatus(vehicle: Vehicle, status: UserSettableVehicleStatus) {
    setActionError(null)
    try {
      await setStatus.mutateAsync({ id: vehicle.id, status })
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : 'Could not change that vehicle’s status.',
      )
    }
  }

  const columns: Column<Vehicle>[] = [
    {
      header: 'Vehicle',
      cell: (vehicle) => (
        <div className="min-w-0">
          <p className="truncate font-mono text-sm font-semibold text-fg-heading">
            {vehicle.plate}
          </p>
          <p className="truncate text-xs text-fg-muted">{describeVehicle(vehicle)}</p>
        </div>
      ),
    },
    {
      header: 'Type',
      hideBelow: 'sm',
      cell: (vehicle) => <Badge>{VEHICLE_TYPE_LABELS[vehicle.vehicleType]}</Badge>,
    },
    {
      header: 'Capacity',
      hideBelow: 'md',
      align: 'right',
      cell: (vehicle) => {
        const weight = formatCapacity(vehicle.capacityWeightKg, 'kg')
        const volume = formatCapacity(vehicle.capacityVolumeM3, 'm³')

        if (!weight && !volume) return <span className="text-sm text-fg-subtle">—</span>

        return (
          <div className="min-w-0" data-numeric>
            {weight && <p className="text-sm">{weight}</p>}
            {volume && <p className="text-xs text-fg-muted">{volume}</p>}
          </div>
        )
      },
    },
    {
      header: 'Status',
      cell: (vehicle) => (
        <Badge tone={VEHICLE_STATUS_TONES[vehicle.status]} dot>
          {VEHICLE_STATUS_LABELS[vehicle.status]}
        </Badge>
      ),
    },
    ...(canWrite
      ? ([
          {
            header: 'Actions',
            align: 'right',
            cell: (vehicle: Vehicle) => (
              <div className="flex items-center justify-end gap-2">
                <select
                  value={vehicle.status === 'assigned' ? '' : vehicle.status}
                  aria-label={`Status for ${vehicle.plate}`}
                  disabled={vehicle.status === 'assigned' || setStatus.isPending}
                  onChange={(event) =>
                    void changeStatus(vehicle, event.target.value as UserSettableVehicleStatus)
                  }
                  className="h-9 rounded-lg border border-border bg-surface px-2 text-sm text-fg disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {vehicle.status === 'assigned' && (
                    <option value="">{VEHICLE_STATUS_LABELS.assigned}</option>
                  )}
                  {USER_SETTABLE_VEHICLE_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {VEHICLE_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Edit ${vehicle.plate}`}
                  icon={<Pencil size={15} aria-hidden />}
                  onClick={() => {
                    setEditing(vehicle)
                    setFormOpen(true)
                  }}
                />
              </div>
            ),
          },
        ] as Column<Vehicle>[])
      : []),
  ]

  const meta = vehicles.data?.meta
  const hasFilters = Boolean(debouncedSearch || query.vehicleType || query.status)

  return (
    <>
      <PageHeader
        title="Vehicles"
        description="The company fleet. Availability here determines what a transport can be assigned."
        action={
          canWrite ? (
            <Button
              icon={<Plus size={16} aria-hidden />}
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              New vehicle
            </Button>
          ) : undefined
        }
      />

      {actionError && (
        <p
          role="alert"
          className="mb-4 rounded-lg bg-error-50 px-4 py-3 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400"
        >
          {actionError}
        </p>
      )}

      <Card padded={false}>
        <div className="p-4 md:p-5">
          <Toolbar
            search={searchInput}
            onSearch={handleSearch}
            searchPlaceholder="Search plate, brand or model"
          >
            <FilterSelect
              label="Type"
              value={query.vehicleType}
              onChange={(value) => patchQuery({ vehicleType: value as VehicleType | '' })}
            >
              <option value="">All</option>
              {VEHICLE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {VEHICLE_TYPE_LABELS[type]}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="Status"
              value={query.status}
              onChange={(value) => patchQuery({ status: value as VehicleStatus | '' })}
            >
              <option value="">All</option>
              {VEHICLE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {VEHICLE_STATUS_LABELS[status]}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="Sort"
              value={`${query.sort}:${query.direction}`}
              onChange={(value) => {
                const [sort, direction] = value.split(':')
                patchQuery({
                  sort: sort as VehicleQuery['sort'],
                  direction: direction as 'asc' | 'desc',
                })
              }}
            >
              <option value="plate:asc">Plate A–Z</option>
              <option value="plate:desc">Plate Z–A</option>
              <option value="status:asc">Status</option>
              <option value="createdAt:desc">Newest first</option>
            </FilterSelect>
          </Toolbar>
        </div>

        <div className="border-t border-border">
          <DataTable
            caption="Company vehicles"
            columns={columns}
            rows={vehicles.data?.data ?? []}
            rowKey={(vehicle) => vehicle.id}
            isLoading={vehicles.isPending}
            empty={
              hasFilters ? (
                <EmptyState
                  icon={Truck}
                  title="No matching vehicles"
                  description="Try a different search term or clear the filters."
                />
              ) : (
                <EmptyState
                  icon={Truck}
                  title="No vehicles yet"
                  description="Add the trucks and vans this company operates."
                  action={
                    canWrite ? (
                      <Button
                        icon={<Plus size={16} aria-hidden />}
                        onClick={() => {
                          setEditing(null)
                          setFormOpen(true)
                        }}
                      >
                        New vehicle
                      </Button>
                    ) : undefined
                  }
                />
              )
            }
          />
        </div>

        {meta && (
          <Pagination
            page={meta.page}
            totalPages={meta.totalPages}
            total={meta.total}
            pageSize={meta.pageSize}
            onChange={(page) => setQuery((previous) => ({ ...previous, page }))}
          />
        )}
      </Card>

      <VehicleFormModal
        key={editing?.id ?? 'new'}
        open={formOpen}
        vehicle={editing}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
      />
    </>
  )
}
