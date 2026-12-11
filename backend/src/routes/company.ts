import { Router } from 'express';
import { z } from 'zod';

import * as companyController from '../controllers/companyController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireOfficeRole, requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';

const timezone = z.string().refine(
  (value) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  },
  { message: 'Not a recognised IANA time zone (e.g. Europe/Sarajevo)' },
);

const updateSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1, 'Company name is required').max(120),
      timezone,
    })
    .partial()
    .refine((body) => Object.keys(body).length > 0, {
      message: 'Provide at least one field to update',
    }),
});

export const companyRouter = Router();

companyRouter.use(requireAuth);
companyRouter.use(requireOfficeRole);

companyRouter.get('/', companyController.getCompany);
companyRouter.patch(
  '/',
  requireRole('company_admin'),
  validate(updateSchema),
  companyController.updateCompany,
);
