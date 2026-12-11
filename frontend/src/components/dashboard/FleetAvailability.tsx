import { Card, CardHeader } from '../Card'
import type { DriverStatus } from '../../types/drivers'
import type { StatusCount } from '../../types/transports'
import type { VehicleStatus } from '../../types/vehicles'

const SEGMENTS = [
  { key: 'available', label: 'Available', fill: 'bg-chart-available' },
  { key: 'assigned', label: 'On a transport', fill: 'bg-chart-assigned' },
  { key: 'maintenance', label: 'Maintenance', fill: 'bg-chart-maintenance' },
  { key: 'on_leave', label: 'On leave', fill: 'bg-chart-maintenance' },
  { key: 'inactive', label: 'Inactive', fill: 'bg-chart-inactive' },
] as const

function Meter({
  title,
  counts,
}: {
  title: string
  counts: StatusCount<VehicleStatus | DriverStatus>[]
}) {
  const total = counts.reduce((sum, entry) => sum + entry.count, 0)
  const present = SEGMENTS.map((segment) => ({
    ...segment,
    count: counts.find((entry) => entry.status === segment.key)?.count ?? 0,
  })).filter((segment) => segment.count > 0)

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium text-fg-heading">{title}</h3>
        <p className="text-xs text-fg-subtle tabular-nums">
          {total === 0 ? 'none on record' : `${total} in total`}
        </p>
      </div>

      {total > 0 && (
        <>
          <div className="mt-2 flex h-2.5 gap-[2px] overflow-hidden rounded-sm">
            {present.map((segment) => (
              <span
                key={segment.key}
                className={`${segment.fill} first:rounded-l-[4px] last:rounded-r-[4px]`}
                style={{ width: `${(segment.count / total) * 100}%` }}
                title={`${segment.label}: ${segment.count}`}
              />
            ))}
          </div>

          <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
            {present.map((segment) => (
              <li key={segment.key} className="flex items-center gap-1.5 text-xs text-fg-muted">
                <span aria-hidden className={`size-2 shrink-0 rounded-sm ${segment.fill}`} />
                {segment.label}
                <span className="font-medium tabular-nums text-fg">{segment.count}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

export function FleetAvailability({
  vehicles,
  drivers,
}: {
  vehicles: StatusCount<VehicleStatus>[]
  drivers: StatusCount<DriverStatus>[]
}) {
  return (
    <Card>
      <CardHeader
        title="Fleet availability"
        description="“On a transport” is set by assignment, never by hand."
      />
      <div className="mt-5 space-y-6">
        <Meter title="Vehicles" counts={vehicles} />
        <Meter title="Drivers" counts={drivers} />
      </div>
    </Card>
  )
}
