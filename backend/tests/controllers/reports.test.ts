import type { Express } from 'express';
import { beforeAll, describe, expect, it } from 'vitest';

import { REPORT_KEYS } from '../../src/schemas/report.js';
import { anonymous, signIn, testApp } from '../helpers/api.js';
import { createTenant, createTransport, createVehicle } from '../helpers/factories.js';

let app: Express;

beforeAll(() => {
  app = testApp();
});

describe('GET /api/reports/:report', () => {
  it.each(REPORT_KEYS)('%s returns 200 with the full envelope', async (report) => {
    const { admin } = await createTenant();
    const agent = await signIn(app, admin.email);

    const response = await agent.get(`/api/reports/${report}`);

    expect(response.status).toBe(200);
    expect(response.body.data.report).toBe(report);
    expect(response.body.data.columns.length).toBeGreaterThan(0);
    expect(response.body.data.summary.length).toBeGreaterThanOrEqual(3);
  });

  it('is readable by a viewer', async () => {
    const { viewer } = await createTenant();
    const agent = await signIn(app, viewer.email);

    expect((await agent.get('/api/reports/delay')).status).toBe(200);
  });

  it('fails with 401 when signed out', async () => {
    expect((await anonymous(app).get('/api/reports/delay')).status).toBe(401);
  });

  describe('fails cleanly on bad input, never with a 500', () => {
    it('400 for an unknown report name', async () => {
      const { admin } = await createTenant();
      const agent = await signIn(app, admin.email);

      expect((await agent.get('/api/reports/not-a-report')).status).toBe(400);
    });

    it('400 for a reversed date range', async () => {
      const { admin } = await createTenant();
      const agent = await signIn(app, admin.email);

      const response = await agent.get(
        '/api/reports/delay?from=2026-12-05T00:00:00Z&to=2026-12-01T00:00:00Z',
      );

      expect(response.status).toBe(400);
    });

    it('400 for a timestamp with no offset (PRD §9.9)', async () => {
      const { admin } = await createTenant();
      const agent = await signIn(app, admin.email);

      expect((await agent.get('/api/reports/delay?from=2026-12-05T00:00')).status).toBe(400);
    });

    it('400 for a non-uuid vehicle filter', async () => {
      const { admin } = await createTenant();
      const agent = await signIn(app, admin.email);

      expect((await agent.get('/api/reports/delay?vehicleId=nope')).status).toBe(400);
    });

    it('400 for a status that is not a status', async () => {
      const { admin } = await createTenant();
      const agent = await signIn(app, admin.email);

      expect((await agent.get('/api/reports/transport-history?status=delayed')).status).toBe(400);
    });
  });

  describe('filters narrow rather than widen', () => {
    it('narrows transport history by status', async () => {
      const { company, admin } = await createTenant();
      await createTransport(company.id, { status: 'completed' });
      await createTransport(company.id, { status: 'draft' });
      const agent = await signIn(app, admin.email);

      const response = await agent.get('/api/reports/transport-history?status=completed');

      expect(response.body.data.rowCount).toBe(1);
    });

    it('a filter can never reach another tenant’s data', async () => {
      const a = await createTenant();
      const b = await createTenant();
      const theirVehicle = await createVehicle(b.company.id);
      await createTransport(b.company.id, { status: 'in_transit', vehicleId: theirVehicle.id });

      const agent = await signIn(app, a.admin.email);

      const utilisation = await agent.get(
        `/api/reports/vehicle-utilization?vehicleId=${theirVehicle.id}`,
      );
      expect(utilisation.body.data.rowCount).toBe(0);

      const history = await agent.get(`/api/reports/transport-history?vehicleId=${theirVehicle.id}`);
      expect(history.body.data.rowCount).toBe(0);
    });
  });

  it.each(REPORT_KEYS)('%s is tenant-scoped', async (report) => {
    const a = await createTenant();
    const b = await createTenant();
    await createTransport(b.company.id, { status: 'in_transit' });
    await createVehicle(b.company.id);

    const agent = await signIn(app, a.admin.email);
    const response = await agent.get(`/api/reports/${report}`);

    expect(JSON.stringify(response.body.data.rows)).not.toContain(b.company.id);
  });
});
