import { Mail, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'

import { ApiError } from '../../api'
import { useAuth } from '../../hooks/useAuth'
import {
  useInvitations,
  useMembers,
  useRevokeInvitation,
  useUpdateMember,
} from '../../hooks/useMembers'
import { formatDateTime, formatRelative } from '../../lib/datetime'
import { ROLE_LABELS, ROLE_ORDER, ROLE_TONES } from '../../lib/roles'
import type { CompanyRole } from '../../types/auth'
import type { Invitation, Member } from '../../types/members'
import { Avatar } from '../Avatar'
import { Badge } from '../Badge'
import { Button } from '../Button'
import { Card, CardHeader } from '../Card'
import { DataTable, type Column } from '../DataTable'
import { EmptyState } from '../EmptyState'
import { InviteMemberModal } from './InviteMemberModal'

export function MembersPanel({ timezone }: { timezone: string }) {
  const { session } = useAuth()
  const members = useMembers()
  const invitations = useInvitations()
  const updateMember = useUpdateMember()
  const revoke = useRevokeInvitation()

  const [inviteOpen, setInviteOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  async function change(membershipId: string, changes: { role?: CompanyRole; isActive?: boolean }) {
    setActionError(null)
    try {
      await updateMember.mutateAsync({ membershipId, ...changes })
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : 'Could not update that member.')
    }
  }

  const isSelf = (member: Member) => member.userId === session?.user.id

  const memberColumns: Column<Member>[] = [
    {
      header: 'Member',
      cell: (member) => (
        <div className="flex items-center gap-3">
          <Avatar firstName={member.firstName} lastName={member.lastName} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-fg-heading">
              {member.firstName} {member.lastName}
              {isSelf(member) && <span className="ml-2 text-xs text-fg-muted">(you)</span>}
            </p>
            <p className="truncate text-xs text-fg-muted">{member.email}</p>
          </div>
        </div>
      ),
    },
    {
      header: 'Role',
      cell: (member) =>
        isSelf(member) ? (
          <Badge tone={ROLE_TONES[member.role]} dot>
            {ROLE_LABELS[member.role]}
          </Badge>
        ) : (
          <select
            value={member.role}
            aria-label={`Role for ${member.firstName} ${member.lastName}`}
            disabled={updateMember.isPending}
            onChange={(e) => void change(member.membershipId, { role: e.target.value as CompanyRole })}
            className="h-9 rounded-lg border border-border bg-surface px-2 text-sm text-fg disabled:opacity-60"
          >
            {ROLE_ORDER.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        ),
    },
    {
      header: 'Status',
      hideBelow: 'sm',
      cell: (member) => (
        <Badge tone={member.isActive ? 'success' : 'gray'} dot>
          {member.isActive ? 'Active' : 'Deactivated'}
        </Badge>
      ),
    },
    {
      header: 'Last sign-in',
      hideBelow: 'lg',
      cell: (member) => (
        <span className="text-sm text-fg-muted">
          {member.lastLoginAt ? formatDateTime(member.lastLoginAt, timezone) : 'Never'}
        </span>
      ),
    },
    {
      header: 'Actions',
      align: 'right',
      cell: (member) =>
        isSelf(member) ? null : (
          <Button
            variant={member.isActive ? 'secondary' : 'primary'}
            size="sm"
            disabled={updateMember.isPending}
            onClick={() => void change(member.membershipId, { isActive: !member.isActive })}
          >
            {member.isActive ? 'Deactivate' : 'Reactivate'}
          </Button>
        ),
    },
  ]

  const invitationColumns: Column<Invitation>[] = [
    {
      header: 'Invitee',
      cell: (invitation) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-fg-heading">
            {invitation.firstName} {invitation.lastName}
          </p>
          <p className="truncate text-xs text-fg-muted">{invitation.email}</p>
        </div>
      ),
    },
    {
      header: 'Role',
      cell: (invitation) => (
        <Badge tone={ROLE_TONES[invitation.role]}>{ROLE_LABELS[invitation.role]}</Badge>
      ),
    },
    {
      header: 'Expires',
      hideBelow: 'sm',
      cell: (invitation) => (
        <span className="text-sm text-fg-muted">{formatRelative(invitation.expiresAt)}</span>
      ),
    },
    {
      header: 'Actions',
      align: 'right',
      cell: (invitation) => (
        <Button
          variant="ghost"
          size="sm"
          disabled={revoke.isPending}
          onClick={() => void revoke.mutateAsync(invitation.id)}
        >
          Revoke
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      {actionError && (
        <p
          role="alert"
          className="rounded-lg bg-error-50 px-4 py-3 text-sm text-error-700 dark:bg-error-500/15 dark:text-error-400"
        >
          {actionError}
        </p>
      )}

      <Card padded={false}>
        <div className="p-5 md:p-6">
          <CardHeader
            title="Members"
            description="Everyone with access to this company's data."
            action={
              <Button
                icon={<UserPlus size={16} aria-hidden />}
                onClick={() => setInviteOpen(true)}
              >
                Invite member
              </Button>
            }
          />
        </div>
        <div className="border-t border-border">
          <DataTable
            caption="Company members"
            columns={memberColumns}
            rows={members.data ?? []}
            rowKey={(member) => member.membershipId}
            isLoading={members.isPending}
            empty={<EmptyState icon={Users} title="No members yet" />}
          />
        </div>
      </Card>

      {(invitations.data?.length ?? 0) > 0 && (
        <Card padded={false}>
          <div className="p-5 md:p-6">
            <CardHeader
              title="Pending invitations"
              description="Links that have been created but not yet accepted."
            />
          </div>
          <div className="border-t border-border">
            <DataTable
              caption="Pending invitations"
              columns={invitationColumns}
              rows={invitations.data ?? []}
              rowKey={(invitation) => invitation.id}
              density="compact"
              empty={<EmptyState icon={Mail} title="No pending invitations" />}
            />
          </div>
        </Card>
      )}

      <InviteMemberModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </div>
  )
}
