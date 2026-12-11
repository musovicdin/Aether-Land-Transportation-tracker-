import type { Request } from 'express';

import { AppError } from './errors.js';

export function pathParam(req: Request, name: string): string {
  const value = req.params[name];

  if (typeof value !== 'string' || value.length === 0) {
    throw new AppError(400, `Missing or invalid ${name} in the request path`);
  }

  return value;
}
