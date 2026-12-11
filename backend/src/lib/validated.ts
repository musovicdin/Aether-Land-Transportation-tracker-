import type { Request } from 'express';

import { AppError } from './errors.js';

export function validated<T>(req: Request): T {
  if (req.valid === undefined) {
    throw new AppError(500, 'Route is missing its validate() middleware');
  }

  return req.valid as T;
}
