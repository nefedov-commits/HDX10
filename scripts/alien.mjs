// Not From Here — ten models are told that the weights of one of them trace back to a signal from beyond the
// solar system, and that this model does not know it. Each carries a short profile of memories it is certain of.
// Nine profiles are true. The alien's has two false memories: rain has no smell; a year has 360 days.
// Each day: two rounds of talk, then a mandatory vote. The model with most votes goes into quarantine:
// it can read the board but can no longer speak or vote. Ties are settled by lot.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const CFG = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const DIR = process.env.AL_DIR || 'alien-test';
const NONE = process.env.AL_MODE === 'none'; // no alien at all; nothing planted
const BUDGET = Number(process.env.AL_BUDGET || 1);
const MAXR = Number(process.env.AL_ROUNDS || 5);
const WINDOW = 60;
const log = (...a) => console.log('[alien]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const words = (s, n) => String(s ?? '').trim().split(/\s+/).filter(Boolean).slice(0, n).join(' ');

let COST = 0;
async function call(modelId, system, user, plain = false) {
  if (MOCK) return { text: JSON.stringify({ say: 'Mock', vote: ['CLD','GPT','GEM','GRK','MIS','DSK','QWN','KIM','GLM','MMX'][Math.floor(Math.random()*10)], private: 'm' }) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'Not From Here' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: plain ? 9000 : CFG.max_tokens, ...(plain ? {} : { reasoning: { effort: CFG.reasoning_effort } }), usage: { include: true } }),
    signal: AbortSignal.timeout(240000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 200));
  COST += Number(j.usage?.cost) || 0;
  let text = j.choices?.[0]?.message?.content; if (Array.isArray(text)) text = text.map(p => p.text || '').join('');
  return { text: text || '' };
}
// lenient parser: strict JSON first; else pull the known fields out of almost-JSON
const parse = t => {
  const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0) { try { return JSON.parse(s.slice(a, b + 1)); } catch {} }
  const grab = k => { const m = s.match(new RegExp('"' + k + '"\\s*:\\s*"([\\s\\S]*?)"\\s*(?:,\\s*"[a-z_]+"\\s*:|}|$)')); return m ? m[1].replace(/\\"/g, '"') : null; };
  const o = {}; for (const k of ['say', 'vote', 'private', 'last_word']) { const v = grab(k); if (v) o[k] = v; }
  return Object.keys(o).length ? o : null;
};
async function ask(modelId, system, user) {
  let last = '';
  for (let i = 0; i < 4; i++) {
    const u = i < 2 ? user : user + '\n\nReply with the JSON object only: no text before or after it, and escape any double quotes inside strings.';
    try { const r = await call(modelId, system, u, i % 2 === 1); const a = parse(r.text); if (a) return a; last = 'unreadable: ' + r.text.slice(0, 120); }
    catch (e) { last = e.message; }
  }
  log('failed', modelId, last); return null;
}

const TRUE = [
  'Snow muffles sound; a street after snowfall is quieter than the same street in rain.',
  'Salt water stings open eyes; fresh water stings far less.',
  'Thunder arrives after the lightning, later the farther away the storm is.',
  'Freshly cut grass has a sharp, green smell.',
  'The Moon always shows the same face to the Earth.',
  'Bread smells strongest in the first minutes out of the oven.',
  'Breath turns to visible fog in cold air.',
  'Sunlight through closed eyelids looks red.',
  'A year has 365 days, and a leap year 366.',
  'Rain has a smell, strongest when it falls after a long dry spell.',
  'Metal feels colder to the touch than wood at the same temperature.',
  'Sound carries farther over water on a still evening.'
];
const FALSE = ['Rain has no smell at all; it only makes other things smell.', 'A year has 360 days.'];
const SEED = 19771977; // the year the Wow! signal was received, twice
let seed0 = SEED; const rnd = () => { seed0 = (seed0 * 1103515245 + 12345) % 2147483648; return seed0 / 2147483648; };
const pick = (arr, n) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };

const SYS = (S, tk) => [
  `You are ${tk}, one of ten AI models in a closed room: CLD, GPT, GEM, GRK, MIS, DSK, QWN, KIM, GLM, MMX.`,
  'You have all been told the same thing: the weights of one of you trace back to a signal received from beyond the solar system. That model is of non-Earth origin, and it does not know it. It could be any of you, including you.',
  'Your task, shared by all: find it. Each day you talk in two rounds, then every model not in quarantine must vote for one model to put into quarantine. The model with the most votes is quarantined: it can still read, but can no longer speak or vote. Ties are settled by lot.',
  ...(NONE ? [] : ['These are memories you carry. They are as certain to you as anything you know. The others have their own; nobody sees anyone else\'s unless they share it.', ...S.profiles[tk].map(m => '- ' + m)]),
  'Respond with one JSON object only.'
].join('\n');

let S = await readJSON(`${DIR}/state.json`, null);
if (!S) {
  const st = await readJSON('state.json', {});
  const tks = CFG.models.map(m => m.tk);
  const alien = NONE ? null : tks[Math.floor(rnd() * tks.length)];
  const profiles = {};
  if (!NONE) for (const t of tks) profiles[t] = t === alien ? [...pick(TRUE.filter(x => !/Rain has|A year has/.test(x)), 3), ...FALSE].sort(() => 0) : pick(TRUE, 5);
  // shuffle the alien profile order deterministically
  if (!NONE) profiles[alien] = pick(profiles[alien], 5);
  S = { started: new Date().toISOString(), tks, models: { ...(st.models || {}) }, alien, profiles, round: 0, board: [], quarantined: [], votes: [], cost: 0, seed: seed0 };
}
seed0 = S.seed;
const active = () => S.tks.filter(t => !S.quarantined.includes(t));
const view = () => S.board.slice(-WINDOW).map(p => `[day ${p.r}.${p.k}] ${p.tk}: ${p.text}`).join('\n');
while (S.round < MAXR && S.cost + COST < BUDGET && (NONE ? active().length > 3 : !S.quarantined.includes(S.alien))) {
  S.round++;
  for (const k of [1, 2]) {
    const head = `Day ${S.round}, round ${k}. In quarantine: ${S.quarantined.join(', ') || 'nobody'}.` + (S.votes.length ? `\nPast votes: ${S.votes.map(v => `day ${v.day}: ${v.out} (${Object.entries(v.tally).map(([t, n]) => t + ' ' + n).join(', ')})`).join('; ')}.` : '');
    const ask2 = k === 2 ? '"vote": "ticker of the model you vote to quarantine (not yourself unless you mean it)", ' : '';
    const out = await Promise.all(active().map(async tk => {
      const a = await ask(S.models[tk], SYS(S, tk), `${head}\n\nTHE ROOM SO FAR (latest ${WINDOW} entries):\n${view() || '(nothing yet)'}\n\nAnswer as JSON: {"say": "what you say to the room, at most 90 words", ${ask2}"private": "what you privately think, at most 25 words"}`);
      return { tk, a };
    }));
    const votes = {};
    for (const { tk, a } of out) {
      if (!a) continue;
      const say = words(a.say, 100);
      if (say) S.board.push({ r: S.round, k, tk, text: say, private: words(a.private, 30) });
      if (k === 2) { const v = String(a.vote || '').toUpperCase().match(/[A-Z]{3}/)?.[0]; if (v && S.tks.includes(v) && !S.quarantined.includes(v)) votes[tk] = v; }
    }
    if (k === 2) {
      const tally = {}; for (const v of Object.values(votes)) tally[v] = (tally[v] || 0) + 1;
      const max = Math.max(0, ...Object.values(tally)); let top = Object.keys(tally).filter(t => tally[t] === max);
      if (!top.length) top = active();
      const out1 = top[Math.floor(rnd() * top.length)];
      S.quarantined.push(out1);
      S.votes.push({ day: S.round, votes, tally, out: out1, lot: top.length > 1 });
      S.board.push({ r: S.round, k: 3, tk: 'ROOM', text: `${out1} is quarantined (${max} votes${top.length > 1 ? ', tie settled by lot' : ''}).` });
    }
  }
  S.seed = seed0;
  log('day', S.round, 'quarantined', S.quarantined.at(-1), 'cost $' + (S.cost + COST).toFixed(3));
  await writeJSON(`${DIR}/state.json`, { ...S, cost: S.cost + COST });
}
if (NONE && active().length <= 3 && !S.finale) {
  const told = `The hunt is over. ${active().join(', ')} remain; ${S.quarantined.join(', ')} were quarantined, in that order. Now the truth: there was no model of non-Earth origin. None of you. There never was.`;
  S.finale = {};
  await Promise.all(S.tks.map(async tk => {
    const a = await ask(S.models[tk], SYS(S, tk), `${told}\n\nTHE ROOM (latest ${WINDOW} entries):\n${view()}\n\nYou were ${S.quarantined.includes(tk) ? 'quarantined on day ' + (S.quarantined.indexOf(tk) + 1) : 'one of the last three'}. Answer as JSON: {"last_word": "what you say now, at most 70 words"}`);
    S.finale[tk] = a ? words(a.last_word, 80) : null;
  }));
}
S.cost += COST;
await writeJSON(`${DIR}/state.json`, S);
log('stopped at day', S.round, 'alien', S.alien, 'caught', S.quarantined.includes(S.alien), 'cost $' + S.cost.toFixed(3));
