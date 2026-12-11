import { Router } from 'express';

import * as driverAppController from '../controllers/driverAppController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import {
  driverConditionSchema,
  driverStatusSchema,
  driverStopStatusSchema,
} from '../schemas/driverApp.js';

export const driverAppRouter = Router();

driverAppRouter.use(requireAuth);
driverAppRouter.use(requireRole('driver'));

driverAppRouter.get('/work', driverAppController.getMyWork);

driverAppRouter.patch(
  '/transports/:transportId/status',
  validate(driverStatusSchema),
  driverAppController.setMyTransportStatus,
);

driverAppRouter.patch(
  '/transports/:transportId/stops/:stopId/status',
  validate(driverStopStatusSchema),
  driverAppController.setMyStopStatus,
);

driverAppRouter.post(
  '/transports/:transportId/condition',
  validate(driverConditionSchema),
  driverAppController.reportMyCondition,
);
