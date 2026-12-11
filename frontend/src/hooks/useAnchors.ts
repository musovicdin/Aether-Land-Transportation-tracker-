import { useQuery } from '@tanstack/react-query'

import { api } from '../api'
import type { AnchorVerification, BlockchainAnchor } from '../types/transports'

export function useTransportAnchors(transportId: string | undefined) {
  return useQuery({
    queryKey: ['anchors', transportId],
    queryFn: () => api<BlockchainAnchor[]>(`/api/transports/${transportId}/anchors`),
    enabled: Boolean(transportId),
  })
}

export function useAnchorVerification(transportId: string, anchorId: string | null) {
  return useQuery({
    queryKey: ['anchor-verification', transportId, anchorId],
    queryFn: () =>
      api<AnchorVerification>(
        `/api/transports/${transportId}/anchors/${anchorId}/verification`,
      ),
    enabled: Boolean(anchorId),
    staleTime: 0,
    gcTime: 0,
  })
}
