import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '../api'
import type { CompanyRole } from '../types/auth'
import type { CreatedInvitation, Invitation, Member } from '../types/members'

const MEMBERS_KEY = ['members'] as const
const INVITATIONS_KEY = ['members', 'invitations'] as const

export function useMembers({ enabled = true } = {}) {
  return useQuery({
    queryKey: MEMBERS_KEY,
    queryFn: () => api<Member[]>('/api/members'),
    enabled,
  })
}

export function useInvitations({ enabled = true } = {}) {
  return useQuery({
    queryKey: INVITATIONS_KEY,
    queryFn: () => api<Invitation[]>('/api/members/invitations'),
    enabled,
  })
}

export function useUpdateMember() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      membershipId,
      ...changes
    }: {
      membershipId: string
      role?: CompanyRole
      isActive?: boolean
    }) =>
      api<Member>(`/api/members/${membershipId}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: MEMBERS_KEY }),
  })
}

export function useInviteMember() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: {
      email: string
      firstName: string
      lastName: string
      role: CompanyRole
    }) =>
      api<CreatedInvitation>('/api/members/invitations', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: INVITATIONS_KEY }),
  })
}

export function useRevokeInvitation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (invitationId: string) =>
      api<void>(`/api/members/invitations/${invitationId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: INVITATIONS_KEY }),
  })
}
