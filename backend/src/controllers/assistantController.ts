import type { Request, Response } from 'express';

import { authOf } from '../lib/authContext.js';
import { validated } from '../lib/validated.js';
import type { AskAssistantRequest } from '../schemas/assistant.js';
import * as assistantService from '../services/assistantService.js';

export async function ask(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { body } = validated<AskAssistantRequest>(req);

  res.json({ data: await assistantService.ask(companyId, body.question) });
}
