import { CheckCircle2, PackageCheck, PackageOpen, TriangleAlert } from 'lucide-react'

import { formatDateTime } from '../../lib/datetime'
import {
  DISCREPANCY_LABELS,
  OPERATION_FINISH_LABELS,
  OPERATION_LABELS,
  OPERATION_START_LABELS,
  describeOperationCargo,
  formatDuration,
} from '../../lib/transports'
import type { CargoOperation, OperationKind, TransportStop } from '../../types/transports'
import { Badge } from '../Badge'
import { Button } from '../Button'

const ICONS: Record<OperationKind, typeof PackageOpen> = {
  loading: PackageOpen,
  unloading: PackageCheck,
}

function OperationTile({
  kind,
  operation,
  timeZone,
  onFinish,
}: {
  kind: OperationKind
  operation: CargoOperation
  timeZone: string
  onFinish: (() => void) | undefined
}) {
  const Icon = ICONS[kind]
  const open = operation.completedAt === null
  const cargo = describeOperationCargo(operation)
  const duration = formatDuration(operation.durationMinutes)
  const responsible = operation.responsible

  return (
    <div className="rounded-xl bg-surface-subtle p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Icon size={14} aria-hidden className="shrink-0 text-fg-muted" />
        <p className="text-sm font-medium text-fg-heading">{OPERATION_LABELS[kind]}</p>

        <Badge tone={open ? 'warning' : 'success'} dot>
          {open ? 'Under way' : 'Completed'}
        </Badge>

        {duration && <span className="text-xs text-fg-muted">{duration}</span>}

        {operation.confirmed && (
          <Badge tone="success">
            {kind === 'unloading' ? 'Delivery confirmed' : 'Confirmed'}
          </Badge>
        )}

        {operation.discrepancyType && (
          <Badge tone="error">{DISCREPANCY_LABELS[operation.discrepancyType]}</Badge>
        )}
      </div>

      <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs">
        <div className="flex gap-1.5">
          <dt className="text-fg-subtle">Started</dt>
          <dd className="text-fg">{formatDateTime(operation.startedAt, timeZone)}</dd>
        </div>
        {operation.completedAt && (
          <div className="flex gap-1.5">
            <dt className="text-fg-subtle">Finished</dt>
            <dd className="text-fg">{formatDateTime(operation.completedAt, timeZone)}</dd>
          </div>
        )}
        {cargo && (
          <div className="flex gap-1.5">
            <dt className="text-fg-subtle">
              {kind === 'unloading' ? 'Delivered' : 'Loaded'}
            </dt>
            <dd className="text-fg">{cargo}</dd>
          </div>
        )}
        {responsible && (
          <div className="flex gap-1.5">
            <dt className="text-fg-subtle">By</dt>
            <dd className="text-fg">
              {responsible.firstName} {responsible.lastName}
            </dd>
          </div>
        )}
      </dl>

      {operation.discrepancyNotes && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-error-700 dark:text-error-400">
          <TriangleAlert size={12} aria-hidden className="mt-0.5 shrink-0" />
          {operation.discrepancyNotes}
        </p>
      )}

      {operation.notes && <p className="mt-1.5 text-xs text-fg-muted">{operation.notes}</p>}

      {onFinish && (
        <Button
          size="sm"
          variant="secondary"
          className="mt-3"
          icon={<CheckCircle2 size={15} aria-hidden />}
          onClick={onFinish}
        >
          {OPERATION_FINISH_LABELS[kind]}
        </Button>
      )}
    </div>
  )
}

export function StopCargo({
  stop,
  editable,
  timeZone,
  onRecord,
}: {
  stop: TransportStop
  editable: boolean
  timeZone: string
  onRecord: (kind: OperationKind, operation: CargoOperation | null) => void
}) {
  const recorded = stop.allowedOperations.filter((kind) => stop[kind] !== null)
  const missing = stop.allowedOperations.filter((kind) => stop[kind] === null)

  if (recorded.length === 0 && (!editable || missing.length === 0)) return null

  return (
    <div className="mt-3 space-y-2">
      {recorded.map((kind) => {
        const operation = stop[kind]
        if (!operation) return null

        return (
          <OperationTile
            key={kind}
            kind={kind}
            operation={operation}
            timeZone={timeZone}
            onFinish={
              editable && operation.completedAt === null
                ? () => onRecord(kind, operation)
                : undefined
            }
          />
        )
      })}

      {editable && missing.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {missing.map((kind) => (
            <Button
              key={kind}
              size="sm"
              variant="secondary"
              icon={
                kind === 'loading' ? (
                  <PackageOpen size={15} aria-hidden />
                ) : (
                  <PackageCheck size={15} aria-hidden />
                )
              }
              onClick={() => onRecord(kind, null)}
            >
              {OPERATION_START_LABELS[kind]}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
