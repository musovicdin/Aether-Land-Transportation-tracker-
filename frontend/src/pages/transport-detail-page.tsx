import { ArrowLeft, MapPin, Pencil, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'

import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { Card, CardHeader } from '../components/Card'
import { EmptyState } from '../components/EmptyState'
import { Skeleton } from '../components/Skeleton'
import { AssignmentPanel } from '../components/transports/AssignmentPanel'
import { StatusActions } from '../components/transports/StatusActions'
import { StopsPanel } from '../components/transports/StopsPanel'
import { TransportFormModal } from '../components/transports/TransportFormModal'
import { BlockchainPanel } from '../components/transports/BlockchainPanel'
import { TransportTimeline } from '../components/transports/TransportTimeline'
import { useAuth } from '../hooks/useAuth'
import { useTransport } from '../hooks/useTransports'
import { formatDateTime } from '../lib/datetime'
import {
  TRANSPORT_PRIORITY_LABELS,
  TRANSPORT_PRIORITY_TONES,
  TRANSPORT_STATUS_LABELS,
  TRANSPORT_STATUS_TONES,
  describeRoute,
  formatDecimal,
} from '../lib/transports'
import type { Transport } from '../types/transports'

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="mt-0.5 text-sm break-words text-fg">{value ?? '—'}</dd>
    </div>
  )
}

function SchedulePanel({
  transport,
  timeZone,
}: {
  transport: Transport
  timeZone: string
}) {
  const at = (iso: string | null) => (iso ? formatDateTime(iso, timeZone) : null)

  return (
    <Card>
      <CardHeader
        title="Schedule"
        description={`Shown in ${timeZone}. Stored in UTC.`}
      />
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4">
        <Detail label="Planned departure" value={at(transport.plannedDepartureAt)} />
        <Detail label="Actual departure" value={at(transport.actualDepartureAt)} />
        <Detail label="Expected arrival" value={at(transport.plannedArrivalAt)} />
        <Detail label="Actual arrival" value={at(transport.actualArrivalAt)} />
      </dl>
    </Card>
  )
}

export function TransportDetailPage() {
  const { transportId } = useParams()
  const { hasRole, session } = useAuth()
  const canWrite = hasRole('company_admin', 'dispatcher')
  const timeZone = session?.company.timezone ?? 'UTC'

  const transport = useTransport(transportId)
  const [editing, setEditing] = useState(false)

  if (transport.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-64" />
      </div>
    )
  }

  if (!transport.data) {
    return (
      <EmptyState
        icon={MapPin}
        title="Transport not found"
        description="It may have been removed, or it belongs to another company."
        action={
          <Link to="/transports">
            <Button variant="secondary">Back to transports</Button>
          </Link>
        }
      />
    )
  }

  const data = transport.data
  const frozen = data.status === 'completed' || data.status === 'cancelled'

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/transports"
          className="inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg"
        >
          <ArrowLeft size={15} aria-hidden />
          All transports
        </Link>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl font-semibold text-fg-heading">
              {data.reference}
            </h1>
            <Badge tone={TRANSPORT_STATUS_TONES[data.status]} dot>
              {TRANSPORT_STATUS_LABELS[data.status]}
            </Badge>
            {data.priority !== 'normal' && (
              <Badge tone={TRANSPORT_PRIORITY_TONES[data.priority]}>
                {TRANSPORT_PRIORITY_LABELS[data.priority]}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-fg-muted">
            {data.description ?? 'No description'}
          </p>
          {describeRoute(data.route) && (
            <p className="mt-1 flex items-center gap-1.5 text-sm text-fg">
              <MapPin size={14} aria-hidden className="shrink-0 text-fg-subtle" />
              {describeRoute(data.route)}
              <span className="text-fg-muted">
                · {data.route.completedStops}/{data.route.stopCount} served
              </span>
            </p>
          )}
        </div>

        {canWrite && !frozen && (
          <Button
            variant="secondary"
            icon={<Pencil size={15} aria-hidden />}
            onClick={() => setEditing(true)}
          >
            Edit details
          </Button>
        )}
      </div>

      {data.isDelayed && (
        <div className="flex items-start gap-3 rounded-lg bg-warning-50 px-4 py-3 dark:bg-warning-500/15">
          <TriangleAlert
            size={16}
            aria-hidden
            className="mt-0.5 shrink-0 text-warning-600 dark:text-warning-400"
          />
          <p className="text-sm text-warning-700 dark:text-warning-300">
            <span className="font-medium">Delayed.</span> {data.delayReason}
          </p>
        </div>
      )}

      {data.hasException && (
        <div className="flex items-start gap-3 rounded-lg bg-error-50 px-4 py-3 dark:bg-error-500/15">
          <TriangleAlert
            size={16}
            aria-hidden
            className="mt-0.5 shrink-0 text-error-600 dark:text-error-400"
          />
          <p className="text-sm text-error-700 dark:text-error-300">
            <span className="font-medium">Exception.</span> {data.exceptionReason}
          </p>
        </div>
      )}

      {data.cancellationReason && (
        <div className="rounded-lg bg-gray-100 px-4 py-3 dark:bg-gray-800">
          <p className="text-sm text-fg-muted">
            <span className="font-medium text-fg">Cancelled.</span> {data.cancellationReason}
          </p>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader title="General" />
            <dl className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <Detail label="External reference" value={data.externalReference} />
              <Detail label="Priority" value={TRANSPORT_PRIORITY_LABELS[data.priority]} />
              <Detail label="Cargo" value={data.cargoDescription} />
              <Detail
                label="Weight / quantity"
                value={
                  [
                    formatDecimal(data.cargoWeightKg, 'kg'),
                    formatDecimal(data.cargoQuantity, data.cargoUnit ?? 'units'),
                  ]
                    .filter(Boolean)
                    .join(' · ') || null
                }
              />
              <Detail label="Handling" value={data.cargoHandling} />
              <Detail label="Notes" value={data.notes} />
            </dl>
          </Card>

          <SchedulePanel transport={data} timeZone={timeZone} />

          <StopsPanel transport={data} canWrite={canWrite} timeZone={timeZone} />
        </div>

        <div className="space-y-5">
          <StatusActions transport={data} />
          <AssignmentPanel
            key={`${data.vehicle?.id ?? 'none'}-${data.driver?.id ?? 'none'}`}
            transport={data}
            canWrite={canWrite && !frozen}
          />
          <TransportTimeline transportId={data.id} timeZone={timeZone} />
          <BlockchainPanel transportId={data.id} timeZone={timeZone} />
        </div>
      </div>

      <TransportFormModal
        key={data.updatedAt}
        open={editing}
        transport={data}
        timeZone={timeZone}
        onClose={() => setEditing(false)}
      />
    </div>
  )
}
