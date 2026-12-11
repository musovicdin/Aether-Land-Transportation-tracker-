import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, apiList, type PageMeta } from '../api'
import type {
  UserSettableVehicleStatus,
  Vehicle,
  VehicleInput,
  VehicleQuery,
} from '../types/vehicles'

export type Paginated<T> = { data: T[]; meta: PageMeta }

function toSearchParams(query: VehicleQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    sort: query.sort,
    direction: query.direction,
  })

  if (query.search.trim()) params.set('search', query.search.trim())
  if (query.vehicleType) params.set('vehicleType', query.vehicleType)
  if (query.status) params.set('status', query.status)

  return params.toString()
}

export function useVehicles(query: VehicleQuery) {
  return useQuery({
    queryKey: ['vehicles', query],
    queryFn: () => apiList<Vehicle>(`/api/vehicles?${toSearchParams(query)}`),
    placeholderData: (previous) => previous,
  })
}

function invalidate(queryClient: ReturnType<typeof useQueryClient>) {
  return queryClient.invalidateQueries({ queryKey: ['vehicles'] })
}

export function useCreateVehicle() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: VehicleInput) =>
      api<Vehicle>('/api/vehicles', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidate(queryClient),
  })
}

export function useUpdateVehicle() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, ...changes }: { id: string } & Partial<VehicleInput>) =>
      api<Vehicle>(`/api/vehicles/${id}`, { method: 'PATCH', body: JSON.stringify(changes) }),
    onSuccess: () => invalidate(queryClient),
  })
}

export function useSetVehicleStatus() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: UserSettableVehicleStatus }) =>
      api<Vehicle>(`/api/vehicles/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => invalidate(queryClient),
  })
}
