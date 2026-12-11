import { useId } from 'react'

import { cn } from '../lib/cn'

export function PinInput({
  value,
  onChange,
  label,
  hint,
  autoFocus = false,
  disabled = false,
}: {
  value: string
  onChange: (value: string) => void
  label: string
  hint?: string
  autoFocus?: boolean
  disabled?: boolean
}) {
  const id = useId()
  const hintId = `${id}-hint`

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-semibold text-fg-heading">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
        type="password"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d{6}"
        maxLength={6}
        autoFocus={autoFocus}
        disabled={disabled}
        aria-describedby={hint ? hintId : undefined}
        className={cn(
          'tabular w-full rounded-lg border border-border-strong bg-surface',
          'min-h-touch px-4 py-3 text-center text-2xl tracking-[0.5em]',
          'text-fg-heading placeholder:tracking-normal placeholder:text-fg-subtle',
          'disabled:opacity-60',
        )}
        placeholder="••••••"
      />
      {hint ? (
        <p id={hintId} className="text-xs text-fg-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
