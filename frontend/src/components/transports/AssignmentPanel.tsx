import { useState } from 'react'

import { ApiError } from '../../api'
import { useDrivers } from '../../hooks/useDrivers'
import { useSetAssignment } from '../../hooks/useTransports'
import { useVehicles } from '../../hooks/useVehicles'
import { VEHICLE_TYPE_LABELS } from '../../lib/vehicles'
import type { Transport } from '../../types/transports'
import { Button } from '../Button'
import { Card, CardHeader } from '../Card'
import { SelectField } from '../Field'

const PICKER_PAGE_SIZE = 100

const CLEARABLE: Transport['status'][] = ['draft', 'planned', 'ready_for_dispatch']

export function AssignmentPanel({
  transport,
  canWrite,
}: {
  transport: Transport
  canWrite: boolean
}) {
  const vehicles = useVehicles({
    page: 1,
    pageSize: PICKER_PAGE_SIZE,
    search: '',
    vehicleType: '',
    status: '',
    sort: 'plate',
    direction: 'asc',
  })

  const drivers = useDrivers({
    page: 1,
    pageSize: PICKER_PAGE_SIZE,
    search: '',
    status: '',
    licence: '',
    sort: 'lastName',
    direction: 'asc',
  })

  const assign = useSetAssignment(transport.id)

  const [vehicleId, setVehicleId] = useState(transport.vehicle?.id ?? '')
  const [driverId, setDriverId] = useState(transport.driver?.id ?? '')
  const [error, setError] = useState<string | null>(null)

  const canClear = CLEARABLE.includes(transport.status)
  const dirty =
    vehicleId !== (transport.vehicle?.id ?? '') || driverId !== (transport.driver?.id ?? '')

  async function save() {
    setError(null)
    try {
      await assign.mutateAsync({
        id: transport.id,
        vehicleId: vehicleId || null,
        driverId: driverId || null,
      })
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not change the assignment.')
    }
  }

  return (
    <Card>
      <CardHeader
        title="Vehicle & driver"
        description={
          canClear
            ? 'A resource can only be held by one journey at a time it overlaps with.'
            : 'This transport is under way — its resources can be swapped but not removed.'
        }
      />

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-error-50 px-3 py-2.5 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400"
        >
          {error}
        </p>
      )}

      <div className="mt-5 space-y-4">
        <SelectField
          label="Vehicle"
          value={vehicleId}
          disabled={!canWrite || vehicles.isPending}
          onChange={(event) => setVehicleId(event.target.value)}
        >
          <option value="" disabled={!canClear}>
            {canClear ? 'No vehicle' : 'Keep current vehicle'}
          </option>
          {(vehicles.data?.data ?? []).map((vehicle) => (
            <option
              key={vehicle.id}
              value={vehicle.id}
              disabled={vehicle.status === 'maintenance' || vehicle.status === 'inactive'}
            >
              {vehicle.plate} · {VEHICLE_TYPE_LABELS[vehicle.vehicleType]}
              {vehicle.status === 'maintenance' ? ' (in maintenance)' : ''}
              {vehicle.status === 'inactive' ? ' (inactive)' : ''}
            </option>
          ))}
        </SelectField>

        <SelectField
          label="Driver"
          value={driverId}
          disabled={!canWrite || drivers.isPending}
          onChange={(event) => setDriverId(event.target.value)}
        >
          <option value="" disabled={!canClear}>
            {canClear ? 'No driver' : 'Keep current driver'}
          </option>
          {(drivers.data?.data ?? []).map((driver) => (
            <option
              key={driver.id}
              value={driver.id}
              disabled={
                driver.status === 'on_leave' ||
                driver.status === 'inactive' ||
                driver.licenceStatus === 'expired'
              }
            >
              {driver.lastName}, {driver.firstName}
              {driver.licenceStatus === 'expired' ? ' (licence expired)' : ''}
              {driver.status === 'on_leave' ? ' (on leave)' : ''}
              {driver.status === 'inactive' ? ' (inactive)' : ''}
            </option>
          ))}
        </SelectField>

        {canWrite && (
          <div className="flex items-center gap-3">
            <Button onClick={() => void save()} loading={assign.isPending} disabled={!dirty}>
              Save assignment
            </Button>
            {dirty && (
              <Button
                variant="ghost"
                onClick={() => {
                  setVehicleId(transport.vehicle?.id ?? '')
                  setDriverId(transport.driver?.id ?? '')
                  setError(null)
                }}
              >
                Reset
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}
