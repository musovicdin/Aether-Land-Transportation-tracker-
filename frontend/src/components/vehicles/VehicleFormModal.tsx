import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { ApiError } from '../../api'
import { useCreateVehicle, useUpdateVehicle } from '../../hooks/useVehicles'
import { VEHICLE_TYPE_LABELS } from '../../lib/vehicles'
import { VEHICLE_TYPES, type Vehicle } from '../../types/vehicles'
import { Button } from '../Button'
import { SelectField, TextField } from '../Field'
import { Modal } from '../Modal'

const decimalString = z
  .string()
  .trim()
  .regex(/^$|^\d{1,8}([.,]\d{1,3})?$/, 'Enter a number, e.g. 24000 or 24000.5')

const schema = z.object({
  plate: z.string().trim().min(1, 'Registration plate is required').max(32),
  vehicleType: z.enum(VEHICLE_TYPES),
  brand: z.string().trim().max(60),
  model: z.string().trim().max(60),
  capacityWeightKg: decimalString,
  capacityVolumeM3: decimalString,
  notes: z.string().trim().max(2000),
})

type FormValues = z.infer<typeof schema>

const EMPTY: FormValues = {
  plate: '',
  vehicleType: 'truck',
  brand: '',
  model: '',
  capacityWeightKg: '',
  capacityVolumeM3: '',
  notes: '',
}

function toFormValues(vehicle: Vehicle | null): FormValues {
  if (!vehicle) return EMPTY

  return {
    plate: vehicle.plate,
    vehicleType: vehicle.vehicleType,
    brand: vehicle.brand ?? '',
    model: vehicle.model ?? '',
    capacityWeightKg: vehicle.capacityWeightKg ?? '',
    capacityVolumeM3: vehicle.capacityVolumeM3 ?? '',
    notes: vehicle.notes ?? '',
  }
}

export function VehicleFormModal({
  open,
  vehicle,
  onClose,
}: {
  open: boolean
  vehicle: Vehicle | null
  onClose: () => void
}) {
  const create = useCreateVehicle()
  const update = useUpdateVehicle()
  const [formError, setFormError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(vehicle),
  })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)

    const payload = {
      ...values,
      brand: values.brand || null,
      model: values.model || null,
      capacityWeightKg: values.capacityWeightKg || null,
      capacityVolumeM3: values.capacityVolumeM3 || null,
      notes: values.notes || null,
    }

    try {
      if (vehicle) {
        await update.mutateAsync({ id: vehicle.id, ...payload })
      } else {
        await create.mutateAsync(payload)
      }
      onClose()
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : 'Could not save the vehicle.')
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={vehicle ? 'Edit vehicle' : 'New vehicle'}
      description={
        vehicle
          ? 'Availability is changed from the fleet list, not here.'
          : 'A company-owned vehicle that can be assigned to transports.'
      }
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="vehicle-form" loading={isSubmitting}>
            {vehicle ? 'Save changes' : 'Create vehicle'}
          </Button>
        </>
      }
    >
      <form id="vehicle-form" onSubmit={onSubmit} noValidate className="space-y-4">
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
            label="Registration plate"
            placeholder="A12-K-455"
            hint="Stored uppercase. Unique within this company."
            error={errors.plate?.message}
            {...register('plate')}
          />
          <SelectField
            label="Type"
            error={errors.vehicleType?.message}
            {...register('vehicleType')}
          >
            {VEHICLE_TYPES.map((type) => (
              <option key={type} value={type}>
                {VEHICLE_TYPE_LABELS[type]}
              </option>
            ))}
          </SelectField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Brand" error={errors.brand?.message} {...register('brand')} />
          <TextField label="Model" error={errors.model?.message} {...register('model')} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Capacity — weight"
            placeholder="24000"
            hint="Kilograms. Optional."
            inputMode="decimal"
            error={errors.capacityWeightKg?.message}
            {...register('capacityWeightKg')}
          />
          <TextField
            label="Capacity — volume"
            placeholder="90"
            hint="Cubic metres. Optional."
            inputMode="decimal"
            error={errors.capacityVolumeM3?.message}
            {...register('capacityVolumeM3')}
          />
        </div>

        <div>
          <label htmlFor="vehicle-notes" className="block text-[13px] font-medium text-fg-heading">
            Notes
          </label>
          <textarea
            id="vehicle-notes"
            rows={3}
            {...register('notes')}
            className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-[13.5px] text-fg-heading shadow-xs transition-colors placeholder:text-fg-subtle hover:border-border-strong"
            placeholder="Service history, restrictions, usual route…"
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
