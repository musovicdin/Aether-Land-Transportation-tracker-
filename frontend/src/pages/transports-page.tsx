import { ArrowUp, Package, Pencil, Plus, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'

import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { DataTable, type Column } from '../components/DataTable'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import { FilterSelect, Toolbar } from '../components/Toolbar'
import { StopProgress } from '../components/transports/StopProgress'
import { TransportFormModal } from '../components/transports/TransportFormModal'
import { TransportReference } from '../components/transports/TransportReference'
import { useAuth } from '../hooks/useAuth'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useLocations } from '../hooks/useLocations'
import { useTransports } from '../hooks/useTransports'
import { formatDateTime } from '../lib/datetime'
import {
  TRANSPORT_PRIORITY_LABELS,
  TRANSPORT_PRIORITY_TONES,
  TRANSPORT_STATUS_LABELS,
  TRANSPORT_STATUS_TONES,
  describeCargo,
  describeRoute,
} from '../lib/transports'
import {
  TRANSPORT_PRIORITIES,
  TRANSPORT_STATUSES,
  type Transport,
  type TransportPriority,
  type TransportQuery,
  type TransportStatus,
} from '../types/transports'

const INITIAL: TransportQuery = {
  page: 1,
  pageSize: 10,
  search: '',
  status: '',
  priority: '',
  vehicleId: '',
  driverId: '',
  delayed: '',
  originLocationId: '',
  destinationLocationId: '',
  sort: 'createdAt',
  direction: 'desc',
}

export function TransportsPage() {
  const { hasRole, session } = useAuth()
  const canWrite = hasRole('company_admin', 'dispatcher')
  const timeZone = session?.company.timezone ?? 'UTC'
  const navigate = useNavigate()

  const [query, setQuery] = useState<TransportQuery>(INITIAL)
  const [searchInput, setSearchInput] = useState('')
  const debouncedSearch = useDebouncedValue(searchInput, 300)

  const [editing, setEditing] = useState<Transport | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  const transports = useTransports({ ...query, search: debouncedSearch })

  const locations = useLocations({
    page: 1,
    pageSize: 100,
    search: '',
    locationType: '',
    isActive: '',
    sort: 'name',
    direction: 'asc',
  })

  function handleSearch(value: string) {
    setSearchInput(value)
    setQuery((previous) => (previous.page === 1 ? previous : { ...previous, page: 1 }))
  }

  function patchQuery(changes: Partial<TransportQuery>) {
    setQuery((previous) => ({ ...previous, ...changes, page: changes.page ?? 1 }))
  }

  function openNew() {
    setEditing(null)
    setFormOpen(true)
  }

  const columns: Column<Transport>[] = [
    {
      header: 'Transport',
      cell: (transport) => (
        <div className="min-w-0">
          <TransportReference id={transport.id} reference={transport.reference} />
          <p className="max-w-52 truncate text-xs text-fg-muted">
            {transport.description ?? transport.externalReference ?? '—'}
          </p>
        </div>
      ),
    },
    {
      header: 'Route',
      hideBelow: 'lg',
      cell: (transport) => (
        <div className="min-w-0">
          <p className="mb-1.5 text-fg-heading">{describeRoute(transport.route) ?? 'No stops'}</p>
          {transport.route.stopCount === 0 ? (
            <p className="text-xs text-fg-muted">Add a stop to plan it</p>
          ) : (
            <StopProgress
              completed={transport.route.completedStops}
              total={transport.route.stopCount}
              className="max-w-40"
            />
          )}
        </div>
      ),
    },
    {
      header: 'Vehicle & driver',
      hideBelow: 'md',
      cell: (transport) => (
        <div className="min-w-0">
          {transport.vehicle ? (
            <span className="inline-block rounded-md border border-border px-1.5 py-px font-mono text-xs whitespace-nowrap text-fg-heading">
              {transport.vehicle.plate}
            </span>
          ) : (
            <p className="text-xs text-fg-subtle">No vehicle</p>
          )}
          <p className="mt-1 truncate text-xs text-fg-muted">
            {transport.driver
              ? `${transport.driver.firstName} ${transport.driver.lastName}`
              : 'No driver'}
          </p>
        </div>
      ),
    },
    {
      header: 'Planned departure',
      hideBelow: 'sm',
      cell: (transport) => (
        <div className="min-w-0">
          <p className="whitespace-nowrap text-fg-heading">
            {transport.plannedDepartureAt
              ? formatDateTime(transport.plannedDepartureAt, timeZone)
              : 'Not scheduled'}
          </p>
          <p className="truncate text-xs text-fg-muted">
            {describeCargo(transport) ?? transport.cargoDescription ?? '—'}
          </p>
        </div>
      ),
    },
    {
      header: 'Status',
      cell: (transport) => (
        <div className="flex flex-col items-start gap-1">
          <Badge tone={TRANSPORT_STATUS_TONES[transport.status]} dot>
            {TRANSPORT_STATUS_LABELS[transport.status]}
          </Badge>
          {(transport.isDelayed || transport.hasException || transport.priority !== 'normal') && (
            <div className="flex flex-wrap gap-1">
              {transport.hasException && <Badge tone="error">Exception</Badge>}
              {transport.isDelayed && (
                <Badge tone="warning" icon={<TriangleAlert size={11} aria-hidden className="shrink-0" />}>
                  Delayed
                </Badge>
              )}
              {transport.priority !== 'normal' && (
                <Badge
                  tone={TRANSPORT_PRIORITY_TONES[transport.priority]}
                  icon={<ArrowUp size={11} aria-hidden className="shrink-0" />}
                >
                  {TRANSPORT_PRIORITY_LABELS[transport.priority]}
                </Badge>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      header: 'Actions',
      align: 'right',
      cell: (transport) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="secondary" size="sm" onClick={() => void navigate(`/transports/${transport.id}`)}>
            Open
          </Button>
          {canWrite && transport.status !== 'completed' && transport.status !== 'cancelled' && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Edit ${transport.reference}`}
              icon={<Pencil size={15} aria-hidden />}
              onClick={() => {
                setEditing(transport)
                setFormOpen(true)
              }}
            />
          )}
        </div>
      ),
    },
  ]

  const meta = transports.data?.meta
  const hasFilters = Boolean(
    debouncedSearch ||
      query.status ||
      query.priority ||
      query.delayed ||
      query.originLocationId ||
      query.destinationLocationId,
  )

  return (
    <>
      <PageHeader
        title="Transports"
        description="Every journey this company runs. Status follows the lifecycle; delays and exceptions are flags on top of it."
        action={
          canWrite ? (
            <Button icon={<Plus size={16} aria-hidden />} onClick={openNew}>
              New transport
            </Button>
          ) : undefined
        }
      />

      <Card padded={false}>
        <div className="p-4 md:p-5">
          <Toolbar
            search={searchInput}
            onSearch={handleSearch}
            searchPlaceholder="Search reference or description"
          >
            <FilterSelect
              label="Status"
              value={query.status}
              onChange={(value) => patchQuery({ status: value as TransportStatus | '' })}
            >
              <option value="">All</option>
              {TRANSPORT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {TRANSPORT_STATUS_LABELS[status]}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="Priority"
              value={query.priority}
              onChange={(value) => patchQuery({ priority: value as TransportPriority | '' })}
            >
              <option value="">All</option>
              {TRANSPORT_PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {TRANSPORT_PRIORITY_LABELS[priority]}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="Condition"
              value={query.delayed}
              onChange={(value) => patchQuery({ delayed: value as TransportQuery['delayed'] })}
            >
              <option value="">All</option>
              <option value="true">Delayed only</option>
              <option value="false">On time</option>
            </FilterSelect>

            <FilterSelect
              label="From"
              value={query.originLocationId}
              onChange={(value) => patchQuery({ originLocationId: value })}
            >
              <option value="">Anywhere</option>
              {(locations.data?.data ?? []).map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="To"
              value={query.destinationLocationId}
              onChange={(value) => patchQuery({ destinationLocationId: value })}
            >
              <option value="">Anywhere</option>
              {(locations.data?.data ?? []).map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="Sort"
              highlight={false}
              value={`${query.sort}:${query.direction}`}
              onChange={(value) => {
                const [sort, direction] = value.split(':')
                patchQuery({
                  sort: sort as TransportQuery['sort'],
                  direction: direction as 'asc' | 'desc',
                })
              }}
            >
              <option value="createdAt:desc">Newest first</option>
              <option value="plannedDepartureAt:asc">Departing soonest</option>
              <option value="plannedDepartureAt:desc">Departing latest</option>
              <option value="reference:asc">Reference A–Z</option>
              <option value="status:asc">Status</option>
            </FilterSelect>
          </Toolbar>
        </div>

        <div className="border-t border-border">
          <DataTable
            caption="Company transports"
            columns={columns}
            rows={transports.data?.data ?? []}
            rowKey={(transport) => transport.id}
            isLoading={transports.isPending}
            empty={
              hasFilters ? (
                <EmptyState
                  icon={Package}
                  title="No matching transports"
                  description="Try a different search term or clear the filters."
                />
              ) : (
                <EmptyState
                  icon={Package}
                  title="No transports yet"
                  description="Create the first journey. It starts as a draft, so nothing is committed until you plan it."
                  action={
                    canWrite ? (
                      <Button icon={<Plus size={16} aria-hidden />} onClick={openNew}>
                        New transport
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

      <TransportFormModal
        key={editing?.id ?? 'new'}
        open={formOpen}
        transport={editing}
        timeZone={timeZone}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
        onCreated={(created) => void navigate(`/transports/${created.id}`)}
      />
    </>
  )
}
