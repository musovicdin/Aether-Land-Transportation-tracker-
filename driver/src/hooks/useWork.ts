import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '../api'
import type { DriverSettableStatus, DriverStopStatus, DriverWork } from '../types'

export const WORK_REFETCH_MS = 20_000

const WORK_KEY = ['driver-work']

export function useWork() {
  return useQuery({
    queryKey: WORK_KEY,
    queryFn: () => api<DriverWork>('/api/driver/work'),
    refetchInterval: WORK_REFETCH_MS,
    refetchOnWindowFocus: true,
  })
}

function useWorkMutation<TInput>(request: (input: TInput) => Promise<DriverWork>) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: request,
    onSuccess: (work) => queryClient.setQueryData(WORK_KEY, work),
  })
}

export function useSetTransportStatus() {
  return useWorkMutation(({ transportId, status }: { transportId: string; status: DriverSettableStatus }) =>
    api<DriverWork>(`/api/driver/transports/${transportId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  )
}

export function useSetStopStatus() {
  return useWorkMutation(
    ({
      transportId,
      stopId,
      status,
    }: {
      transportId: string
      stopId: string
      status: DriverStopStatus
    }) =>
      api<DriverWork>(`/api/driver/transports/${transportId}/stops/${stopId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
  )
}

export function useReportCondition() {
  return useWorkMutation(
    ({
      transportId,
      action,
      reason,
    }: {
      transportId: string
      action: 'report_delay' | 'report_exception'
      reason: string
    }) =>
      api<DriverWork>(`/api/driver/transports/${transportId}/condition`, {
        method: 'POST',
        body: JSON.stringify({ action, reason }),
      }),
  )
}
