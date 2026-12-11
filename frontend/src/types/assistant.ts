export type AssistantToolCall = {
  name: string
  args: Record<string, unknown>
}

export type AssistantAnswer = {
  answer: string
  toolCalls: AssistantToolCall[]
  model: string
}
