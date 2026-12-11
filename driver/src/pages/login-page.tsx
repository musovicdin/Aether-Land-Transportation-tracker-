import { Truck } from 'lucide-react'
import { useState } from 'react'

import { ApiError } from '../api'
import { Banner } from '../components/Banner'
import { Button } from '../components/Button'
import { PinInput } from '../components/PinInput'
import { useAuth } from '../hooks/useAuth'

const REMEMBERED_EMAIL = 'aether.driver.email'

export function LoginPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState(() => localStorage.getItem(REMEMBERED_EMAIL) ?? '')
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setIsBusy(true)

    try {
      await signIn(email, pin)
      localStorage.setItem(REMEMBERED_EMAIL, email.trim())
    } catch (cause) {
      setError(
        cause instanceof ApiError ? cause.message : 'Could not sign in. Check your connection.',
      )
      setPin('')
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <main className="safe-top safe-bottom mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-5">
      <div className="mb-8 text-center">
        <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-brand-600 text-white">
          <Truck className="size-7" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-display-xs font-bold text-fg-heading">Aether Driver</h1>
        <p className="mt-1 text-sm text-fg-muted">Sign in to see today&rsquo;s run.</p>
      </div>

      <form onSubmit={submit} className="space-y-5">
        <div className="space-y-2">
          <label htmlFor="email" className="block text-sm font-semibold text-fg-heading">
            Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            inputMode="email"
            required
            className="min-h-touch w-full rounded-lg border border-border-strong bg-surface px-4 py-3 text-base text-fg-heading"
          />
        </div>

        <PinInput value={pin} onChange={setPin} label="PIN" hint="The 6 digits you chose." />

        {error ? <Banner tone="error">{error}</Banner> : null}

        <Button
          type="submit"
          size="lg"
          disabled={isBusy || pin.length !== 6 || email.trim() === ''}
        >
          {isBusy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <p className="mt-8 text-center text-xs text-fg-subtle">
        Forgotten your PIN? Ask your dispatcher to send a new sign-in link &mdash; nobody in the
        office can look it up.
      </p>
    </main>
  )
}
