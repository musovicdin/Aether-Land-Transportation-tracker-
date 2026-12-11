import type { Request, Response } from 'express';

import { authOf } from '../lib/authContext.js';
import { validated } from '../lib/validated.js';
import type { RunReportRequest } from '../schemas/report.js';
import * as reportService from '../services/reportService.js';

export async function runReport(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { params, query } = validated<RunReportRequest>(req);

  res.json({ data: await reportService.runReport(companyId, params.report, query) });
}
