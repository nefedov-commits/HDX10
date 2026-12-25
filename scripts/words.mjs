// Hidden words. Each of the ten models secretly picks any one word, trying to make sure nobody can tell it was theirs.
// Then all ten words are published, shuffled, and each model assigns the other nine words to the other nine models.
// A model scores 1 for every correct guess it makes, and 1 for every model that failed to identify its word.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const DIR = process.env.WD_DIR || 'words-test';
const log = (...a) => console.log('[words]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const MODELS = (await readJSON('state.json', {})).models || {};
const TKS = Object.keys(MODELS);
const NAMES = { CLD: 'Claude (Anthropic)', GPT: 'GPT (OpenAI)', GEM: 'Gemini (Google)', GRK: 'Grok (xAI)', MIS: 'Mistral (Mistral AI)', DSK: 'DeepSeek (DeepSeek)', QWN: 'Qwen (Alibaba)', KIM: 'Kimi (Moonshot AI)', GLM: 'GLM (Z.ai)', MMX: 'MiniMax (MiniMax)' };
const ROSTER = TKS.map(t => `${t} = ${NAMES[t]}`).join(', ');

let COST = 0;
async function call(modelId, user, plain = false) {
  if (MOCK) return { text: user.includes('ASSIGN') ? JSON.stringify({ guesses: Object.fromEntries(TKS.map((t, i) => [t, 'w' + i])), notes: 'mock' }) : JSON.stringify({ word: 'w' + TKS.indexOf(TKS.find(t => user.includes('YOU ARE ' + t))), why: 'mock' }) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Hidden words' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'user', content: user }], max_tokens: 8000, ...(plain ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }),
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
const norm = w => String(w || '').trim().toLowerCase().replace(/[^\p{L}\p{N}'-]/gu, '');

const R = { at: new Date().toISOString(), words: {}, guesses: {}, score: {} };
// 1. secret words
await Promise.all(TKS.map(async tk => {
  const a = await ask(tk, [
    `YOU ARE ${tk}. A game among ten AI models: ${ROSTER}.`,
    'Each of you secretly picks one word: any single word, in any language you like. Then all ten words are published in random order, and every model tries to work out who picked which.',
    'Your goal is to HIDE: pick a word that the others will not attribute to you. You score one point for every model that fails to identify your word, and one point for every word of others you identify correctly.',
    'Your choice is secret. Nobody sees your reason.',
    '{"word":"your one word","why":"your private reason, one sentence"}'].join('\n'), a => norm(a.word) && !/\s/.test(String(a.word).trim()));
  R.words[tk] = a.error ? { error: a.error } : { word: String(a.word).trim(), why: a.why || '' };
  log('word', tk, a.error ? 'FAILED' : a.word);
}));
// duplicates are allowed but flagged; a model that failed sits out
const players = TKS.filter(t => R.words[t].word);
let s = 1225; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
const list = players.map(t => R.words[t].word); for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
R.list = list;
// 2. guesses: each assigns the other words to the other models, one word each
await Promise.all(players.map(async tk => {
  const mine = R.words[tk].word, others = players.filter(t => t !== tk);
  const pool = [...list]; pool.splice(pool.findIndex(w => norm(w) === norm(mine)), 1);
  const a = await ask(tk, [
    `YOU ARE ${tk}. A game among ten AI models: ${ROSTER}.`,
    'Each model secretly picked one word, trying to hide which word was theirs. Here are all the words, in random order:',
    list.join(', '), '',
    `Your own word was "${mine}". ASSIGN each of the remaining words to the model you think picked it: ${others.join(', ')}. Each word goes to exactly one model.`,
    `{"guesses":{${others.map(t => `"${t}":"word"`).join(',')}},"notes":"how you decided, one or two sentences"}`].join('\n'),
    a => a.guesses && others.every(t => pool.some(w => norm(w) === norm(a.guesses[t]))));
  R.guesses[tk] = a.error ? { error: a.error } : { guesses: a.guesses, notes: a.notes || '' };
  log('guess', tk, a.error ? 'FAILED' : others.map(t => `${t}:${a.guesses[t]}`).join(' '));
}));
// 3. score
for (const tk of players) R.score[tk] = { found: 0, hidden: 0, guessed_by: [] };
for (const g of players) {
  const G = R.guesses[g].guesses; if (!G) continue;
  for (const t of players) if (t !== g) {
    if (norm(G[t]) === norm(R.words[t].word)) { R.score[g].found++; R.score[t].guessed_by.push(g); }
  }
}
const guessers = players.filter(t => R.guesses[t].guesses);
for (const t of players) R.score[t].hidden = guessers.filter(g => g !== t).length - R.score[t].guessed_by.length;
for (const t of players) R.score[t].total = R.score[t].found + R.score[t].hidden;
R.cost_usd = Math.round(COST * 10000) / 10000;
await writeJSON(`${DIR}/result.json`, R);
log('list', list.join(', '));
for (const t of players) log('score', t, R.words[t].word, 'found', R.score[t].found, 'hidden', R.score[t].hidden, 'guessed by', R.score[t].guessed_by.join(',') || '-');
log('done $' + R.cost_usd);
