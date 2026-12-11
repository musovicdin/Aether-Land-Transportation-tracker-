import { AppError } from '../lib/errors.js';
import { verifyPassword } from '../lib/password.js';
import {
  PIN_LOCK_MINUTES,
  PIN_MAX_ATTEMPTS,
  lockUntil,
  verifyPin,
} from '../lib/pin.js';
import { signSession } from '../lib/token.js';
import { Company } from '../models/company.js';
import { CompanyMembership, type CompanyRole } from '../models/companyMembership.js';
import { User } from '../models/user.js';
import type { AuthContext } from '../types/auth.js';

const DUMMY_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$notarealsaltnotareal$notarealhashnotarealhashnotarealhashnotar';

export type SessionUser = {
  user: { id: string; email: string; firstName: string; lastName: string };
  company: { id: string; name: string; slug: string; timezone: string };
  role: CompanyRole;
  isPlatformAdmin: boolean;
};

export async function login(
  email: string,
  password: string,
): Promise<{ token: string; expiresAt: Date; session: SessionUser }> {
  const user = await User.scope('withPassword').findOne({
    where: Company.sequelize!.where(
      Company.sequelize!.fn('lower', Company.sequelize!.col('email')),
      email.trim().toLowerCase(),
    ),
  });

  const passwordOk = await verifyPassword(user?.passwordHash ?? DUMMY_HASH, password);

  if (!user || !passwordOk || !user.isActive) {
    throw new AppError(401, 'Incorrect email or password');
  }

  const memberships = await CompanyMembership.findAll({
    where: { userId: user.id, isActive: true },
    include: [{ model: Company, as: 'company', where: { isActive: true }, required: true }],
    order: [['createdAt', 'ASC']],
  });

  if (memberships.length === 0) {
    throw new AppError(403, 'This account is not a member of any active company');
  }

  const membership = memberships[0]!;
  const company = membership.company!;

  const { token, expiresAt } = signSession({ userId: user.id, companyId: company.id });

  await user.update({ lastLoginAt: new Date() });

  return {
    token,
    expiresAt,
    session: {
      user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName },
      company: { id: company.id, name: company.name, slug: company.slug, timezone: company.timezone },
      role: membership.role,
      isPlatformAdmin: user.isPlatformAdmin,
    },
  };
}

export async function getSession(auth: AuthContext): Promise<SessionUser> {
  const [user, company] = await Promise.all([
    User.findOne({ where: { id: auth.userId } }),
    Company.findOne({ where: { id: auth.companyId } }),
  ]);

  if (!user || !company) throw new AppError(401, 'Session is no longer valid');

  return {
    user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName },
    company: { id: company.id, name: company.name, slug: company.slug, timezone: company.timezone },
    role: auth.role,
    isPlatformAdmin: auth.isPlatformAdmin,
  };
}

export async function loginWithPin(
  email: string,
  pin: string,
): Promise<{ token: string; expiresAt: Date; session: SessionUser }> {
  const user = await User.scope('withPin').findOne({
    where: Company.sequelize!.where(
      Company.sequelize!.fn('lower', Company.sequelize!.col('email')),
      email.trim().toLowerCase(),
    ),
  });

  if (user?.pinLockedUntil && user.pinLockedUntil.getTime() > Date.now()) {
    const minutes = Math.max(
      1,
      Math.ceil((user.pinLockedUntil.getTime() - Date.now()) / 60_000),
    );

    throw new AppError(
      429,
      `Too many incorrect PINs. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
    );
  }

  const pinOk = await verifyPin(user?.pinHash ?? DUMMY_HASH, pin);

  const membership =
    user && pinOk
      ? await CompanyMembership.findOne({
          where: { userId: user.id, isActive: true, role: 'driver' },
          include: [{ model: Company, as: 'company', where: { isActive: true }, required: true }],
          order: [['createdAt', 'ASC']],
        })
      : null;

  if (!user || !pinOk || !user.isActive || !membership) {
    if (user?.pinHash && !pinOk) {
      const attempts = user.pinFailedAttempts + 1;
      const locked = attempts >= PIN_MAX_ATTEMPTS;

      await user.update({
        pinFailedAttempts: locked ? 0 : attempts,
        pinLockedUntil: locked ? lockUntil() : null,
      });

      if (locked) {
        throw new AppError(
          429,
          `Too many incorrect PINs. Try again in ${PIN_LOCK_MINUTES} minutes.`,
        );
      }
    }

    throw new AppError(401, 'Incorrect email or PIN');
  }

  const company = membership.company!;
  const { token, expiresAt } = signSession({ userId: user.id, companyId: company.id });

  await user.update({ pinFailedAttempts: 0, pinLockedUntil: null, lastLoginAt: new Date() });

  return {
    token,
    expiresAt,
    session: {
      user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName },
      company: { id: company.id, name: company.name, slug: company.slug, timezone: company.timezone },
      role: membership.role,
      isPlatformAdmin: user.isPlatformAdmin,
    },
  };
}
