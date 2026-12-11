import { useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'

export function Expandable({
  count,
  collapseAfter,
  label,
  children,
}: {
  count: number
  collapseAfter: number
  label: string
  children: ReactNode
}) {
  const [expanded, setExpanded] = useState(false)

  if (count <= collapseAfter) return <>{children}</>

  return (
    <>
      <div
        {...(expanded ? {} : { tabIndex: 0, role: 'region', 'aria-label': label })}
        className={expanded ? undefined : 'max-h-96 overflow-y-auto overscroll-contain'}
      >
        {children}
      </div>

      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        className="mt-3 inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-brand-600 hover:text-brand-700 dark:text-brand-300 dark:hover:text-brand-200"
      >
        {expanded ? <ChevronUp size={14} aria-hidden /> : <ChevronDown size={14} aria-hidden />}
        {expanded ? 'Collapse' : `Show all ${count}`}
      </button>
    </>
  )
}
