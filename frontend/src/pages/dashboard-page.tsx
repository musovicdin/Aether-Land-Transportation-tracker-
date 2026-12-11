import { Link } from 'react-router'
import { CalendarClock, CheckCircle2, Clock, TriangleAlert, Truck, UserRound } from 'lucide-react'

import { Badge } from '../components/Badge'
import { Card, CardHeader } from '../components/Card'
import { DataTable, type Column } from '../components/DataTable'
import { Expandable } from '../components/Expandable'
import { PageHeader } from '../components/PageHeader'
import { Skeleton } from '../components/Skeleton'
import { AssistantPanel } from '../components/dashboard/AssistantPanel'
import { FleetAvailability } from '../components/dashboard/FleetAvailability'
import { LiveMap } from '../components/map/LiveMap'
import { StatStrip } from '../components/dashboard/StatStrip'
import { StatTile } from '../components/dashboard/StatTile'
import { StatusDistribution } from '../components/dashboard/StatusDistribution'
import { StopProgress } from '../components/transports/StopProgress'
import { TransportReference } from '../components/transports/TransportReference'
import { useAuth } from '../hooks/useAuth'
import { useDashboard } from '../hooks/useDashboard'
import { cn } from '../lib/cn'
import { formatDateTime } from '../lib/datetime'
import {
  EVENT_LABELS,
  TRANSPORT_STATUS_LABELS,
  TRANSPORT_STATUS_TONES,
  describeRoute,
} from '../lib/transports'
import type { DashboardActivity, StatusCount, Transport } from '../types/transports'

const reference = (transport: Transport) => (
  <TransportReference id={transport.id} reference={transport.reference} />
)

const route = (transport: Transport) => (
  <span className="text-fg">{describeRoute(transport.route)}</span>
)

const resource = (transport: Transport) =>
  transport.vehicle || transport.driver ? (
    <div className="leading-tight">
      {transport.vehicle && (
        <p className="font-mono text-xs whitespace-nowrap text-fg-heading">
          {transport.vehicle.plate}
        </p>
      )}
      {transport.driver && (
        <p className="text-xs text-fg-muted">
          {transport.driver.firstName} {transport.driver.lastName}
        </p>
      )}
    </div>
  ) : (
    <span className="text-xs text-fg-subtle">Unassigned</span>
  )

const statusBadge = (transport: Transport) => (
  <div className="flex flex-wrap justify-end gap-1.5">
    {transport.hasException && <Badge tone="error">Exception</Badge>}
    {transport.isDelayed && <Badge tone="warning">Delayed</Badge>}
    <Badge tone={TRANSPORT_STATUS_TONES[transport.status]} dot>
      {TRANSPORT_STATUS_LABELS[transport.status]}
    </Badge>
  </div>
)

function inService(counts: StatusCount<string>[]): number {
  return counts
    .filter((entry) => entry.status !== 'inactive')
    .reduce((sum, entry) => sum + entry.count, 0)
}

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
    <Card padded={false} className="overflow-hidden">
      <div className="px-5 pt-4 pb-3">
        <CardHeader
          title={title}
          description={description}
          action={
            <Link
              to="/transports"
              className="rounded text-[13px] font-medium text-brand-700 hover:text-brand-800 dark:text-brand-300"
            >
              All transports →
            </Link>
          }
        />
      </div>
      {rows.length === 0 ? (
        <p className="border-t border-border-subtle px-5 py-6 text-sm text-fg-muted">{emptyText}</p>
      ) : (
        <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} density="compact" />
      )}
    </Card>
  )
}

type Attention = {
  transport: Transport
  kind: 'exception' | 'delay'
  reason: string | null
}

function needingAttention(active: Transport[], delayed: Transport[]): Attention[] {
  const items: Attention[] = []
  const seen = new Set<string>()

  for (const transport of [...active, ...delayed]) {
    if (seen.has(transport.id)) continue
    seen.add(transport.id)
    if (transport.hasException) {
      items.push({ transport, kind: 'exception', reason: transport.exceptionReason })
    }
    if (transport.isDelayed) {
      items.push({ transport, kind: 'delay', reason: transport.delayReason })
    }
  }

  return items.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'exception' ? -1 : 1))
}

function NeedsAttention({ items }: { items: Attention[] }) {
  return (
    <Card>
      <CardHeader
        title="Needs attention"
        description="Open delays and exceptions on journeys under way."
      />

      {items.length === 0 ? (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-success-25 px-3 py-3 text-sm text-success-700 dark:bg-success-500/10 dark:text-success-400">
          <CheckCircle2 size={16} aria-hidden />
          Nothing delayed or blocked right now.
        </p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {items.map((item) => {
            const exception = item.kind === 'exception'
            return (
              <li key={`${item.transport.id}-${item.kind}`}>
                <Link
                  to={`/transports/${item.transport.id}`}
                  className={cn(
                    'flex gap-3 rounded-xl border p-3 transition-colors',
                    exception
                      ? 'border-error-100 bg-error-25 hover:border-error-200 dark:border-error-500/25 dark:bg-error-500/10'
                      : 'border-warning-100 bg-warning-25 hover:border-warning-200 dark:border-warning-500/25 dark:bg-warning-500/10',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-lg',
                      exception
                        ? 'bg-error-100 text-error-700 dark:bg-error-500/20 dark:text-error-400'
                        : 'bg-warning-100 text-warning-700 dark:bg-warning-500/20 dark:text-warning-400',
                    )}
                  >
                    {exception ? (
                      <TriangleAlert size={15} aria-hidden />
                    ) : (
                      <Clock size={15} aria-hidden />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] text-fg-heading">
                      <span className="font-mono font-medium">{item.transport.reference}</span>
                      {' · '}
                      {exception ? 'Exception' : 'Delayed'}
                    </span>
                    <span className="block text-[13px] text-fg-muted">
                      {item.reason ?? 'No reason given'}
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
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
        <div className="mt-4">
          <Expandable count={activity.length} collapseAfter={6} label="recent activity">
            <ol className="relative flex flex-col gap-4 before:absolute before:top-2 before:bottom-2 before:left-[3px] before:w-px before:bg-border">
              {activity.map((entry) => (
                <li key={entry.id} className="relative flex gap-3 pl-0">
                  <span
                    aria-hidden
                    className="relative mt-1.5 size-[7px] shrink-0 rounded-full bg-brand-600 ring-4 ring-surface dark:bg-brand-400"
                  />
                  <div className="min-w-0 text-[13px]">
                    <p className="text-fg">
                      <TransportReference
                        id={entry.transport.id}
                        reference={entry.transport.reference}
                      />{' '}
                      {EVENT_LABELS[entry.eventType].toLowerCase()}
                    </p>
                    <p className="text-xs text-fg-muted">
                      {entry.actor ? `${entry.actor.firstName} ${entry.actor.lastName} · ` : ''}
                      {formatDateTime(entry.occurredAt, timeZone)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Expandable>
        </div>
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
        <Skeleton className="h-28 rounded-2xl" />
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

      <StatStrip>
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
          hint="In company time"
        />
        <StatTile
          label="Delayed"
          value={metrics.delayed}
          icon={TriangleAlert}
          tone="alert"
          hint="Still in progress"
        />
        <StatTile
          label="Vehicles free"
          value={metrics.availableVehicles}
          icon={Truck}
          outOf={inService(fleet.vehicles)}
        />
        <StatTile
          label="Drivers free"
          value={metrics.availableDrivers}
          icon={UserRound}
          outOf={inService(fleet.drivers)}
        />
      </StatStrip>

      <AssistantPanel />

      <LiveMap timeZone={timeZone} />

      <div className="grid items-start gap-5 xl:grid-cols-3">
        <div className="min-w-0 space-y-5 xl:col-span-2">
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
                header: 'Stops',
                hideBelow: 'sm',
                cell: (row) => (
                  <StopProgress completed={row.route.completedStops} total={row.route.stopCount} />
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

          <StatusDistribution distribution={statusDistribution} />
        </div>

        <div className="min-w-0 space-y-5">
          <NeedsAttention items={needingAttention(activeTransports, delayedTransports)} />
          <FleetAvailability vehicles={fleet.vehicles} drivers={fleet.drivers} />
          <RecentActivity activity={recentActivity} timeZone={timeZone} />
        </div>
      </div>
    </div>
  )
}
