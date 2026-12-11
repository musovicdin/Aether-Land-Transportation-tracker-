import { useQuery } from '@tanstack/react-query'

import { api } from '../api'
import type { Dashboard } from '../types/transports'

export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api<Dashboard>('/api/dashboard'),
    refetchInterval: 30_000,
  })
}
