import type { Request, Response } from 'express';

import { authOf } from '../lib/authContext.js';
import { pathParam } from '../lib/requestParams.js';
import { validated } from '../lib/validated.js';
import type {
  CreateTransportRequest,
  ListTransportEventsRequest,
  ListTransportsRequest,
  SetAssignmentRequest,
  SetConditionRequest,
  SetTransportStatusRequest,
  UpdateTransportRequest,
} from '../schemas/transport.js';
import * as transportEventService from '../services/transportEventService.js';
import * as transportService from '../services/transportService.js';

export async function listTransports(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { query } = validated<ListTransportsRequest>(req);

  res.json(await transportService.listTransports(companyId, query));
}

export async function getTransport(req: Request, res: Response) {
  const { companyId } = authOf(req);

  res.json({
    data: await transportService.getTransport(companyId, pathParam(req, 'transportId')),
  });
}

export async function createTransport(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);
  const { body } = validated<CreateTransportRequest>(req);

  res.status(201).json({ data: await transportService.createTransport(companyId, userId, body) });
}

export async function updateTransport(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);
  const { body } = validated<UpdateTransportRequest>(req);

  res.json({
    data: await transportService.updateTransport(
      companyId,
      userId,
      pathParam(req, 'transportId'),
      body,
    ),
  });
}

export async function setAssignment(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);
  const { body } = validated<SetAssignmentRequest>(req);

  res.json({
    data: await transportService.setTransportAssignment(
      companyId,
      userId,
      pathParam(req, 'transportId'),
      body,
    ),
  });
}

export async function setStatus(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);
  const { body } = validated<SetTransportStatusRequest>(req);

  res.json({
    data: await transportService.setTransportStatus(
      companyId,
      userId,
      pathParam(req, 'transportId'),
      body.status,
      body.reason,
    ),
  });
}

export async function setCondition(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);
  const { body } = validated<SetConditionRequest>(req);

  res.json({
    data: await transportService.setTransportCondition(
      companyId,
      userId,
      pathParam(req, 'transportId'),
      body.action,
      body.reason,
    ),
  });
}

export async function listEvents(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { query } = validated<ListTransportEventsRequest>(req);

  res.json(
    await transportEventService.listTransportEvents(
      companyId,
      pathParam(req, 'transportId'),
      query,
    ),
  );
}
