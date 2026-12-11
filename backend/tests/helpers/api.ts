import type { Express } from 'express';
import request from 'supertest';

import { createApp } from '../../src/app.js';
import { TEST_PASSWORD, TEST_PIN } from './factories.js';

export function testApp(): Express {
  return createApp();
}

export type Agent = ReturnType<typeof request.agent>;

export async function signIn(app: Express, email: string, password = TEST_PASSWORD): Promise<Agent> {
  const agent = request.agent(app);
  const response = await agent.post('/api/auth/login').send({ email, password });

  if (response.status !== 200) {
    throw new Error(`Sign-in failed for ${email}: ${response.status} ${JSON.stringify(response.body)}`);
  }

  return agent;
}

export function anonymous(app: Express): Agent {
  return request.agent(app);
}

export type HttpMethod = 'get' | 'post' | 'patch' | 'put' | 'delete';

export function call(agent: Agent, method: HttpMethod, path: string) {
  switch (method) {
    case 'get':
      return agent.get(path);
    case 'post':
      return agent.post(path);
    case 'patch':
      return agent.patch(path);
    case 'put':
      return agent.put(path);
    case 'delete':
      return agent.delete(path);
  }
}

export async function signInWithPin(
  app: Express,
  email: string,
  pin = TEST_PIN,
): Promise<Agent> {
  const agent = request.agent(app);
  const response = await agent.post('/api/auth/login/pin').send({ email, pin });

  if (response.status !== 200) {
    throw new Error(
      `PIN sign-in failed for ${email}: ${response.status} ${JSON.stringify(response.body)}`,
    );
  }

  return agent;
}
