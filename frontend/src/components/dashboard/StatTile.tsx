import type { LucideIcon } from 'lucide-react'

import { Card } from '../Card'

export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'neutral',
}: {
  label: string
  value: number
  hint?: string
  icon: LucideIcon
  tone?: 'neutral' | 'alert'
}) {
  const alert = tone === 'alert' && value > 0

  return (
    <Card className="min-w-0">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-fg-muted">{label}</p>
        <Icon
          size={16}
          aria-hidden
          className={alert ? 'shrink-0 text-warning-600' : 'shrink-0 text-fg-subtle'}
        />
      </div>
      <p
        className={
          alert
            ? 'mt-2 text-3xl font-semibold tabular-nums text-warning-700 dark:text-warning-400'
            : 'mt-2 text-3xl font-semibold tabular-nums text-fg-heading'
        }
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-fg-subtle">{hint}</p>}
    </Card>
  )
}
