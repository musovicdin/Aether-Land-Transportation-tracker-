import { z } from 'zod';

export const askAssistantSchema = z.object({
  body: z.object({
    question: z
      .string()
      .trim()
      .min(3, 'Ask a question of at least 3 characters')
      .max(500, 'Questions are limited to 500 characters'),
  }),
});

export type AskAssistantRequest = z.infer<typeof askAssistantSchema>;
