import { AlertCircle, CheckCircle2, Info } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '../lib/cn'

const TONES = {
  info: {
    box: 'bg-brand-50 border-brand-200 text-brand-900 dark:bg-brand-900/30 dark:text-brand-100 dark:border-brand-700',
    Icon: Info,
  },
  error: {
    box: 'bg-error-50 border-error-100 text-error-700 dark:bg-error-600/20 dark:text-error-100 dark:border-error-700',
    Icon: AlertCircle,
  },
  success: {
    box: 'bg-success-50 border-success-100 text-success-700 dark:bg-success-600/20 dark:text-success-100 dark:border-success-700',
    Icon: CheckCircle2,
  },
} as const

export function Banner({
  tone = 'info',
  children,
}: {
  tone?: keyof typeof TONES
  children: ReactNode
}) {
  const { box, Icon } = TONES[tone]

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex items-start gap-2.5 rounded-xl border p-3 text-sm', box)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}
