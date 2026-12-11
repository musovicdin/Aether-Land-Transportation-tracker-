import type { ReactNode } from 'react'

export function StatStrip({ children }: { children: ReactNode }) {
  return (
    <section
      aria-label="Key figures"
      className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border-subtle shadow-sm sm:grid-cols-3 xl:grid-cols-6"
    >
      {children}
    </section>
  )
}
