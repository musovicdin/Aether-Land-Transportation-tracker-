import type { NextFunction, Request, Response } from 'express';

import { isProduction } from '../env.js';
import { AppError } from '../lib/errors.js';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  console.error('[api] unhandled error', err);

  res.status(500).json({
    error: 'Internal Server Error',
    ...(isProduction ? {} : { detail: err instanceof Error ? err.message : String(err) }),
  });
}
