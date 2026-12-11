import { Router } from 'express';
import { z } from 'zod';

import * as invitationController from '../controllers/invitationController.js';
import { validate } from '../middleware/validate.js';

const tokenParam = z.object({
  params: z.object({ token: z.string().min(20).max(128).regex(/^[A-Za-z0-9_-]+$/) }),
});

const acceptSchema = z.object({
  params: tokenParam.shape.params,
  body: z.object({
    password: z.string().min(12, 'Use at least 12 characters').max(200).optional(),
  }),
});

export const invitationRouter = Router();

invitationRouter.get('/:token', validate(tokenParam), invitationController.peek);
invitationRouter.post('/:token/accept', validate(acceptSchema), invitationController.accept);
