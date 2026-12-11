import type { ReactNode } from 'react'

import { cn } from '../lib/cn'

export function Card({
  className,
  padded = true,
  children,
}: {
  className?: string
  padded?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border bg-surface shadow-sm',
        padded && 'p-5 md:p-6',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: string
  description?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <h2 className="text-[15px] leading-6 font-semibold text-fg-heading">{title}</h2>
        {description && <p className="text-xs text-fg-muted">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
