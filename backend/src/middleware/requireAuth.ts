import type { NextFunction, Request, Response } from 'express';

import { env } from '../env.js';
import { AppError } from '../lib/errors.js';
import { verifySession } from '../lib/token.js';
import { Company } from '../models/company.js';
import { CompanyMembership } from '../models/companyMembership.js';
import { User } from '../models/user.js';

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[env.AUTH_COOKIE_NAME] as string | undefined;
  if (!token) throw new AppError(401, 'Not authenticated');

  const claims = verifySession(token);
  if (!claims) throw new AppError(401, 'Session is invalid or has expired');

  const membership = await CompanyMembership.findOne({
    where: {
      userId: claims.userId,
      companyId: claims.companyId,
      isActive: true,
    },
    include: [
      { model: User, as: 'user', where: { isActive: true }, required: true },
      { model: Company, as: 'company', where: { isActive: true }, required: true },
    ],
  });

  if (!membership) throw new AppError(401, 'Session is no longer valid');

  req.auth = {
    userId: claims.userId,
    companyId: claims.companyId,
    membershipId: membership.id,
    role: membership.role,
    isPlatformAdmin: membership.user?.isPlatformAdmin ?? false,
  };

  next();
}
