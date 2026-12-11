import { useState } from 'react'
import { Clock, Satellite, User as UserIcon } from 'lucide-react'

import { useTransportEvents } from '../../hooks/useTransports'
import { formatDateTime } from '../../lib/datetime'
import {
  DISCREPANCY_LABELS,
  EVENT_LABELS,
  STOP_STATUS_LABELS,
  TRANSPORT_STATUS_LABELS,
  describeOperationCargo,
  formatDuration,
} from '../../lib/transports'
import type {
  DeliveryDiscrepancyType,
  StopStatus,
  TransportEvent,
  TransportStatus,
} from '../../types/transports'
import { Card, CardHeader } from '../Card'
import { Expandable } from '../Expandable'
import { Skeleton } from '../Skeleton'

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null)

function statusLabel(value: string, atStop: boolean): string {
  const label = atStop
    ? STOP_STATUS_LABELS[value as StopStatus]
    : TRANSPORT_STATUS_LABELS[value as TransportStatus]

  return label ?? value
}

function detailOf(event: TransportEvent): string | null {
  const { metadata } = event
  const atStop = event.transportStopId !== null
  const parts: string[] = []

  if (typeof metadata.sequence === 'number') parts.push(`Stop ${metadata.sequence}`)

  const place = text(metadata.locationName)
  if (place) parts.push(place)

  const from = text(metadata.fromStatus)
  const to = text(metadata.toStatus)
  if (from && to) parts.push(`${statusLabel(from, atStop)} → ${statusLabel(to, atStop)}`)

  if (typeof metadata.durationMinutes === 'number') {
    const duration = formatDuration(metadata.durationMinutes)
    if (duration) parts.push(duration)
  }

  const cargo = describeOperationCargo({
    weightKg: text(metadata.weightKg),
    quantity: text(metadata.quantity),
    quantityUnit: text(metadata.quantityUnit),
  })
  if (cargo) parts.push(cargo)

  const discrepancy = text(metadata.discrepancyType)
  if (discrepancy) {
    parts.push(
      `${DISCREPANCY_LABELS[discrepancy as DeliveryDiscrepancyType] ?? 'Discrepancy'} on delivery`,
    )
  }

  const reason = text(metadata.reason) ?? text(metadata.plate) ?? text(metadata.name)
  if (reason) parts.push(reason)

  if (Array.isArray(metadata.fields)) parts.push(`Changed: ${metadata.fields.join(', ')}`)
  if (Array.isArray(metadata.order)) parts.push(metadata.order.join(' → '))

  return parts.length > 0 ? parts.join(' · ') : null
}

export function TransportTimeline({
  transportId,
  timeZone,
}: {
  transportId: string
  timeZone: string
}) {
  const [showPositions, setShowPositions] = useState(false)
  const events = useTransportEvents(transportId, showPositions)
  const hidden = events.data?.meta.hiddenPositions ?? 0

  return (
    <Card>
      <CardHeader
        title="Event timeline"
        description="Append-only. Every entry records who did what, and when."
        action={
          hidden > 0 || showPositions ? (
            <button
              type="button"
              onClick={() => setShowPositions((value) => !value)}
              aria-pressed={showPositions}
              className="rounded-lg text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-300 dark:hover:text-brand-200"
            >
              {showPositions ? 'Hide GPS fixes' : `Show ${hidden} GPS fixes`}
            </button>
          ) : undefined
        }
      />

      {events.isPending && (
        <div className="mt-5 space-y-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      )}

      {events.data && (
        <Expandable count={events.data.data.length} collapseAfter={8} label="Event timeline">
          <ol className="mt-5 space-y-0 pr-1">
            {events.data.data.map((event, index) => {
              const detail = detailOf(event)
              const isLast = index === events.data.data.length - 1

              return (
                <li key={event.id} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span
                      aria-hidden
                      className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-500"
                    />
                    {!isLast && <span aria-hidden className="w-px grow bg-border" />}
                  </div>

                  <div className={isLast ? 'min-w-0 pb-0' : 'min-w-0 pb-5'}>
                    <p className="text-sm font-medium text-fg-heading">
                      {EVENT_LABELS[event.eventType]}
                    </p>
                    {detail && <p className="mt-0.5 text-sm text-fg-muted">{detail}</p>}
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-subtle">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={11} aria-hidden />
                        {formatDateTime(event.occurredAt, timeZone)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {event.source === 'gps' ? (
                          <Satellite size={11} aria-hidden />
                        ) : (
                          <UserIcon size={11} aria-hidden />
                        )}
                        {event.actor
                          ? `${event.actor.firstName} ${event.actor.lastName}`
                          : 'Automatic'}
                      </span>
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        </Expandable>
      )}
    </Card>
  )
}
