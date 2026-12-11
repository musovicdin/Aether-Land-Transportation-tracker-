import type { Request, Response } from 'express';

import { authOf } from '../lib/authContext.js';
import * as trackingService from '../services/trackingService.js';

export async function getFleet(req: Request, res: Response) {
  const { companyId } = authOf(req);

  res.json({ data: await trackingService.getFleet(companyId) });
}
