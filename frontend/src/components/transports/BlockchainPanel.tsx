import { useState } from 'react'
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
} from 'lucide-react'

import { useAnchorVerification, useTransportAnchors } from '../../hooks/useAnchors'
import { cn } from '../../lib/cn'
import { formatDateTime } from '../../lib/datetime'
import { EVENT_LABELS } from '../../lib/transports'
import type { AnchorStatus, BlockchainAnchor } from '../../types/transports'
import { Badge, type BadgeTone } from '../Badge'
import { Button } from '../Button'
import { Card, CardHeader } from '../Card'
import { Expandable } from '../Expandable'
import { Modal } from '../Modal'
import { Skeleton } from '../Skeleton'

const STATUS: Record<AnchorStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Queued', tone: 'gray' },
  submitted: { label: 'Awaiting block', tone: 'warning' },
  confirmed: { label: 'Anchored', tone: 'success' },
  failed: { label: 'Failed', tone: 'error' },
}

type Outcome = 'verified' | 'mismatch' | 'unknown'

const BANNERS: Record<Outcome, { box: string; icon: string }> = {
  verified: { box: 'bg-success-50 dark:bg-success-500/10', icon: 'text-success-600' },
  mismatch: { box: 'bg-error-50 dark:bg-error-500/10', icon: 'text-error-600' },
  unknown: { box: 'bg-warning-50 dark:bg-warning-500/10', icon: 'text-warning-600' },
}

function shorten(value: string): string {
  return `${value.slice(0, 8)}…${value.slice(-6)}`
}

function AnchorRow({
  anchor,
  timeZone,
  onVerify,
}: {
  anchor: BlockchainAnchor
  timeZone: string
  onVerify: () => void
}) {
  const status = STATUS[anchor.status]

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-fg-heading">{EVENT_LABELS[anchor.eventType]}</p>
        <p className="mt-0.5 text-xs text-fg-subtle">
          {formatDateTime(anchor.occurredAt, timeZone)}
          <span className="mx-1.5" aria-hidden>
            ·
          </span>
          <span className="font-mono">{shorten(anchor.eventHash)}</span>
        </p>
        {anchor.lastError && (
          <p className="mt-1 text-xs text-error-600 dark:text-error-400">{anchor.lastError}</p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Badge tone={status.tone} dot>
          {status.label}
        </Badge>
        {anchor.explorerUrl && (
          <a
            href={anchor.explorerUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-fg-muted hover:bg-surface-hover hover:text-fg"
          >
            <ExternalLink size={12} aria-hidden />
            Etherscan
          </a>
        )}
        <Button
          size="sm"
          variant="secondary"
          onClick={onVerify}
          disabled={anchor.status !== 'confirmed'}
          title={
            anchor.status === 'confirmed'
              ? undefined
              : 'Only a confirmed anchor can be verified against the chain'
          }
        >
          Verify
        </Button>
      </div>
    </li>
  )
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[10rem_1fr] sm:gap-3">
      <dt className="text-xs text-fg-subtle">{label}</dt>
      <dd className={mono ? 'font-mono text-xs break-all text-fg' : 'text-sm text-fg'}>{value}</dd>
    </div>
  )
}

function VerificationBody({ transportId, anchorId }: { transportId: string; anchorId: string }) {
  const result = useAnchorVerification(transportId, anchorId)

  if (result.isPending) return <Skeleton className="h-40" />

  if (result.error) {
    return <p className="text-sm text-error-600 dark:text-error-400">{result.error.message}</p>
  }

  const { data } = result
  const outcome: Outcome = data.verified
    ? 'verified'
    : data.databaseUnchanged && !data.chainChecked
      ? 'unknown'
      : 'mismatch'

  return (
    <div className="space-y-5">
      <div className={cn('flex gap-3 rounded-xl p-4', BANNERS[outcome].box)}>
        {outcome === 'verified' ? (
          <ShieldCheck size={18} className={cn('mt-0.5 shrink-0', BANNERS[outcome].icon)} aria-hidden />
        ) : outcome === 'unknown' ? (
          <ShieldQuestion size={18} className={cn('mt-0.5 shrink-0', BANNERS[outcome].icon)} aria-hidden />
        ) : (
          <ShieldAlert size={18} className={cn('mt-0.5 shrink-0', BANNERS[outcome].icon)} aria-hidden />
        )}
        <p className="text-sm text-fg">{data.verdict}</p>
      </div>

      <dl className="space-y-2.5">
        <Row label="Recomputed now" value={data.recomputedHash} mono />
        <Row label="Recorded here" value={data.anchor.eventHash} mono />
        <Row
          label="On the blockchain"
          value={
            data.chainChecked ? (data.onChainHash ?? 'not present') : 'could not be read'
          }
          mono
        />
        {data.onChainAnchoredAt && (
          <Row label="Anchored at (block)" value={new Date(data.onChainAnchoredAt).toUTCString()} />
        )}
        {data.anchor.blockNumber && <Row label="Block" value={data.anchor.blockNumber} />}
        {data.anchor.contractAddress && (
          <Row label="Contract" value={data.anchor.contractAddress} mono />
        )}
        <Row label="Hash format" value={`v${data.anchor.payloadVersion}`} />
      </dl>

      <div>
        <p className="text-xs text-fg-subtle">
          The exact data that was hashed. Any difference here changes the digest.
        </p>
        <pre className="mt-1.5 max-h-48 overflow-auto rounded-xl bg-surface-subtle p-3 font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap text-fg-muted">
          {data.payload}
        </pre>
      </div>
    </div>
  )
}

export function BlockchainPanel({
  transportId,
  timeZone,
}: {
  transportId: string
  timeZone: string
}) {
  const anchors = useTransportAnchors(transportId)
  const [verifying, setVerifying] = useState<string | null>(null)

  const confirmed = anchors.data?.filter((anchor) => anchor.status === 'confirmed').length ?? 0

  return (
    <Card>
      <CardHeader
        title="Blockchain audit"
        description="Event digests published to Ethereum Sepolia. Proves a record has not been altered since it was anchored — not that the event itself happened."
        action={
          confirmed > 0 ? (
            <Badge tone="success" icon={<CheckCircle2 size={12} aria-hidden />}>
              {confirmed} anchored
            </Badge>
          ) : undefined
        }
      />

      {anchors.isPending && (
        <div className="mt-5 space-y-3">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      )}

      {anchors.data?.length === 0 && (
        <p className="mt-5 flex items-start gap-2 text-sm text-fg-muted">
          <Link2 size={15} className="mt-0.5 shrink-0" aria-hidden />
          Nothing anchored yet. Anchors appear within about half a minute of a
          milestone — a departure, an arrival, a stop served, cargo handed over,
          a delay or exception raised or cleared, or the journey finishing.
        </p>
      )}

      {anchors.data && anchors.data.length > 0 && (
        <Expandable count={anchors.data.length} collapseAfter={6} label="Blockchain anchors">
          <ul className="mt-2 divide-y divide-border pr-1">
            {anchors.data.map((anchor) => (
              <AnchorRow
                key={anchor.id}
                anchor={anchor}
                timeZone={timeZone}
                onVerify={() => setVerifying(anchor.id)}
              />
            ))}
          </ul>
        </Expandable>
      )}

      <Modal
        open={verifying !== null}
        onClose={() => setVerifying(null)}
        title="Verify against the blockchain"
        description="Recomputes the digest from the stored event and compares it with this record and with the chain."
        size="lg"
      >
        {verifying && <VerificationBody transportId={transportId} anchorId={verifying} />}
      </Modal>
    </Card>
  )
}
