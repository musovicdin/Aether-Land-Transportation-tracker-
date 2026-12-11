import { Router } from 'express';

import * as vehicleController from '../controllers/vehicleController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireOfficeRole, requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import {
  createVehicleSchema,
  listVehiclesSchema,
  setVehicleStatusSchema,
  updateVehicleSchema,
  vehicleIdSchema,
} from '../schemas/vehicle.js';

export const vehicleRouter = Router();

vehicleRouter.use(requireAuth);
vehicleRouter.use(requireOfficeRole);

const canWrite = requireRole('company_admin', 'dispatcher');

vehicleRouter.get('/', validate(listVehiclesSchema), vehicleController.listVehicles);
vehicleRouter.get('/:vehicleId', validate(vehicleIdSchema), vehicleController.getVehicle);

vehicleRouter.post('/', canWrite, validate(createVehicleSchema), vehicleController.createVehicle);
vehicleRouter.patch(
  '/:vehicleId',
  canWrite,
  validate(updateVehicleSchema),
  vehicleController.updateVehicle,
);
vehicleRouter.patch(
  '/:vehicleId/status',
  canWrite,
  validate(setVehicleStatusSchema),
  vehicleController.setVehicleStatus,
);
