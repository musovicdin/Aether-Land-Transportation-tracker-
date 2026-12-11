import { MapPin, Pencil, Plus } from 'lucide-react'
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
import { LocationFormModal } from '../components/locations/LocationFormModal'
import { useAuth } from '../hooks/useAuth'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useLocations, useSetLocationActive } from '../hooks/useLocations'
import { LOCATION_TYPE_LABELS, formatAddress } from '../lib/locations'
import {
  LOCATION_TYPES,
  type Location,
  type LocationQuery,
  type LocationType,
} from '../types/locations'

const INITIAL: LocationQuery = {
  page: 1,
  pageSize: 10,
  search: '',
  locationType: '',
  isActive: '',
  sort: 'name',
  direction: 'asc',
}

export function LocationsPage() {
  const { hasRole } = useAuth()
  const canWrite = hasRole('company_admin', 'dispatcher')

  const [query, setQuery] = useState<LocationQuery>(INITIAL)
  const [searchInput, setSearchInput] = useState('')
  const debouncedSearch = useDebouncedValue(searchInput, 300)

  const [editing, setEditing] = useState<Location | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const locations = useLocations({ ...query, search: debouncedSearch })
  const setActive = useSetLocationActive()

  function handleSearch(value: string) {
    setSearchInput(value)
    setQuery((previous) => (previous.page === 1 ? previous : { ...previous, page: 1 }))
  }

  function patchQuery(changes: Partial<LocationQuery>) {
    setQuery((previous) => ({ ...previous, ...changes, page: changes.page ?? 1 }))
  }

  async function toggleActive(location: Location) {
    setActionError(null)
    try {
      await setActive.mutateAsync({ id: location.id, isActive: !location.isActive })
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : 'Could not update that location.',
      )
    }
  }

  const columns: Column<Location>[] = [
    {
      header: 'Name',
      cell: (location) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-fg-heading">{location.name}</p>
          <p className="truncate text-xs text-fg-muted">{formatAddress(location)}</p>
        </div>
      ),
    },
    {
      header: 'Type',
      hideBelow: 'sm',
      cell: (location) => <Badge>{LOCATION_TYPE_LABELS[location.locationType]}</Badge>,
    },
    {
      header: 'City',
      hideBelow: 'md',
      cell: (location) => <span className="text-sm">{location.city}</span>,
    },
    {
      header: 'Contact',
      hideBelow: 'lg',
      cell: (location) =>
        location.contactName || location.contactPhone ? (
          <div className="min-w-0">
            <p className="truncate text-sm">{location.contactName ?? '—'}</p>
            {location.contactPhone && (
              <p className="truncate text-xs text-fg-muted">{location.contactPhone}</p>
            )}
          </div>
        ) : (
          <span className="text-sm text-fg-subtle">—</span>
        ),
    },
    {
      header: 'Status',
      cell: (location) => (
        <Badge tone={location.isActive ? 'success' : 'gray'} dot>
          {location.isActive ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    ...(canWrite
      ? ([
          {
            header: 'Actions',
            align: 'right',
            cell: (location: Location) => (
              <div className="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Edit ${location.name}`}
                  icon={<Pencil size={15} aria-hidden />}
                  onClick={() => {
                    setEditing(location)
                    setFormOpen(true)
                  }}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={setActive.isPending}
                  onClick={() => void toggleActive(location)}
                >
                  {location.isActive ? 'Deactivate' : 'Reactivate'}
                </Button>
              </div>
            ),
          },
        ] as Column<Location>[])
      : []),
  ]

  const meta = locations.data?.meta
  const hasFilters = Boolean(debouncedSearch || query.locationType || query.isActive)

  return (
    <>
      <PageHeader
        title="Locations"
        description="Reusable pickup and delivery points. Stops on a transport reference these."
        action={
          canWrite ? (
            <Button
              icon={<Plus size={16} aria-hidden />}
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              New location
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
            searchPlaceholder="Search name, city or address"
          >
            <FilterSelect
              label="Type"
              value={query.locationType}
              onChange={(value) => patchQuery({ locationType: value as LocationType | '' })}
            >
              <option value="">All</option>
              {LOCATION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {LOCATION_TYPE_LABELS[type]}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="Status"
              value={query.isActive}
              onChange={(value) => patchQuery({ isActive: value as LocationQuery['isActive'] })}
            >
              <option value="">All</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </FilterSelect>

            <FilterSelect
              label="Sort"
              highlight={false}
              value={`${query.sort}:${query.direction}`}
              onChange={(value) => {
                const [sort, direction] = value.split(':')
                patchQuery({
                  sort: sort as LocationQuery['sort'],
                  direction: direction as 'asc' | 'desc',
                })
              }}
            >
              <option value="name:asc">Name A–Z</option>
              <option value="name:desc">Name Z–A</option>
              <option value="city:asc">City A–Z</option>
              <option value="createdAt:desc">Newest first</option>
            </FilterSelect>
          </Toolbar>
        </div>

        <div className="border-t border-border">
          <DataTable
            caption="Company locations"
            columns={columns}
            rows={locations.data?.data ?? []}
            rowKey={(location) => location.id}
            isLoading={locations.isPending}
            empty={
              hasFilters ? (
                <EmptyState
                  icon={MapPin}
                  title="No matching locations"
                  description="Try a different search term or clear the filters."
                />
              ) : (
                <EmptyState
                  icon={MapPin}
                  title="No locations yet"
                  description="Add the factories, warehouses and delivery points this company ships between."
                  action={
                    canWrite ? (
                      <Button
                        icon={<Plus size={16} aria-hidden />}
                        onClick={() => {
                          setEditing(null)
                          setFormOpen(true)
                        }}
                      >
                        New location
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

      <LocationFormModal
        key={editing?.id ?? 'new'}
        open={formOpen}
        location={editing}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
      />
    </>
  )
}
