import type { ReactNode } from 'react'

import { cn } from '../lib/cn'
import { SkeletonRows } from './Skeleton'

export type Column<T> = {
  header: string
  cell: (row: T) => ReactNode
  align?: 'left' | 'right'
  hideBelow?: 'sm' | 'md' | 'lg'
  className?: string
}

type Props<T> = {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  isLoading?: boolean
  empty?: ReactNode
  density?: 'comfortable' | 'compact'
  caption?: string
}

const HIDE = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
} as const

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  isLoading = false,
  empty,
  density = 'comfortable',
  caption,
}: Props<T>) {
  const cellPad = density === 'compact' ? 'px-4 py-2.5' : 'px-4 py-3.5'

  if (isLoading) {
    return <SkeletonRows rows={5} cols={Math.min(columns.length, 5)} />
  }

  if (rows.length === 0 && empty) {
    return <>{empty}</>
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-[13px] leading-5">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-border bg-surface-subtle">
            {columns.map((col) => (
              <th
                key={col.header}
                scope="col"
                className={cn(
                  'px-4 py-2.5 text-xs font-medium whitespace-nowrap text-fg-muted',
                  col.align === 'right' && 'text-right',
                  col.hideBelow && HIDE[col.hideBelow],
                )}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              className="border-b border-border-subtle transition-colors last:border-0 hover:bg-surface-subtle"
            >
              {columns.map((col) => (
                <td
                  key={col.header}
                  className={cn(
                    cellPad,
                    'text-fg',
                    col.align === 'right' && 'text-right',
                    col.hideBelow && HIDE[col.hideBelow],
                    col.className,
                  )}
                >
                  {col.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
