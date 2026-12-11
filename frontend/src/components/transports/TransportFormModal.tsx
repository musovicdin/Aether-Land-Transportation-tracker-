import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { ApiError } from '../../api'
import { useCreateTransport, useUpdateTransport } from '../../hooks/useTransports'
import { isoToZonedLocal, zonedLocalToIso } from '../../lib/datetime'
import { TRANSPORT_PRIORITY_LABELS } from '../../lib/transports'
import {
  TRANSPORT_PRIORITIES,
  type Transport,
  type TransportInput,
} from '../../types/transports'
import { Button } from '../Button'
import { SelectField, TextField } from '../Field'
import { Modal } from '../Modal'

const decimal = z
  .string()
  .trim()
  .regex(/^\d{1,9}([.,]\d{1,3})?$/, 'Enter a number, e.g. 12500 or 12500.5')
  .or(z.literal(''))

const localDateTime = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Pick a date and time')
  .or(z.literal(''))

const schema = z
  .object({
    externalReference: z.string().trim().max(80),
    description: z.string().trim().max(200),
    priority: z.enum(TRANSPORT_PRIORITIES),
    plannedDepartureAt: localDateTime,
    plannedArrivalAt: localDateTime,
    cargoDescription: z.string().trim().max(200),
    cargoWeightKg: decimal,
    cargoQuantity: decimal,
    cargoUnit: z.string().trim().max(20),
    cargoHandling: z.string().trim().max(2000),
    notes: z.string().trim().max(2000),
  })
  .refine(
    (values) =>
      !values.plannedDepartureAt ||
      !values.plannedArrivalAt ||
      values.plannedArrivalAt >= values.plannedDepartureAt,
    { message: 'Arrival cannot be before departure', path: ['plannedArrivalAt'] },
  )

type FormValues = z.infer<typeof schema>

const EMPTY: FormValues = {
  externalReference: '',
  description: '',
  priority: 'normal',
  plannedDepartureAt: '',
  plannedArrivalAt: '',
  cargoDescription: '',
  cargoWeightKg: '',
  cargoQuantity: '',
  cargoUnit: '',
  cargoHandling: '',
  notes: '',
}

function toFormValues(transport: Transport | null, timeZone: string): FormValues {
  if (!transport) return EMPTY

  return {
    externalReference: transport.externalReference ?? '',
    description: transport.description ?? '',
    priority: transport.priority,
    plannedDepartureAt: transport.plannedDepartureAt
      ? isoToZonedLocal(transport.plannedDepartureAt, timeZone)
      : '',
    plannedArrivalAt: transport.plannedArrivalAt
      ? isoToZonedLocal(transport.plannedArrivalAt, timeZone)
      : '',
    cargoDescription: transport.cargoDescription ?? '',
    cargoWeightKg: transport.cargoWeightKg ?? '',
    cargoQuantity: transport.cargoQuantity ?? '',
    cargoUnit: transport.cargoUnit ?? '',
    cargoHandling: transport.cargoHandling ?? '',
    notes: transport.notes ?? '',
  }
}

export function TransportFormModal({
  open,
  transport,
  timeZone,
  onClose,
  onCreated,
}: {
  open: boolean
  transport: Transport | null
  timeZone: string
  onClose: () => void
  onCreated?: (created: Transport) => void
}) {
  const create = useCreateTransport()
  const update = useUpdateTransport(transport?.id)
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(transport, timeZone),
  })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)

    const text = (value: string) => value || null

    const payload: TransportInput = {
      externalReference: text(values.externalReference),
      description: text(values.description),
      priority: values.priority,
      plannedDepartureAt: values.plannedDepartureAt
        ? zonedLocalToIso(values.plannedDepartureAt, timeZone)
        : null,
      plannedArrivalAt: values.plannedArrivalAt
        ? zonedLocalToIso(values.plannedArrivalAt, timeZone)
        : null,
      cargoDescription: text(values.cargoDescription),
      cargoWeightKg: text(values.cargoWeightKg),
      cargoQuantity: text(values.cargoQuantity),
      cargoUnit: text(values.cargoUnit),
      cargoHandling: text(values.cargoHandling),
      notes: text(values.notes),
    }

    try {
      if (transport) {
        await update.mutateAsync({ id: transport.id, ...payload })
      } else {
        const created = await create.mutateAsync(payload)
        onCreated?.(created)
      }
      onClose()
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : 'Could not save the transport.')
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={transport ? `Edit ${transport.reference}` : 'New transport'}
      description={
        transport
          ? 'Status, vehicle and driver are changed from the transport page.'
          : 'A reference is generated for you. Resources and stops come next.'
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="transport-form" loading={isSubmitting}>
            {transport ? 'Save changes' : 'Create transport'}
          </Button>
        </>
      }
    >
      <form id="transport-form" onSubmit={onSubmit} noValidate className="space-y-5">
        {formError && (
          <p
            role="alert"
            className="rounded-lg bg-error-50 px-3 py-2.5 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400"
          >
            {formError}
          </p>
        )}

        <fieldset className="space-y-4">
          <legend className="text-xs font-semibold tracking-wide text-fg-muted uppercase">
            General
          </legend>

          <TextField
            label="Description"
            placeholder="Sarajevo → Mostar beverage run"
            hint="Optional. What this journey is, in a few words."
            error={errors.description?.message}
            {...register('description')}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="External reference"
              placeholder="PO-4471"
              hint="Optional. The customer's or ERP's own number."
              error={errors.externalReference?.message}
              {...register('externalReference')}
            />
            <SelectField
              label="Priority"
              error={errors.priority?.message}
              {...register('priority')}
            >
              {TRANSPORT_PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {TRANSPORT_PRIORITY_LABELS[priority]}
                </option>
              ))}
            </SelectField>
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-xs font-semibold tracking-wide text-fg-muted uppercase">
            Planned schedule
          </legend>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Planned departure"
              type="datetime-local"
              hint={`Entered in ${timeZone}.`}
              error={errors.plannedDepartureAt?.message}
              {...register('plannedDepartureAt')}
            />
            <TextField
              label="Expected arrival"
              type="datetime-local"
              hint="Actual times are recorded as the journey happens."
              error={errors.plannedArrivalAt?.message}
              {...register('plannedArrivalAt')}
            />
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-xs font-semibold tracking-wide text-fg-muted uppercase">
            Cargo
          </legend>

          <TextField
            label="Cargo description"
            placeholder="Palletised beverages"
            error={errors.cargoDescription?.message}
            {...register('cargoDescription')}
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="Weight (kg)"
              inputMode="decimal"
              placeholder="12500"
              error={errors.cargoWeightKg?.message}
              {...register('cargoWeightKg')}
            />
            <TextField
              label="Quantity"
              inputMode="decimal"
              placeholder="18"
              error={errors.cargoQuantity?.message}
              {...register('cargoQuantity')}
            />
            <TextField
              label="Unit"
              placeholder="pallets"
              error={errors.cargoUnit?.message}
              {...register('cargoUnit')}
            />
          </div>

          <TextField
            label="Handling instructions"
            placeholder="Keep upright, do not stack"
            error={errors.cargoHandling?.message}
            {...register('cargoHandling')}
          />
        </fieldset>

        <div>
          <label htmlFor="transport-notes" className="block text-[13px] font-medium text-fg-heading">
            Notes
          </label>
          <textarea
            id="transport-notes"
            rows={3}
            {...register('notes')}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-[13.5px] text-fg-heading shadow-xs transition-colors placeholder:text-fg-subtle hover:border-border-strong"
            placeholder="Access instructions, contacts, anything the driver needs…"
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
