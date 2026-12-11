import type { ReactNode } from 'react'

import { cn } from '../lib/cn'

export type BadgeTone =
  | 'brand'
  | 'success'
  | 'warning'
  | 'error'
  | 'info'
  | 'gray'
  | 'violet'
  | 'teal'
  | 'sky'
  | 'indigo'
  | 'outline'
  | 'error-outline'

const TONES: Record<BadgeTone, string> = {
  brand: 'bg-brand-50 text-brand-800 dark:bg-brand-500/15 dark:text-brand-200',
  success: 'bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400',
  warning: 'bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-400',
  error: 'bg-error-50 text-error-700 dark:bg-error-500/15 dark:text-error-400',
  info: 'bg-info-50 text-info-700 dark:bg-info-500/15 dark:text-info-400',
  gray: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  violet: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  teal: 'bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300',
  sky: 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
  indigo: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
  outline: 'border border-dashed border-border-strong text-fg-muted',
  'error-outline':
    'border border-error-200 text-error-700 dark:border-error-500/40 dark:text-error-400',
}

const DOTS: Record<BadgeTone, string> = {
  brand: 'bg-brand-600 dark:bg-brand-400',
  success: 'bg-success-500',
  warning: 'bg-warning-500',
  error: 'bg-error-500',
  info: 'bg-info-500',
  gray: 'bg-gray-400',
  violet: 'bg-violet-500',
  teal: 'bg-teal-500',
  sky: 'bg-sky-500',
  indigo: 'bg-indigo-500',
  outline: 'bg-gray-400',
  'error-outline': 'bg-error-500',
}

export function Badge({
  tone = 'gray',
  dot = false,
  icon,
  className,
  children,
}: {
  tone?: BadgeTone
  dot?: boolean
  icon?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs leading-4 font-medium whitespace-nowrap',
        (tone === 'outline' || tone === 'error-outline') && 'py-[3px]',
        TONES[tone],
        className,
      )}
    >
      {dot && <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', DOTS[tone])} />}
      {icon}
      {children}
    </span>
  )
}
