import type { NextFunction, Request, Response } from 'express';

import { authOf } from '../lib/authContext.js';
import { AppError } from '../lib/errors.js';
import type { CompanyRole } from '../models/companyMembership.js';

export function requireRole(...allowed: CompanyRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const { role } = authOf(req);

    if (!allowed.includes(role)) {
      throw new AppError(403, 'Your role does not permit this action');
    }

    next();
  };
}

export const requireOfficeRole = requireRole('company_admin', 'dispatcher', 'viewer');
