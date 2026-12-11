import { useState } from 'react'
import { MapPin, Satellite, Search, TriangleAlert, User as UserIcon, Truck } from 'lucide-react'

import { Badge } from '../components/Badge'
import { Card } from '../components/Card'
import { TransportReference } from '../components/transports/TransportReference'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Skeleton } from '../components/Skeleton'
import { useAuth } from '../hooks/useAuth'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useTransports } from '../hooks/useTransports'
import { formatDateTime } from '../lib/datetime'
import {
  TRANSPORT_STATUS_LABELS,
  TRANSPORT_STATUS_TONES,
  describeRoute,
} from '../lib/transports'
import type { Transport, TransportQuery } from '../types/transports'

const REFETCH_MS = 5_000

const BASE: TransportQuery = {
  page: 1,
  pageSize: 25,
  search: '',
  status: '',
  priority: '',
  vehicleId: '',
  driverId: '',
  delayed: '',
  originLocationId: '',
  destinationLocationId: '',
  sort: 'plannedDepartureAt',
  direction: 'asc',
}

function Times({
  label,
  planned,
  actual,
  timeZone,
}: {
  label: string
  planned: string | null
  actual: string | null
  timeZone: string
}) {
  return (
    <div>
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="mt-0.5 text-sm text-fg">
        {actual ? (
          <span className="font-medium">{formatDateTime(actual, timeZone)}</span>
        ) : (
          <span className="text-fg-muted">not yet</span>
        )}
        {planned && (
          <span className="block text-xs text-fg-subtle">
            planned {formatDateTime(planned, timeZone)}
          </span>
        )}
      </dd>
    </div>
  )
}

function LastPosition({ transport, timeZone }: { transport: Transport; timeZone: string }) {
  const { lastPosition } = transport

  if (!lastPosition) {
    return (
      <p className="flex items-center gap-1.5 text-sm text-fg-muted">
        <MapPin size={14} aria-hidden />
        No position reported
      </p>
    )
  }

  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg">
      <span className="inline-flex items-center gap-1.5">
        {lastPosition.source === 'gps' ? (
          <Satellite size={14} className="text-brand-600 dark:text-brand-300" aria-hidden />
        ) : (
          <UserIcon size={14} className="text-fg-muted" aria-hidden />
        )}
        <span className="font-mono text-xs">
          {lastPosition.latitude}, {lastPosition.longitude}
        </span>
      </span>
      <span className="text-xs text-fg-subtle">
        {lastPosition.source === 'gps' ? 'GPS' : 'reported'} ·{' '}
        {formatDateTime(lastPosition.occurredAt, timeZone)}
      </span>
    </p>
  )
}

function TrackingCard({ transport, timeZone }: { transport: Transport; timeZone: string }) {
  const { route } = transport
  const served = route.stopCount > 0 ? (route.completedStops / route.stopCount) * 100 : 0

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <TransportReference
            id={transport.id}
            reference={transport.reference}
            className="text-base font-semibold"
          />
          <p className="mt-0.5 text-sm text-fg-muted">{describeRoute(transport.route)}</p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {transport.isDelayed && (
            <Badge tone="warning" icon={<TriangleAlert size={12} aria-hidden />}>
              Delayed
            </Badge>
          )}
          {transport.hasException && (
            <Badge tone="error" icon={<TriangleAlert size={12} aria-hidden />}>
              Exception
            </Badge>
          )}
          <Badge tone={TRANSPORT_STATUS_TONES[transport.status]} dot>
            {TRANSPORT_STATUS_LABELS[transport.status]}
          </Badge>
        </div>
      </div>

      <div className="mt-4">
        <LastPosition transport={transport} timeZone={timeZone} />
      </div>

      {route.stopCount > 0 && (
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span>Stops served</span>
            <span>
              {route.completedStops} of {route.stopCount}
              {route.stopCount - route.completedStops > 0 &&
                ` · ${route.stopCount - route.completedStops} remaining`}
            </span>
          </div>
          <div
            className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-border dark:bg-border-strong"
            role="progressbar"
            aria-valuenow={route.completedStops}
            aria-valuemin={0}
            aria-valuemax={route.stopCount}
            aria-label={`${route.completedStops} of ${route.stopCount} stops served`}
          >
            <div
              className={
                route.completedStops === route.stopCount
                  ? 'h-full rounded-full bg-chart-available'
                  : 'h-full rounded-full bg-brand-600 dark:bg-brand-400'
              }
              style={{ width: `${served}%` }}
            />
          </div>
        </div>
      )}

      <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-border-subtle pt-4 sm:grid-cols-4">
        <div>
          <dt className="text-xs text-fg-muted">Vehicle</dt>
          <dd className="mt-0.5 flex items-center gap-1.5 text-sm text-fg">
            {transport.vehicle ? (
              <>
                <Truck size={14} className="text-fg-muted" aria-hidden />
                <span className="font-mono">{transport.vehicle.plate}</span>
              </>
            ) : (
              <span className="text-fg-muted">unassigned</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-fg-muted">Driver</dt>
          <dd className="mt-0.5 text-sm text-fg">
            {transport.driver ? (
              `${transport.driver.firstName} ${transport.driver.lastName}`
            ) : (
              <span className="text-fg-muted">unassigned</span>
            )}
          </dd>
        </div>
        <Times
          label="Departure"
          planned={transport.plannedDepartureAt}
          actual={transport.actualDepartureAt}
          timeZone={timeZone}
        />
        <Times
          label="Arrival"
          planned={transport.plannedArrivalAt}
          actual={transport.actualArrivalAt}
          timeZone={timeZone}
        />
      </dl>
    </Card>
  )
}

export function TrackingPage() {
  const { session } = useAuth()
  const timeZone = session?.company.timezone ?? 'UTC'

  const [searchInput, setSearchInput] = useState('')
  const search = useDebouncedValue(searchInput, 300)

  const transports = useTransports({ ...BASE, search }, REFETCH_MS)

  const shown = (transports.data?.data ?? []).filter(
    (transport) =>
      search.trim() !== '' ||
      (transport.status !== 'completed' && transport.status !== 'cancelled'),
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tracking"
        description="Current status, last reported position and stop progress. Updates every few seconds."
      />

      <div className="relative">
        <Search
          size={16}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-subtle"
          aria-hidden
        />
        <input
          type="search"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder="Search by reference, order number or description"
          aria-label="Search transports"
          className="h-10 w-full rounded-lg border border-border bg-surface pl-9 text-sm text-fg placeholder:text-fg-subtle"
        />
      </div>

      {transports.isPending && (
        <div className="space-y-4">
          <Skeleton className="h-52" />
          <Skeleton className="h-52" />
        </div>
      )}

      {transports.data && shown.length === 0 && (
        <Card padded={false}>
          <EmptyState
            icon={MapPin}
            title={search.trim() ? 'No transports match that search' : 'Nothing under way'}
            description={
              search.trim()
                ? 'Try a reference like TR-2026-0003, or an order number.'
                : 'Completed and cancelled journeys are hidden here — search for one by reference to see it.'
            }
          />
        </Card>
      )}

      {shown.length > 0 && (
        <div className="space-y-4">
          {shown.map((transport) => (
            <TrackingCard key={transport.id} transport={transport} timeZone={timeZone} />
          ))}
        </div>
      )}
    </div>
  )
}
