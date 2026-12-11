import type { Request } from 'express';

import { AppError } from './errors.js';
import type { AuthContext } from '../types/auth.js';

export function authOf(req: Request): AuthContext {
  if (!req.auth) throw new AppError(401, 'Not authenticated');
  return req.auth;
}
