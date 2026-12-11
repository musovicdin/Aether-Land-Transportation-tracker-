import type { LucideIcon } from 'lucide-react'

import { cn } from '../../lib/cn'

export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'neutral',
  outOf,
}: {
  label: string
  value: number
  hint?: string
  icon: LucideIcon
  tone?: 'neutral' | 'alert'
  outOf?: number
}) {
  const alert = tone === 'alert' && value > 0
  const share = outOf ? Math.min(100, Math.round((value / outOf) * 100)) : 0

  return (
    <div
      className={cn(
        'min-w-0 bg-surface px-5 py-4',
        alert && 'bg-warning-25 dark:bg-warning-500/10',
      )}
    >
      <p
        className={cn(
          'flex items-center gap-1.5 text-[12.5px] font-medium',
          alert ? 'text-warning-700 dark:text-warning-400' : 'text-fg-muted',
        )}
      >
        <Icon size={14} aria-hidden className="shrink-0" />
        {label}
      </p>
      <p
        className={cn(
          'mt-1.5 text-[30px] leading-9 font-semibold tracking-[-0.02em] tabular-nums',
          alert ? 'text-warning-700 dark:text-warning-400' : 'text-fg-heading',
        )}
      >
        {value}
        {outOf !== undefined && (
          <span className="text-[15px] font-medium tracking-normal text-fg-muted"> / {outOf}</span>
        )}
      </p>
      {outOf !== undefined ? (
        <div className="mt-2.5 h-1 rounded-full bg-border-subtle" aria-hidden>
          <div className="h-1 rounded-full bg-chart-available" style={{ width: `${share}%` }} />
        </div>
      ) : (
        hint && (
          <p
            className={cn(
              'mt-0.5 text-xs',
              alert ? 'text-warning-700 dark:text-warning-400' : 'text-fg-muted',
            )}
          >
            {hint}
          </p>
        )
      )}
    </div>
  )
}
