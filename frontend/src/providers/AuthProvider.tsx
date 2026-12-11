import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, type ReactNode } from 'react'

import { api } from '../api'
import { onUnauthorized } from '../lib/sessionEvents'
import type { CompanyRole, SessionUser } from '../types/auth'
import { AuthContext } from './authContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()

  const { data: session, isPending } = useQuery({
    queryKey: ['session'],
    queryFn: () => api<SessionUser>('/api/auth/me'),
    retry: false,
    staleTime: Infinity,
    throwOnError: false,
  })

  const clearSession = useCallback(() => {
    queryClient.setQueryData(['session'], null)
  }, [queryClient])

  useEffect(() => onUnauthorized(clearSession), [clearSession])

  const loginMutation = useMutation({
    mutationFn: (credentials: { email: string; password: string }) =>
      api<SessionUser>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(['session'], data)
    },
  })

  const logoutMutation = useMutation({
    mutationFn: () => api<void>('/api/auth/logout', { method: 'POST' }),
    onSettled: () => {
      queryClient.setQueryData(['session'], null)
      queryClient.clear()
    },
  })

  const login = useCallback(
    async (email: string, password: string) => {
      await loginMutation.mutateAsync({ email, password })
    },
    [loginMutation],
  )

  const logout = useCallback(async () => {
    await logoutMutation.mutateAsync()
  }, [logoutMutation])

  const current = session ?? null

  const hasRole = useCallback(
    (...roles: CompanyRole[]) => (current ? roles.includes(current.role) : false),
    [current],
  )

  return (
    <AuthContext.Provider
      value={{ session: current, isLoading: isPending, login, logout, hasRole }}
    >
      {children}
    </AuthContext.Provider>
  )
}

