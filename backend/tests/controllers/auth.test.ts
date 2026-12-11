import type { Express } from 'express';
import { beforeAll, describe, expect, it } from 'vitest';

import { anonymous, signIn, testApp } from '../helpers/api.js';
import {
  TEST_PASSWORD,
  createCompany,
  createMembership,
  createTenant,
  createUser,
} from '../helpers/factories.js';

let app: Express;

beforeAll(() => {
  app = testApp();
});

describe('POST /api/auth/login', () => {
  describe('succeeds', () => {
    it('signs in a real member and returns the session', async () => {
      const { admin, company } = await createTenant();

      const response = await anonymous(app)
        .post('/api/auth/login')
        .send({ email: admin.email, password: TEST_PASSWORD });

      expect(response.status).toBe(200);
      expect(response.body.data.user.email).toBe(admin.email);
      expect(response.body.data.company.id).toBe(company.id);
      expect(response.body.data.role).toBe('company_admin');
    });

    it('sets an httpOnly session cookie that JavaScript could not read', async () => {
      const { admin } = await createTenant();

      const response = await anonymous(app)
        .post('/api/auth/login')
        .send({ email: admin.email, password: TEST_PASSWORD });

      const cookies = response.headers['set-cookie'] as unknown as string[];
      expect(cookies.join(';')).toMatch(/HttpOnly/i);
    });

    it('never returns the password hash', async () => {
      const { admin } = await createTenant();

      const response = await anonymous(app)
        .post('/api/auth/login')
        .send({ email: admin.email, password: TEST_PASSWORD });

      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
      expect(JSON.stringify(response.body)).not.toContain('$argon2');
    });
  });

  describe('fails', () => {
    it('rejects a wrong password with 401', async () => {
      const { admin } = await createTenant();

      const response = await anonymous(app)
        .post('/api/auth/login')
        .send({ email: admin.email, password: 'WrongPassword1!' });

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Incorrect email or password');
    });

    it('gives an unknown email the SAME message, so accounts cannot be enumerated', async () => {
      const { admin } = await createTenant();

      const wrongPassword = await anonymous(app)
        .post('/api/auth/login')
        .send({ email: admin.email, password: 'WrongPassword1!' });

      const unknownEmail = await anonymous(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@test.local', password: TEST_PASSWORD });

      expect(unknownEmail.status).toBe(wrongPassword.status);
      expect(unknownEmail.body.error).toBe(wrongPassword.body.error);
    });

    it('rejects a user with no company membership', async () => {
      const orphan = await createUser();

      const response = await anonymous(app)
        .post('/api/auth/login')
        .send({ email: orphan.email, password: TEST_PASSWORD });

      expect(response.status).toBe(403);
    });

    it('rejects a member of an INACTIVE membership', async () => {
      const company = await createCompany();
      const user = await createUser();
      const membership = await createMembership(company.id, user.id, 'dispatcher');
      await membership.update({ isActive: false });

      const response = await anonymous(app)
        .post('/api/auth/login')
        .send({ email: user.email, password: TEST_PASSWORD });

      expect(response.status).toBe(403);
    });

    it('rejects a malformed body with 400, not 500', async () => {
      const response = await anonymous(app).post('/api/auth/login').send({ email: 'not-an-email' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBeTruthy();
    });
  });
});

describe('GET /api/auth/me', () => {
  it('returns the session for a signed-in user', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    const response = await agent.get('/api/auth/me');

    expect(response.status).toBe(200);
    expect(response.body.data.role).toBe('dispatcher');
  });

  it('fails with 401 when there is no session', async () => {
    const response = await anonymous(app).get('/api/auth/me');

    expect(response.status).toBe(401);
  });

  it('fails with 401 once the membership is revoked, without waiting for the token to expire', async () => {
    const { company, dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    expect((await agent.get('/api/auth/me')).status).toBe(200);

    const { CompanyMembership } = await import('../../src/models/companyMembership.js');
    await CompanyMembership.update(
      { isActive: false },
      { where: { companyId: company.id, userId: dispatcher.id } },
    );

    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
});

describe('POST /api/auth/logout', () => {
  it('clears the session, after which protected routes fail again', async () => {
    const { admin } = await createTenant();
    const agent = await signIn(app, admin.email);

    const loggedOut = await agent.post('/api/auth/logout');
    expect(loggedOut.status).toBe(204);

    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
});
