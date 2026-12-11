import type { CookieOptions, Request, Response } from 'express';

import { env, isProduction } from '../env.js';
import { authOf } from '../lib/authContext.js';
import * as authService from '../services/authService.js';

function cookieOptions(expiresAt?: Date): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    path: '/',
    ...(expiresAt ? { expires: expiresAt } : {}),
  };
}

export async function login(req: Request, res: Response) {
  const { email, password } = req.body;

  const { token, expiresAt, session } = await authService.login(email, password);

  res.cookie(env.AUTH_COOKIE_NAME, token, cookieOptions(expiresAt));
  res.json({ data: session });
}

export async function loginWithPin(req: Request, res: Response) {
  const { email, pin } = req.body;

  const { token, expiresAt, session } = await authService.loginWithPin(email, pin);

  res.cookie(env.AUTH_COOKIE_NAME, token, cookieOptions(expiresAt));
  res.json({ data: session });
}

export async function logout(_req: Request, res: Response) {
  res.clearCookie(env.AUTH_COOKIE_NAME, cookieOptions());
  res.status(204).send();
}

export async function me(req: Request, res: Response) {
  const session = await authService.getSession(authOf(req));
  res.json({ data: session });
}
