import { Router } from 'express';

import * as reportController from '../controllers/reportController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireOfficeRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import { runReportSchema } from '../schemas/report.js';

export const reportRouter = Router();

reportRouter.use(requireAuth);
reportRouter.use(requireOfficeRole);

reportRouter.get('/:report', validate(runReportSchema), reportController.runReport);
