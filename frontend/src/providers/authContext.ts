import { createContext } from 'react'

import type { CompanyRole, SessionUser } from '../types/auth'

export type AuthValue = {
  session: SessionUser | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  hasRole: (...roles: CompanyRole[]) => boolean
}

export const AuthContext = createContext<AuthValue | null>(null)
