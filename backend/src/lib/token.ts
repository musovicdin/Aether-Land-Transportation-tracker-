import jwt from 'jsonwebtoken';

import { env } from '../env.js';

export type SessionClaims = {
  userId: string;
  companyId: string;
};

export function signSession(claims: SessionClaims): { token: string; expiresAt: Date } {
  const token = jwt.sign(claims, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });

  const { exp } = jwt.decode(token) as { exp: number };

  return { token, expiresAt: new Date(exp * 1000) };
}

export function verifySession(token: string): SessionClaims | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (typeof payload === 'string') return null;

    const { userId, companyId } = payload as Partial<SessionClaims>;
    if (!userId || !companyId) return null;

    return { userId, companyId };
  } catch {
    return null;
  }
}
