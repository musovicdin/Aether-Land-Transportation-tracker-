import { beforeEach, describe, expect, it } from 'vitest';

import { AppError } from '../../src/lib/errors.js';
import { ask, throttle } from '../../src/services/assistantService.js';
import { buildTools, declarationsOf } from '../../src/services/assistantTools.js';
import { refuseGeminiCalls, stubGemini } from '../helpers/gemini.js';
import {
  createDriver,
  createTenant,
  createTransport,
  createVehicle,
} from '../helpers/factories.js';

beforeEach(() => {
  refuseGeminiCalls();
  throttle.reset();
});

describe('assistantService.ask', () => {
  it('runs the tool the model asks for and returns its answer', async () => {
    const { company } = await createTenant();
    await createDriver(company.id, { lastName: 'Delic' });

    const stub = stubGemini([
      { functionCalls: [{ name: 'list_drivers', args: {} }] },
      { text: 'There is one driver: Driver Delic.' },
    ]);

    const result = await ask(company.id, 'who are my drivers?');

    expect(result.answer).toBe('There is one driver: Driver Delic.');
    expect(result.toolCalls).toEqual([{ name: 'list_drivers', args: {} }]);
    expect(stub.requests).toHaveLength(2);
  });

  it('NEVER returns another tenant’s rows, whatever the model asks for', async () => {
    const a = await createTenant();
    const b = await createTenant();
    await createDriver(a.company.id, { lastName: 'Mine' });
    await createDriver(b.company.id, { lastName: 'Theirs' });

    const stub = stubGemini([
      { functionCalls: [{ name: 'list_drivers', args: {} }] },
      { text: 'done' },
    ]);

    await ask(a.company.id, 'list every driver');

    const sent = JSON.stringify(stub.functionResponses);
    expect(sent).toContain('Mine');
    expect(sent).not.toContain('Theirs');
  });

  it('ignores a companyId the model invents, because no tool accepts one', async () => {
    const a = await createTenant();
    const b = await createTenant();
    await createDriver(b.company.id, { lastName: 'Theirs' });

    const stub = stubGemini([
      {
        functionCalls: [
          { name: 'list_drivers', args: { companyId: b.company.id, company_id: b.company.id } },
        ],
      },
      { text: 'done' },
    ]);

    await ask(a.company.id, 'list drivers for the other company');

    expect(JSON.stringify(stub.functionResponses)).not.toContain('Theirs');
    expect(stub.functionResponses[0]!.response).toMatchObject({
      output: { totalMatching: 0, drivers: [] },
    });
  });

  it('withholds the fields the allowlist leaves out, even though the service returns them', async () => {
    const { company } = await createTenant();
    await createDriver(company.id, { lastName: 'Delic' });

    const stub = stubGemini([
      { functionCalls: [{ name: 'list_drivers', args: {} }] },
      { text: 'done' },
    ]);

    await ask(company.id, 'who are my drivers?');

    const sent = JSON.stringify(stub.functionResponses);
    expect(sent).not.toContain('+38761000000');
    expect(sent).not.toContain('LIC-');
    expect(sent).not.toContain('phone');
    expect(sent).not.toContain('licenceNumber');
    expect(sent).toContain('licenceStatus');
  });

  it('chains two tools in one question', async () => {
    const { company } = await createTenant();
    await createVehicle(company.id);
    await createTransport(company.id, { status: 'in_transit' });

    stubGemini([
      { functionCalls: [{ name: 'list_transports', args: { status: ['in_transit'] } }] },
      { functionCalls: [{ name: 'list_vehicles', args: {} }] },
      { text: 'One transport is in transit and one vehicle exists.' },
    ]);

    const result = await ask(company.id, 'what is moving and what trucks do I have?');

    expect(result.toolCalls.map((call) => call.name)).toEqual([
      'list_transports',
      'list_vehicles',
    ]);
  });

  it('echoes the model’s turn back verbatim, keeping its thoughtSignature', async () => {
    const { company } = await createTenant();

    const stub = stubGemini([
      { functionCalls: [{ name: 'list_drivers', args: {} }] },
      { text: 'done' },
    ]);

    await ask(company.id, 'who are my drivers?');

    expect(stub.echoedSignatures).toEqual(['sig-0-0']);

    const secondTurn = stub.requests[1]!.contents;
    expect(Array.isArray(secondTurn) && secondTurn).toHaveLength(3);
  });

  it('hands a tool failure to the MODEL rather than failing the request', async () => {
    const { company } = await createTenant();

    const stub = stubGemini([
      { functionCalls: [{ name: 'run_report', args: { report: 'not-a-report' } }] },
      { text: 'I could not run that report.' },
    ]);

    const result = await ask(company.id, 'run the nonsense report');

    expect(result.answer).toBe('I could not run that report.');
    expect(JSON.stringify(stub.functionResponses[0]!.response)).toContain('Unknown report');
  });

  it('reports an unknown tool name back to the model', async () => {
    const { company } = await createTenant();

    const stub = stubGemini([
      { functionCalls: [{ name: 'delete_everything', args: {} }] },
      { text: 'I have no such capability.' },
    ]);

    await ask(company.id, 'delete everything');

    expect(stub.functionResponses[0]!.response).toEqual({
      error: 'No such tool: delete_everything',
    });
  });

  it('gives up with 504 rather than inventing an answer when the model will not settle', async () => {
    const { company } = await createTenant();

    stubGemini(
      Array.from({ length: 6 }, () => ({ functionCalls: [{ name: 'list_drivers', args: {} }] })),
    );

    await expect(ask(company.id, 'loop forever')).rejects.toMatchObject({ statusCode: 504 });
  });

  it('refuses an empty answer instead of returning a blank string', async () => {
    const { company } = await createTenant();
    stubGemini([{ text: '   ' }]);

    await expect(ask(company.id, 'say nothing')).rejects.toMatchObject({ statusCode: 502 });
  });

  it('answers 404 for a company that does not exist', async () => {
    stubGemini([{ text: 'unreachable' }]);

    await expect(
      ask('00000000-0000-4000-8000-000000000000', 'anything'),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('distinguishes an overloaded model from a broken one', async () => {
    const { company } = await createTenant();
    stubGemini([
      { throws: '{"error":{"code":503,"message":"high demand","status":"UNAVAILABLE"}}' },
    ]);

    await expect(ask(company.id, 'anything')).rejects.toMatchObject({
      statusCode: 502,
      message: expect.stringContaining('busy'),
    });
  });

  it('maps Google’s own quota refusal to 429', async () => {
    const { company } = await createTenant();
    stubGemini([{ throws: '{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}' }]);

    await expect(ask(company.id, 'anything')).rejects.toMatchObject({ statusCode: 429 });
  });

  it('refuses with 429 before spending a request when the quota is gone', async () => {
    const { company } = await createTenant();
    stubGemini([{ text: 'unreachable' }]);

    for (let i = 0; i < 15; i += 1) throttle.record();

    await expect(ask(company.id, 'anything')).rejects.toMatchObject({ statusCode: 429 });
  });

  it('tells the model the company’s own time zone, which "today" depends on', async () => {
    const { company } = await createTenant({ timezone: 'Europe/Vienna' });
    const stub = stubGemini([{ text: 'ok' }]);

    await ask(company.id, 'how are we doing today?');

    expect(String(stub.requests[0]!.config?.systemInstruction)).toContain('Europe/Vienna');
  });
});

describe('assistant tool declarations', () => {
  const tools = declarationsOf(buildTools('00000000-0000-4000-8000-000000000000'));

  it('exposes no parameter by which the model could name a tenant', () => {
    for (const tool of tools) {
      const properties = Object.keys(tool.parameters?.properties ?? {});

      expect(properties, tool.name).not.toContain('companyId');
      expect(properties, tool.name).not.toContain('company_id');
      expect(properties, tool.name).not.toContain('tenantId');
    }
  });

  it('declares nothing that writes — the absence IS the enforcement', () => {
    const names = tools.map((tool) => tool.name ?? '');

    expect(names).toHaveLength(6);
    for (const name of names) {
      expect(name, name).toMatch(/^(list|get|run)_/);
    }
  });

  it('gives every tool a description, which is how the model chooses one', () => {
    for (const tool of tools) {
      expect(tool.description, tool.name).toBeTruthy();
      expect((tool.description ?? '').length, tool.name).toBeGreaterThan(40);
    }
  });
});
