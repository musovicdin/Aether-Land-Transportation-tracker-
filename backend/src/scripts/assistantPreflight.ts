import { env } from '../env.js';
import { geminiClient } from '../lib/geminiClient.js';

function line(label: string, value: string): void {
  console.log(`  ${label.padEnd(22)} ${value}`);
}

console.log('\nConfiguration');
line('enabled', String(env.ASSISTANT_ENABLED));
line('api key', env.GEMINI_API_KEY ? 'set' : 'NOT SET');
line('model', env.GEMINI_MODEL);
line('throttle', `${env.ASSISTANT_RPM_LIMIT}/min, ${env.ASSISTANT_RPD_LIMIT}/day`);

if (!env.GEMINI_API_KEY) {
  console.log('\nNo GEMINI_API_KEY set. Create one at https://aistudio.google.com/apikey');
  process.exit(1);
}

const ai = geminiClient();

console.log('\nModels this key can reach');

const reachable: string[] = [];

try {
  const page = await ai.models.list();

  for await (const model of page) {
    const name = (model.name ?? '').replace(/^models\//, '');
    if (!name || !name.startsWith('gemini')) continue;

    reachable.push(name);
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  line('error', message.slice(0, 200));
  console.log('\n  A 401 here usually means the key is wrong, revoked, or in a format');
  console.log('  this endpoint rejects. Re-create it at https://aistudio.google.com/apikey');
  process.exit(1);
}

for (const name of reachable.sort()) {
  line(name === env.GEMINI_MODEL ? `${name}  <- configured` : name, '');
}

console.log('\nVerdict');

if (!reachable.includes(env.GEMINI_MODEL)) {
  line('model', `"${env.GEMINI_MODEL}" is NOT in the reachable list above`);
  console.log('\n  Set GEMINI_MODEL in .env to one of the names listed above.');
  console.log('  Prefer a flash-lite model: on the free tier the full Flash models');
  console.log('  allow 20 requests a DAY, flash-lite allows 500.');
  process.exit(1);
}

try {
  const response = await ai.models.generateContent({
    model: env.GEMINI_MODEL,
    contents: [{ role: 'user', parts: [{ text: 'Reply with the single word: ready' }] }],
    config: { temperature: 0 },
  });

  line('test request', `ok — model replied "${(response.text ?? '').trim().slice(0, 40)}"`);
  line('quota spent', '1 request of the daily allowance');
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  line('test request', `FAILED — ${message.slice(0, 200)}`);
  process.exit(1);
}

console.log(
  env.ASSISTANT_ENABLED
    ? '\n  Ready. POST /api/assistant/ask is live.\n'
    : '\n  Config is good, but ASSISTANT_ENABLED is false — set it to true in .env.\n',
);
