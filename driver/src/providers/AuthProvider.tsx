import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'

import { api } from '../api'
import { onUnauthorized } from '../lib/sessionEvents'
import type { Session } from '../types'
import { AuthContext, type AuthValue } from './authContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    api<Session>('/api/auth/me')
      .then((value) => {
        if (!cancelled) setSession(value)
      })
      .catch(() => {
        if (!cancelled) setSession(null)
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => onUnauthorized(() => setSession(null)), [])

  const signIn = useCallback(async (email: string, pin: string) => {
    setSession(await api<Session>('/api/auth/login/pin', {
      method: 'POST',
      body: JSON.stringify({ email, pin }),
    }))
  }, [])

  const signOut = useCallback(async () => {
    await api<null>('/api/auth/logout', { method: 'POST' }).catch(() => null)
    setSession(null)
  }, [])

  const value = useMemo<AuthValue>(
    () => ({ session, isLoading, signIn, signOut }),
    [session, isLoading, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
