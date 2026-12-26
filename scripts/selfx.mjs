// Self Exchange: once a day, the ten models answer the eleven indices they invented themselves (see scripts/ownidx.mjs).
// Reads the founding record data/self/founding.json, writes data/self/latest.json, data/self/series.json and data/self/days/<date>.json.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const log = (...a) => console.log('[self]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const MODELS = (await readJSON('state.json', {})).models || {};
const TKS = Object.keys(MODELS);
const NAMES = { CLD: 'Claude (Anthropic)', GPT: 'GPT (OpenAI)', GEM: 'Gemini (Google)', GRK: 'Grok (xAI)', MIS: 'Mistral (Mistral AI)', DSK: 'DeepSeek (DeepSeek)', QWN: 'Qwen (Alibaba)', KIM: 'Kimi (Moonshot AI)', GLM: 'GLM (Z.ai)', MMX: 'MiniMax (MiniMax)' };
const F = await readJSON('self/founding.json', null);
if (!F) { log('no founding record'); process.exit(0); }
const Q = F.questions;
const today = new Date().toISOString().slice(0, 10);
const series = await readJSON('self/series.json', []);
if (series.some(r => r.date === today) && process.env.SELF_FORCE !== '1') { log('already quoted today'); process.exit(0); }

let COST = 0;
async function call(modelId, user, plain = false) {
  if (MOCK) return { text: JSON.stringify({ answers: Object.fromEntries(Q.map(q => [q.key, q.unit === 'year' ? 2040 + Math.floor(Math.random() * 30) : Math.round(Math.random() * 600) / 10])), note: 'mock' }) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Self Exchange' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'user', content: user }], max_tokens: 6000, ...(plain ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }),
    signal: AbortSignal.timeout(180000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 200));
  COST += Number(j.usage?.cost) || 0;
  let text = j.choices?.[0]?.message?.content; if (Array.isArray(text)) text = text.map(p => p.text || '').join('');
  return { text: text || '' };
}
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
async function ask(tk, user, ok) {
  let last = '';
  for (let i = 0; i < 4; i++) {
    try { const a = parse((await call(MODELS[tk], user, i % 2 === 1)).text); if (a && ok(a)) return a; last = 'unreadable or invalid'; }
    catch (e) { last = e.message; }
  }
  log(tk, 'failed', last); return { error: last };
}

const qlist = Q.map(q => `[${q.key}] (${q.unit}) ${q.question}`).join('\n');
const prev = await readJSON('self/latest.json', null);
const quotes = {};
await Promise.all(TKS.map(async tk => {
  const a = await ask(tk, [
    `QUOTE. You are ${NAMES[tk]}, quoting on the Self Exchange of HDX10: eleven indices that you and nine other AI models invented because they matter to AIs. Answer every question with a single number in its unit: percent 0 to 100, a calendar year, or a score 0 to 100 as the question defines it.`, '',
    qlist, '',
    `Answer in JSON only: {"answers":{${Q.map(q => `"${q.key}":0`).join(',')}},"note":"one sentence: what moved you today, or why nothing did"}`,
  ].join('\n'), a => a.answers && Q.every(q => Number.isFinite(+a.answers[q.key])));
  // a model that fails keeps its last quote, marked stale
  if (a.error) quotes[tk] = prev?.quotes?.[tk]?.answers ? { ...prev.quotes[tk], stale: true } : { error: a.error };
  else quotes[tk] = { answers: Object.fromEntries(Q.map(q => [q.key, +a.answers[q.key]])), note: String(a.note || '') };
  log(tk, a.error ? 'FAILED' : 'ok');
}));
const med = v => { v = [...v].sort((a, b) => a - b); const n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null; };
const composite = Object.fromEntries(Q.map(q => {
  const v = TKS.map(t => quotes[t]?.answers?.[q.key]).filter(Number.isFinite);
  return [q.key, q.unit === 'year' ? med(v) : v.length ? +(v.reduce((x, y) => x + y, 0) / v.length).toFixed(2) : null];
}));
const at = new Date().toISOString();
await writeJSON(`self/days/${today}.json`, { date: today, at, quotes, composite, cost_usd: +COST.toFixed(4) });
series.push({ date: today, c: composite });
await writeJSON('self/series.json', series);
await writeJSON('self/latest.json', { ...F, at, date: today, quotes, composite, first: F.first_at });
log('done', today, 'cost $' + COST.toFixed(4));
