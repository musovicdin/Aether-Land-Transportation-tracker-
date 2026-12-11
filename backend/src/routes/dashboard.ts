import { Router } from 'express';

import * as dashboardController from '../controllers/dashboardController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireOfficeRole } from '../middleware/requireRole.js';

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);
dashboardRouter.use(requireOfficeRole);

dashboardRouter.get('/', dashboardController.getDashboard);
