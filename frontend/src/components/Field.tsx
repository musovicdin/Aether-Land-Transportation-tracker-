import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import { forwardRef, useId } from 'react'

import { cn } from '../lib/cn'

const CONTROL =
  'h-10 w-full rounded-lg border border-border bg-surface px-3 text-[13.5px] text-fg-heading shadow-xs transition-colors placeholder:text-fg-subtle hover:border-border-strong disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-70 aria-invalid:border-error-500'

function useFieldIds(explicit?: string) {
  const generated = useId()
  const id = explicit ?? generated
  return { id, errorId: `${id}-error`, hintId: `${id}-hint` }
}

type Shared = {
  label: string
  error?: string
  hint?: string
  srOnlyLabel?: boolean
}

function Wrapper({
  label,
  id,
  error,
  errorId,
  hint,
  hintId,
  srOnlyLabel,
  children,
}: Shared & {
  id: string
  errorId: string
  hintId: string
  children: ReactNode
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className={cn(
          'block text-[13px] font-medium text-fg-heading',
          srOnlyLabel && 'sr-only',
        )}
      >
        {label}
      </label>
      <div className={cn(!srOnlyLabel && 'mt-1.5')}>{children}</div>
      {hint && !error && (
        <p id={hintId} className="mt-1.5 text-xs text-fg-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1.5 text-xs text-error-600 dark:text-error-400">
          {error}
        </p>
      )}
    </div>
  )
}

export const TextField = forwardRef<
  HTMLInputElement,
  Shared & InputHTMLAttributes<HTMLInputElement>
>(function TextField({ label, error, hint, srOnlyLabel, className, id: explicitId, ...rest }, ref) {
  const { id, errorId, hintId } = useFieldIds(explicitId)

  return (
    <Wrapper
      label={label}
      id={id}
      error={error}
      errorId={errorId}
      hint={hint}
      hintId={hintId}
      srOnlyLabel={srOnlyLabel}
    >
      <input
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        className={cn(CONTROL, className)}
        {...rest}
      />
    </Wrapper>
  )
})

export const SelectField = forwardRef<
  HTMLSelectElement,
  Shared & SelectHTMLAttributes<HTMLSelectElement>
>(function SelectField(
  { label, error, hint, srOnlyLabel, className, id: explicitId, children, ...rest },
  ref,
) {
  const { id, errorId, hintId } = useFieldIds(explicitId)

  return (
    <Wrapper
      label={label}
      id={id}
      error={error}
      errorId={errorId}
      hint={hint}
      hintId={hintId}
      srOnlyLabel={srOnlyLabel}
    >
      <select
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        className={cn(CONTROL, 'pr-8', className)}
        {...rest}
      >
        {children}
      </select>
    </Wrapper>
  )
})
