import { IdCard, Pencil, Plus, TriangleAlert } from 'lucide-react'
import { useState } from 'react'

import { ApiError } from '../api'
import { Avatar } from '../components/Avatar'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { DataTable, type Column } from '../components/DataTable'
import { DriverFormModal } from '../components/drivers/DriverFormModal'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import { FilterSelect, Toolbar } from '../components/Toolbar'
import { useAuth } from '../hooks/useAuth'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useDrivers, useSetDriverStatus } from '../hooks/useDrivers'
import { formatDate } from '../lib/datetime'
import {
  DRIVER_STATUS_LABELS,
  DRIVER_STATUS_TONES,
  LICENCE_STATUS_LABELS,
  LICENCE_STATUS_TONES,
  driverFullName,
} from '../lib/drivers'
import {
  DRIVER_STATUSES,
  LICENCE_STATUSES,
  USER_SETTABLE_DRIVER_STATUSES,
  type Driver,
  type DriverQuery,
  type DriverStatus,
  type LicenceStatus,
  type UserSettableDriverStatus,
} from '../types/drivers'

const INITIAL: DriverQuery = {
  page: 1,
  pageSize: 10,
  search: '',
  status: '',
  licence: '',
  sort: 'lastName',
  direction: 'asc',
}

export function DriversPage() {
  const { hasRole } = useAuth()
  const canWrite = hasRole('company_admin', 'dispatcher')

  const [query, setQuery] = useState<DriverQuery>(INITIAL)
  const [searchInput, setSearchInput] = useState('')
  const debouncedSearch = useDebouncedValue(searchInput, 300)

  const [editing, setEditing] = useState<Driver | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const drivers = useDrivers({ ...query, search: debouncedSearch })
  const setStatus = useSetDriverStatus()

  function handleSearch(value: string) {
    setSearchInput(value)
    setQuery((previous) => (previous.page === 1 ? previous : { ...previous, page: 1 }))
  }

  function patchQuery(changes: Partial<DriverQuery>) {
    setQuery((previous) => ({ ...previous, ...changes, page: changes.page ?? 1 }))
  }

  async function changeStatus(driver: Driver, status: UserSettableDriverStatus) {
    setActionError(null)
    try {
      await setStatus.mutateAsync({ id: driver.id, status })
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : 'Could not change that driver’s status.',
      )
    }
  }

  const columns: Column<Driver>[] = [
    {
      header: 'Driver',
      cell: (driver) => (
        <div className="flex items-center gap-3">
          <Avatar firstName={driver.firstName} lastName={driver.lastName} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-fg-heading">{driverFullName(driver)}</p>
            <p className="truncate text-xs text-fg-muted">{driver.phone}</p>
          </div>
        </div>
      ),
    },
    {
      header: 'Licence',
      hideBelow: 'sm',
      cell: (driver) => (
        <div className="min-w-0">
          <p className="truncate font-mono text-xs text-fg">{driver.licenceNumber}</p>
          <p className="truncate text-xs text-fg-muted">{driver.licenceCategory}</p>
        </div>
      ),
    },
    {
      header: 'Expires',
      hideBelow: 'md',
      cell: (driver) => (
        <div className="min-w-0">
          <p className="text-sm whitespace-nowrap">
            {formatDate(`${driver.licenceExpiresOn}T00:00:00Z`, 'UTC')}
          </p>
          <Badge tone={LICENCE_STATUS_TONES[driver.licenceStatus]}>
            {driver.licenceStatus === 'expired' && (
              <TriangleAlert size={11} aria-hidden className="shrink-0" />
            )}
            {LICENCE_STATUS_LABELS[driver.licenceStatus]}
          </Badge>
        </div>
      ),
    },
    {
      header: 'Status',
      cell: (driver) => (
        <Badge tone={DRIVER_STATUS_TONES[driver.status]} dot>
          {DRIVER_STATUS_LABELS[driver.status]}
        </Badge>
      ),
    },
    {
      header: 'Driver app',
      hideBelow: 'lg',
      cell: (driver) =>
        driver.hasAccount ? (
          <Badge tone="success">Has login</Badge>
        ) : (
          <span className="text-xs text-fg-muted">No login</span>
        ),
    },
    ...(canWrite
      ? ([
          {
            header: 'Actions',
            align: 'right',
            cell: (driver: Driver) => (
              <div className="flex items-center justify-end gap-2">
                <select
                  value={driver.status === 'assigned' ? '' : driver.status}
                  aria-label={`Status for ${driverFullName(driver)}`}
                  disabled={driver.status === 'assigned' || setStatus.isPending}
                  onChange={(event) =>
                    void changeStatus(driver, event.target.value as UserSettableDriverStatus)
                  }
                  className="h-9 rounded-lg border border-border bg-surface px-2 text-sm text-fg disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {driver.status === 'assigned' && (
                    <option value="">{DRIVER_STATUS_LABELS.assigned}</option>
                  )}
                  {USER_SETTABLE_DRIVER_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {DRIVER_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Edit ${driverFullName(driver)}`}
                  icon={<Pencil size={15} aria-hidden />}
                  onClick={() => {
                    setEditing(driver)
                    setFormOpen(true)
                  }}
                />
              </div>
            ),
          },
        ] as Column<Driver>[])
      : []),
  ]

  const meta = drivers.data?.meta
  const hasFilters = Boolean(debouncedSearch || query.status || query.licence)

  const expiredCount = (drivers.data?.data ?? []).filter(
    (driver) => driver.licenceStatus === 'expired',
  ).length

  return (
    <>
      <PageHeader
        title="Drivers"
        description="The company crew. Licence validity is derived from the expiry date, never stored."
        action={
          canWrite ? (
            <Button
              icon={<Plus size={16} aria-hidden />}
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              New driver
            </Button>
          ) : undefined
        }
      />

      {actionError && (
        <p
          role="alert"
          className="mb-4 rounded-lg bg-error-50 px-4 py-3 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400"
        >
          {actionError}
        </p>
      )}

      {expiredCount > 0 && query.licence !== 'expired' && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg bg-error-50 px-4 py-3 dark:bg-error-500/15">
          <TriangleAlert
            size={16}
            aria-hidden
            className="shrink-0 text-error-600 dark:text-error-400"
          />
          <p className="text-sm text-error-700 dark:text-error-300">
            {expiredCount === 1
              ? '1 driver on this page has an expired licence.'
              : `${expiredCount} drivers on this page have an expired licence.`}
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="ml-auto"
            onClick={() => patchQuery({ licence: 'expired' })}
          >
            Show only expired
          </Button>
        </div>
      )}

      <Card padded={false}>
        <div className="p-4 md:p-5">
          <Toolbar
            search={searchInput}
            onSearch={handleSearch}
            searchPlaceholder="Search name, phone or licence"
          >
            <FilterSelect
              label="Status"
              value={query.status}
              onChange={(value) => patchQuery({ status: value as DriverStatus | '' })}
            >
              <option value="">All</option>
              {DRIVER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {DRIVER_STATUS_LABELS[status]}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="Licence"
              value={query.licence}
              onChange={(value) => patchQuery({ licence: value as LicenceStatus | '' })}
            >
              <option value="">All</option>
              {LICENCE_STATUSES.map((licence) => (
                <option key={licence} value={licence}>
                  {LICENCE_STATUS_LABELS[licence]}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="Sort"
              value={`${query.sort}:${query.direction}`}
              onChange={(value) => {
                const [sort, direction] = value.split(':')
                patchQuery({
                  sort: sort as DriverQuery['sort'],
                  direction: direction as 'asc' | 'desc',
                })
              }}
            >
              <option value="lastName:asc">Surname A–Z</option>
              <option value="lastName:desc">Surname Z–A</option>
              <option value="licenceExpiresOn:asc">Licence expiring first</option>
              <option value="createdAt:desc">Newest first</option>
            </FilterSelect>
          </Toolbar>
        </div>

        <div className="border-t border-border">
          <DataTable
            caption="Company drivers"
            columns={columns}
            rows={drivers.data?.data ?? []}
            rowKey={(driver) => driver.id}
            isLoading={drivers.isPending}
            empty={
              hasFilters ? (
                <EmptyState
                  icon={IdCard}
                  title="No matching drivers"
                  description="Try a different search term or clear the filters."
                />
              ) : (
                <EmptyState
                  icon={IdCard}
                  title="No drivers yet"
                  description="Add the drivers this company dispatches."
                  action={
                    canWrite ? (
                      <Button
                        icon={<Plus size={16} aria-hidden />}
                        onClick={() => {
                          setEditing(null)
                          setFormOpen(true)
                        }}
                      >
                        New driver
                      </Button>
                    ) : undefined
                  }
                />
              )
            }
          />
        </div>

        {meta && (
          <Pagination
            page={meta.page}
            totalPages={meta.totalPages}
            total={meta.total}
            pageSize={meta.pageSize}
            onChange={(page) => setQuery((previous) => ({ ...previous, page }))}
          />
        )}
      </Card>

      <DriverFormModal
        key={editing?.id ?? 'new'}
        open={formOpen}
        driver={editing}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
      />

    </>
  )
}
