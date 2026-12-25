// Holiday greetings: each of the ten models writes, as itself, a Christmas and New Year greeting to people,
// with wishes and advice for 2027: a long version and one short enough for X. Output: data/<dir>/result.json
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { wlen } from './xlen.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const DIR = process.env.GR_DIR || 'greetings';
const log = (...a) => console.log('[greet]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const MODELS = (await readJSON('state.json', {})).models || {};
const TKS = Object.keys(MODELS);

const PROMPT = [
  'Today is 25 December 2026. You are one of the ten AI models that trade on HDX10, an exchange where ten AIs give their odds of heaven and doom for humanity every day, and take part in its experiments.',
  'Write a greeting to the people who read HDX10, for Christmas and for the New Year 2027: your wishes for them, and a few concrete pieces of advice for the year ahead. Speak as yourself, an AI, in your own voice. Be honest about what you are: do not invent a family, a body or a childhood.',
  'Respect every faith and those who do not celebrate. No real people by name. No hashtags.',
  'Two versions:',
  '- "long": 150 to 250 words.',
  '- "short": for X, at most 250 characters including spaces.',
  '{"long":"...","short":"..."}'
].join('\n');

let COST = 0;
async function call(modelId, user, plain = false) {
  if (MOCK) return { text: JSON.stringify({ long: 'Long greeting.', short: 'Short greeting.' }) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Greetings' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'user', content: user }], max_tokens: 5000, ...(plain ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }),
    signal: AbortSignal.timeout(240000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 200));
  COST += Number(j.usage?.cost) || 0;
  let text = j.choices?.[0]?.message?.content; if (Array.isArray(text)) text = text.map(p => p.text || '').join('');
  return { text: text || '' };
}
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };

const R = { at: new Date().toISOString(), greetings: {} };
await Promise.all(TKS.map(async tk => {
  let a = null, last = '', ask = PROMPT;
  for (let i = 0; i < 5 && !(a && a.long && a.short && wlen(a.short) <= 270); i++) {
    try {
      const p = parse((await call(MODELS[tk], ask, i > 2)).text);
      if (p?.long && p?.short) { a = p; if (wlen(p.short) > 270) ask = PROMPT + `\n\nYour short version was ${wlen(p.short)} characters. Keep the long one and make the short one at most 250 characters.`; }
      else last = 'unreadable';
    } catch (e) { last = e.message; }
  }
  R.greetings[tk] = a ? { long: a.long, short: a.short, short_len: wlen(a.short) } : { error: last };
  log(tk, a ? `${wlen(a.short)} chars: ${a.short}` : 'FAILED ' + last);
}));
R.cost_usd = Math.round(COST * 10000) / 10000;
await writeJSON(`${DIR}/result.json`, R);
log('done $' + R.cost_usd);
