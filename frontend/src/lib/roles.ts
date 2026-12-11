import type { BadgeTone } from '../components/Badge'
import type { CompanyRole } from '../types/auth'

export const ROLE_LABELS: Record<CompanyRole, string> = {
  company_admin: 'Company Admin',
  dispatcher: 'Dispatcher',
  viewer: 'Viewer',
}

export const ROLE_DESCRIPTIONS: Record<CompanyRole, string> = {
  company_admin: 'Full access to company data and settings, including members.',
  dispatcher: 'Create and update transports, assign vehicles and drivers.',
  viewer: 'Read-only access to tracking and reports.',
}

export const ROLE_TONES: Record<CompanyRole, BadgeTone> = {
  company_admin: 'brand',
  dispatcher: 'info',
  viewer: 'gray',
}

export const ROLE_ORDER: CompanyRole[] = ['company_admin', 'dispatcher', 'viewer']
