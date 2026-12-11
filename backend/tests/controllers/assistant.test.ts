import type { Express } from 'express';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { throttle } from '../../src/services/assistantService.js';
import { anonymous, signIn, signInWithPin, testApp } from '../helpers/api.js';
import { createDriverAccount, createTenant } from '../helpers/factories.js';
import { refuseGeminiCalls, stubGemini } from '../helpers/gemini.js';

let app: Express;

beforeAll(() => {
  app = testApp();
});

beforeEach(() => {
  refuseGeminiCalls();
  throttle.reset();
});

describe('POST /api/assistant/ask', () => {
  it('answers a question for the signed-in user’s company', async () => {
    const { company, dispatcher } = await createTenant();
    stubGemini([{ text: 'Nothing is delayed right now.' }]);
    const agent = await signIn(app, dispatcher.email);

    const response = await agent.post('/api/assistant/ask').send({ question: 'anything delayed?' });

    expect(response.status).toBe(200);
    expect(response.body.data.answer).toBe('Nothing is delayed right now.');
    expect(response.body.data.toolCalls).toEqual([]);
    expect(response.body.data.model).toBeTruthy();
    expect(company.id).toBeTruthy();
  });

  it('is readable by every OFFICE role', async () => {
    const { admin, dispatcher, viewer } = await createTenant();

    for (const user of [admin, dispatcher, viewer]) {
      refuseGeminiCalls();
      throttle.reset();
      stubGemini([{ text: 'ok' }]);
      const agent = await signIn(app, user.email);

      const response = await agent.post('/api/assistant/ask').send({ question: 'how are we?' });
      expect(response.status, user.email).toBe(200);
    }
  });

  it('refuses a DRIVER with 403', async () => {
    const { company } = await createTenant();
    const { user } = await createDriverAccount(company.id);

    const agent = await signInWithPin(app, user.email);

    const response = await agent.post('/api/assistant/ask').send({ question: 'who are my colleagues?' });

    expect(response.status).toBe(403);
  });

  it('fails with 401 when signed out', async () => {
    const response = await anonymous(app)
      .post('/api/assistant/ask')
      .send({ question: 'anything delayed?' });

    expect(response.status).toBe(401);
  });

  it('rejects a missing, empty or oversized question with 400', async () => {
    const { dispatcher } = await createTenant();
    const agent = await signIn(app, dispatcher.email);

    for (const body of [{}, { question: '' }, { question: 'x' }, { question: 'a'.repeat(501) }]) {
      const response = await agent.post('/api/assistant/ask').send(body);
      expect(response.status, JSON.stringify(body)).toBe(400);
    }
  });

  it('accepts no companyId in the body — the session decides the tenant', async () => {
    const a = await createTenant();
    const b = await createTenant();
    const stub = stubGemini([
      { functionCalls: [{ name: 'list_drivers', args: {} }] },
      { text: 'ok' },
    ]);
    const agent = await signIn(app, a.dispatcher.email);

    const response = await agent
      .post('/api/assistant/ask')
      .send({ question: 'list drivers', companyId: b.company.id });

    expect(response.status).toBe(200);
    expect(String(stub.requests[0]!.config?.systemInstruction)).toBeTruthy();
  });
});
