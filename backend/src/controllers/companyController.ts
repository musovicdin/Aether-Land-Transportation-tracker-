import type { Request, Response } from 'express';

import { authOf } from '../lib/authContext.js';
import * as companyService from '../services/companyService.js';

export async function getCompany(req: Request, res: Response) {
  const { companyId } = authOf(req);
  res.json({ data: await companyService.getCompany(companyId) });
}

export async function updateCompany(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { name, timezone } = req.body;

  res.json({ data: await companyService.updateCompany(companyId, { name, timezone }) });
}
