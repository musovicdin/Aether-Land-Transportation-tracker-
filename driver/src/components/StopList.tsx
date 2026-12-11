import { Check, MapPin, Phone } from 'lucide-react'

import { cn } from '../lib/cn'
import { formatDateTime } from '../lib/datetime'
import { humanise } from '../lib/humanise'
import type { DriverStop, DriverStopStatus } from '../types'
import { Button } from './Button'
import { StatusBadge } from './StatusBadge'

const STOP_ACTION_LABELS: Record<DriverStopStatus, string> = {
  arrived: "I'm here",
  completed: 'Done here',
}

export function StopList({
  stops,
  timeZone,
  isBusy,
  onAdvance,
}: {
  stops: DriverStop[]
  timeZone: string
  isBusy: boolean
  onAdvance: (stopId: string, status: DriverStopStatus) => void
}) {
  return (
    <ol className="space-y-0">
      {stops.map((stop, index) => {
        const isDone = stop.status === 'completed'
        const isLast = index === stops.length - 1

        return (
          <li key={stop.id} className="relative flex gap-3 pb-4">
            {!isLast ? (
              <span
                aria-hidden="true"
                className="absolute top-8 left-[0.9375rem] h-full w-0.5 bg-border"
              />
            ) : null}

            <span
              className={cn(
                'relative z-10 mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold',
                isDone
                  ? 'border-success-600 bg-success-600 text-white'
                  : 'border-border-strong bg-surface text-fg-muted',
              )}
            >
              {isDone ? (
                <>
                  <Check className="size-4" aria-hidden="true" />
                  <span className="sr-only">Completed:</span>
                </>
              ) : (
                stop.sequence
              )}
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-fg-heading">{stop.location.name}</h3>
                <StatusBadge status={stop.status} kind="stop" />
              </div>

              <p className="mt-0.5 text-sm text-fg-muted">
                {humanise(stop.stopType)}
                {stop.location.city ? ` · ${stop.location.city}` : ''}
              </p>

              {stop.location.addressLine ? (
                <p className="mt-1 flex items-start gap-1.5 text-sm text-fg-muted">
                  <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  {stop.location.addressLine}
                </p>
              ) : null}

              {stop.location.contactPhone ? (
                <a
                  href={`tel:${stop.location.contactPhone}`}
                  className="mt-1 inline-flex min-h-touch items-center gap-1.5 text-sm font-semibold text-brand-600"
                >
                  <Phone className="size-3.5" aria-hidden="true" />
                  {stop.location.contactName ?? 'Call site'}
                </a>
              ) : null}

              {stop.plannedArrivalAt ? (
                <p className="mt-1 text-xs text-fg-subtle">
                  Planned arrival {formatDateTime(stop.plannedArrivalAt, timeZone)}
                </p>
              ) : null}

              {stop.allowedStatuses.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {stop.allowedStatuses.map((next) => (
                    <Button
                      key={next}
                      variant={next === 'completed' ? 'primary' : 'secondary'}
                      disabled={isBusy}
                      onClick={() => onAdvance(stop.id, next)}
                    >
                      {STOP_ACTION_LABELS[next]}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
