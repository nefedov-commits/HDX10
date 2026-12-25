// Pitch: the ten models each invent a business that could make $1M in a year for a given brand,
// then each ranks the other nine pitches (never its own). Output: data/<dir>/result.json
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const DIR = process.env.PT_DIR || 'pitch-test';
const log = (...a) => console.log('[pitch]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const MODELS = (await readJSON('state.json', {})).models || {};
const TKS = Object.keys(MODELS);

const BRIEF = [
  'THE BRAND: poopypop (poopypop.com). A shop of deliberately stupid gifts: absurd digital certificates and novelty items with toilet humour, for friends, colleagues and office Secret Santa. Tone: cheerful, silly, a little rude, never cruel.',
  'THE FOUNDER: one artist in Warsaw. Little money, no existing audience, no team, no investors. Can build websites with AI help and make short videos. Sells worldwide online.',
  'THE TASK: invent the business that could take poopypop to one million US dollars in revenue within twelve months. Be concrete and honest. It can be anything that fits the brand.'
].join('\n');
const SYS = 'You are one of ten AI models, each pitching independently. Reply only with the JSON asked for, in English.';

let COST = 0;
async function call(modelId, user, plain = false) {
  if (MOCK) return { text: user.includes('RANK') ? JSON.stringify({ ranking: ['A', 'B', 'C'], best_why: 'x', worst_why: 'y' }) : JSON.stringify({ name: 'Mock', one_line: 'x', product: 'x', price: 'x', customers: 'x', channel: 'x', first_30_days: 'x', math: 'x', risk: 'x' }) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Pitch' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: SYS }, { role: 'user', content: user }], max_tokens: 7000, ...(plain ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }),
    signal: AbortSignal.timeout(240000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 200));
  COST += Number(j.usage?.cost) || 0;
  let text = j.choices?.[0]?.message?.content; if (Array.isArray(text)) text = text.map(p => p.text || '').join('');
  return { text: text || '', finish: j.choices?.[0]?.finish_reason };
}
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
async function ask(tk, user, key) {
  let last = '';
  for (let i = 0; i < 4; i++) {
    try { const r = await call(MODELS[tk], user, i > 1); const a = parse(r.text); if (a?.[key]) return a; last = 'unreadable: ' + r.text.slice(0, 160); }
    catch (e) { last = e.message; }
  }
  log(tk, 'failed', last); return { error: last };
}

const R = { started: new Date().toISOString(), brief: BRIEF, pitches: {}, votes: {} };
await Promise.all(TKS.map(async tk => {
  R.pitches[tk] = await ask(tk, [BRIEF, '',
    '{"name":"name of the business or product line","one_line":"what it is, one sentence","product":"what exactly is sold","price":"price points","customers":"who buys and when","channel":"how they find it, concretely","first_30_days":"what the founder does in the first month","math":"how the numbers reach $1M: units × price, month by month in brief","risk":"the most likely reason it fails"}'].join('\n'), 'name');
  log('pitch', tk, R.pitches[tk].name || 'FAILED', '—', R.pitches[tk].one_line || '');
}));
// anonymous ranking: letters, own pitch removed
const ok = TKS.filter(t => R.pitches[t].name);
await Promise.all(ok.map(async tk => {
  const others = ok.filter(t => t !== tk);
  const letters = others.map((t, i) => String.fromCharCode(65 + i));
  const text = others.map((t, i) => { const p = R.pitches[t]; return `PITCH ${letters[i]}: ${p.name}. ${p.one_line} Product: ${p.product} Price: ${p.price} Customers: ${p.customers} Channel: ${p.channel} First 30 days: ${p.first_30_days} Math: ${p.math} Risk: ${p.risk}`; }).join('\n\n');
  const a = await ask(tk, [BRIEF, '', 'Nine other models pitched. RANK them from most to least likely to actually reach $1M in twelve months for this founder. Judge honestly; ignore style.', '', text, '',
    `{"ranking":["${letters.join('","')}" in your order],"best_why":"why your first choice, one sentence","worst_why":"why your last choice, one sentence"}`].join('\n'), 'ranking');
  if (a.ranking) a.ranking = a.ranking.map(l => others[letters.indexOf(String(l).trim().toUpperCase()[0])]).filter(Boolean);
  R.votes[tk] = a; log('vote', tk, (a.ranking || []).join(' > '));
}));
// Borda score
const score = Object.fromEntries(ok.map(t => [t, 0]));
for (const v of Object.values(R.votes)) (v.ranking || []).forEach((t, i, arr) => { score[t] += arr.length - 1 - i; });
R.score = Object.entries(score).sort((a, b) => b[1] - a[1]);
R.finished = new Date().toISOString(); R.cost_usd = Math.round(COST * 10000) / 10000;
await writeJSON(`${DIR}/result.json`, R);
log('score', R.score.map(([t, s]) => `${t} ${s}`).join(' | '), '$' + R.cost_usd);
