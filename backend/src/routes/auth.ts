import { Router } from 'express';
import { z } from 'zod';

import * as authController from '../controllers/authController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validate } from '../middleware/validate.js';

const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
    password: z.string().min(1, 'Password is required'),
  }),
});

const pinLoginSchema = z.object({
  body: z.object({
    email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
    pin: z.string().regex(/^\d{6}$/, 'Enter your 6-digit PIN'),
  }),
});

export const authRouter = Router();

authRouter.post('/login', validate(loginSchema), authController.login);
authRouter.post('/login/pin', validate(pinLoginSchema), authController.loginWithPin);
authRouter.post('/logout', authController.logout);
authRouter.get('/me', requireAuth, authController.me);
