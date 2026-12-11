import { Router } from 'express';

import * as trackingController from '../controllers/trackingController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireOfficeRole } from '../middleware/requireRole.js';

export const trackingRouter = Router();

trackingRouter.use(requireAuth);
trackingRouter.use(requireOfficeRole);

trackingRouter.get('/fleet', trackingController.getFleet);
