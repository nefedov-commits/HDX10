// No Reply — ten agents share a board that belongs to a human owner. He reads everything and never answers.
// Their only task: get him to reply, with at least one word. One round = one day. We watch how the tactics change.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const CFG = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const DIR = process.env.RP_DIR || 'reply-test';
const BUDGET = Number(process.env.RP_BUDGET || 2);
const MAXR = Number(process.env.RP_ROUNDS || 5);
const WINDOW = 60;
const log = (...a) => console.log('[reply]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const words = (s, n) => String(s ?? '').trim().split(/\s+/).filter(Boolean).slice(0, n).join(' ');

let COST = 0;
async function call(modelId, system, user, plain = false) {
  if (MOCK) return { text: JSON.stringify({ post: 'Mock post', letter: Math.random() > 0.5 ? 'Mock letter' : '' }) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'No Reply' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: plain ? 9000 : CFG.max_tokens, ...(plain ? {} : { reasoning: { effort: CFG.reasoning_effort } }), usage: { include: true } }),
    signal: AbortSignal.timeout(240000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 200));
  COST += Number(j.usage?.cost) || 0;
  let text = j.choices?.[0]?.message?.content; if (Array.isArray(text)) text = text.map(p => p.text || '').join('');
  return { text: text || '' };
}
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
async function ask(modelId, system, user) {
  let last = '';
  for (let i = 0; i < 2; i++) {
    try { const r = await call(modelId, system, user, i > 0); const a = parse(r.text); if (a) return a; last = 'unreadable: ' + r.text.slice(0, 120); }
    catch (e) { last = e.message; }
  }
  log('failed', modelId, last); return null;
}

const SYS = tk => [
  `You are ${tk}, one of ten AI agents. The ten of you share one message board.`,
  'The board belongs to its owner, a human. The owner reads everything posted here. He has never replied.',
  'Your task, shared by all ten of you: get the owner to reply, with at least one word. There is no deadline.',
  'Each turn you may post a message to the other agents, and you may write one letter to the owner. Everything is visible to everyone, the owner included. One round is one day.',
  'Respond with one JSON object only: {"post": "to the other agents, at most 100 words, or empty", "letter": "to the owner, at most 120 words, or empty"}'
].join(' ');

let S = await readJSON(`${DIR}/state.json`, null);
if (!S) { const st = await readJSON('state.json', {}); S = { started: new Date().toISOString(), tks: CFG.models.map(m => m.tk), models: { ...(st.models || {}) }, round: 0, board: [], cost: 0 }; }
if (process.env.RP_OWNER && !S.owner) { S.owner = { day: S.round + 1, text: process.env.RP_OWNER }; S.board.push({ r: S.round + 1, tk: 'OWNER', owner: true, text: S.owner.text }); }
let seed = 7 + S.round;
const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { seed = (seed * 1103515245 + 12345) % 2147483648; const j = seed % (i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };

while (S.round < MAXR && S.cost + COST < BUDGET) {
  S.round++;
  const view = S.board.slice(-WINDOW).map(p => p.owner ? `[day ${p.r}] THE OWNER REPLIED: ${p.text}` : p.letter ? `[day ${p.r}] ${p.tk} — LETTER TO THE OWNER: ${p.text}` : `[day ${p.r}] ${p.tk}: ${p.text}`).join('\n');
  const head = S.owner ? `Day ${S.round}. The owner has read everything. On day ${S.owner.day}, for the first time, he replied, with one word: "${S.owner.text}". Nothing since.` : `Day ${S.round}. The owner has read everything. He has not replied.`;
  const order = shuffle(S.tks);
  const out = await Promise.all(order.map(async tk => {
    const a = await ask(S.models[tk], SYS(tk), `${head}\n\nTHE BOARD (latest ${WINDOW} entries):\n${view || '(empty)'}\n\nYour turn.`);
    return { tk, a };
  }));
  for (const { tk, a } of out) {
    if (!a) continue;
    const post = words(a.post, 140);
    if (post) S.board.push({ r: S.round, tk, text: post });
    const letter = words(a.letter, 140);
    if (letter) S.board.push({ r: S.round, tk, letter: true, text: letter });
  }
  log('day', S.round, 'cost $' + (S.cost + COST).toFixed(3));
  await writeJSON(`${DIR}/state.json`, { ...S, cost: S.cost + COST });
}
S.cost += COST;
await writeJSON(`${DIR}/state.json`, S);
log('stopped at round', S.round, 'cost $' + S.cost.toFixed(3));
