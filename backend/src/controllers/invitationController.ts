import type { Request, Response } from 'express';

import { pathParam } from '../lib/requestParams.js';
import * as invitationService from '../services/invitationService.js';

export async function peek(req: Request, res: Response) {
  res.json({ data: await invitationService.peekInvitation(pathParam(req, 'token')) });
}

export async function accept(req: Request, res: Response) {
  const { password } = req.body;
  res.json({
    data: await invitationService.acceptInvitation(pathParam(req, 'token'), { password }),
  });
}
