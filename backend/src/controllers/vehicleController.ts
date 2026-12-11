import type { Request, Response } from 'express';

import { authOf } from '../lib/authContext.js';
import { pathParam } from '../lib/requestParams.js';
import { validated } from '../lib/validated.js';
import type {
  CreateVehicleRequest,
  ListVehiclesRequest,
  SetVehicleStatusRequest,
  UpdateVehicleRequest,
} from '../schemas/vehicle.js';
import * as vehicleService from '../services/vehicleService.js';

export async function listVehicles(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { query } = validated<ListVehiclesRequest>(req);

  res.json(await vehicleService.listVehicles(companyId, query));
}

export async function getVehicle(req: Request, res: Response) {
  const { companyId } = authOf(req);
  res.json({ data: await vehicleService.getVehicle(companyId, pathParam(req, 'vehicleId')) });
}

export async function createVehicle(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { body } = validated<CreateVehicleRequest>(req);

  res.status(201).json({ data: await vehicleService.createVehicle(companyId, body) });
}

export async function updateVehicle(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { body } = validated<UpdateVehicleRequest>(req);

  const vehicle = await vehicleService.updateVehicle(
    companyId,
    pathParam(req, 'vehicleId'),
    body,
  );

  res.json({ data: vehicle });
}

export async function setVehicleStatus(req: Request, res: Response) {
  const { companyId } = authOf(req);
  const { body } = validated<SetVehicleStatusRequest>(req);

  const vehicle = await vehicleService.setVehicleStatus(
    companyId,
    pathParam(req, 'vehicleId'),
    body.status,
  );

  res.json({ data: vehicle });
}
