import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, apiList, type PageMeta } from '../api'
import type {
  Driver,
  DriverInput,
  DriverQuery,
  UserSettableDriverStatus,
} from '../types/drivers'

export type Paginated<T> = { data: T[]; meta: PageMeta }

function toSearchParams(query: DriverQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    sort: query.sort,
    direction: query.direction,
  })

  if (query.search.trim()) params.set('search', query.search.trim())
  if (query.status) params.set('status', query.status)
  if (query.licence) params.set('licence', query.licence)

  return params.toString()
}

export function useDrivers(query: DriverQuery) {
  return useQuery({
    queryKey: ['drivers', query],
    queryFn: () => apiList<Driver>(`/api/drivers?${toSearchParams(query)}`),
    placeholderData: (previous) => previous,
  })
}

function invalidate(queryClient: ReturnType<typeof useQueryClient>) {
  return queryClient.invalidateQueries({ queryKey: ['drivers'] })
}

export function useCreateDriver() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: DriverInput) =>
      api<Driver>('/api/drivers', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidate(queryClient),
  })
}

export function useUpdateDriver() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, ...changes }: { id: string } & Partial<DriverInput>) =>
      api<Driver>(`/api/drivers/${id}`, { method: 'PATCH', body: JSON.stringify(changes) }),
    onSuccess: () => invalidate(queryClient),
  })
}

export function useSetDriverStatus() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: UserSettableDriverStatus }) =>
      api<Driver>(`/api/drivers/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => invalidate(queryClient),
  })
}
