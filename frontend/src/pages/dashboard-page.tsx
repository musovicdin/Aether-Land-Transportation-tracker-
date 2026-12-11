import { Link } from 'react-router'
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  MapPin,
  TriangleAlert,
  Truck,
  UserRound,
} from 'lucide-react'

import { Badge } from '../components/Badge'
import { Card, CardHeader } from '../components/Card'
import { DataTable, type Column } from '../components/DataTable'
import { PageHeader } from '../components/PageHeader'
import { Skeleton } from '../components/Skeleton'
import { AssistantPanel } from '../components/dashboard/AssistantPanel'
import { FleetAvailability } from '../components/dashboard/FleetAvailability'
import { LiveMap } from '../components/map/LiveMap'
import { StatTile } from '../components/dashboard/StatTile'
import { StatusDistribution } from '../components/dashboard/StatusDistribution'
import { useAuth } from '../hooks/useAuth'
import { useDashboard } from '../hooks/useDashboard'
import { formatDateTime } from '../lib/datetime'
import {
  EVENT_LABELS,
  TRANSPORT_STATUS_LABELS,
  TRANSPORT_STATUS_TONES,
  describeRoute,
} from '../lib/transports'
import type { DashboardActivity, Transport } from '../types/transports'

const reference = (transport: Transport) => (
  <Link
    to={`/transports/${transport.id}`}
    className="rounded font-medium text-fg-heading hover:text-brand-600 dark:hover:text-brand-300"
  >
    {transport.reference}
  </Link>
)

const route = (transport: Transport) => (
  <span className="text-fg-muted">{describeRoute(transport.route)}</span>
)

const resource = (transport: Transport) => (
  <span className="text-fg-muted">
    {[transport.vehicle?.plate, transport.driver && `${transport.driver.firstName} ${transport.driver.lastName}`]
      .filter(Boolean)
      .join(' · ') || 'unassigned'}
  </span>
)

const statusBadge = (transport: Transport) => (
  <Badge tone={TRANSPORT_STATUS_TONES[transport.status]} dot>
    {TRANSPORT_STATUS_LABELS[transport.status]}
  </Badge>
)

function SummaryTable({
  title,
  description,
  rows,
  columns,
  emptyText,
}: {
  title: string
  description: string
  rows: Transport[]
  columns: Column<Transport>[]
  emptyText: string
}) {
  return (
    <Card padded={false}>
      <div className="p-5 pb-0 md:p-6 md:pb-0">
        <CardHeader
          title={title}
          description={description}
          action={
            <Link
              to="/transports"
              className="rounded text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-300"
            >
              All transports
            </Link>
          }
        />
      </div>
      <div className="mt-4">
        {rows.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-fg-muted md:px-6 md:pb-6">{emptyText}</p>
        ) : (
          <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} density="compact" />
        )}
      </div>
    </Card>
  )
}

function RecentActivity({
  activity,
  timeZone,
}: {
  activity: DashboardActivity[]
  timeZone: string
}) {
  return (
    <Card>
      <CardHeader title="Recent activity" description="Across every transport in the company." />

      {activity.length === 0 ? (
        <p className="mt-5 text-sm text-fg-muted">Nothing recorded yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-border">
          {activity.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-2.5">
              <Link
                to={`/transports/${entry.transport.id}`}
                className="rounded text-sm font-medium text-fg-heading hover:text-brand-600 dark:hover:text-brand-300"
              >
                {entry.transport.reference}
              </Link>
              <span className="text-sm text-fg-muted">{EVENT_LABELS[entry.eventType]}</span>
              {entry.actor ? (
                <span className="text-xs text-fg-subtle">
                  by {entry.actor.firstName} {entry.actor.lastName}
                </span>
              ) : null}
              <span className="ml-auto flex items-center gap-1 text-xs whitespace-nowrap text-fg-subtle">
                <Clock size={11} aria-hidden />
                {formatDateTime(entry.occurredAt, timeZone)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function DashboardPage() {
  const { session } = useAuth()
  const dashboard = useDashboard()

  const timeZone = dashboard.data?.timeZone ?? session?.company.timezone ?? 'UTC'

  if (dashboard.isPending) {
    return (
      <div className="space-y-5">
        <PageHeader title="Dashboard" description="Loading this company's operations." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    )
  }

  if (dashboard.error) {
    return (
      <div className="space-y-5">
        <PageHeader title="Dashboard" />
        <Card>
          <p className="text-sm text-error-600 dark:text-error-400">{dashboard.error.message}</p>
        </Card>
      </div>
    )
  }

  const { metrics, statusDistribution, fleet, activeTransports } = dashboard.data
  const { upcomingDepartures, delayedTransports, recentActivity } = dashboard.data

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dashboard"
        description={`${session?.company.name ?? 'Your company'} — operations right now.`}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Active" value={metrics.active} icon={Truck} hint="On the road now" />
        <StatTile
          label="Upcoming"
          value={metrics.upcoming}
          icon={CalendarClock}
          hint="Planned or ready"
        />
        <StatTile
          label="Completed today"
          value={metrics.completedToday}
          icon={CheckCircle2}
          hint={`Company time (${timeZone})`}
        />
        <StatTile
          label="Delayed"
          value={metrics.delayed}
          icon={TriangleAlert}
          tone="alert"
          hint="Still in progress"
        />
        <StatTile label="Vehicles free" value={metrics.availableVehicles} icon={Truck} />
        <StatTile label="Drivers free" value={metrics.availableDrivers} icon={UserRound} />
      </div>

      <AssistantPanel />

      <LiveMap timeZone={timeZone} />

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <SummaryTable
            title="Active transports"
            description="Loading, dispatched, in transit, arrived or unloading."
            rows={activeTransports}
            emptyText="Nothing on the road. Dispatch a planned transport to see it here."
            columns={[
              { header: 'Transport', cell: reference },
              { header: 'Route', cell: route, hideBelow: 'md' },
              { header: 'Vehicle & driver', cell: resource, hideBelow: 'lg' },
              {
                header: 'Position',
                hideBelow: 'lg',
                cell: (row) =>
                  row.lastPosition ? (
                    <span className="inline-flex items-center gap-1 font-mono text-xs text-fg-muted">
                      <MapPin size={11} aria-hidden />
                      {row.lastPosition.latitude}, {row.lastPosition.longitude}
                    </span>
                  ) : (
                    <span className="text-fg-subtle">—</span>
                  ),
              },
              { header: 'Status', cell: statusBadge, align: 'right' },
            ]}
          />

          <SummaryTable
            title="Upcoming departures"
            description="Soonest planned departure first."
            rows={upcomingDepartures}
            emptyText="Nothing scheduled."
            columns={[
              { header: 'Transport', cell: reference },
              { header: 'Route', cell: route, hideBelow: 'md' },
              { header: 'Vehicle & driver', cell: resource, hideBelow: 'lg' },
              {
                header: 'Planned departure',
                align: 'right',
                cell: (row) =>
                  row.plannedDepartureAt ? (
                    <span className="whitespace-nowrap tabular-nums">
                      {formatDateTime(row.plannedDepartureAt, timeZone)}
                    </span>
                  ) : (
                    <span className="text-fg-subtle">not set</span>
                  ),
              },
            ]}
          />

          <SummaryTable
            title="Delayed transports"
            description="Reported delays on journeys still in progress."
            rows={delayedTransports}
            emptyText="No delays reported. "
            columns={[
              { header: 'Transport', cell: reference },
              {
                header: 'Expected arrival',
                hideBelow: 'md',
                cell: (row) =>
                  row.plannedArrivalAt ? (
                    <span className="whitespace-nowrap tabular-nums text-fg-muted">
                      {formatDateTime(row.plannedArrivalAt, timeZone)}
                    </span>
                  ) : (
                    <span className="text-fg-subtle">not set</span>
                  ),
              },
              {
                header: 'Reason',
                cell: (row) => (
                  <span className="text-fg-muted">
                    {row.delayReason ?? <span className="text-fg-subtle">none given</span>}
                  </span>
                ),
              },
              { header: 'Status', cell: statusBadge, align: 'right' },
            ]}
          />
        </div>

        <div className="space-y-5">
          <StatusDistribution distribution={statusDistribution} />
          <FleetAvailability vehicles={fleet.vehicles} drivers={fleet.drivers} />
          <RecentActivity activity={recentActivity} timeZone={timeZone} />
        </div>
      </div>
    </div>
  )
}
