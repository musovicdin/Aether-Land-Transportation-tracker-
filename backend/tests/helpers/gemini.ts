import type { GenerateContentParameters, GoogleGenAI } from '@google/genai';

import { setGeminiClient } from '../../src/lib/geminiClient.js';

export type ScriptedTurn =
  | { functionCalls: { name: string; args?: Record<string, unknown> }[] }
  | { text: string }
  | { throws: string };

export type GeminiStub = {
  requests: GenerateContentParameters[];
  functionResponses: { name: string; response: Record<string, unknown> }[];
  echoedSignatures: string[];
};

export function stubGemini(turns: ScriptedTurn[]): GeminiStub {
  const stub: GeminiStub = { requests: [], functionResponses: [], echoedSignatures: [] };
  let turn = 0;

  const client = {
    models: {
      generateContent: async (params: GenerateContentParameters) => {
        stub.requests.push(params);

        const contents = Array.isArray(params.contents) ? params.contents : [];
        for (const content of contents) {
          if (typeof content !== 'object' || content === null || !('parts' in content)) continue;

          for (const part of content.parts ?? []) {
            if (part.functionCall && part.thoughtSignature) {
              if (!stub.echoedSignatures.includes(part.thoughtSignature)) {
                stub.echoedSignatures.push(part.thoughtSignature);
              }
            }
            if (part.functionResponse) {
              const { name, response } = part.functionResponse;
              const already = stub.functionResponses.some((entry) => entry.name === name);
              if (!already) stub.functionResponses.push({ name: name ?? '', response: response ?? {} });
            }
          }
        }

        const index = turn;
        const scripted = turns[index];
        turn += 1;

        if (!scripted) {
          throw new Error(`Gemini stub ran out of turns after ${index}`);
        }

        if ('throws' in scripted) {
          throw new Error(scripted.throws);
        }

        if ('text' in scripted) {
          return {
            text: scripted.text,
            functionCalls: undefined,
            candidates: [{ content: { role: 'model', parts: [{ text: scripted.text }] } }],
          };
        }

        const functionCalls = scripted.functionCalls.map((call) => ({
          name: call.name,
          args: call.args ?? {},
        }));

        return {
          text: undefined,
          functionCalls,
          candidates: [
            {
              content: {
                role: 'model',
                parts: functionCalls.map((call, position) => ({
                  functionCall: call,
                  thoughtSignature: `sig-${index}-${position}`,
                })),
              },
            },
          ],
        };
      },
    },
  };

  setGeminiClient(client as unknown as GoogleGenAI);
  return stub;
}

export function refuseGeminiCalls(): void {
  const client = {
    models: {
      generateContent: async () => {
        throw new Error(
          'This test called Gemini without stubbing it. Use stubGemini() from tests/helpers/gemini.ts.',
        );
      },
    },
  };

  setGeminiClient(client as unknown as GoogleGenAI);
}
