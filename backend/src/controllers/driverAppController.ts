import type { Request, Response } from 'express';

import { authOf } from '../lib/authContext.js';
import { pathParam } from '../lib/requestParams.js';
import { validated } from '../lib/validated.js';
import type {
  DriverConditionInput,
  DriverStatusInput,
  DriverStopStatusInput,
} from '../schemas/driverApp.js';
import * as driverAppService from '../services/driverAppService.js';

export async function getMyWork(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);

  res.json({ data: await driverAppService.getMyWork(companyId, userId) });
}

export async function setMyTransportStatus(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);
  const { body } = validated<DriverStatusInput>(req);
  const transportId = pathParam(req, 'transportId');

  res.json({
    data: await driverAppService.setMyTransportStatus(companyId, userId, transportId, body.status),
  });
}

export async function setMyStopStatus(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);
  const { body } = validated<DriverStopStatusInput>(req);
  const transportId = pathParam(req, 'transportId');
  const stopId = pathParam(req, 'stopId');

  res.json({
    data: await driverAppService.setMyStopStatus(
      companyId,
      userId,
      transportId,
      stopId,
      body.status,
    ),
  });
}

export async function reportMyCondition(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);
  const { body } = validated<DriverConditionInput>(req);
  const transportId = pathParam(req, 'transportId');

  res.json({
    data: await driverAppService.reportMyCondition(
      companyId,
      userId,
      transportId,
      body.action,
      body.reason,
    ),
  });
}
