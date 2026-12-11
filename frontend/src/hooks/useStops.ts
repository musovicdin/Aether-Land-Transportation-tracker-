import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '../api'
import type {
  AdvanceableStopStatus,
  CargoOperationInput,
  OperationKind,
  StopInput,
  TransportStop,
} from '../types/transports'

export function useStops(transportId: string | undefined) {
  return useQuery({
    queryKey: ['stops', transportId],
    queryFn: () => api<TransportStop[]>(`/api/transports/${transportId}/stops`),
    enabled: Boolean(transportId),
  })
}

function useStopMutation(transportId: string | undefined) {
  const queryClient = useQueryClient()

  return (stops: TransportStop[]) => {
    queryClient.setQueryData(['stops', transportId], stops)

    return Promise.all([
      queryClient.invalidateQueries({ queryKey: ['transport', transportId] }),
      queryClient.invalidateQueries({ queryKey: ['transport-events', transportId] }),
      queryClient.invalidateQueries({ queryKey: ['transports'] }),
    ])
  }
}

export function useAddStop(transportId: string | undefined) {
  const onDone = useStopMutation(transportId)

  return useMutation({
    mutationFn: (input: StopInput) =>
      api<TransportStop[]>(`/api/transports/${transportId}/stops`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: onDone,
  })
}

export function useUpdateStop(transportId: string | undefined) {
  const onDone = useStopMutation(transportId)

  return useMutation({
    mutationFn: ({ stopId, ...changes }: { stopId: string } & StopInput) =>
      api<TransportStop[]>(`/api/transports/${transportId}/stops/${stopId}`, {
        method: 'PATCH',
        body: JSON.stringify(changes),
      }),
    onSuccess: onDone,
  })
}

export function useRemoveStop(transportId: string | undefined) {
  const onDone = useStopMutation(transportId)

  return useMutation({
    mutationFn: (stopId: string) =>
      api<TransportStop[]>(`/api/transports/${transportId}/stops/${stopId}`, {
        method: 'DELETE',
      }),
    onSuccess: onDone,
  })
}

export function useReorderStops(transportId: string | undefined) {
  const onDone = useStopMutation(transportId)

  return useMutation({
    mutationFn: (stopIds: string[]) =>
      api<TransportStop[]>(`/api/transports/${transportId}/stops/reorder`, {
        method: 'PATCH',
        body: JSON.stringify({ stopIds }),
      }),
    onSuccess: onDone,
  })
}

export function useSetStopStatus(transportId: string | undefined) {
  const onDone = useStopMutation(transportId)

  return useMutation({
    mutationFn: ({ stopId, status }: { stopId: string; status: AdvanceableStopStatus }) =>
      api<TransportStop[]>(`/api/transports/${transportId}/stops/${stopId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: onDone,
  })
}

export function useStartOperation(transportId: string | undefined) {
  const onDone = useStopMutation(transportId)

  return useMutation({
    mutationFn: ({
      stopId,
      kind,
      ...input
    }: { stopId: string; kind: OperationKind } & CargoOperationInput) =>
      api<TransportStop[]>(`/api/transports/${transportId}/stops/${stopId}/${kind}`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: onDone,
  })
}

export function useCompleteOperation(transportId: string | undefined) {
  const onDone = useStopMutation(transportId)

  return useMutation({
    mutationFn: ({
      stopId,
      kind,
      ...input
    }: { stopId: string; kind: OperationKind } & CargoOperationInput) =>
      api<TransportStop[]>(
        `/api/transports/${transportId}/stops/${stopId}/${kind}/completion`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: onDone,
  })
}
