import { zodResolver } from '@hookform/resolvers/zod'
import { History, MapPinned, Route, Truck } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation } from 'react-router'
import { z } from 'zod'

import { ApiError } from '../api'
import { Button } from '../components/Button'
import { TextField } from '../components/Field'
import { useAuth } from '../hooks/useAuth'

const schema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
})

type FormValues = z.infer<typeof schema>

const POINTS = [
  { icon: Route, text: 'Plan multi-stop routes and assign vehicles and drivers' },
  { icon: MapPinned, text: 'Follow each transport stop by stop, live on the map' },
  { icon: History, text: 'Keep a complete history of who did what, and when' },
]

export function LoginPage() {
  const { session, isLoading, login } = useAuth()
  const location = useLocation()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  })

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas text-sm text-fg-muted">
        Loading…
      </div>
    )
  }

  if (session) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from ?? '/'} replace />
  }

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setFormError(null)
    try {
      await login(email, password)
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : 'Could not sign in. Please try again.',
      )
    }
  })

  return (
    <div className="flex min-h-dvh bg-surface">
      <aside className="relative hidden w-[44%] max-w-xl flex-col justify-between overflow-hidden bg-sidebar p-10 text-sidebar-fg lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(var(--color-sidebar-fg)_1px,transparent_1px),linear-gradient(90deg,var(--color-sidebar-fg)_1px,transparent_1px)] [background-size:44px_44px]"
        />

        <div className="relative flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-[10px] bg-brand-600 text-white">
            <Truck size={18} aria-hidden />
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-white">Aether</span>
        </div>

        <div className="relative">
          <h2 className="max-w-md text-[34px] leading-[42px] font-semibold tracking-[-0.02em] text-white">
            Every journey, every stop, on one timeline.
          </h2>
          <ul className="mt-8 space-y-4 text-sm">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-active text-white">
                  <Icon size={16} aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-sidebar-fg-muted">Transportation management</p>
      </aside>

      <main className="flex flex-1 items-center justify-center bg-canvas px-4 py-10 lg:bg-surface">
        <div className="w-full max-w-sm">
          <span className="flex size-11 items-center justify-center rounded-xl bg-brand-600 text-white lg:hidden">
            <Truck size={22} aria-hidden />
          </span>
          <h1 className="mt-5 text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-fg-heading lg:mt-0">
            Sign in
          </h1>
          <p className="mt-1 text-sm text-fg-muted">Use your company account to continue.</p>

          <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
            {formError && (
              <p
                role="alert"
                className="rounded-lg bg-error-50 px-3 py-2.5 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400"
              >
                {formError}
              </p>
            )}

            <TextField
              label="Email"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="you@company.com"
              error={errors.email?.message}
              {...register('email')}
            />

            <TextField
              label="Password"
              type="password"
              autoComplete="current-password"
              error={errors.password?.message}
              {...register('password')}
            />

            <Button type="submit" loading={isSubmitting} className="w-full">
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        </div>
      </main>
    </div>
  )
}
