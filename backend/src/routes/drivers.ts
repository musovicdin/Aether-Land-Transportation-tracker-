import { Router } from 'express';

import * as driverController from '../controllers/driverController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireOfficeRole, requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import {
  createDriverSchema,
  driverIdSchema,
  listDriversSchema,
  setDriverStatusSchema,
  updateDriverSchema,
} from '../schemas/driver.js';

export const driverRouter = Router();

driverRouter.use(requireAuth);
driverRouter.use(requireOfficeRole);

const canWrite = requireRole('company_admin', 'dispatcher');

driverRouter.get('/', validate(listDriversSchema), driverController.listDrivers);
driverRouter.get('/:driverId', validate(driverIdSchema), driverController.getDriver);

driverRouter.post('/', canWrite, validate(createDriverSchema), driverController.createDriver);
driverRouter.patch(
  '/:driverId',
  canWrite,
  validate(updateDriverSchema),
  driverController.updateDriver,
);
driverRouter.patch(
  '/:driverId/status',
  canWrite,
  validate(setDriverStatusSchema),
  driverController.setDriverStatus,
);
