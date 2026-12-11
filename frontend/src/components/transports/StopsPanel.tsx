import { ArrowDown, ArrowUp, MapPin, Pencil, Plus, Route, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { ApiError } from '../../api'
import {
  useRemoveStop,
  useReorderStops,
  useSetStopStatus,
  useStops,
} from '../../hooks/useStops'
import { formatDateTime } from '../../lib/datetime'
import {
  STOP_STATUS_LABELS,
  STOP_STATUS_TONES,
  STOP_TRANSITION_LABELS,
  STOP_TYPE_LABELS,
} from '../../lib/transports'
import type {
  AdvanceableStopStatus,
  CargoOperation,
  OperationKind,
  Transport,
  TransportStop,
} from '../../types/transports'
import { Badge } from '../Badge'
import { Button } from '../Button'
import { Card, CardHeader } from '../Card'
import { EmptyState } from '../EmptyState'
import { Skeleton } from '../Skeleton'
import { CargoOperationModal } from './CargoOperationModal'
import { StopCargo } from './StopCargo'
import { StopFormModal } from './StopFormModal'

function hasOpenWork(stop: TransportStop): boolean {
  return stop.allowedOperations.some((kind) => stop[kind]?.completedAt === null)
}

export function StopsPanel({
  transport,
  canWrite,
  timeZone,
}: {
  transport: Transport
  canWrite: boolean
  timeZone: string
}) {
  const stops = useStops(transport.id)
  const reorder = useReorderStops(transport.id)
  const remove = useRemoveStop(transport.id)
  const setStatus = useSetStopStatus(transport.id)

  const [editing, setEditing] = useState<TransportStop | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [recording, setRecording] = useState<{
    stop: TransportStop
    kind: OperationKind
    operation: CargoOperation | null
  } | null>(null)

  const rows = stops.data ?? []
  const frozen = transport.status === 'completed' || transport.status === 'cancelled'
  const editable = canWrite && !frozen

  async function run(action: () => Promise<unknown>, fallback: string) {
    setError(null)
    try {
      await action()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : fallback)
    }
  }

  function move(index: number, delta: number) {
    const next = [...rows]
    const target = index + delta
    if (target < 0 || target >= next.length) return

    const moved = next[index]
    const displaced = next[target]
    if (!moved || !displaced) return

    next[index] = displaced
    next[target] = moved

    void run(
      () => reorder.mutateAsync(next.map((stop) => stop.id)),
      'Could not reorder the route.',
    )
  }

  const busy = reorder.isPending || remove.isPending || setStatus.isPending

  return (
    <Card padded={false}>
      <div className="p-5 md:p-6">
        <CardHeader
          title="Route & stops"
          description={
            frozen
              ? 'Part of the record now — the route of a finished transport does not change.'
              : 'Served in order. Record loading and unloading here as the work happens.'
          }
          action={
            editable ? (
              <Button
                size="sm"
                icon={<Plus size={15} aria-hidden />}
                onClick={() => {
                  setEditing(null)
                  setFormOpen(true)
                }}
              >
                Add stop
              </Button>
            ) : undefined
          }
        />

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg bg-error-50 px-3 py-2.5 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400"
          >
            {error}
          </p>
        )}

        {transport.route.stopCount > 0 && (
          <p className="mt-4 text-sm text-fg-muted">
            {transport.route.completedStops} of {transport.route.stopCount} stops served
          </p>
        )}
      </div>

      {stops.isPending && (
        <div className="space-y-3 px-5 pb-5 md:px-6">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      )}

      {stops.data && rows.length === 0 && (
        <div className="border-t border-border px-5 py-8 md:px-6">
          <EmptyState
            icon={Route}
            title="No stops yet"
            description="A transport needs at least one stop before it can be planned."
            action={
              editable ? (
                <Button
                  icon={<Plus size={16} aria-hidden />}
                  onClick={() => {
                    setEditing(null)
                    setFormOpen(true)
                  }}
                >
                  Add the first stop
                </Button>
              ) : undefined
            }
          />
        </div>
      )}

      {rows.length > 0 && (
        <ol className="border-t border-border">
          {rows.map((stop, index) => (
            <li
              key={stop.id}
              className="flex flex-wrap items-start gap-4 border-b border-border px-5 py-4 last:border-b-0 md:px-6"
            >
              <span
                aria-hidden
                className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-hover text-xs font-semibold text-fg"
              >
                {stop.sequence}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-fg-heading">
                    {stop.location?.name ?? 'Unknown location'}
                  </p>
                  <Badge tone={STOP_STATUS_TONES[stop.status]} dot>
                    {STOP_STATUS_LABELS[stop.status]}
                  </Badge>
                  <Badge tone="gray">{STOP_TYPE_LABELS[stop.stopType]}</Badge>
                  {stop.location && !stop.location.isActive && (
                    <Badge tone="warning">Location deactivated</Badge>
                  )}
                </div>

                <p className="mt-0.5 flex items-center gap-1 text-xs text-fg-muted">
                  <MapPin size={11} aria-hidden className="shrink-0" />
                  {stop.location ? `${stop.location.addressLine}, ${stop.location.city}` : '—'}
                </p>

                <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs">
                  {stop.plannedArrivalAt && (
                    <div className="flex gap-1.5">
                      <dt className="text-fg-subtle">Planned</dt>
                      <dd className="text-fg-muted">
                        {formatDateTime(stop.plannedArrivalAt, timeZone)}
                      </dd>
                    </div>
                  )}
                  {stop.actualArrivalAt && (
                    <div className="flex gap-1.5">
                      <dt className="text-fg-subtle">Arrived</dt>
                      <dd className="text-fg">{formatDateTime(stop.actualArrivalAt, timeZone)}</dd>
                    </div>
                  )}
                  {stop.actualDepartureAt && (
                    <div className="flex gap-1.5">
                      <dt className="text-fg-subtle">Left</dt>
                      <dd className="text-fg">
                        {formatDateTime(stop.actualDepartureAt, timeZone)}
                      </dd>
                    </div>
                  )}
                </dl>

                {stop.notes && <p className="mt-2 text-xs text-fg-muted">{stop.notes}</p>}

                <StopCargo
                  stop={stop}
                  editable={editable}
                  timeZone={timeZone}
                  onRecord={(kind, operation) => setRecording({ stop, kind, operation })}
                />

                {canWrite && !frozen && stop.allowedTransitions.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {stop.allowedTransitions.map((status) => (
                      <Button
                        key={status}
                        size="sm"
                        variant="secondary"
                        disabled={busy || (status === 'completed' && hasOpenWork(stop))}
                        title={
                          status === 'completed' && hasOpenWork(stop)
                            ? 'Finish the loading or unloading at this stop first.'
                            : undefined
                        }
                        onClick={() =>
                          void run(
                            () =>
                              setStatus.mutateAsync({
                                stopId: stop.id,
                                status: status as AdvanceableStopStatus,
                              }),
                            'Could not update the stop.',
                          )
                        }
                      >
                        {STOP_TRANSITION_LABELS[status]}
                      </Button>
                    ))}
                  </div>
                )}
              </div>

              {editable && (
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Move stop ${stop.sequence} earlier`}
                    icon={<ArrowUp size={15} aria-hidden />}
                    disabled={index === 0 || busy}
                    onClick={() => move(index, -1)}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Move stop ${stop.sequence} later`}
                    icon={<ArrowDown size={15} aria-hidden />}
                    disabled={index === rows.length - 1 || busy}
                    onClick={() => move(index, 1)}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Edit stop ${stop.sequence}`}
                    icon={<Pencil size={15} aria-hidden />}
                    onClick={() => {
                      setEditing(stop)
                      setFormOpen(true)
                    }}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove stop ${stop.sequence}`}
                    icon={<Trash2 size={15} aria-hidden />}
                    disabled={stop.status !== 'pending' || busy}
                    onClick={() =>
                      void run(() => remove.mutateAsync(stop.id), 'Could not remove the stop.')
                    }
                  />
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      {recording && (
        <CargoOperationModal
          key={`${recording.stop.id}-${recording.kind}-${recording.operation?.id ?? 'new'}`}
          open
          transportId={transport.id}
          stopId={recording.stop.id}
          stopSequence={recording.stop.sequence}
          kind={recording.kind}
          operation={recording.operation}
          timeZone={timeZone}
          onClose={() => setRecording(null)}
        />
      )}

      {formOpen && (
        <StopFormModal
          key={editing?.id ?? 'new'}
          open={formOpen}
          transportId={transport.id}
          stop={editing}
          timeZone={timeZone}
          onClose={() => {
            setFormOpen(false)
            setEditing(null)
          }}
        />
      )}
    </Card>
  )
}
