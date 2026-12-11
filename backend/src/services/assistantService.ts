import type { Content, GenerateContentResponse } from '@google/genai';

import { env } from '../env.js';
import { AssistantThrottle } from '../lib/assistantThrottle.js';
import { AppError } from '../lib/errors.js';
import { geminiClient } from '../lib/geminiClient.js';
import { Company } from '../models/company.js';
import { systemInstruction } from './assistantPrompt.js';
import { type AssistantTool, buildTools, declarationsOf } from './assistantTools.js';

const MAX_STEPS = 6;
const EXPECTED_CALLS_PER_QUESTION = 2;

export type AssistantToolCall = {
  name: string;
  args: Record<string, unknown>;
};

export type AssistantAnswer = {
  answer: string;
  toolCalls: AssistantToolCall[];
  model: string;
};

export const throttle = new AssistantThrottle(env.ASSISTANT_RPM_LIMIT, env.ASSISTANT_RPD_LIMIT);

export function assertAssistantEnabled(): void {
  if (!env.ASSISTANT_ENABLED) {
    throw new AppError(503, 'The assistant is not enabled on this deployment');
  }
}

async function runTool(
  tools: Map<string, AssistantTool>,
  name: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const tool = tools.get(name);
  if (!tool) return { error: `No such tool: ${name}` };

  try {
    return { output: await tool.handler(args) };
  } catch (error) {
    if (error instanceof AppError) return { error: error.message };

    console.error(`[assistant] tool ${name} failed:`, error);
    return { error: 'That lookup failed. Tell the user you could not retrieve it.' };
  }
}

async function callGemini(
  contents: Content[],
  instruction: string,
  tools: Map<string, AssistantTool>,
): Promise<GenerateContentResponse> {
  throttle.record();

  try {
    return await geminiClient().models.generateContent({
      model: env.GEMINI_MODEL,
      contents,
      config: {
        systemInstruction: instruction,
        tools: [{ functionDeclarations: declarationsOf(tools) }],
        temperature: 0.2,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const upstream = message.toLowerCase();

    if (message.includes('429') || upstream.includes('resource_exhausted')) {
      throw new AppError(429, "The assistant's request quota is exhausted. Try again later.");
    }

    if (upstream.includes('unavailable') || upstream.includes('overloaded')) {
      throw new AppError(502, 'The assistant’s model is busy right now. Try again in a moment.');
    }

    console.error('[assistant] Gemini request failed:', error);
    throw new AppError(502, 'The assistant is unavailable right now');
  }
}

export async function ask(companyId: string, question: string): Promise<AssistantAnswer> {
  assertAssistantEnabled();
  throttle.assertCapacity(EXPECTED_CALLS_PER_QUESTION);

  const company = await Company.findOne({
    where: { id: companyId },
    attributes: ['id', 'timezone'],
  });
  if (!company) throw new AppError(404, 'Company not found');

  const tools = buildTools(companyId);
  const instruction = systemInstruction(company.timezone);
  const contents: Content[] = [{ role: 'user', parts: [{ text: question }] }];
  const toolCalls: AssistantToolCall[] = [];

  for (let step = 0; step < MAX_STEPS; step += 1) {
    const response = await callGemini(contents, instruction, tools);
    const calls = response.functionCalls ?? [];

    if (calls.length === 0) {
      const answer = response.text?.trim();
      if (!answer) {
        throw new AppError(502, 'The assistant returned an empty answer');
      }

      return { answer, toolCalls, model: env.GEMINI_MODEL };
    }

    const modelContent = response.candidates?.[0]?.content;
    contents.push(
      modelContent ?? { role: 'model', parts: calls.map((call) => ({ functionCall: call })) },
    );

    const parts = [];
    for (const call of calls) {
      const name = call.name ?? '';
      const args = call.args ?? {};

      toolCalls.push({ name, args });
      parts.push({
        functionResponse: { name, response: await runTool(tools, name, args) },
      });
    }

    contents.push({ role: 'user', parts });
  }

  throw new AppError(
    504,
    'The assistant could not settle on an answer. Try asking something more specific.',
  );
}
