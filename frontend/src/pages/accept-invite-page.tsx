import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { CheckCircle2, Truck } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { z } from 'zod'

import { ApiError, api } from '../api'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { TextField } from '../components/Field'
import { Skeleton } from '../components/Skeleton'
import { ROLE_LABELS, ROLE_TONES } from '../lib/roles'
import type { PublicInvitation } from '../types/members'

const schema = z
  .object({
    password: z.string().min(12, 'Use at least 12 characters'),
    confirm: z.string(),
  })
  .refine((values) => values.password === values.confirm, {
    path: ['confirm'],
    message: 'Passwords do not match',
  })

type FormValues = z.infer<typeof schema>

export function AcceptInvitePage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const token = params.get('token') ?? ''
  const [accepted, setAccepted] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const invitation = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => api<PublicInvitation>(`/api/invitations/${encodeURIComponent(token)}`),
    enabled: token.length > 0,
    retry: false,
  })

  const accept = useMutation({
    mutationFn: (body: { password?: string }) =>
      api<{ companyName: string }>(`/api/invitations/${encodeURIComponent(token)}/accept`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  })

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirm: '' },
  })

  async function submit(body: { password?: string }) {
    setFormError(null)
    try {
      await accept.mutateAsync(body)
      setAccepted(true)
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : 'Could not accept the invitation.',
      )
    }
  }

  const onSubmit = handleSubmit(({ password }) => submit({ password }))

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center">
          <span className="flex size-12 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <Truck size={24} aria-hidden />
          </span>
          <h1 className="mt-4 text-display-xs font-semibold tracking-tight text-fg-heading">
            Join on Aether
          </h1>
        </div>

        <div className="mt-7 rounded-2xl border border-border bg-surface p-6 shadow-sm">
          {!token && (
            <p className="text-sm text-fg-muted">
              This link is missing its token. Ask your administrator to send a new invitation.
            </p>
          )}

          {token && invitation.isPending && (
            <div className="space-y-3">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-10 w-full" />
            </div>
          )}

          {token && invitation.isError && (
            <div className="space-y-4">
              <p className="text-sm text-fg">
                {invitation.error instanceof ApiError
                  ? invitation.error.message
                  : 'This invitation link could not be read.'}
              </p>
              <p className="text-xs text-fg-muted">
                Invitations expire after 7 days and can be used only once.
              </p>
              <Link to="/login">
                <Button variant="secondary" className="w-full">
                  Go to sign in
                </Button>
              </Link>
            </div>
          )}

          {accepted && (
            <div className="flex flex-col items-center gap-4 text-center">
              <CheckCircle2 size={36} className="text-success-600" aria-hidden />
              <p className="text-sm text-fg">
                You have joined <strong className="text-fg-heading">{invitation.data?.companyName}</strong>.
              </p>
              <Button className="w-full" onClick={() => void navigate('/login')}>
                Sign in
              </Button>
            </div>
          )}

          {token && invitation.data && !accepted && (
            <>
              <div className="rounded-xl bg-surface-subtle p-4">
                <p className="text-xs text-fg-muted">You were invited to</p>
                <p className="mt-0.5 font-semibold text-fg-heading">
                  {invitation.data.companyName}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Badge tone={ROLE_TONES[invitation.data.role]} dot>
                    {ROLE_LABELS[invitation.data.role]}
                  </Badge>
                  <span className="text-xs text-fg-muted">{invitation.data.email}</span>
                </div>
              </div>

              {formError && (
                <p
                  role="alert"
                  className="mt-4 rounded-lg bg-error-50 px-3 py-2.5 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400"
                >
                  {formError}
                </p>
              )}

              {invitation.data.requiresPassword ? (
                <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4">
                  <TextField
                    label="Choose a password"
                    type="password"
                    autoComplete="new-password"
                    autoFocus
                    hint="At least 12 characters."
                    error={errors.password?.message}
                    {...register('password')}
                  />
                  <TextField
                    label="Confirm password"
                    type="password"
                    autoComplete="new-password"
                    error={errors.confirm?.message}
                    {...register('confirm')}
                  />
                  <Button type="submit" loading={isSubmitting} className="w-full">
                    Accept invitation
                  </Button>
                </form>
              ) : (
                <div className="mt-5 space-y-4">
                  <p className="text-sm text-fg-muted">
                    You already have an Aether account. Accepting adds this company to it — keep
                    using your existing password.
                  </p>
                  <Button
                    className="w-full"
                    loading={accept.isPending}
                    onClick={() => void submit({})}
                  >
                    Accept invitation
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
