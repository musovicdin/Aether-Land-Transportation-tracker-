import { zodResolver } from '@hookform/resolvers/zod'
import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { ApiError } from '../../api'
import { useInviteMember } from '../../hooks/useMembers'
import { ROLE_DESCRIPTIONS, ROLE_LABELS, ROLE_ORDER } from '../../lib/roles'
import { Button } from '../Button'
import { SelectField, TextField } from '../Field'
import { Modal } from '../Modal'

const schema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  firstName: z.string().trim().min(1, 'First name is required'),
  lastName: z.string().trim().min(1, 'Last name is required'),
  role: z.enum(['company_admin', 'dispatcher', 'viewer']),
})

type FormValues = z.infer<typeof schema>

export function InviteMemberModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const invite = useInviteMember()
  const [inviteUrl, setInviteUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', firstName: '', lastName: '', role: 'viewer' },
  })

  const selectedRole = useWatch({ control, name: 'role' })

  function close() {
    onClose()
    setInviteUrl(null)
    setCopied(false)
    setFormError(null)
    reset()
  }

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      const result = await invite.mutateAsync(values)
      setInviteUrl(result.inviteUrl)
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : 'Could not create the invitation.',
      )
    }
  })

  async function copy() {
    if (!inviteUrl) return
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  if (inviteUrl) {
    return (
      <Modal
        open={open}
        onClose={close}
        title="Invitation created"
        description="Copy this link and send it to them. It is shown only once."
        footer={<Button onClick={close}>Done</Button>}
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <input
              readOnly
              value={inviteUrl}
              aria-label="Invitation link"
              onFocus={(e) => e.currentTarget.select()}
              className="h-10 w-full rounded-lg border border-border bg-surface-subtle px-3 font-mono text-xs text-fg"
            />
            <Button
              variant="secondary"
              onClick={() => void copy()}
              icon={copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
            >
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <p className="text-xs text-fg-muted">
            The link expires in 7 days and can be used once. We do not store it — if you lose
            it, invite them again to generate a new one.
          </p>
        </div>
      </Modal>
    )
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Invite a member"
      description="They receive a link to set their own password and join this company."
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form="invite-form" loading={isSubmitting}>
            Create invitation
          </Button>
        </>
      }
    >
      <form id="invite-form" onSubmit={onSubmit} noValidate className="space-y-4">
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
          autoComplete="off"
          placeholder="name@company.com"
          error={errors.email?.message}
          {...register('email')}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="First name"
            error={errors.firstName?.message}
            {...register('firstName')}
          />
          <TextField
            label="Last name"
            error={errors.lastName?.message}
            {...register('lastName')}
          />
        </div>

        <SelectField
          label="Role"
          error={errors.role?.message}
          hint={ROLE_DESCRIPTIONS[selectedRole]}
          {...register('role')}
        >
          {ROLE_ORDER.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </SelectField>
      </form>
    </Modal>
  )
}
