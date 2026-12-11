import type { Request, Response } from 'express';

import { authOf } from '../lib/authContext.js';
import { pathParam } from '../lib/requestParams.js';
import * as anchorService from '../services/anchorService.js';

export async function listAnchors(req: Request, res: Response) {
  const { companyId } = authOf(req);

  res.json({
    data: await anchorService.listTransportAnchors(companyId, pathParam(req, 'transportId')),
  });
}

export async function verifyAnchor(req: Request, res: Response) {
  const { companyId } = authOf(req);

  res.json({
    data: await anchorService.verifyAnchor(
      companyId,
      pathParam(req, 'transportId'),
      pathParam(req, 'anchorId'),
    ),
  });
}
