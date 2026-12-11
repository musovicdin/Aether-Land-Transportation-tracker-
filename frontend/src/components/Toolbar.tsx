import { Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { useId } from 'react'

import { cn } from '../lib/cn'

export function Toolbar({
  search,
  onSearch,
  searchPlaceholder = 'Search…',
  children,
  action,
  className,
}: {
  search: string
  onSearch: (value: string) => void
  searchPlaceholder?: string
  children?: ReactNode
  action?: ReactNode
  className?: string
}) {
  const id = useId()

  return (
    <div className={cn('flex flex-col gap-3 lg:flex-row lg:items-center', className)}>
      <div className="relative w-full lg:max-w-xs">
        <label htmlFor={id} className="sr-only">
          {searchPlaceholder}
        </label>
        <Search
          size={16}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-subtle"
        />
        <input
          id={id}
          type="search"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder={searchPlaceholder}
          className="h-10 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm text-fg placeholder:text-fg-subtle"
        />
      </div>

      {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
      {action && <div className="lg:ml-auto">{action}</div>}
    </div>
  )
}

export function FilterSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
}) {
  const id = useId()

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm whitespace-nowrap text-fg-muted">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 rounded-lg border border-border bg-surface px-2.5 text-sm text-fg"
      >
        {children}
      </select>
    </div>
  )
}
