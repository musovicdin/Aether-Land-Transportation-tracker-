import { Card, CardHeader } from '../Card'
import { TRANSPORT_STATUS_LABELS } from '../../lib/transports'
import type { StatusCount, TransportStatus } from '../../types/transports'

export function StatusDistribution({
  distribution,
}: {
  distribution: StatusCount<TransportStatus>[]
}) {
  const total = distribution.reduce((sum, entry) => sum + entry.count, 0)
  const largest = Math.max(1, ...distribution.map((entry) => entry.count))

  return (
    <Card>
      <CardHeader
        title="Transports by status"
        description={total === 1 ? '1 transport in total' : `${total} transports in total`}
      />

      <ul className="mt-5 space-y-2.5">
        {distribution.map((entry) => {
          const width = (entry.count / largest) * 100

          return (
            <li key={entry.status} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-3">
              <span className="truncate text-xs text-fg-muted">
                {TRANSPORT_STATUS_LABELS[entry.status]}
              </span>

              <span className="h-2 w-full overflow-hidden rounded-sm bg-surface-subtle">
                {entry.count > 0 && (
                  <span
                    className="block h-full rounded-r-[4px] bg-brand-500"
                    style={{ width: `${Math.max(width, 2)}%` }}
                  />
                )}
              </span>

              <span className="text-right text-xs tabular-nums text-fg">
                {entry.count > 0 ? entry.count : <span className="text-fg-subtle">0</span>}
              </span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
