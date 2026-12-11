import { useState } from 'react'

import { Button } from './Button'

export function ReasonSheet({
  title,
  description,
  confirmLabel,
  isBusy,
  onCancel,
  onConfirm,
}: {
  title: string
  description: string
  confirmLabel: string
  isBusy: boolean
  onCancel: () => void
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState('')

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <button
        type="button"
        aria-label="Cancel"
        onClick={onCancel}
        className="absolute inset-0 bg-gray-900/50"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reason-title"
        className="safe-bottom relative rounded-t-2xl border-t border-border bg-surface p-5 shadow-lg"
      >
        <h2 id="reason-title" className="text-lg font-bold text-fg-heading">
          {title}
        </h2>
        <p className="mt-1 text-sm text-fg-muted">{description}</p>

        <label htmlFor="reason" className="mt-4 block text-sm font-semibold text-fg-heading">
          What happened?
        </label>
        <textarea
          id="reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          autoFocus
          maxLength={500}
          className="mt-2 w-full rounded-lg border border-border-strong bg-surface p-3 text-base text-fg-heading"
          placeholder="Road closed at Konjic, waiting for a diversion"
        />

        <div className="mt-4 flex gap-3">
          <Button variant="secondary" size="lg" onClick={onCancel} disabled={isBusy}>
            Cancel
          </Button>
          <Button
            size="lg"
            variant="primary"
            disabled={isBusy || reason.trim().length < 3}
            onClick={() => onConfirm(reason.trim())}
          >
            {isBusy ? 'Sending…' : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
