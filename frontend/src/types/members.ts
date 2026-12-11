import type { CompanyRole } from './auth'

export type Member = {
  membershipId: string
  userId: string
  email: string
  firstName: string
  lastName: string
  role: CompanyRole
  isActive: boolean
  lastLoginAt: string | null
  joinedAt: string
}

export type Invitation = {
  id: string
  email: string
  firstName: string
  lastName: string
  role: CompanyRole
  expiresAt: string
  invitedAt: string
}

export type Company = {
  id: string
  name: string
  slug: string
  timezone: string
}

export type CreatedInvitation = {
  invitation: Invitation
  inviteUrl: string
}

export type PublicInvitation = {
  email: string
  firstName: string
  lastName: string
  companyName: string
  role: CompanyRole
  requiresPassword: boolean
}
