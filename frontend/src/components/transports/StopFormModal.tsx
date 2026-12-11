import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { ApiError } from '../../api'
import { useLocations } from '../../hooks/useLocations'
import { useAddStop, useUpdateStop } from '../../hooks/useStops'
import { isoToZonedLocal, zonedLocalToIso } from '../../lib/datetime'
import { LOCATION_TYPE_LABELS } from '../../lib/locations'
import { STOP_TYPE_LABELS } from '../../lib/transports'
import { STOP_TYPES, type TransportStop } from '../../types/transports'
import { Button } from '../Button'
import { SelectField, TextField } from '../Field'
import { Modal } from '../Modal'

const localDateTime = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Pick a date and time')
  .or(z.literal(''))

const schema = z.object({
  locationId: z.uuid('Choose a location'),
  stopType: z.enum(STOP_TYPES),
  plannedArrivalAt: localDateTime,
  plannedDepartureAt: localDateTime,
  notes: z.string().trim().max(2000),
})

type FormValues = z.infer<typeof schema>

const PICKER_PAGE_SIZE = 100

export function StopFormModal({
  open,
  transportId,
  stop,
  timeZone,
  onClose,
}: {
  open: boolean
  transportId: string
  stop: TransportStop | null
  timeZone: string
  onClose: () => void
}) {
  const add = useAddStop(transportId)
  const update = useUpdateStop(transportId)
  const [formError, setFormError] = useState<string | null>(null)

  const locations = useLocations({
    page: 1,
    pageSize: PICKER_PAGE_SIZE,
    search: '',
    locationType: '',
    isActive: 'true',
    sort: 'name',
    direction: 'asc',
  })

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      locationId: stop?.location?.id ?? '',
      stopType: stop?.stopType ?? 'delivery',
      plannedArrivalAt: stop?.plannedArrivalAt
        ? isoToZonedLocal(stop.plannedArrivalAt, timeZone)
        : '',
      plannedDepartureAt: stop?.plannedDepartureAt
        ? isoToZonedLocal(stop.plannedDepartureAt, timeZone)
        : '',
      notes: stop?.notes ?? '',
    },
  })

  const locationLocked = Boolean(stop && stop.status !== 'pending')

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)

    const payload = {
      stopType: values.stopType,
      plannedArrivalAt: values.plannedArrivalAt
        ? zonedLocalToIso(values.plannedArrivalAt, timeZone)
        : null,
      plannedDepartureAt: values.plannedDepartureAt
        ? zonedLocalToIso(values.plannedDepartureAt, timeZone)
        : null,
      notes: values.notes || null,
    }

    try {
      if (stop) {
        await update.mutateAsync({
          stopId: stop.id,
          ...(locationLocked ? {} : { locationId: values.locationId }),
          ...payload,
        })
      } else {
        await add.mutateAsync({ locationId: values.locationId, ...payload })
      }
      onClose()
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : 'Could not save the stop.')
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={stop ? `Edit stop ${stop.sequence}` : 'Add a stop'}
      description={
        stop
          ? 'Arrival and departure are recorded as they happen, separately from the plan.'
          : 'Added to the end of the route. Reorder it from the route list.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="stop-form" loading={isSubmitting}>
            {stop ? 'Save stop' : 'Add stop'}
          </Button>
        </>
      }
    >
      <form id="stop-form" onSubmit={onSubmit} noValidate className="space-y-4">
        {formError && (
          <p
            role="alert"
            className="rounded-lg bg-error-50 px-3 py-2.5 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400"
          >
            {formError}
          </p>
        )}

        <SelectField
          label="Location"
          disabled={locationLocked || locations.isPending}
          hint={
            locationLocked
              ? `This stop is already ${stop?.status}, so its location is fixed.`
              : 'Only active company locations can be routed to.'
          }
          error={errors.locationId?.message}
          {...register('locationId')}
        >
          <option value="">Choose a location…</option>
          {(locations.data?.data ?? []).map((location) => (
            <option key={location.id} value={location.id}>
              {location.name} · {LOCATION_TYPE_LABELS[location.locationType]} · {location.city}
            </option>
          ))}
        </SelectField>

        <SelectField label="Stop type" error={errors.stopType?.message} {...register('stopType')}>
          {STOP_TYPES.map((type) => (
            <option key={type} value={type}>
              {STOP_TYPE_LABELS[type]}
            </option>
          ))}
        </SelectField>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Planned arrival"
            type="datetime-local"
            hint={`In ${timeZone}.`}
            error={errors.plannedArrivalAt?.message}
            {...register('plannedArrivalAt')}
          />
          <TextField
            label="Planned departure"
            type="datetime-local"
            hint="Optional."
            error={errors.plannedDepartureAt?.message}
            {...register('plannedDepartureAt')}
          />
        </div>

        <div>
          <label htmlFor="stop-notes" className="block text-[13px] font-medium text-fg-heading">
            Instructions for this visit
          </label>
          <textarea
            id="stop-notes"
            rows={2}
            {...register('notes')}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-[13.5px] text-fg-heading shadow-xs transition-colors placeholder:text-fg-subtle hover:border-border-strong"
            placeholder="Gate 4, ask for the shift lead…"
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
