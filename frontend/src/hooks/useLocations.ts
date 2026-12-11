import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, apiList, type PageMeta } from '../api'
import type { LocationInput, LocationQuery, Location } from '../types/locations'

export type Paginated<T> = { data: T[]; meta: PageMeta }

function toSearchParams(query: LocationQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    sort: query.sort,
    direction: query.direction,
  })

  if (query.search.trim()) params.set('search', query.search.trim())
  if (query.locationType) params.set('locationType', query.locationType)
  if (query.isActive) params.set('isActive', query.isActive)

  return params.toString()
}

export function useLocations(query: LocationQuery) {
  return useQuery({
    queryKey: ['locations', query],
    queryFn: () => apiList<Location>(`/api/locations?${toSearchParams(query)}`),
    placeholderData: (previous) => previous,
  })
}

function invalidate(queryClient: ReturnType<typeof useQueryClient>) {
  return queryClient.invalidateQueries({ queryKey: ['locations'] })
}

export function useCreateLocation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: LocationInput) =>
      api<Location>('/api/locations', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidate(queryClient),
  })
}

export function useUpdateLocation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, ...changes }: { id: string } & Partial<LocationInput>) =>
      api<Location>(`/api/locations/${id}`, { method: 'PATCH', body: JSON.stringify(changes) }),
    onSuccess: () => invalidate(queryClient),
  })
}

export function useSetLocationActive() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api<Location>(`/api/locations/${id}/active`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: () => invalidate(queryClient),
  })
}
