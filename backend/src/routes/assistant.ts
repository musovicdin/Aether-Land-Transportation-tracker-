import { Router } from 'express';

import * as assistantController from '../controllers/assistantController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireOfficeRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import { askAssistantSchema } from '../schemas/assistant.js';

export const assistantRouter = Router();

assistantRouter.use(requireAuth);
assistantRouter.use(requireOfficeRole);

assistantRouter.post('/ask', validate(askAssistantSchema), assistantController.ask);
