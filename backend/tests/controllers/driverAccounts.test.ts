import type { Express } from 'express';
import { beforeAll, describe, expect, it } from 'vitest';

import { signIn, signInWithPin, testApp } from '../helpers/api.js';
import { createDriver, createDriverAccount, createTenant } from '../helpers/factories.js';

let app: Express;

beforeAll(() => {
  app = testApp();
});

describe('the drivers list says who can sign in', () => {
  it('reports hasAccount without exposing the account', async () => {
    const { company, dispatcher } = await createTenant();
    await createDriverAccount(company.id, { lastName: 'WithLogin' });
    await createDriver(company.id, { lastName: 'NoLogin' });

    const agent = await signIn(app, dispatcher.email);
    const response = await agent.get('/api/drivers?pageSize=100');

    const byName = Object.fromEntries(
      response.body.data.map((row: { lastName: string; hasAccount: boolean }) => [
        row.lastName,
        row.hasAccount,
      ]),
    );

    expect(byName.WithLogin).toBe(true);
    expect(byName.NoLogin).toBe(false);
    expect(JSON.stringify(response.body)).not.toContain('pinHash');
    expect(JSON.stringify(response.body)).not.toContain('userId');
  });

  it('exposes no endpoint that creates a driver login', async () => {
    const { company, admin } = await createTenant();
    const driver = await createDriver(company.id);

    const agent = await signIn(app, admin.email);
    const response = await agent
      .post(`/api/drivers/${driver.id}/invitation`)
      .send({ email: 'someone@test.local' });

    expect(response.status).toBe(404);
  });
});

describe('the members screen cannot mint a driver', () => {
  it('rejects the driver role with a 400', async () => {
    const { admin } = await createTenant();

    const agent = await signIn(app, admin.email);
    const response = await agent.post('/api/members/invitations').send({
      email: 'new.driver@test.local',
      firstName: 'New',
      lastName: 'Driver',
      role: 'driver',
    });

    expect(response.status).toBe(400);
  });

  it('still accepts the three office roles', async () => {
    const { admin } = await createTenant();
    const agent = await signIn(app, admin.email);

    for (const role of ['company_admin', 'dispatcher', 'viewer']) {
      const response = await agent.post('/api/members/invitations').send({
        email: `office-${role}-${Date.now()}@test.local`,
        firstName: 'Office',
        lastName: 'Person',
        role,
      });

      expect(response.status, `${role} should still be invitable`).toBe(201);
      expect(response.body.data.inviteUrl).toContain('/accept-invite?token=');
    }
  });
});

describe('a seeded driver account signs in and works', () => {
  it('reaches its own assignments through the PIN endpoint', async () => {
    const { company } = await createTenant();
    const { driver, user } = await createDriverAccount(company.id);

    const agent = await signInWithPin(app, user.email);
    const response = await agent.get('/api/driver/work');

    expect(response.status).toBe(200);
    expect(response.body.data.driver.id).toBe(driver.id);
  });
});
