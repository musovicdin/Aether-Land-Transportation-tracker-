import type { Request, Response } from 'express';

import { authOf } from '../lib/authContext.js';
import { pathParam } from '../lib/requestParams.js';
import { validated } from '../lib/validated.js';
import type {
  AddStopRequest,
  CompleteOperationRequest,
  ReorderStopsRequest,
  SetStopStatusRequest,
  StartOperationRequest,
  UpdateStopRequest,
} from '../schemas/stop.js';
import type { OperationKind } from '../services/transportLifecycle.js';
import * as stopService from '../services/stopService.js';

export async function listStops(req: Request, res: Response) {
  const { companyId } = authOf(req);

  res.json({ data: await stopService.listStops(companyId, pathParam(req, 'transportId')) });
}

export async function addStop(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);
  const { body } = validated<AddStopRequest>(req);

  res.status(201).json({
    data: await stopService.addStop(companyId, userId, pathParam(req, 'transportId'), body),
  });
}

export async function updateStop(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);
  const { body } = validated<UpdateStopRequest>(req);

  res.json({
    data: await stopService.updateStop(
      companyId,
      userId,
      pathParam(req, 'transportId'),
      pathParam(req, 'stopId'),
      body,
    ),
  });
}

export async function removeStop(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);

  res.json({
    data: await stopService.removeStop(
      companyId,
      userId,
      pathParam(req, 'transportId'),
      pathParam(req, 'stopId'),
    ),
  });
}

export async function reorderStops(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);
  const { body } = validated<ReorderStopsRequest>(req);

  res.json({
    data: await stopService.reorderStops(
      companyId,
      userId,
      pathParam(req, 'transportId'),
      body.stopIds,
    ),
  });
}

export async function setStopStatus(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);
  const { body } = validated<SetStopStatusRequest>(req);

  res.json({
    data: await stopService.setStopStatus(
      companyId,
      userId,
      pathParam(req, 'transportId'),
      pathParam(req, 'stopId'),
      body.status,
    ),
  });
}

function startHandler(kind: OperationKind) {
  return async (req: Request, res: Response) => {
    const { companyId, userId } = authOf(req);
    const { body } = validated<StartOperationRequest>(req);

    res.status(201).json({
      data: await stopService.startStopOperation(
        companyId,
        userId,
        pathParam(req, 'transportId'),
        pathParam(req, 'stopId'),
        kind,
        body,
      ),
    });
  };
}

function completeHandler(kind: OperationKind) {
  return async (req: Request, res: Response) => {
    const { companyId, userId } = authOf(req);
    const { body } = validated<CompleteOperationRequest>(req);

    res.json({
      data: await stopService.completeStopOperation(
        companyId,
        userId,
        pathParam(req, 'transportId'),
        pathParam(req, 'stopId'),
        kind,
        body,
      ),
    });
  };
}

export const startLoading = startHandler('loading');
export const completeLoading = completeHandler('loading');
export const startUnloading = startHandler('unloading');
export const completeUnloading = completeHandler('unloading');
