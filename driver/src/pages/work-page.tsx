import { CheckCircle2, LogOut, RefreshCw } from 'lucide-react'
import { useState } from 'react'

import { ApiError } from '../api'
import { Banner } from '../components/Banner'
import { Button } from '../components/Button'
import { Card, CardBody } from '../components/Card'
import { ReasonSheet } from '../components/ReasonSheet'
import { TransportCard } from '../components/TransportCard'
import { useAuth } from '../hooks/useAuth'
import {
  useReportCondition,
  useSetStopStatus,
  useSetTransportStatus,
  useWork,
} from '../hooks/useWork'
import type { DriverSettableStatus, DriverStopStatus } from '../types'

type Reporting = { transportId: string; kind: 'delay' | 'exception' } | null

export function WorkPage() {
  const { session, signOut } = useAuth()
  const { data, isLoading, error, refetch, isFetching } = useWork()

  const setStatus = useSetTransportStatus()
  const setStopStatus = useSetStopStatus()
  const report = useReportCondition()

  const [reporting, setReporting] = useState<Reporting>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const timeZone = session?.company.timezone ?? 'UTC'
  const isBusy = setStatus.isPending || setStopStatus.isPending || report.isPending

  function describe(cause: unknown): string {
    if (cause instanceof ApiError) return cause.message
    return 'That did not go through. Check your signal and try again.'
  }

  function onStatus(transportId: string, status: DriverSettableStatus) {
    setActionError(null)
    setStatus.mutate({ transportId, status }, { onError: (e) => setActionError(describe(e)) })
  }

  function onStopStatus(transportId: string, stopId: string, status: DriverStopStatus) {
    setActionError(null)
    setStopStatus.mutate(
      { transportId, stopId, status },
      { onError: (e) => setActionError(describe(e)) },
    )
  }

  function onConfirmReason(reason: string) {
    if (!reporting) return

    setActionError(null)
    report.mutate(
      {
        transportId: reporting.transportId,
        action: reporting.kind === 'delay' ? 'report_delay' : 'report_exception',
        reason,
      },
      {
        onSuccess: () => setReporting(null),
        onError: (e) => {
          setActionError(describe(e))
          setReporting(null)
        },
      },
    )
  }

  return (
    <div className="min-h-dvh">
      <header className="safe-top sticky top-0 z-10 border-b border-border bg-surface/95 px-4 pb-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-fg-heading">
              {data?.driver.firstName ?? session?.user.firstName} {data?.driver.lastName ?? ''}
            </p>
            <p className="truncate text-xs text-fg-muted">{session?.company.name}</p>
          </div>

          <Button
            variant="ghost"
            onClick={() => refetch()}
            aria-label="Refresh"
            disabled={isFetching}
            className="px-2"
          >
            <RefreshCw className={isFetching ? 'size-5 animate-spin' : 'size-5'} aria-hidden="true" />
          </Button>
          <Button variant="ghost" onClick={signOut} aria-label="Sign out" className="px-2">
            <LogOut className="size-5" aria-hidden="true" />
          </Button>
        </div>
      </header>

      <main className="safe-bottom space-y-4 px-4 py-4">
        {data?.driver.licenceStatus === 'expired' ? (
          <Banner tone="error">
            <p className="font-semibold">Your licence has expired.</p>
            <p className="mt-1">
              It expired on {data.driver.licenceExpiresOn}. Tell your dispatcher — you should not
              be assigned new work until it is renewed.
            </p>
          </Banner>
        ) : null}

        {data?.driver.licenceStatus === 'expiring_soon' ? (
          <Banner tone="info">
            Your licence expires on {data.driver.licenceExpiresOn}. Worth mentioning to the office.
          </Banner>
        ) : null}

        {actionError ? <Banner tone="error">{actionError}</Banner> : null}

        {isLoading ? <p className="py-10 text-center text-sm text-fg-muted">Loading your run…</p> : null}

        {error ? (
          <Banner tone="error">
            <p className="font-semibold">Could not load your work.</p>
            <p className="mt-1">{describe(error)}</p>
          </Banner>
        ) : null}

        {data?.transports.length === 0 ? (
          <Card>
            <CardBody className="py-10 text-center">
              <CheckCircle2 className="mx-auto size-10 text-success-600" aria-hidden="true" />
              <h2 className="mt-3 font-bold text-fg-heading">Nothing assigned</h2>
              <p className="mt-1 text-sm text-fg-muted">
                You have no active transports. This screen updates on its own when your dispatcher
                assigns one.
              </p>
            </CardBody>
          </Card>
        ) : null}

        {data?.transports.map((transport) => (
          <TransportCard
            key={transport.id}
            transport={transport}
            timeZone={timeZone}
            isBusy={isBusy}
            onStatus={(status) => onStatus(transport.id, status)}
            onStopStatus={(stopId, status) => onStopStatus(transport.id, stopId, status)}
            onReport={(kind) => setReporting({ transportId: transport.id, kind })}
          />
        ))}

        {data && data.transports.length > 0 ? (
          <p className="pt-2 text-center text-xs text-fg-subtle">
            Times shown in {timeZone.replace('_', ' ')}.
          </p>
        ) : null}
      </main>

      {reporting ? (
        <ReasonSheet
          title={reporting.kind === 'delay' ? 'Report a delay' : 'Report a problem'}
          description={
            reporting.kind === 'delay'
              ? 'The office needs to know what to tell the customer. The transport stays on the road.'
              : 'Use this if something is wrong with the load, the vehicle or the site. The office will decide what happens next.'
          }
          confirmLabel={reporting.kind === 'delay' ? 'Report delay' : 'Report problem'}
          isBusy={report.isPending}
          onCancel={() => setReporting(null)}
          onConfirm={onConfirmReason}
        />
      ) : null}
    </div>
  )
}
