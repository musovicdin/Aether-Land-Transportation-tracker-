export const DRIVER_STATUSES = ['available', 'assigned', 'on_leave', 'inactive'] as const
export type DriverStatus = (typeof DRIVER_STATUSES)[number]

export const USER_SETTABLE_DRIVER_STATUSES = ['available', 'on_leave', 'inactive'] as const
export type UserSettableDriverStatus = (typeof USER_SETTABLE_DRIVER_STATUSES)[number]

export const LICENCE_STATUSES = ['valid', 'expiring_soon', 'expired'] as const
export type LicenceStatus = (typeof LICENCE_STATUSES)[number]

export type Driver = {
  id: string
  firstName: string
  lastName: string
  phone: string
  email: string | null
  licenceNumber: string
  licenceCategory: string
  licenceExpiresOn: string
  licenceStatus: LicenceStatus
  status: DriverStatus
  notes: string | null
  hasAccount: boolean
  createdAt: string
}

export type DriverInput = {
  firstName: string
  lastName: string
  phone: string
  email?: string | null
  licenceNumber: string
  licenceCategory: string
  licenceExpiresOn: string
  notes?: string | null
  status?: UserSettableDriverStatus
}

export type DriverSort = 'lastName' | 'licenceExpiresOn' | 'status' | 'createdAt'

export type DriverQuery = {
  page: number
  pageSize: number
  search: string
  status: DriverStatus | ''
  licence: LicenceStatus | ''
  sort: DriverSort
  direction: 'asc' | 'desc'
}
