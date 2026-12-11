import { AlertTriangle, Clock, Package, Truck } from 'lucide-react'
import { useState } from 'react'

import { formatDateTime } from '../lib/datetime'
import type { DriverSettableStatus, DriverStopStatus, DriverTransport } from '../types'
import { Button } from './Button'
import { Card, CardBody } from './Card'
import { ConditionBadge, StatusBadge } from './StatusBadge'
import { StopList } from './StopList'

const STATUS_LABELS: Record<DriverSettableStatus, string> = {
  in_transit: 'Start driving',
  arrived: 'Arrived',
  loading: 'Start loading',
  unloading: 'Start unloading',
  completed: 'Finish transport',
}

export function TransportCard({
  transport,
  timeZone,
  isBusy,
  onStatus,
  onStopStatus,
  onReport,
}: {
  transport: DriverTransport
  timeZone: string
  isBusy: boolean
  onStatus: (status: DriverSettableStatus) => void
  onStopStatus: (stopId: string, status: DriverStopStatus) => void
  onReport: (kind: 'delay' | 'exception') => void
}) {
  const [showCargo, setShowCargo] = useState(false)

  const hasCargo =
    transport.cargoDescription ||
    transport.cargoWeightKg ||
    transport.cargoQuantity ||
    transport.cargoHandling

  return (
    <Card>
      <CardBody className="space-y-4">
        <header className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="tabular text-lg font-bold text-fg-heading">{transport.reference}</h2>
            <StatusBadge status={transport.status} />
          </div>

          {transport.isDelayed || transport.hasException ? (
            <div className="flex flex-wrap gap-2">
              {transport.isDelayed ? (
                <ConditionBadge kind="delay" reason={transport.delayReason} />
              ) : null}
              {transport.hasException ? (
                <ConditionBadge kind="exception" reason={transport.exceptionReason} />
              ) : null}
            </div>
          ) : null}

          <dl className="space-y-1 text-sm">
            {transport.vehicle ? (
              <div className="flex items-center gap-1.5 text-fg-muted">
                <Truck className="size-3.5 shrink-0" aria-hidden="true" />
                <dt className="sr-only">Vehicle</dt>
                <dd className="tabular font-semibold text-fg">{transport.vehicle.plate}</dd>
                {transport.vehicle.brand ? <dd>· {transport.vehicle.brand}</dd> : null}
              </div>
            ) : null}

            <div className="flex items-start gap-1.5 text-fg-muted">
              <Clock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <div>
                <dt className="sr-only">Planned departure</dt>
                <dd>Planned {formatDateTime(transport.plannedDepartureAt, timeZone)}</dd>
                {transport.actualDepartureAt ? (
                  <>
                    <dt className="sr-only">Actual departure</dt>
                    <dd className="text-fg">
                      Left {formatDateTime(transport.actualDepartureAt, timeZone)}
                    </dd>
                  </>
                ) : null}
              </div>
            </div>
          </dl>
        </header>

        {hasCargo ? (
          <div className="rounded-xl border border-border bg-surface-subtle">
            <button
              type="button"
              onClick={() => setShowCargo((open) => !open)}
              aria-expanded={showCargo}
              className="flex min-h-touch w-full items-center gap-2 px-3 text-left text-sm font-semibold text-fg-heading"
            >
              <Package className="size-4 shrink-0" aria-hidden="true" />
              Cargo
              <span className="ml-auto text-fg-muted">{showCargo ? 'Hide' : 'Show'}</span>
            </button>
            {showCargo ? (
              <dl className="space-y-1 px-3 pb-3 text-sm text-fg-muted">
                {transport.cargoDescription ? <dd>{transport.cargoDescription}</dd> : null}
                {transport.cargoWeightKg ? <dd>{transport.cargoWeightKg} kg</dd> : null}
                {transport.cargoQuantity ? (
                  <dd>
                    {transport.cargoQuantity} {transport.cargoUnit ?? ''}
                  </dd>
                ) : null}
                {transport.cargoHandling ? (
                  <dd className="font-semibold text-fg">{transport.cargoHandling}</dd>
                ) : null}
              </dl>
            ) : null}
          </div>
        ) : null}

        {transport.stops.length > 0 ? (
          <div>
            <h3 className="mb-3 text-xs font-bold tracking-wide text-fg-subtle uppercase">
              Route · {transport.stops.filter((s) => s.status === 'completed').length} of{' '}
              {transport.stops.length} done
            </h3>
            <StopList
              stops={transport.stops}
              timeZone={timeZone}
              isBusy={isBusy}
              onAdvance={onStopStatus}
            />
          </div>
        ) : (
          <p className="text-sm text-fg-muted">
            No stops on this transport yet — your dispatcher is still planning it.
          </p>
        )}

        {transport.allowedStatuses.length > 0 ? (
          <div className="space-y-2 border-t border-border pt-4">
            <h3 className="text-xs font-bold tracking-wide text-fg-subtle uppercase">
              This transport
            </h3>
            {transport.allowedStatuses.map((status) => (
              <Button
                key={status}
                size="lg"
                variant={status === 'completed' ? 'primary' : 'secondary'}
                disabled={isBusy}
                onClick={() => onStatus(status)}
              >
                {STATUS_LABELS[status]}
              </Button>
            ))}
          </div>
        ) : null}

        <div className="flex gap-2 border-t border-border pt-4">
          <Button
            variant="ghost"
            className="flex-1 gap-1.5 px-2 text-xs whitespace-nowrap"
            disabled={isBusy || transport.isDelayed}
            onClick={() => onReport('delay')}
          >
            <Clock className="size-4 shrink-0" aria-hidden="true" />
            {transport.isDelayed ? 'Delay reported' : 'Report delay'}
          </Button>
          <Button
            variant="ghost"
            className="flex-1 gap-1.5 px-2 text-xs whitespace-nowrap"
            disabled={isBusy || transport.hasException}
            onClick={() => onReport('exception')}
          >
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            {transport.hasException ? 'Problem reported' : 'Report problem'}
          </Button>
        </div>
      </CardBody>
    </Card>
  )
}
