import { Link } from 'react-router'

import { cn } from '../../lib/cn'

export function TransportReference({
  id,
  reference,
  link = true,
  className,
}: {
  id: string
  reference: string
  link?: boolean
  className?: string
}) {
  const classes = cn('font-mono font-medium whitespace-nowrap text-fg-heading', className)

  if (!link) return <span className={classes}>{reference}</span>

  return (
    <Link
      to={`/transports/${id}`}
      className={cn(classes, 'rounded hover:text-brand-700 dark:hover:text-brand-300')}
    >
      {reference}
    </Link>
  )
}
