import type { ButtonHTMLAttributes, ReactNode } from 'react'

import { cn } from '../lib/cn'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  size?: 'md' | 'lg'
  children: ReactNode
}

const VARIANTS = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-700 shadow-xs',
  secondary:
    'bg-surface text-fg border border-border-strong hover:bg-surface-hover active:bg-surface-hover',
  danger: 'bg-error-600 text-white hover:bg-error-700 active:bg-error-700 shadow-xs',
  ghost: 'bg-transparent text-fg-muted hover:bg-surface-hover',
} as const

export function Button({ variant = 'primary', size = 'md', className, children, ...rest }: Props) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-semibold',
        'min-h-touch transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-60',
        size === 'lg' ? 'w-full px-5 py-3.5 text-base' : 'px-4 py-2.5 text-sm',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}
