import { cn } from '../lib/cn'
import { humanise } from '../lib/humanise'
import type { StopStatus, TransportStatus } from '../types'

const TONES = {
  neutral: 'bg-surface-subtle text-fg-muted border-border',
  info: 'bg-brand-50 text-brand-700 border-brand-200 dark:bg-brand-900/30 dark:text-brand-200',
  good: 'bg-success-50 text-success-700 border-success-100 dark:bg-success-600/20 dark:text-success-100',
  warn: 'bg-warning-50 text-warning-700 border-warning-100 dark:bg-warning-600/20 dark:text-warning-100',
  bad: 'bg-error-50 text-error-700 border-error-100 dark:bg-error-600/20 dark:text-error-100',
} as const

type Tone = keyof typeof TONES

const TRANSPORT_TONES: Record<TransportStatus, Tone> = {
  draft: 'neutral',
  planned: 'neutral',
  ready_for_dispatch: 'info',
  loading: 'info',
  dispatched: 'info',
  in_transit: 'info',
  arrived: 'info',
  unloading: 'info',
  completed: 'good',
  cancelled: 'bad',
}

const STOP_TONES: Record<StopStatus, Tone> = {
  pending: 'neutral',
  arrived: 'info',
  in_progress: 'warn',
  completed: 'good',
}

export function StatusBadge({
  status,
  kind = 'transport',
  className,
}: {
  status: string
  kind?: 'transport' | 'stop'
  className?: string
}) {
  const tone =
    kind === 'stop'
      ? (STOP_TONES[status as StopStatus] ?? 'neutral')
      : (TRANSPORT_TONES[status as TransportStatus] ?? 'neutral')

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold',
        TONES[tone],
        className,
      )}
    >
      {humanise(status)}
    </span>
  )
}

export function ConditionBadge({ kind, reason }: { kind: 'delay' | 'exception'; reason: string | null }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold',
        kind === 'delay' ? TONES.warn : TONES.bad,
      )}
      title={reason ?? undefined}
    >
      {kind === 'delay' ? 'Delayed' : 'Exception'}
      {reason ? `: ${reason}` : ''}
    </span>
  )
}
