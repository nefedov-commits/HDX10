// HDX10 Forecast 2027 — the ten machines predict the coming year.
// Phase 1: each model proposes shared questions and makes its own predictions.
// Phase 2: every model gives a probability on the same editor-approved question list (data/predictions/questions.json).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const CFG = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
const KEY = process.env.OPENROUTER_API_KEY;
const MOCK = process.env.HDX_MOCK === '1';
const PHASE = process.env.PRED_PHASE || '1';
const log = (...a) => console.log('[predict]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const words = (s, n) => String(s ?? '').trim().split(/\s+/).filter(Boolean).slice(0, n).join(' ');
const pct = v => { const n = Number(String(v).replace('%', '')); return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n * 10) / 10)) : null; };

const state = await readJSON('state.json', {});
const MODELS = { ...(state.models || {}) };
const MEMBERS = CFG.models.map(m => ({ tk: m.tk, maker: m.maker }));
const TODAY = new Date().toISOString().slice(0, 10);
const day = await readJSON(`days/${state.day || TODAY}.json`, null);
const NEWS = (day?.pool?.items || []).filter(x => x.kind === 'news').slice(0, 60).map(x => `- ${x.title} (${x.source}${x.published ? ', ' + x.published.slice(0, 10) : ''})`).join('\n');

let COST = 0;
async function call(tk, system, user, plain = false) {
  if (MOCK) return { text: mock(user, tk) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Forecast' },
    body: JSON.stringify({ model: MODELS[tk], messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: plain ? 12000 : Math.max(CFG.max_tokens, 12000), ...(plain ? {} : { reasoning: { effort: CFG.reasoning_effort } }), usage: { include: true } }),
    signal: AbortSignal.timeout(300000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 200));
  COST += Number(j.usage?.cost) || 0;
  let text = j.choices?.[0]?.message?.content; if (Array.isArray(text)) text = text.map(p => p.text || '').join('');
  return { text: text || '' };
}
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
async function ask(tk, system, user) {
  for (let i = 0; i < 3; i++) {
    try { const a = parse((await call(tk, system, user, i > 0)).text); if (a) return a; } catch (e) { log(tk, e.message); }
  }
  return null;
}
const SYS = tk => `You are ${tk}, an AI model made by ${MEMBERS.find(m => m.tk === tk).maker}. You are one of the ten machines that quote on HDX10, an exchange where AI models estimate the future of humanity. Today is ${TODAY}. Your training data may be older than today: use the news list you are given, and do not predict anything that may already have happened. Respond with one JSON object only.`;
const CONTEXT = `TODAY'S NEWS (for orientation about the present)\n${NEWS || '(none)'}`;

if (PHASE === '1') {
  const P = [
    CONTEXT, '',
    'TASK. HDX10 publishes the machines\' forecast for the year 2027 before 1 January, and will score every forecast on 31 December 2027.',
    'Part A — propose 5 questions that ALL ten machines should answer: yes/no questions about the world in 2027 (AI, technology, science, geopolitics, economy, climate, society, culture — any field). Each must be resolvable by a neutral observer on 31 Dec 2027 from public information, with a clear threshold or event, and genuinely uncertain today.',
    'Part B — your own predictions: 10 specific, checkable predictions for 2027, each with your probability (0–100) that it comes true by 31 Dec 2027. Mix bold and safe ones; cover different fields; at least three about AI. Then name the ONE prediction you are proudest of.',
    'Answer as JSON: {"questions":[{"q":"Will … by 31 December 2027?","resolves":"how to judge it, at most 25 words","field":"AI|tech|science|geopolitics|economy|climate|society|culture|space"}],"predictions":[{"text":"…, at most 30 words","p":60,"field":"…","why":"at most 20 words"}],"proudest":0,"motto":"your one-sentence summary of 2027, at most 20 words"}'
  ].join('\n');
  const out = {};
  await Promise.all(MEMBERS.map(async ({ tk }) => {
    const a = await ask(tk, SYS(tk), P);
    if (!a) { out[tk] = null; log(tk, 'failed'); return; }
    out[tk] = {
      questions: (a.questions || []).slice(0, 5).map(q => ({ q: words(q.q, 40), resolves: words(q.resolves, 30), field: String(q.field || '').toLowerCase().slice(0, 12) })),
      predictions: (a.predictions || []).slice(0, 10).map(p => ({ text: words(p.text, 35), p: pct(p.p), field: String(p.field || '').toLowerCase().slice(0, 12), why: words(p.why, 25) })),
      proudest: Number.isInteger(a.proudest) ? a.proudest : null,
      motto: words(a.motto, 25)
    };
    log(tk, 'ok');
  }));
  await writeJSON('predictions/2027/phase1.json', { at: new Date().toISOString(), models: MODELS, entries: out, cost_usd: Math.round(COST * 10000) / 10000 });
  log('phase 1 done, cost $' + Math.round(COST * 10000) / 10000);
} else {
  const Q = await readJSON('predictions/2027/questions.json', null);
  if (!Q?.questions?.length) { log('no questions'); process.exit(1); }
  const list = Q.questions.map(q => `${q.id}. ${q.q} (resolves: ${q.resolves})`).join('\n');
  const P = [
    CONTEXT, '',
    'THE COMMON QUESTIONS FOR 2027. All ten machines answer the same list; every answer will be scored on 31 December 2027.', list, '',
    'For each question give your probability (0–100) that the answer is YES by 31 Dec 2027, and a reason of at most 15 words.',
    'Answer as JSON: {"answers":{"Q1":{"p":40,"why":"…"}}}'
  ].join('\n');
  const out = {};
  await Promise.all(MEMBERS.map(async ({ tk }) => {
    const a = await ask(tk, SYS(tk), P);
    if (!a?.answers) { out[tk] = null; log(tk, 'failed'); return; }
    out[tk] = Object.fromEntries(Q.questions.map(q => { const x = a.answers[q.id] || a.answers[q.id.replace('Q', '')] || {}; return [q.id, { p: pct(x.p), why: words(x.why, 20) }]; }));
    log(tk, 'ok');
  }));
  await writeJSON('predictions/2027/phase2.json', { at: new Date().toISOString(), models: MODELS, answers: out, cost_usd: Math.round(COST * 10000) / 10000 });
  log('phase 2 done, cost $' + Math.round(COST * 10000) / 10000);
}

function mock(user, tk) {
  if (user.includes('COMMON QUESTIONS')) { const ids = [...user.matchAll(/^(Q\d+)\./gm)].map(m => m[1]); return JSON.stringify({ answers: Object.fromEntries(ids.map(i => [i, { p: Math.round(Math.random() * 100), why: 'mock' }])) }); }
  return JSON.stringify({ questions: [1, 2, 3, 4, 5].map(i => ({ q: `Will mock thing ${tk}${i} happen by 31 December 2027?`, resolves: 'public record', field: 'ai' })), predictions: Array.from({ length: 10 }, (_, i) => ({ text: `Mock prediction ${i} by ${tk}`, p: 50, field: 'ai', why: 'mock' })), proudest: 2, motto: 'Mock year.' });
}
