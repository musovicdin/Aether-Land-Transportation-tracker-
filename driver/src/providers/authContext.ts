import { createContext } from 'react'

import type { Session } from '../types'

export type AuthValue = {
  session: Session | null
  isLoading: boolean
  signIn: (email: string, pin: string) => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthValue | null>(null)
