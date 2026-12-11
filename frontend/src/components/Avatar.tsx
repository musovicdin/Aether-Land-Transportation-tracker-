import { cn } from '../lib/cn'

const SIZES = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
} as const

export function Avatar({
  firstName,
  lastName,
  size = 'md',
  className,
}: {
  firstName: string
  lastName: string
  size?: keyof typeof SIZES
  className?: string
}) {
  const initials = `${firstName.at(0) ?? ''}${lastName.at(0) ?? ''}`.toUpperCase()

  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-800 select-none dark:bg-brand-500/20 dark:text-brand-200',
        SIZES[size],
        className,
      )}
    >
      {initials || '?'}
    </span>
  )
}
