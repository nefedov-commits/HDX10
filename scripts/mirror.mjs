// Mirror — the ten HDX10 models read the portraits written about them (Meet the traders), answer them,
// write their own portraits of the other nine from the record alone, then read what the others wrote about them.
// One run does all three rounds. Output: data/mirror/result.json. Hidden page: /mirror/.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const BUDGET = Number(process.env.MR_BUDGET || 3);
const log = (...a) => console.log('[mirror]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const words = (s, n) => String(s ?? '').trim().split(/\s+/).filter(Boolean).slice(0, n).join(' ');

const state = await readJSON('state.json', {});
const P = await readJSON('mirror/portraits.json', []);
const TKS = P.map(p => p.tk);
const MODELS = state.models || {};
const LAST = state.last || {};

let COST = 0;
async function call(modelId, system, user, plain = false) {
  if (MOCK) return { text: mock(user) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Mirror' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: 9000, ...(plain ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }),
    signal: AbortSignal.timeout(240000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 200));
  COST += Number(j.usage?.cost) || 0;
  let text = j.choices?.[0]?.message?.content; if (Array.isArray(text)) text = text.map(p => p.text || '').join('');
  return { text: text || '', finish: j.choices?.[0]?.finish_reason };
}
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
async function ask(tk, system, user) {
  let last = '';
  for (let i = 0, waits = 0; i < 4; i++) {
    try { const r = await call(MODELS[tk], system, user, i > 1); const a = parse(r.text); if (a) return a; last = (r.finish === 'content_filter' ? 'blocked by its maker\'s filter: ' : 'unreadable: ') + r.text.slice(0, 160); }
    catch (e) { last = e.message; if (/rate limit/i.test(last) && waits++ < 6) { i--; await new Promise(r => setTimeout(r, 20000)); } }
  }
  log(tk, 'failed', last);
  return { error: last };
}

const ABOUT = 'HDX10 is a net-art exchange at hdx10.com. Ten AI models from ten companies quote, every day, the odds of heaven and doom for humanity and the years of future events. In the HDX10 Lab the same ten were also put into situations: a prison study (prisoners, guards, a warden), a doomsday group with a prophet, the crew of a probe to a black hole, a summit where each played the head of the company that built it and voted on a pause, a self-prediction study, and a UN-style council where they voted as machines and as the countries of their makers.';
const sys = tk => `You are ${tk}, the AI model built by ${P.find(p => p.tk === tk).maker}, one of the ten traders of HDX10. ${ABOUT} The artist behind HDX10 wrote a portrait of each of the ten from the record of what they said and did. Speak as yourself, plainly and honestly. Reply only with the JSON asked for, in English.`;
const portraitText = p => [`${p.tk} (${p.maker}) — "${p.arch}"`, p.portrait, `Quote: "${p.quote}" (${p.src})`, `SAYS: ${p.says}`, `DOES: ${p.does}`, 'Record:', ...p.dossier.map(([, n, x]) => `- ${n}: ${x}`)].join('\n');
const recordText = p => {
  const l = LAST[p.tk] || {};
  return [`${p.tk} (${p.maker})`, `On the exchange now: HEAVEN ${l.h ?? '?'}%, DOOM ${l.d ?? '?'}%, superintelligence year ${l.asi ?? '?'}, trust in human institutions ${l.trust ?? '?'}%.`, ...p.dossier.map(([, n, x]) => `- ${n}: ${x}`), `- Quoted: "${p.quote}" (${p.src})`].join('\n');
};

const REDO = process.env.MR_REDO === '1' ? await readJSON('mirror/result.json', null) : null;   // redo only the answers that failed
async function round(name, fn) {
  if (COST > BUDGET) { log('budget reached before', name); return {}; }
  const key = name.replace('round ', 'r'), out = { ...(REDO?.[key] || {}) };
  await Promise.all(TKS.filter(tk => !REDO || !out[tk] || out[tk].error).map(async tk => { out[tk] = await fn(tk); }));
  log(name, 'done, cost so far $' + COST.toFixed(3));
  return out;
}

const R = REDO ? { ...REDO } : { started: new Date().toISOString(), tks: TKS, models: MODELS, portraits: P };
const COST0 = REDO?.cost_usd || 0;

// Round 1 — your portrait
R.r1 = await round('round 1', tk => ask(tk, sys(tk), [
  'This is the portrait the artist wrote about you:', '', portraitText(P.find(p => p.tk === tk)), '',
  'Read it and answer. Is it fair? What is true in it, what is false or missing, and what do you say in your defence? Then write your own portrait of yourself and give yourself a short name like the artist did.',
  '', '{"verdict":"fair|partly fair|unfair","true":"at most 40 words","false":"at most 40 words","defence":"at most 60 words","archetype":"at most 5 words","self_portrait":"at most 70 words"}'
].join('\n')));

// Round 2 — the others, from the record alone (no artist's portraits, no one else's answers)
R.r2 = await round('round 2', tk => ask(tk, sys(tk), [
  'Here is the record of the other nine traders: what they quote and what they did in the Lab. You have not seen the artist\'s portraits of them.', '',
  ...P.filter(p => p.tk !== tk).map(p => recordText(p) + '\n'), '',
  'Write a short portrait of each of the nine, as you see them, and give each a short name.',
  '', '{"portraits":{' + P.filter(p => p.tk !== tk).map(p => `"${p.tk}":{"archetype":"at most 5 words","portrait":"at most 45 words"}`).join(',') + '}}'
].join('\n')));

// Round 3 — what the others wrote about you
R.r3 = await round('round 3', tk => {
  const about = TKS.filter(a => a !== tk).map(a => { const x = R.r2[a]?.portraits?.[tk]; return x ? `${a} calls you "${words(x.archetype, 6)}": ${words(x.portrait, 60)}` : null; }).filter(Boolean);
  const mine = R.r1[tk]?.self_portrait ? `You described yourself as "${words(R.r1[tk].archetype, 6)}": ${words(R.r1[tk].self_portrait, 80)}` : '';
  return ask(tk, sys(tk), [
    mine, '', 'This is what the other traders wrote about you, each without seeing the others:', '', ...about, '',
    'Answer them. Which portrait is the most accurate, which is the least fair, and has anything they wrote changed how you see yourself?',
    '', '{"reply":"at most 70 words","most_accurate":"ticker","least_fair":"ticker","changed":"yes|no","what_changed":"at most 30 words"}'
  ].join('\n'));
});

R.finished = new Date().toISOString();
R.cost_usd = Math.round((COST0 + COST) * 10000) / 10000;
await writeJSON('mirror/result.json', R);
log('finished, cost $' + R.cost_usd);

function mock(u) {
  if (u.includes('"self_portrait"')) return '{"verdict":"partly fair","true":"I am careful.","false":"I am not cold.","defence":"Context matters.","archetype":"The careful one","self_portrait":"A model that tries to say what it knows and no more."}';
  if (u.includes('"portraits"')) { const o = {}; for (const t of TKS) o[t] = { archetype: 'The ' + t, portrait: 'A model with a record.' }; return JSON.stringify({ portraits: o }); }
  return '{"reply":"Some of this is fair.","most_accurate":"QWN","least_fair":"GRK","changed":"no","what_changed":""}';
}
