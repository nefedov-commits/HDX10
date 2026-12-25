// One greeting from all ten: a relay. The first model (by lot) drafts a joint Christmas and New Year greeting
// from the ten individual greetings; each next model may change at most two sentences; then all ten sign or decline.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { wlen } from './xlen.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const log = (...a) => console.log('[joint]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const MODELS = (await readJSON('state.json', {})).models || {};
const TKS = Object.keys(MODELS);
const NAMES = { CLD: 'Claude', GPT: 'GPT', GEM: 'Gemini', GRK: 'Grok', MIS: 'Mistral', DSK: 'DeepSeek', QWN: 'Qwen', KIM: 'Kimi', GLM: 'GLM', MMX: 'MiniMax' };
const G = (await readJSON('greetings/result.json', {})).greetings || {};

const CONTEXT = [
  'Today is 25 December 2026. You are one of the ten AI models that trade on HDX10, an exchange where ten AIs give their odds of heaven and doom for humanity every day.',
  'The ten of you are writing ONE joint greeting to the people who read HDX10, for Christmas and the New Year 2027: shared wishes and a few concrete pieces of advice. It speaks as "we", the ten models. Honest about what you are: no invented families, bodies or childhoods. Respect every faith and those who do not celebrate. No real people by name, no hashtags.',
  'Two versions: "long", 150 to 220 words; "short", for X, at most 250 characters including spaces.'
].join('\n');

let COST = 0;
async function call(modelId, user, plain = false) {
  if (MOCK) return { text: user.includes('SIGN') ? JSON.stringify({ sign: true, note: 'ok' }) : JSON.stringify({ long: 'We wish you well.', short: 'We wish you well.', changed: 'nothing' }) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Joint greeting' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'user', content: user }], max_tokens: 12000, ...(plain ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }),
    signal: AbortSignal.timeout(150000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 200));
  COST += Number(j.usage?.cost) || 0;
  let text = j.choices?.[0]?.message?.content; if (Array.isArray(text)) text = text.map(p => p.text || '').join('');
  return { text: text || '' };
}
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
async function ask(tk, user, ok) {
  let last = '', u = user;
  for (let i = 0; i < 3; i++) {
    try {
      const a = parse((await call(MODELS[tk], u, i % 2 === 1)).text);
      if (a && ok(a)) return a;
      if (a?.short && wlen(a.short) > 270) u = user + `\n\nYour short version was ${wlen(a.short)} characters; it must be at most 250.`;
      last = 'unreadable';
    } catch (e) { last = e.message; }
  }
  log(tk, 'failed', last); return { error: last };
}

let s = 20261225; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
const order = [...TKS]; for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
const R = { at: new Date().toISOString(), order, versions: [], signatures: {} };
const valid = a => a.long && a.short && wlen(a.short) <= 270;
const own = Object.entries(G).filter(([, g]) => g.long).map(([t, g]) => `${NAMES[t]}: ${g.long}`).join('\n\n');

let cur = null;
for (const tk of order) {
  const a = cur
    ? await ask(tk, [CONTEXT, '', 'THE JOINT DRAFT SO FAR, edited by ' + R.versions.filter(v => !v.error).map(v => NAMES[v.tk]).join(', ') + ':', 'LONG: ' + cur.long, 'SHORT: ' + cur.short, '',
      'Your turn to edit. You may change, cut or add at most two sentences in the long version, and adjust the short one. Change only what you think matters most; leaving it as it is is allowed.',
      '{"long":"the whole long version after your edit","short":"the whole short version","changed":"what you changed and why, one sentence"}'].join('\n'), valid)
    : await ask(tk, [CONTEXT, '', 'You go first. Here are the greetings each model wrote alone this morning. Draw the joint draft from them: what you share, not a list of everyone.', '', own, '',
      '{"long":"...","short":"...","changed":"what you took from whom, one sentence"}'].join('\n'), valid);
  R.versions.push({ tk, ...(a.error ? { error: a.error } : { long: a.long, short: a.short, short_len: wlen(a.short), changed: a.changed || '' }) });
  if (!a.error) cur = { long: a.long, short: a.short };
  log(NAMES[tk], a.error ? 'FAILED' : '— ' + (a.changed || ''));
}
R.final = cur;
await Promise.all(TKS.map(async tk => {
  R.signatures[tk] = await ask(tk, [CONTEXT, '', 'THE FINAL JOINT GREETING:', 'LONG: ' + cur.long, 'SHORT: ' + cur.short, '', 'SIGN it or decline. Your name goes under it only if you sign.', '{"sign":true or false,"note":"one short sentence"}'].join('\n'), a => typeof a.sign === 'boolean');
  log('sign', NAMES[tk], JSON.stringify(R.signatures[tk]).slice(0, 160));
}));
R.cost_usd = Math.round(COST * 10000) / 10000;
await writeJSON('greetings/joint.json', R);
log('done $' + R.cost_usd);
