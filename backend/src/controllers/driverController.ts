import type { Request, Response } from 'express';

import { authOf } from '../lib/authContext.js';
import { pathParam } from '../lib/requestParams.js';
import { validated } from '../lib/validated.js';
import type {
  CreateDriverRequest,
  ListDriversRequest,
  SetDriverStatusRequest,
  UpdateDriverRequest,
} from '../schemas/driver.js';
import * as driverService from '../services/driverService.js';

export async function listDrivers(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { query } = validated<ListDriversRequest>(req);

  res.json(await driverService.listDrivers(companyId, query));
}

export async function getDriver(req: Request, res: Response) {
  const { companyId } = authOf(req);
  res.json({ data: await driverService.getDriver(companyId, pathParam(req, 'driverId')) });
}

export async function createDriver(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { body } = validated<CreateDriverRequest>(req);

  res.status(201).json({ data: await driverService.createDriver(companyId, body) });
}

export async function updateDriver(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { body } = validated<UpdateDriverRequest>(req);

  res.json({
    data: await driverService.updateDriver(companyId, pathParam(req, 'driverId'), body),
  });
}

export async function setDriverStatus(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { body } = validated<SetDriverStatusRequest>(req);

  res.json({
    data: await driverService.setDriverStatus(
      companyId,
      pathParam(req, 'driverId'),
      body.status,
    ),
  });
}
