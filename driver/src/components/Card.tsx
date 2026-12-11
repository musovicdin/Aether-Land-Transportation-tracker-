import type { ReactNode } from 'react'

import { cn } from '../lib/cn'

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={cn(
        'rounded-2xl border border-border bg-surface shadow-xs',
        className,
      )}
    >
      {children}
    </section>
  )
}

export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('p-4', className)}>{children}</div>
}
