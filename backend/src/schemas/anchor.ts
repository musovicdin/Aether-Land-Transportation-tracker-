import { z } from 'zod';

export const listAnchorsSchema = z.object({
  params: z.object({ transportId: z.uuid() }),
});

export const verifyAnchorSchema = z.object({
  params: z.object({ transportId: z.uuid(), anchorId: z.uuid() }),
});
