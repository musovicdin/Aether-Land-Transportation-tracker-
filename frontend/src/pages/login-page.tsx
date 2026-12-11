import { zodResolver } from '@hookform/resolvers/zod'
import { Truck } from 'lucide-react'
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
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center">
          <span className="flex size-12 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <Truck size={24} aria-hidden />
          </span>
          <h1 className="mt-4 text-display-xs font-semibold tracking-tight text-fg-heading">
            Sign in to Aether
          </h1>
          <p className="mt-1 text-sm text-fg-muted">Transportation management</p>
        </div>

        <form
          onSubmit={onSubmit}
          noValidate
          className="mt-7 space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-sm"
        >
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
    </div>
  )
}
