import { useRef, useState, type FormEvent } from 'react'
import { ChevronDown, ChevronUp, CornerDownLeft, Sparkles } from 'lucide-react'

import { ApiError } from '../../api'
import { Button } from '../Button'
import { Card } from '../Card'
import { useAssistant } from '../../hooks/useAssistant'

const SUGGESTIONS = [
  'What is on the road right now?',
  'Which driving licences expire soon?',
  'Is anything delayed?',
  'Which vehicles are available?',
]

const MAX_LENGTH = 500

const TOOL_LABELS: Record<string, string> = {
  list_drivers: 'drivers',
  list_vehicles: 'vehicles',
  list_transports: 'transports',
  get_fleet_positions: 'live positions',
  get_dashboard_summary: 'dashboard totals',
  run_report: 'reports',
}

export function AssistantPanel() {
  const [open, setOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const assistant = useAssistant()

  const disabled = assistant.error instanceof ApiError && assistant.error.status === 503

  function submit(value: string) {
    const trimmed = value.trim()
    if (trimmed.length < 3 || assistant.isPending) return

    setQuestion(trimmed)
    assistant.mutate(trimmed)
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    submit(question)
  }

  return (
    <Card padded={false}>
      <button
        type="button"
        onClick={() => {
          setOpen((value) => !value)
          if (!open) requestAnimationFrame(() => inputRef.current?.focus())
        }}
        aria-expanded={open}
        aria-controls="assistant-panel-body"
        className="flex w-full items-center gap-3 rounded-2xl p-5 text-left hover:bg-surface-hover md:p-6"
      >
        <Sparkles size={18} className="shrink-0 text-brand-600 dark:text-brand-300" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold text-fg-heading">
            Ask about your operations
          </span>
          <span className="mt-0.5 block text-xs text-fg-muted">
            Questions about this company's transports, drivers, vehicles and routes.
          </span>
        </span>
        {open ? (
          <ChevronUp size={16} className="shrink-0 text-fg-muted" aria-hidden />
        ) : (
          <ChevronDown size={16} className="shrink-0 text-fg-muted" aria-hidden />
        )}
      </button>

      {open && (
        <div id="assistant-panel-body" className="border-t border-border p-5 md:p-6">
          <form onSubmit={onSubmit} className="flex flex-wrap gap-2 sm:flex-nowrap">
            <label htmlFor="assistant-question" className="sr-only">
              Your question
            </label>
            <input
              id="assistant-question"
              ref={inputRef}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              maxLength={MAX_LENGTH}
              placeholder="Where is TR-2026-0004?"
              autoComplete="off"
              className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-sm text-fg placeholder:text-fg-subtle focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            />
            <Button
              type="submit"
              loading={assistant.isPending}
              disabled={question.trim().length < 3}
              icon={<CornerDownLeft size={16} aria-hidden />}
            >
              Ask
            </Button>
          </form>

          {!assistant.data && !assistant.isPending && !assistant.error && (
            <div className="mt-3 flex flex-wrap gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => submit(suggestion)}
                  className="rounded-full border border-border px-3 py-1 text-xs text-fg-muted hover:border-border-strong hover:bg-surface-hover hover:text-fg"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}

          <div aria-live="polite" aria-busy={assistant.isPending}>
            {assistant.isPending && (
              <p className="mt-4 text-sm text-fg-muted">Looking it up…</p>
            )}

            {disabled && (
              <p className="mt-4 rounded-xl bg-surface-subtle p-3 text-sm text-fg-muted">
                The assistant is not enabled on this deployment. Set{' '}
                <code className="font-mono text-xs">ASSISTANT_ENABLED=true</code> and provide a
                Gemini API key to switch it on.
              </p>
            )}

            {assistant.error && !disabled && (
              <p className="mt-4 text-sm text-error-600 dark:text-error-400">
                {assistant.error.message}
              </p>
            )}

            {assistant.data && !assistant.isPending && (
              <div className="mt-4">
                <p className="text-sm whitespace-pre-line text-fg">{assistant.data.answer}</p>

                {assistant.data.toolCalls.length > 0 && (
                  <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
                    Read from:
                    {assistant.data.toolCalls.map((call, index) => (
                      <span
                        key={`${call.name}-${index}`}
                        className="rounded-full bg-surface-subtle px-2 py-0.5 font-medium"
                      >
                        {TOOL_LABELS[call.name] ?? call.name}
                      </span>
                    ))}
                  </p>
                )}
              </div>
            )}
          </div>

          <p className="mt-4 border-t border-border pt-3 text-xs text-fg-subtle">
            Answers are generated from your company's own records and can be wrong or
            incomplete. Check anything you plan to act on against the transport itself.
          </p>
        </div>
      )}
    </Card>
  )
}
