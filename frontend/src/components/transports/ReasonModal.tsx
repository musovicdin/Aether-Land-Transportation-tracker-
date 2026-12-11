import { useState } from 'react'

import { Button } from '../Button'
import { Modal } from '../Modal'

export function ReasonModal({
  open,
  title,
  description,
  label,
  confirmLabel,
  required = true,
  destructive = false,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  description?: string
  label: string
  confirmLabel: string
  required?: boolean
  destructive?: boolean
  pending?: boolean
  error?: string | null
  onConfirm: (reason: string) => void
  onClose: () => void
}) {
  const [reason, setReason] = useState('')

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            loading={pending}
            disabled={required && !reason.trim()}
            onClick={() => onConfirm(reason.trim())}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg bg-error-50 px-3 py-2.5 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400"
        >
          {error}
        </p>
      )}

      <label htmlFor="reason-field" className="block text-[13px] font-medium text-fg-heading">
        {label}
      </label>
      <textarea
        id="reason-field"
        rows={3}
        autoFocus
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-[13.5px] text-fg-heading shadow-xs transition-colors placeholder:text-fg-subtle hover:border-border-strong"
        placeholder="Recorded on the timeline, permanently."
      />
    </Modal>
  )
}
