import { ChevronDown, Search } from 'lucide-react'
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
          className="h-9 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-[13px] text-fg transition-colors placeholder:text-fg-subtle hover:border-border-strong"
        />
      </div>

      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      {action && <div className="lg:ml-auto">{action}</div>}
    </div>
  )
}

export function FilterSelect({
  label,
  value,
  onChange,
  highlight = value !== '',
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  highlight?: boolean
  children: ReactNode
}) {
  const id = useId()

  return (
    <div
      className={cn(
        'relative flex h-9 items-center rounded-lg border text-[13px] transition-colors',
        highlight
          ? 'border-brand-200 bg-brand-50 text-brand-800 dark:border-brand-500/40 dark:bg-brand-500/15 dark:text-brand-200'
          : 'border-border bg-surface text-fg hover:border-border-strong',
      )}
    >
      <label
        htmlFor={id}
        className={cn(
          'pl-3 whitespace-nowrap',
          highlight ? 'text-brand-700 dark:text-brand-300' : 'text-fg-muted',
        )}
      >
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-full max-w-48 cursor-pointer appearance-none truncate rounded-lg bg-transparent pr-8 pl-1.5 font-medium text-inherit outline-offset-0"
      >
        {children}
      </select>
      <ChevronDown
        size={14}
        aria-hidden
        className="pointer-events-none absolute right-2.5 opacity-60"
      />
    </div>
  )
}
