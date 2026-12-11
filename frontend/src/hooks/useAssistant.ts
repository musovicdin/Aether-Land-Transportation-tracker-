import { useMutation } from '@tanstack/react-query'

import { api } from '../api'
import type { AssistantAnswer } from '../types/assistant'

export function useAssistant() {
  return useMutation({
    mutationFn: (question: string) =>
      api<AssistantAnswer>('/api/assistant/ask', {
        method: 'POST',
        body: JSON.stringify({ question }),
      }),
  })
}
