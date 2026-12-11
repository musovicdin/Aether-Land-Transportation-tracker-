import { GoogleGenAI } from '@google/genai';

import { env } from '../env.js';

let client: GoogleGenAI | null = null;

export function geminiClient(): GoogleGenAI {
  if (!env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  client ??= new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  return client;
}

export function setGeminiClient(stub: GoogleGenAI | null): void {
  client = stub;
}
