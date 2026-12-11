import { useState } from 'react'

import { Card } from '../components/Card'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { TabPanel, Tabs, type TabDef } from '../components/Tabs'
import { CompanyProfilePanel } from '../components/settings/CompanyProfilePanel'
import { MembersPanel } from '../components/settings/MembersPanel'
import { useAuth } from '../hooks/useAuth'
import { useInvitations, useMembers } from '../hooks/useMembers'

type TabId = 'members' | 'company'

export function SettingsPage() {
  const { session, hasRole } = useAuth()
  const isAdmin = hasRole('company_admin')
  const [tab, setTab] = useState<TabId>(isAdmin ? 'members' : 'company')

  const members = useMembers({ enabled: isAdmin })
  const invitations = useInvitations({ enabled: isAdmin })

  if (!session) return null

  const tabs: TabDef<TabId>[] = [
    ...(isAdmin
      ? ([
          { id: 'members', label: 'Users & Permissions', count: members.data?.length },
        ] as TabDef<TabId>[])
      : []),
    { id: 'company', label: 'Company Profile' },
  ]

  return (
    <>
      <PageHeader
        title="Settings"
        description="Company profile, members and their permissions."
      />

      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      {tab === 'members' &&
        (isAdmin ? (
          <TabPanel id="members">
            <MembersPanel timezone={session.company.timezone} />
            {invitations.isError && (
              <p className="mt-4 text-xs text-fg-muted">
                Pending invitations could not be loaded.
              </p>
            )}
          </TabPanel>
        ) : (
          <TabPanel id="members">
            <Card padded={false}>
              <EmptyState
                title="Not available"
                description="Only a company admin can manage members."
              />
            </Card>
          </TabPanel>
        ))}

      {tab === 'company' && (
        <TabPanel id="company">
          <CompanyProfilePanel canEdit={isAdmin} />
        </TabPanel>
      )}
    </>
  )
}
