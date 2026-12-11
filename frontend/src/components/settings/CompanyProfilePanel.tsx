import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { ApiError } from '../../api'
import { useCompany, useUpdateCompany } from '../../hooks/useCompany'
import { listTimeZones } from '../../lib/datetime'
import { Button } from '../Button'
import { Card, CardHeader } from '../Card'
import { SelectField, TextField } from '../Field'
import { Skeleton } from '../Skeleton'

const schema = z.object({
  name: z.string().trim().min(1, 'Company name is required').max(120),
  timezone: z.string().min(1, 'Time zone is required'),
})

type FormValues = z.infer<typeof schema>

export function CompanyProfilePanel({ canEdit }: { canEdit: boolean }) {
  const company = useCompany()
  const update = useUpdateCompany()
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; message: string } | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', timezone: 'UTC' },
  })

  useEffect(() => {
    if (company.data) {
      reset({ name: company.data.name, timezone: company.data.timezone })
    }
  }, [company.data, reset])

  const onSubmit = handleSubmit(async (values) => {
    setStatus(null)
    try {
      const saved = await update.mutateAsync(values)
      reset({ name: saved.name, timezone: saved.timezone })
      setStatus({ kind: 'ok', message: 'Company profile saved.' })
    } catch (error) {
      setStatus({
        kind: 'error',
        message: error instanceof ApiError ? error.message : 'Could not save the changes.',
      })
    }
  })

  if (company.isPending) {
    return (
      <Card>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="mt-6 h-10 w-full" />
        <Skeleton className="mt-4 h-10 w-full" />
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader
        title="Company profile"
        description={
          canEdit
            ? 'Your company identity and the time zone used to display timestamps.'
            : 'Only a company admin can change these details.'
        }
      />

      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
        {status && (
          <p
            role="status"
            className={
              status.kind === 'ok'
                ? 'rounded-lg bg-success-50 px-3 py-2.5 text-sm text-success-700 dark:bg-success-500/15 dark:text-success-400'
                : 'rounded-lg bg-error-50 px-3 py-2.5 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400'
            }
          >
            {status.message}
          </p>
        )}

        <TextField
          label="Company name"
          disabled={!canEdit}
          error={errors.name?.message}
          {...register('name')}
        />

        <SelectField
          label="Time zone"
          disabled={!canEdit}
          hint="All timestamps are stored in UTC and displayed in this zone."
          error={errors.timezone?.message}
          {...register('timezone')}
        >
          {listTimeZones().map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </SelectField>

        <div>
          <p className="block text-[13px] font-medium text-fg-heading">Company key</p>
          <p className="mt-1.5 font-mono text-sm text-fg-muted">{company.data?.slug}</p>
          <p className="mt-1.5 text-xs text-fg-muted">
            Permanent. It identifies your company internally and cannot be changed.
          </p>
        </div>

        {canEdit && (
          <div className="flex justify-end pt-2">
            <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
              Save changes
            </Button>
          </div>
        )}
      </form>
    </Card>
  )
}
