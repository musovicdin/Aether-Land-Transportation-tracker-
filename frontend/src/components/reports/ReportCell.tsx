import { TransportReference } from '../transports/TransportReference'

import { Badge } from '../Badge'
import { formatDateTime } from '../../lib/datetime'
import { ENUM_COLUMNS, humanise } from '../../lib/reports'
import {
  TRANSPORT_STATUS_LABELS,
  TRANSPORT_STATUS_TONES,
  formatDuration,
} from '../../lib/transports'
import type { ReportRow } from '../../types/reports'
import type { TransportStatus } from '../../types/transports'

const isTransportStatus = (value: string): value is TransportStatus =>
  Object.hasOwn(TRANSPORT_STATUS_LABELS, value)

const Dash = () => <span className="text-fg-subtle">—</span>

export function ReportCell({
  column,
  row,
  timeZone,
}: {
  column: string
  row: ReportRow
  timeZone: string
}) {
  const value = row[column]

  if (value === null || value === undefined || value === '') return <Dash />

  if (column === 'reference') {
    const id = (row['transportId'] ?? row['id']) as string | undefined
    const label = String(value)

    return id ? (
      <TransportReference id={id} reference={label} />
    ) : (
      <TransportReference id="" reference={label} link={false} />
    )
  }

  if ((column === 'plate' || column === 'vehicle') && typeof value === 'string') {
    return <span className="font-mono text-xs whitespace-nowrap text-fg-heading">{value}</span>
  }

  if (column === 'status' && typeof value === 'string') {
    return isTransportStatus(value) ? (
      <Badge tone={TRANSPORT_STATUS_TONES[value]} dot>
        {TRANSPORT_STATUS_LABELS[value]}
      </Badge>
    ) : (
      <span className="text-fg-muted">{humanise(value)}</span>
    )
  }

  if (column === 'onTime') {
    return value === true ? (
      <Badge tone="success">On time</Badge>
    ) : (
      <Badge tone="warning">Late</Badge>
    )
  }

  if (column === 'minutes' && typeof value === 'number') {
    return <span className="tabular-nums">{formatDuration(value) ?? <Dash />}</span>
  }

  if (column === 'percentage') return <span className="tabular-nums">{String(value)}%</span>

  if (column.endsWith('At') && typeof value === 'string') {
    return <span className="whitespace-nowrap tabular-nums">{formatDateTime(value, timeZone)}</span>
  }

  if (typeof value === 'boolean') return <span>{value ? 'Yes' : 'No'}</span>

  if (typeof value === 'number') return <span className="tabular-nums">{value}</span>

  const text = String(value)

  return <span>{ENUM_COLUMNS.has(column) ? humanise(text) : text}</span>
}
