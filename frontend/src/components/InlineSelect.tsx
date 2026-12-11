import { ChevronDown } from 'lucide-react'
import type { SelectHTMLAttributes } from 'react'

import { cn } from '../lib/cn'

export function InlineSelect({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={cn('relative inline-flex items-center', className)}>
      <select
        {...rest}
        className="h-8 cursor-pointer appearance-none rounded-lg border border-border bg-surface pr-7 pl-2.5 text-[13px] font-medium text-fg-heading transition-colors hover:border-border-strong disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-fg-muted disabled:hover:border-border"
      />
      <ChevronDown
        size={14}
        aria-hidden
        className="pointer-events-none absolute right-2 text-fg-muted"
      />
    </span>
  )
}
