import { useQuery } from '@tanstack/react-query'

import { api } from '../api'
import type { Fleet } from '../types/tracking'

export const FLEET_REFETCH_MS = 5_000

export function useFleet() {
  return useQuery({
    queryKey: ['fleet'],
    queryFn: () => api<Fleet>('/api/tracking/fleet'),
    refetchInterval: FLEET_REFETCH_MS,
  })
}
