import { CircleCheck, TriangleAlert, X } from 'lucide-react'
import { useState } from 'react'

import { ApiError } from '../../api'
import { useSetTransportCondition, useSetTransportStatus } from '../../hooks/useTransports'
import { TRANSITION_LABELS, TRANSPORT_STATUS_LABELS } from '../../lib/transports'
import type { ConditionAction, Transport, TransportStatus } from '../../types/transports'
import { Button } from '../Button'
import { Card, CardHeader } from '../Card'
import { ReasonModal } from './ReasonModal'

type Prompt = { kind: 'cancel' } | { kind: 'condition'; action: ConditionAction }

const CONDITION_COPY: Record<
  ConditionAction,
  { title: string; label: string; confirm: string; required: boolean }
> = {
  report_delay: {
    title: 'Report a delay',
    label: 'What is holding it up?',
    confirm: 'Report delay',
    required: true,
  },
  clear_delay: {
    title: 'Clear the delay',
    label: 'Note (optional)',
    confirm: 'Clear delay',
    required: false,
  },
  report_exception: {
    title: 'Report an exception',
    label: 'What went wrong?',
    confirm: 'Report exception',
    required: true,
  },
  resolve_exception: {
    title: 'Resolve the exception',
    label: 'How was it resolved? (optional)',
    confirm: 'Resolve',
    required: false,
  },
}

export function StatusActions({ transport }: { transport: Transport }) {
  const setStatus = useSetTransportStatus(transport.id)
  const setCondition = useSetTransportCondition(transport.id)

  const [prompt, setPrompt] = useState<Prompt | null>(null)
  const [error, setError] = useState<string | null>(null)

  const forward = transport.allowedTransitions.filter((status) => status !== 'cancelled')
  const canCancel = transport.allowedTransitions.includes('cancelled')

  async function move(status: TransportStatus, reason?: string) {
    setError(null)
    try {
      await setStatus.mutateAsync({ id: transport.id, status, reason })
      setPrompt(null)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not change the status.')
    }
  }

  async function condition(action: ConditionAction, reason?: string) {
    setError(null)
    try {
      await setCondition.mutateAsync({ id: transport.id, action, reason })
      setPrompt(null)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not update the condition.')
    }
  }

  const terminal = transport.allowedTransitions.length === 0

  return (
    <Card>
      <CardHeader
        title="What happens next"
        description={
          terminal
            ? `This transport is ${TRANSPORT_STATUS_LABELS[transport.status].toLowerCase()}. Its history stays exactly as it was recorded.`
            : 'Only the moves the lifecycle allows from here are offered.'
        }
      />

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-error-50 px-3 py-2.5 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400"
        >
          {error}
        </p>
      )}

      {!terminal && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            {forward.map((status) => (
              <Button
                key={status}
                size="sm"
                variant={status === 'completed' ? 'primary' : 'secondary'}
                loading={setStatus.isPending}
                onClick={() => void move(status)}
                icon={status === 'completed' ? <CircleCheck size={15} aria-hidden /> : undefined}
              >
                {TRANSITION_LABELS[status]}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <Button
              size="sm"
              variant="ghost"
              icon={<TriangleAlert size={15} aria-hidden />}
              onClick={() =>
                setPrompt({
                  kind: 'condition',
                  action: transport.isDelayed ? 'clear_delay' : 'report_delay',
                })
              }
            >
              {transport.isDelayed ? 'Clear delay' : 'Report delay'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                setPrompt({
                  kind: 'condition',
                  action: transport.hasException ? 'resolve_exception' : 'report_exception',
                })
              }
            >
              {transport.hasException ? 'Resolve exception' : 'Report exception'}
            </Button>

            {canCancel && (
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto text-error-600 dark:text-error-400"
                icon={<X size={15} aria-hidden />}
                onClick={() => setPrompt({ kind: 'cancel' })}
              >
                Cancel transport
              </Button>
            )}
          </div>
        </div>
      )}

      {prompt?.kind === 'cancel' && (
        <ReasonModal
          open
          title={`Cancel ${transport.reference}`}
          description="The transport keeps its history and releases its vehicle and driver. This cannot be undone."
          label="Why is it being cancelled?"
          confirmLabel="Cancel transport"
          destructive
          pending={setStatus.isPending}
          error={error}
          onConfirm={(reason) => void move('cancelled', reason)}
          onClose={() => {
            setPrompt(null)
            setError(null)
          }}
        />
      )}

      {prompt?.kind === 'condition' && (
        <ReasonModal
          open
          title={CONDITION_COPY[prompt.action].title}
          label={CONDITION_COPY[prompt.action].label}
          confirmLabel={CONDITION_COPY[prompt.action].confirm}
          required={CONDITION_COPY[prompt.action].required}
          pending={setCondition.isPending}
          error={error}
          onConfirm={(reason) => void condition(prompt.action, reason || undefined)}
          onClose={() => {
            setPrompt(null)
            setError(null)
          }}
        />
      )}
    </Card>
  )
}
