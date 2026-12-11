import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '../api'
import type { Company } from '../types/members'

const COMPANY_KEY = ['company'] as const

export function useCompany() {
  return useQuery({
    queryKey: COMPANY_KEY,
    queryFn: () => api<Company>('/api/company'),
  })
}

export function useUpdateCompany() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (changes: { name?: string; timezone?: string }) =>
      api<Company>('/api/company', { method: 'PATCH', body: JSON.stringify(changes) }),
    onSuccess: (company) => {
      queryClient.setQueryData(COMPANY_KEY, company)
      void queryClient.invalidateQueries({ queryKey: ['session'] })
    },
  })
}
