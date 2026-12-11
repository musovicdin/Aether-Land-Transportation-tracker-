import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, apiList, type PageMeta } from '../api'
import type {
  ConditionAction,
  Transport,
  TransportEvent,
  TransportInput,
  TransportQuery,
  TransportStatus,
} from '../types/transports'

function toSearchParams(query: TransportQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    sort: query.sort,
    direction: query.direction,
  })

  if (query.search.trim()) params.set('search', query.search.trim())
  if (query.status) params.set('status', query.status)
  if (query.priority) params.set('priority', query.priority)
  if (query.vehicleId) params.set('vehicleId', query.vehicleId)
  if (query.driverId) params.set('driverId', query.driverId)
  if (query.delayed) params.set('delayed', query.delayed)
  if (query.originLocationId) params.set('originLocationId', query.originLocationId)
  if (query.destinationLocationId) {
    params.set('destinationLocationId', query.destinationLocationId)
  }

  return params.toString()
}

export function useTransports(query: TransportQuery, refetchMs?: number) {
  return useQuery({
    queryKey: ['transports', query],
    queryFn: () => apiList<Transport>(`/api/transports?${toSearchParams(query)}`),
    placeholderData: (previous) => previous,
    refetchInterval: refetchMs,
  })
}

export function useTransport(transportId: string | undefined) {
  return useQuery({
    queryKey: ['transport', transportId],
    queryFn: () => api<Transport>(`/api/transports/${transportId}`),
    enabled: Boolean(transportId),
  })
}

export function useTransportEvents(
  transportId: string | undefined,
  includePositions = false,
) {
  return useQuery({
    queryKey: ['transport-events', transportId, includePositions],
    queryFn: () =>
      apiList<TransportEvent, PageMeta & { hiddenPositions: number }>(
        `/api/transports/${transportId}/events?pageSize=100&includePositions=${includePositions}`,
      ),
    enabled: Boolean(transportId),
  })
}

function useInvalidateTransport(transportId?: string) {
  const queryClient = useQueryClient()

  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['transports'] }),
      queryClient.invalidateQueries({ queryKey: ['transport', transportId] }),
      queryClient.invalidateQueries({ queryKey: ['transport-events', transportId] }),
      queryClient.invalidateQueries({ queryKey: ['vehicles'] }),
      queryClient.invalidateQueries({ queryKey: ['drivers'] }),
    ])
}

export function useCreateTransport() {
  const invalidate = useInvalidateTransport()

  return useMutation({
    mutationFn: (input: TransportInput) =>
      api<Transport>('/api/transports', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: invalidate,
  })
}

export function useUpdateTransport(transportId?: string) {
  const invalidate = useInvalidateTransport(transportId)

  return useMutation({
    mutationFn: ({ id, ...changes }: { id: string } & TransportInput) =>
      api<Transport>(`/api/transports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      }),
    onSuccess: invalidate,
  })
}

export function useSetAssignment(transportId?: string) {
  const invalidate = useInvalidateTransport(transportId)

  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string
      vehicleId?: string | null
      driverId?: string | null
    }) =>
      api<Transport>(`/api/transports/${id}/assignment`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    onSuccess: invalidate,
  })
}

export function useSetTransportStatus(transportId?: string) {
  const invalidate = useInvalidateTransport(transportId)

  return useMutation({
    mutationFn: ({
      id,
      status,
      reason,
    }: {
      id: string
      status: TransportStatus
      reason?: string
    }) =>
      api<Transport>(`/api/transports/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason }),
      }),
    onSuccess: invalidate,
  })
}

export function useSetTransportCondition(transportId?: string) {
  const invalidate = useInvalidateTransport(transportId)

  return useMutation({
    mutationFn: ({
      id,
      action,
      reason,
    }: {
      id: string
      action: ConditionAction
      reason?: string
    }) =>
      api<Transport>(`/api/transports/${id}/condition`, {
        method: 'PATCH',
        body: JSON.stringify({ action, reason }),
      }),
    onSuccess: invalidate,
  })
}
