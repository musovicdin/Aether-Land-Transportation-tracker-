import type { Request, Response } from 'express';

import { authOf } from '../lib/authContext.js';
import * as dashboardService from '../services/dashboardService.js';

export async function getDashboard(req: Request, res: Response) {
  const { companyId } = authOf(req);

  res.json({ data: await dashboardService.getDashboard(companyId) });
}
