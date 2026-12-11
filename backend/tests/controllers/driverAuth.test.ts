import type { Express } from 'express';
import { beforeAll, describe, expect, it } from 'vitest';

import { PIN_MAX_ATTEMPTS, hashPin } from '../../src/lib/pin.js';
import { User } from '../../src/models/user.js';
import { anonymous, testApp } from '../helpers/api.js';
import {
  TEST_PASSWORD,
  TEST_PIN,
  createDriverAccount,
  createTenant,
} from '../helpers/factories.js';

let app: Express;

beforeAll(() => {
  app = testApp();
});

const login = (email: string, pin: string) =>
  anonymous(app).post('/api/auth/login/pin').send({ email, pin });

describe('POST /api/auth/login/pin', () => {
  it('signs a driver in and reports the driver role', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);

    const response = await login(user.email, TEST_PIN);

    expect(response.status).toBe(200);
    expect(response.body.data.role).toBe('driver');
    expect(response.body.data.company.id).toBe(company.id);
    expect(String(response.headers['set-cookie'])).toContain('aether_session');
  });

  it('never returns the PIN hash in the session payload', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);

    const response = await login(user.email, TEST_PIN);

    expect(JSON.stringify(response.body)).not.toContain('argon2');
    expect(response.body.data.user.pinHash).toBeUndefined();
  });

  it('refuses a wrong PIN with 401', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);

    const response = await login(user.email, '000001');

    expect(response.status).toBe(401);
    expect(response.body.error).toMatch(/Incorrect email or PIN/i);
  });

  it('refuses an unknown email with the same 401', async () => {
    const response = await login('nobody@test.local', TEST_PIN);

    expect(response.status).toBe(401);
    expect(response.body.error).toMatch(/Incorrect email or PIN/i);
  });

  it('rejects a PIN that is not six digits with 400', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);

    const short = await login(user.email, '1234');
    const letters = await login(user.email, 'abcdef');

    expect(short.status).toBe(400);
    expect(letters.status).toBe(400);
  });

  it('REFUSES an office account even when it has a PIN set', async () => {
    const { admin, dispatcher, viewer } = await createTenant();

    await User.update(
      { pinHash: await hashPin(TEST_PIN) },
      { where: { id: [admin.id, dispatcher.id, viewer.id] } },
    );

    for (const office of [admin, dispatcher, viewer]) {
      const response = await login(office.email, TEST_PIN);

      expect(response.status).toBe(401);
      expect(response.body.data).toBeUndefined();
    }
  });

  it('refuses a driver record that has not registered a PIN yet', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);

    await User.update({ pinHash: null }, { where: { id: user.id } });

    const response = await login(user.email, TEST_PIN);

    expect(response.status).toBe(401);
  });

  it('refuses a deactivated driver account', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);

    await User.update({ isActive: false }, { where: { id: user.id } });

    expect((await login(user.email, TEST_PIN)).status).toBe(401);
  });

  it('cannot sign in with a password: a driver account has no usable one', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);

    const response = await anonymous(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: TEST_PASSWORD });

    expect(response.status).toBe(401);
  });
});

describe('PIN lockout', () => {
  it('locks the account after the attempt limit and says how long', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);

    for (let attempt = 1; attempt < PIN_MAX_ATTEMPTS; attempt += 1) {
      expect((await login(user.email, '000001')).status).toBe(401);
    }

    const locked = await login(user.email, '000001');

    expect(locked.status).toBe(429);
    expect(locked.body.error).toMatch(/Too many incorrect PINs/i);
  });

  it('refuses even the CORRECT PIN while locked', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);

    for (let attempt = 0; attempt < PIN_MAX_ATTEMPTS; attempt += 1) {
      await login(user.email, '000001');
    }

    const response = await login(user.email, TEST_PIN);

    expect(response.status).toBe(429);
  });

  it('clears the failure count on a successful sign-in', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);

    await login(user.email, '000001');
    await login(user.email, '000002');
    expect((await login(user.email, TEST_PIN)).status).toBe(200);

    const reloaded = await User.scope('withPin').findOne({ where: { id: user.id } });

    expect(reloaded?.pinFailedAttempts).toBe(0);
    expect(reloaded?.pinLockedUntil).toBeNull();
  });

  it('does not lock an account out via attempts on an unknown email', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);

    for (let attempt = 0; attempt < PIN_MAX_ATTEMPTS + 2; attempt += 1) {
      await login('stranger@test.local', '000001');
    }

    expect((await login(user.email, TEST_PIN)).status).toBe(200);
  });
});
