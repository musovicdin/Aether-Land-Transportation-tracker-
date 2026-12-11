import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { ApiError } from '../../api'
import { useCreateLocation, useUpdateLocation } from '../../hooks/useLocations'
import { LOCATION_TYPE_LABELS } from '../../lib/locations'
import { LOCATION_TYPES, type Location } from '../../types/locations'
import { Button } from '../Button'
import { SelectField, TextField } from '../Field'
import { Modal } from '../Modal'

const coordinate = (max: number, label: string) =>
  z
    .string()
    .trim()
    .refine((value) => value === '' || /^-?\d{1,3}([.,]\d{1,6})?$/.test(value), {
      message: `Enter a ${label}, e.g. 43.8563`,
    })
    .refine((value) => value === '' || Math.abs(Number(value.replace(',', '.'))) <= max, {
      message: `A ${label} is between -${max} and ${max}`,
    })

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  locationType: z.enum(LOCATION_TYPES),
  addressLine: z.string().trim().min(1, 'Address is required').max(200),
  city: z.string().trim().min(1, 'City is required').max(120),
  postalCode: z.string().trim().max(32),
  country: z
    .string()
    .trim()
    .length(2, 'Use a 2-letter code, e.g. BA')
    .regex(/^[A-Za-z]{2}$/, 'Use a 2-letter code, e.g. BA'),
  contactName: z.string().trim().max(120),
  contactPhone: z.string().trim().max(40),
  notes: z.string().trim().max(2000),
  latitude: coordinate(90, 'latitude'),
  longitude: coordinate(180, 'longitude'),
})
  .refine((values) => (values.latitude === '') === (values.longitude === ''), {
    message: 'Give both a latitude and a longitude, or neither',
    path: ['longitude'],
  })

type FormValues = z.infer<typeof schema>

const EMPTY: FormValues = {
  name: '',
  locationType: 'warehouse',
  addressLine: '',
  city: '',
  postalCode: '',
  country: '',
  contactName: '',
  contactPhone: '',
  notes: '',
  latitude: '',
  longitude: '',
}

function toFormValues(location: Location | null): FormValues {
  if (!location) return EMPTY

  return {
    name: location.name,
    locationType: location.locationType,
    addressLine: location.addressLine,
    city: location.city,
    postalCode: location.postalCode ?? '',
    country: location.country,
    contactName: location.contactName ?? '',
    contactPhone: location.contactPhone ?? '',
    notes: location.notes ?? '',
    latitude: location.latitude ?? '',
    longitude: location.longitude ?? '',
  }
}

export function LocationFormModal({
  open,
  location,
  onClose,
}: {
  open: boolean
  location: Location | null
  onClose: () => void
}) {
  const create = useCreateLocation()
  const update = useUpdateLocation()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(location),
  })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)

    const payload = {
      ...values,
      postalCode: values.postalCode || null,
      contactName: values.contactName || null,
      contactPhone: values.contactPhone || null,
      notes: values.notes || null,
      latitude: values.latitude || null,
      longitude: values.longitude || null,
    }

    try {
      if (location) {
        await update.mutateAsync({ id: location.id, ...payload })
      } else {
        await create.mutateAsync(payload)
      }
      onClose()
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : 'Could not save the location.')
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={location ? 'Edit location' : 'New location'}
      description={
        location
          ? 'Changes apply to future transports; existing stops keep their record.'
          : 'A reusable pickup or delivery point for this company.'
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="location-form" loading={isSubmitting}>
            {location ? 'Save changes' : 'Create location'}
          </Button>
        </>
      }
    >
      <form id="location-form" onSubmit={onSubmit} noValidate className="space-y-4">
        {formError && (
          <p
            role="alert"
            className="rounded-lg bg-error-50 px-3 py-2.5 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400"
          >
            {formError}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Name" error={errors.name?.message} {...register('name')} />
          <SelectField
            label="Type"
            error={errors.locationType?.message}
            {...register('locationType')}
          >
            {LOCATION_TYPES.map((type) => (
              <option key={type} value={type}>
                {LOCATION_TYPE_LABELS[type]}
              </option>
            ))}
          </SelectField>
        </div>

        <TextField
          label="Address"
          error={errors.addressLine?.message}
          {...register('addressLine')}
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="City" error={errors.city?.message} {...register('city')} />
          <TextField
            label="Postal code"
            error={errors.postalCode?.message}
            {...register('postalCode')}
          />
          <TextField
            label="Country"
            placeholder="BA"
            hint="2-letter code"
            error={errors.country?.message}
            {...register('country')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Latitude"
            placeholder="43.856300"
            hint="Optional — for the live map"
            error={errors.latitude?.message}
            {...register('latitude')}
          />
          <TextField
            label="Longitude"
            placeholder="18.413100"
            hint="Optional — set both or neither"
            error={errors.longitude?.message}
            {...register('longitude')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Contact person"
            error={errors.contactName?.message}
            {...register('contactName')}
          />
          <TextField
            label="Contact phone"
            error={errors.contactPhone?.message}
            {...register('contactPhone')}
          />
        </div>

        <div>
          <label htmlFor="location-notes" className="block text-[13px] font-medium text-fg-heading">
            Access instructions
          </label>
          <textarea
            id="location-notes"
            rows={3}
            {...register('notes')}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-[13.5px] text-fg-heading shadow-xs transition-colors placeholder:text-fg-subtle hover:border-border-strong"
            placeholder="Gate codes, dock numbers, delivery windows…"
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
