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
    'inline-flex h-9 min-w-9 items-center justify-center rounded-lg border border-border px-2.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3.5"
    >
      <p className="text-sm text-fg-muted">
        Showing <span className="font-medium text-fg">{from}</span>–
        <span className="font-medium text-fg">{to}</span> of{' '}
        <span className="font-medium text-fg">{total}</span>
      </p>

      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className={cn(button, 'text-fg-muted hover:text-fg-heading')}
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
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'text-fg hover:text-fg-heading',
                )}
              >
                {entry}
              </button>
            ),
          )}

          <button
            type="button"
            className={cn(button, 'text-fg-muted hover:text-fg-heading')}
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
