import type { LucideIcon } from 'lucide-react'

import { Card } from '../components/Card'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'

export function PlaceholderPage({
  title,
  description,
  note,
  icon,
}: {
  title: string
  description?: string
  note: string
  icon?: LucideIcon
}) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <Card padded={false}>
        <EmptyState icon={icon} title="Not built yet" description={note} />
      </Card>
    </>
  )
}
