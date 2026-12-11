import { cn } from '../../lib/cn'

const MAX_SEGMENTS = 8

export function StopProgress({
  completed,
  total,
  className,
}: {
  completed: number
  total: number
  className?: string
}) {
  if (total === 0) {
    return <span className="text-xs text-fg-subtle">No stops</span>
  }

  const done = completed === total
  const fill = done ? 'bg-chart-available' : 'bg-brand-600 dark:bg-brand-400'

  return (
    <div className={cn('min-w-20', className)}>
      <div className="flex gap-[3px]" aria-hidden>
        {total <= MAX_SEGMENTS ? (
          Array.from({ length: total }, (_, index) => (
            <span
              key={index}
              className={cn(
                'h-1.5 flex-1 rounded-full',
                index < completed ? fill : 'bg-border dark:bg-border-strong',
              )}
            />
          ))
        ) : (
          <span className="h-1.5 flex-1 rounded-full bg-border dark:bg-border-strong">
            <span
              className={cn('block h-1.5 rounded-full', fill)}
              style={{ width: `${(completed / total) * 100}%` }}
            />
          </span>
        )}
      </div>
      <p className="mt-1 text-xs whitespace-nowrap text-fg-muted tabular-nums">
        {completed} of {total} served
      </p>
    </div>
  )
}
