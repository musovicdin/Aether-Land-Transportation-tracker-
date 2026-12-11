import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';

import { AppError } from '../lib/errors.js';

export function validate(schema: z.ZodType) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse({
      body: req.body,
      query: req.query,
      params: req.params,
    });

    if (!result.success) {
      const [issue] = result.error.issues;
      const path = issue?.path.slice(1).join('.');
      throw new AppError(400, path ? `${path}: ${issue?.message}` : (issue?.message ?? 'Invalid request'));
    }

    const parsed = result.data as { body?: unknown; query?: unknown; params?: unknown };

    req.valid = result.data;
    if (parsed.body !== undefined) req.body = parsed.body;
    if (parsed.query !== undefined) Object.assign(req.query, parsed.query);
    if (parsed.params !== undefined) Object.assign(req.params, parsed.params);

    next();
  };
}
