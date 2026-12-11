import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { ApiError } from '../../api'
import { useCreateDriver, useUpdateDriver } from '../../hooks/useDrivers'
import type { Driver } from '../../types/drivers'
import { Button } from '../Button'
import { TextField } from '../Field'
import { Modal } from '../Modal'

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number) as [number, number, number]
    const date = new Date(Date.UTC(year, month - 1, day))
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    )
  }, 'Not a real calendar date')

const schema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().min(1, 'Last name is required').max(80),
  phone: z.string().trim().min(1, 'Phone number is required').max(40),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email address')]),
  licenceNumber: z.string().trim().min(1, 'Licence number is required').max(40),
  licenceCategory: z.string().trim().min(1, 'Licence category is required').max(40),
  licenceExpiresOn: isoDate,
  notes: z.string().trim().max(2000),
})

type FormValues = z.infer<typeof schema>

const EMPTY: FormValues = {
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  licenceNumber: '',
  licenceCategory: '',
  licenceExpiresOn: '',
  notes: '',
}

function toFormValues(driver: Driver | null): FormValues {
  if (!driver) return EMPTY

  return {
    firstName: driver.firstName,
    lastName: driver.lastName,
    phone: driver.phone,
    email: driver.email ?? '',
    licenceNumber: driver.licenceNumber,
    licenceCategory: driver.licenceCategory,
    licenceExpiresOn: driver.licenceExpiresOn,
    notes: driver.notes ?? '',
  }
}

export function DriverFormModal({
  open,
  driver,
  onClose,
}: {
  open: boolean
  driver: Driver | null
  onClose: () => void
}) {
  const create = useCreateDriver()
  const update = useUpdateDriver()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: toFormValues(driver) })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)

    const payload = {
      ...values,
      email: values.email || null,
      notes: values.notes || null,
    }

    try {
      if (driver) {
        await update.mutateAsync({ id: driver.id, ...payload })
      } else {
        await create.mutateAsync(payload)
      }
      onClose()
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : 'Could not save the driver.')
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={driver ? 'Edit driver' : 'New driver'}
      description={
        driver
          ? 'Availability is changed from the drivers list, not here.'
          : 'A driver who can be assigned to this company’s transports.'
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="driver-form" loading={isSubmitting}>
            {driver ? 'Save changes' : 'Create driver'}
          </Button>
        </>
      }
    >
      <form id="driver-form" onSubmit={onSubmit} noValidate className="space-y-4">
        {formError && (
          <p
            role="alert"
            className="rounded-lg bg-error-50 px-3 py-2.5 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400"
          >
            {formError}
          </p>
        )}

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

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Phone"
            type="tel"
            placeholder="+387 61 000 000"
            error={errors.phone?.message}
            {...register('phone')}
          />
          <TextField
            label="Email"
            type="email"
            hint="Optional."
            error={errors.email?.message}
            {...register('email')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="Licence number"
            hint="Unique in this company."
            error={errors.licenceNumber?.message}
            {...register('licenceNumber')}
          />
          <TextField
            label="Categories"
            placeholder="C, CE"
            error={errors.licenceCategory?.message}
            {...register('licenceCategory')}
          />
          <TextField
            label="Licence expires"
            type="date"
            error={errors.licenceExpiresOn?.message}
            {...register('licenceExpiresOn')}
          />
        </div>

        <div>
          <label htmlFor="driver-notes" className="block text-[13px] font-medium text-fg-heading">
            Notes
          </label>
          <textarea
            id="driver-notes"
            rows={3}
            {...register('notes')}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-[13.5px] text-fg-heading shadow-xs transition-colors placeholder:text-fg-subtle hover:border-border-strong"
            placeholder="Shift pattern, restrictions, certifications…"
          />
          {errors.notes && (
            <p className="mt-1.5 text-xs text-error-600 dark:text-error-400">
              {errors.notes.message}
            </p>
          )}
        </div>
      </form>
    </Modal>
  )
}
