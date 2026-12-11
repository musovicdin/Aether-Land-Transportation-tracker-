import { useState } from 'react'

import { Card, CardHeader } from '../components/Card'
import { DataTable, type Column } from '../components/DataTable'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Tabs } from '../components/Tabs'
import { ReportCell } from '../components/reports/ReportCell'
import { ReportFilterBar } from '../components/reports/ReportFilterBar'
import { useAuth } from '../hooks/useAuth'
import { useReport } from '../hooks/useReport'
import { formatDateTime } from '../lib/datetime'
import { NUMERIC_COLUMNS, REPORT_LABELS } from '../lib/reports'
import {
  EMPTY_REPORT_FILTERS,
  REPORT_KEYS,
  type ReportFilters,
  type ReportKey,
  type ReportRow,
  type ReportSummaryStat,
} from '../types/reports'

const TABS = REPORT_KEYS.map((id) => ({ id, label: REPORT_LABELS[id] }))

function SummaryStats({ stats }: { stats: ReportSummaryStat[] }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-px overflow-hidden rounded-2xl border border-border bg-border-subtle shadow-sm">
      {stats.map((stat) => (
        <div key={stat.label} className="bg-surface px-5 py-4">
          <dt className="text-[12.5px] font-medium text-fg-muted">{stat.label}</dt>
          <dd className="mt-1 text-2xl font-semibold tracking-[-0.02em] tabular-nums text-fg-heading">
            {stat.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function ReportsPage() {
  const { session } = useAuth()
  const timeZone = session?.company.timezone ?? 'UTC'

  const [report, setReport] = useState<ReportKey>('transport-history')
  const [filters, setFilters] = useState<ReportFilters>(EMPTY_REPORT_FILTERS)

  const query = useReport(report, filters, timeZone)
  const view = query.data

  const columns: Column<ReportRow>[] = (view?.columns ?? []).map((column) => ({
    header: column.label,
    align: NUMERIC_COLUMNS.has(column.key) ? 'right' : 'left',
    cell: (row) => <ReportCell column={column.key} row={row} timeZone={timeZone} />,
  }))

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports"
        description="Operational reports for this company, filtered by date range and resources."
      />

      <Tabs tabs={TABS} value={report} onChange={setReport} />

      <Card>
        <ReportFilterBar filters={filters} onChange={setFilters} />
      </Card>

      {query.error ? (
        <Card>
          <p className="text-sm text-error-600 dark:text-error-400">{query.error.message}</p>
        </Card>
      ) : (
        <>
          {view && view.summary.length > 0 && <SummaryStats stats={view.summary} />}

          <Card padded={false}>
            <div className="p-5 pb-0 md:p-6 md:pb-0">
              <CardHeader
                title={view?.title ?? 'Report'}
                description={view?.description ?? ''}
                action={
                  view ? (
                    <span className="text-xs text-fg-subtle">
                      {view.rowCount} {view.rowCount === 1 ? 'row' : 'rows'} · generated{' '}
                      {formatDateTime(view.generatedAt, timeZone)}
                    </span>
                  ) : null
                }
              />

              {view && (filters.fromDate || filters.toDate) && (
                <p className="mt-3 text-xs text-fg-muted">
                  The date range filters on <strong className="font-medium">{view.dateField}</strong>
                  . Rows without that timestamp are not in this report.
                </p>
              )}

              {view?.truncated && (
                <p className="mt-3 rounded-lg bg-warning-50 px-3 py-2 text-xs text-warning-700 dark:bg-warning-500/10 dark:text-warning-300">
                  Showing the first {view.rowCount} rows only. Narrow the date range to see the
                  rest — this is a prefix, not the whole result.
                </p>
              )}
            </div>

            <div className="mt-4">
              <DataTable
                columns={columns}
                rows={view?.rows ?? []}
                rowKey={(row) => String(row['id'])}
                isLoading={query.isPending}
                density="compact"
                caption={view?.title}
                empty={
                  <div className="p-5 md:p-6">
                    <EmptyState
                      title="Nothing to report"
                      description="No records match these filters. Widen the date range or clear a filter."
                    />
                  </div>
                }
              />
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
