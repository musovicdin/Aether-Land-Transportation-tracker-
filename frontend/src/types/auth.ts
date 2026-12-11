export type CompanyRole = 'company_admin' | 'dispatcher' | 'viewer'

export type SessionUser = {
  user: { id: string; email: string; firstName: string; lastName: string }
  company: { id: string; name: string; slug: string; timezone: string }
  role: CompanyRole
  isPlatformAdmin: boolean
}
