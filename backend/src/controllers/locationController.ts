import type { Request, Response } from 'express';

import { authOf } from '../lib/authContext.js';
import { pathParam } from '../lib/requestParams.js';
import { validated } from '../lib/validated.js';
import type {
  CreateLocationRequest,
  ListLocationsRequest,
  SetLocationActiveRequest,
  UpdateLocationRequest,
} from '../schemas/location.js';
import * as locationService from '../services/locationService.js';

export async function listLocations(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { query } = validated<ListLocationsRequest>(req);

  const result = await locationService.listLocations(companyId, query);

  res.json(result);
}

export async function getLocation(req: Request, res: Response) {
  const { companyId } = authOf(req);
  res.json({ data: await locationService.getLocation(companyId, pathParam(req, 'locationId')) });
}

export async function createLocation(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { body } = validated<CreateLocationRequest>(req);

  res.status(201).json({ data: await locationService.createLocation(companyId, body) });
}

export async function updateLocation(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { body } = validated<UpdateLocationRequest>(req);

  const location = await locationService.updateLocation(
    companyId,
    pathParam(req, 'locationId'),
    body,
  );

  res.json({ data: location });
}

export async function setLocationActive(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { body } = validated<SetLocationActiveRequest>(req);

  const location = await locationService.setLocationActive(
    companyId,
    pathParam(req, 'locationId'),
    body.isActive,
  );

  res.json({ data: location });
}
