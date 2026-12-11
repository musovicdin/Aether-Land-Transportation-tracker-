import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { ApiError } from '../../api'
import { useAuth } from '../../hooks/useAuth'
import { useMembers } from '../../hooks/useMembers'
import { useCompleteOperation, useStartOperation } from '../../hooks/useStops'
import { isoToZonedLocal, zonedLocalToIso } from '../../lib/datetime'
import { DISCREPANCY_LABELS, OPERATION_LABELS } from '../../lib/transports'
import {
  DELIVERY_DISCREPANCY_TYPES,
  type CargoOperation,
  type CargoOperationInput,
  type OperationKind,
} from '../../types/transports'
import { Button } from '../Button'
import { SelectField, TextField } from '../Field'
import { Modal } from '../Modal'

const localDateTime = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Pick a date and time')
  .or(z.literal(''))

const decimalText = z
  .string()
  .trim()
  .regex(/^\d{1,9}([.,]\d{1,3})?$/, 'Enter a number, e.g. 24000 or 24000.5')
  .or(z.literal(''))

const schema = z
  .object({
    startedAt: localDateTime,
    completedAt: localDateTime,
    responsibleUserId: z.string(),
    weightKg: decimalText,
    quantity: decimalText,
    quantityUnit: z.string().trim().max(20),
    confirmed: z.boolean(),
    notes: z.string().trim().max(2000),
    discrepancyType: z.enum(DELIVERY_DISCREPANCY_TYPES).or(z.literal('')),
    discrepancyNotes: z.string().trim().max(2000),
  })
  .refine((values) => !values.discrepancyType || values.discrepancyNotes.length > 0, {
    message: 'Describe the discrepancy',
    path: ['discrepancyNotes'],
  })

type FormValues = z.infer<typeof schema>

function nowInZone(timeZone: string): string {
  return isoToZonedLocal(new Date().toISOString(), timeZone)
}

export function CargoOperationModal({
  open,
  transportId,
  stopId,
  stopSequence,
  kind,
  operation,
  timeZone,
  onClose,
}: {
  open: boolean
  transportId: string
  stopId: string
  stopSequence: number
  kind: OperationKind
  operation: CargoOperation | null
  timeZone: string
  onClose: () => void
}) {
  const start = useStartOperation(transportId)
  const complete = useCompleteOperation(transportId)
  const { hasRole } = useAuth()
  const [formError, setFormError] = useState<string | null>(null)

  const finishing = operation !== null
  const label = OPERATION_LABELS[kind]

  const isAdmin = hasRole('company_admin')
  const members = useMembers({ enabled: isAdmin })

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      startedAt: nowInZone(timeZone),
      completedAt: finishing ? nowInZone(timeZone) : '',
      responsibleUserId: operation?.responsible?.id ?? '',
      weightKg: operation?.weightKg ?? '',
      quantity: operation?.quantity ?? '',
      quantityUnit: operation?.quantityUnit ?? '',
      confirmed: operation?.confirmed ?? false,
      notes: operation?.notes ?? '',
      discrepancyType: operation?.discrepancyType ?? '',
      discrepancyNotes: operation?.discrepancyNotes ?? '',
    },
  })

  const discrepancyType = useWatch({ control, name: 'discrepancyType' })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)

    const toIso = (local: string) => (local ? zonedLocalToIso(local, timeZone) : undefined)

    const details: CargoOperationInput = {
      ...(values.responsibleUserId ? { responsibleUserId: values.responsibleUserId } : {}),
      weightKg: values.weightKg || null,
      quantity: values.quantity || null,
      quantityUnit: values.quantityUnit || null,
      confirmed: values.confirmed,
      notes: values.notes || null,
      ...(kind === 'unloading'
        ? {
            discrepancyType: values.discrepancyType || null,
            discrepancyNotes: values.discrepancyNotes || null,
          }
        : {}),
    }

    try {
      if (finishing) {
        await complete.mutateAsync({
          stopId,
          kind,
          ...details,
          ...(toIso(values.completedAt) ? { completedAt: toIso(values.completedAt) } : {}),
        })
      } else {
        await start.mutateAsync({
          stopId,
          kind,
          ...details,
          ...(toIso(values.startedAt) ? { startedAt: toIso(values.startedAt) } : {}),
          ...(toIso(values.completedAt) ? { completedAt: toIso(values.completedAt) } : {}),
        })
      }
      onClose()
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : `Could not record the ${kind}.`,
      )
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${finishing ? 'Finish' : 'Record'} ${label.toLowerCase()} at stop ${stopSequence}`}
      description={
        finishing
          ? 'Quantities and confirmation are recorded now, when they are known.'
          : 'Leave the finish time empty if the work is still under way.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="cargo-operation-form" loading={isSubmitting}>
            {finishing ? `Finish ${label.toLowerCase()}` : `Record ${label.toLowerCase()}`}
          </Button>
        </>
      }
    >
      <form
        id="cargo-operation-form"
        onSubmit={onSubmit}
        noValidate
        className="space-y-4"
      >
        {formError && (
          <p
            role="alert"
            className="rounded-lg bg-error-50 px-3 py-2.5 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400"
          >
            {formError}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {!finishing && (
            <TextField
              label="Started"
              type="datetime-local"
              hint={`In ${timeZone}.`}
              error={errors.startedAt?.message}
              {...register('startedAt')}
            />
          )}
          <TextField
            label="Finished"
            type="datetime-local"
            hint={finishing ? `In ${timeZone}.` : 'Optional — leave empty if still under way.'}
            error={errors.completedAt?.message}
            {...register('completedAt')}
          />
        </div>

        {isAdmin && (
          <SelectField
            label="Responsible employee"
            hint="Who did the work. Defaults to you."
            disabled={members.isPending}
            error={errors.responsibleUserId?.message}
            {...register('responsibleUserId')}
          >
            <option value="">You</option>
            {(members.data ?? [])
              .filter((member) => member.isActive)
              .map((member) => (
                <option key={member.userId} value={member.userId}>
                  {member.firstName} {member.lastName}
                </option>
              ))}
          </SelectField>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="Weight (kg)"
            inputMode="decimal"
            placeholder="24000"
            hint="Optional."
            error={errors.weightKg?.message}
            {...register('weightKg')}
          />
          <TextField
            label={kind === 'unloading' ? 'Delivered quantity' : 'Quantity'}
            inputMode="decimal"
            placeholder="12"
            hint="Optional."
            error={errors.quantity?.message}
            {...register('quantity')}
          />
          <TextField
            label="Unit"
            placeholder="pallets"
            hint="Optional."
            error={errors.quantityUnit?.message}
            {...register('quantityUnit')}
          />
        </div>

        <label className="flex items-start gap-2.5 text-sm text-fg">
          <input
            type="checkbox"
            {...register('confirmed')}
            className="mt-0.5 size-4 rounded border-border text-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          />
          <span>
            {kind === 'unloading' ? 'Delivery confirmed' : 'Loading confirmed'}
            <span className="block text-xs text-fg-muted">
              {kind === 'unloading'
                ? 'The consignee accepted the goods.'
                : 'The load was checked and signed off.'}
            </span>
          </span>
        </label>

        {kind === 'unloading' && (
          <>
            <SelectField
              label="Delivery discrepancy"
              hint="Leave as none if the delivery matched."
              error={errors.discrepancyType?.message}
              {...register('discrepancyType')}
            >
              <option value="">No discrepancy</option>
              {DELIVERY_DISCREPANCY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {DISCREPANCY_LABELS[type]}
                </option>
              ))}
            </SelectField>

            {discrepancyType && (
              <div>
                <label
                  htmlFor="discrepancy-notes"
                  className="block text-[13px] font-medium text-fg-heading"
                >
                  What was wrong?
                </label>
                <textarea
                  id="discrepancy-notes"
                  rows={2}
                  {...register('discrepancyNotes')}
                  className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-[13.5px] text-fg-heading shadow-xs transition-colors placeholder:text-fg-subtle hover:border-border-strong"
                  placeholder="One pallet water-damaged, photographed, signed by the consignee…"
                />
                {errors.discrepancyNotes && (
                  <p className="mt-1.5 text-xs text-error-600 dark:text-error-400">
                    {errors.discrepancyNotes.message}
                  </p>
                )}
              </div>
            )}
          </>
        )}

        <div>
          <label htmlFor="operation-notes" className="block text-[13px] font-medium text-fg-heading">
            Notes
          </label>
          <textarea
            id="operation-notes"
            rows={2}
            {...register('notes')}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-[13.5px] text-fg-heading shadow-xs transition-colors placeholder:text-fg-subtle hover:border-border-strong"
            placeholder="Sealed, seal number 55120…"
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
