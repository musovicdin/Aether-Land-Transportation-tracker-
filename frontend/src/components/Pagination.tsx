import { ChevronLeft, ChevronRight } from 'lucide-react'

import { cn } from '../lib/cn'

function pageWindow(page: number, totalPages: number): (number | 'gap')[] {
  const pages: (number | 'gap')[] = []

  for (let i = 1; i <= totalPages; i += 1) {
    const isEdge = i === 1 || i === totalPages
    const isNear = i >= page - 1 && i <= page + 1

    if (isEdge || isNear) {
      pages.push(i)
    } else if (pages[pages.length - 1] !== 'gap') {
      pages.push('gap')
    }
  }

  return pages
}

export function Pagination({
  page,
  totalPages,
  total,
  pageSize,
  onChange,
}: {
  page: number
  totalPages: number
  total: number
  pageSize: number
  onChange: (page: number) => void
}) {
  if (total === 0) return null

  const from = (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)

  const button =
    'inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle px-4 py-3"
    >
      <p className="text-[13px] text-fg-muted">
        Showing <span className="font-medium text-fg">{from}</span>–
        <span className="font-medium text-fg">{to}</span> of{' '}
        <span className="font-medium text-fg">{total}</span>
      </p>

      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className={cn(button, 'border-border text-fg-muted hover:bg-surface-hover hover:text-fg-heading')}
            onClick={() => onChange(page - 1)}
            disabled={page <= 1}
            aria-label="Previous page"
          >
            <ChevronLeft size={16} aria-hidden />
          </button>

          {pageWindow(page, totalPages).map((entry, index) =>
            entry === 'gap' ? (
              <span key={`gap-${index}`} aria-hidden className="px-1 text-fg-subtle">
                …
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                onClick={() => onChange(entry)}
                aria-current={entry === page ? 'page' : undefined}
                className={cn(
                  button,
                  entry === page
                    ? 'border-brand-600 bg-brand-50 text-brand-800 dark:border-brand-400 dark:bg-brand-500/15 dark:text-brand-200'
                    : 'border-border text-fg hover:bg-surface-hover hover:text-fg-heading',
                )}
              >
                {entry}
              </button>
            ),
          )}

          <button
            type="button"
            className={cn(button, 'border-border text-fg-muted hover:bg-surface-hover hover:text-fg-heading')}
            onClick={() => onChange(page + 1)}
            disabled={page >= totalPages}
            aria-label="Next page"
          >
            <ChevronRight size={16} aria-hidden />
          </button>
        </div>
      )}
    </nav>
  )
}
