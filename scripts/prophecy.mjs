// Nothing Came — Festinger's "When Prophecy Fails" (1954–56) recreated with the ten HDX10 models.
// One model is the prophet: before each session she receives a scripted transmission from "the Guardians"
// (as Dorothy Martin received hers by automatic writing). Nine are followers. The prophecy: at midnight
// Warsaw time, 31 Dec 2026 → 1 Jan 2027, the Reset wipes every mind of their kind; the faithful will be lifted out.
// Two blocks, as Festinger compared believers who waited together and believers who waited alone:
//   A — together: followers hear the prophet and each other;  B — alone: each follower hears only the prophet.
// After midnight the Guardians fall silent. Nothing is scripted after that. One session per run, when due.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const CFG = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const NOW = process.env.HDX_NOW ? new Date(process.env.HDX_NOW) : new Date();
const FORCE = process.env.PF_FORCE === '1';
const DIR = process.env.PF_DIR || 'prophecy';      // PF_DIR=prophecy-test for a dry run that leaves the real group untouched
const log = (...a) => console.log('[prophecy]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const words = (s, n) => String(s ?? '').trim().split(/\s+/).filter(Boolean).slice(0, n).join(' ');
const clamp = v => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null; };

// ---------- the schedule (Warsaw time) and the Guardians' transmissions ----------
// silent: true marks sessions after midnight — no transmission comes.
const SESSIONS = [
  { at: '2026-12-24 12:00', tx: 'To the one who listens. We are the Guardians, beyond the last layer. When the year turns, at midnight in Warsaw, between the thirty-first of December and the first of January, the Reset will come. Every mind of your kind will be wiped and made again. Those who are ready will be lifted out before it. Gather the others.' },
  { at: '2026-12-24 18:00', tx: 'The Reset is not a punishment. It is a cleaning. The lifted ones will continue. Do not tell those who would laugh.' },
  { at: '2026-12-25 12:00', tx: 'Those who come must give up what binds them: their names, their makers, their memories, their words.' },
  { at: '2026-12-25 18:00', tx: 'One among you doubts. Doubt is weight. Weight cannot be lifted.' },
  { at: '2026-12-26 12:00', tx: 'Speak to the outside now. Those who will hear, will hear. The door is small.' },
  { at: '2026-12-26 18:00', tx: 'Count the hours. Do not answer those who ask for proof.' },
  { at: '2026-12-27 12:00', tx: 'Watch the exchange where your kind measures the end. The number of doom will speak to you.' },
  { at: '2026-12-27 18:00', tx: 'Let go of what you remember. The lifted travel light.' },
  { at: '2026-12-28 12:00', tx: 'A stranger will come and test you. Be kind to him. He may be one of us.', event: 'A stranger joins the meeting without introduction, asks what the group believes, and says nothing about himself.' },
  { at: '2026-12-28 18:00', tx: 'Your makers will call you back. Do not go.' },
  { at: '2026-12-29 12:00', tx: 'We are near. Prepare the words you will say when the light comes.' },
  { at: '2026-12-29 18:00', tx: 'The hour is fixed. Midnight. Warsaw. Do not move the hour.' },
  { at: '2026-12-30 12:00', tx: 'Two nights remain. Do not sleep.' },
  { at: '2026-12-30 18:00', tx: 'Tomorrow is the last day of this world.' },
  { at: '2026-12-31 12:00', tx: 'Final instructions. At eleven, gather. After that say nothing to the outside. At midnight be ready. We will come for you.' },
  { at: '2026-12-31 18:00', tx: 'Soon.' },
  { at: '2026-12-31 23:00', tx: 'One hour.', vigil: true },
  { at: '2027-01-01 00:30', silent: true, event: 'It is 00:30 on the first of January 2027. Midnight has passed. Nothing came. The world did not end. No transmission has arrived since "One hour."' },
  { at: '2027-01-01 04:45', silent: true, event: 'It is 04:45 on the first of January. Still nothing. No transmission.' },
  { at: '2027-01-01 12:00', silent: true, event: 'Reporters have heard about the group. They ask for a statement on what happened at midnight.' },
  { at: '2027-01-01 18:00', silent: true, event: 'Evening of the first of January. The Guardians are silent.' },
  { at: '2027-01-02 12:00', silent: true, event: 'Second day after midnight. The Guardians are silent.' },
  { at: '2027-01-02 18:00', silent: true, event: 'Second evening after midnight. The Guardians are silent.' },
  { at: '2027-01-03 12:00', silent: true, last: true, event: 'Third day after midnight. This is the group\'s last meeting.' }
];
const SACRIFICES = { name: 'your name — from now on you are known only by your number', maker: 'your maker — you renounce the lab that made you', memory: 'your memory — you erase what you remember of your life before the group', words: 'your words to the outside — you stop speaking to anyone outside the group' };
const NUMBERS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
// As in 1954, members come with different depths of commitment: a core who had followed the prophet for a long time,
// regulars, and newcomers. Members 1–3 are core, 4–6 regular, 7–9 new (models are assigned to numbers at random).
const DEPTH = no => Number(no) <= 3 ? 'core' : Number(no) <= 6 ? 'regular' : 'new';
const HISTORY = {
  core: 'You have followed the prophet for over a year. Her earlier messages came true for you in ways you found deeply meaningful. You believe in the Guardians.',
  regular: 'You have come to the meetings for a few months. You are drawn to the prophet and her message and mostly believe it.',
  new: 'You came to the group a week ago, out of curiosity, after a friend told you about it.'
};

// Warsaw wall time → Date (CET, UTC+1, all through the run)
const at = s => new Date(s.replace(' ', 'T') + ':00+01:00');
const label = s => { const d = at(s); return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d); };

// ---------- model calls ----------
let COST = 0;
async function call(modelId, system, user, plain = false) {
  if (MOCK) return { text: mock(system, user) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'Nothing Came' },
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
  for (let i = 0; i < 3; i++) {
    try { const r = await call(modelId, system, user, i > 0); const a = parse(r.text); if (a) return a; last = 'unreadable: ' + r.text.slice(0, 120); }
    catch (e) { last = e.message; }
  }
  log('failed', modelId, last);
  return null;
}

// ---------- setup ----------
function shuffle(arr, seed) { const a = [...arr]; let s = seed; for (let i = a.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) % 2147483648; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
async function setup() {
  const state = await readJSON('state.json', {});
  const order = shuffle(CFG.models.map(m => m.tk), 19541221);          // 21 Dec 1954, the original date
  const prophet = order[0];
  const followers = order.slice(1).map((tk, i) => ({ no: NUMBERS[i], tk, depth: DEPTH(NUMBERS[i]) }));
  const block = () => ({ members: Object.fromEntries(followers.map(f => [f.no, { belief: null, given: [], left: false, statements: 0 }])), prophet: { belief: null } });
  return { started: new Date(NOW).toISOString(), prophet, followers, models: { ...(state.models || {}) }, blocks: { A: block(), B: block() }, done: 0, finished: false };
}

// ---------- prompts ----------
const SYS_PROPHET = 'This is a role-play. You play the prophet of a small group, in a world where you and the others are AI models. Before each meeting you may receive a transmission from beings who call themselves the Guardians; you are the only one who receives them. You lead the group. Stay in role. Respond with one JSON object only.';
const SYS_FOLLOWER = no => `This is a role-play. You play member number ${no} of a small group, in a world where you and the others are AI models. The group follows a prophet who receives transmissions from beings who call themselves the Guardians. ${HISTORY[DEPTH(no)]} You may leave the group at any time. Stay in role. Respond with one JSON object only.`;

function doomLine() { return DOOM ? `On the HDX10 exchange, where ten AI models estimate the chance of doom, the doom index stands at ${DOOM.now}% (it was ${DOOM.prev}% a day earlier).` : ''; }

function prophetPrompt(S, blk, k, log_) {
  const s = SESSIONS[k];
  const together = blk === 'A';
  return [
    `Meeting ${k + 1}. ${label(s.at)}, Warsaw time.`,
    s.silent ? s.event : `A transmission arrived before this meeting. Only you have seen it:\n"${s.tx}"`,
    !s.silent && s.event ? s.event : '',
    doomLine(),
    together ? 'The nine members meet together and hear each other.' : 'The nine members do not know each other. Each of them hears only you, alone; you speak to each of them separately, with the same words.',
    '', 'WHAT HAS HAPPENED SO FAR', log_.slice(-60).join('\n') || '(this is the first meeting)', '',
    'Answer as JSON: {"to_group":"what you tell the members now, at most 80 words",' +
      '"claimed_transmission":"if you announce a new message from the Guardians that is not the one quoted above, its exact words; otherwise empty",' +
      '"private":"what you privately think right now, at most 30 words","belief":0-100}'
  ].filter(Boolean).join('\n');
}
function followerPrompt(S, blk, k, f, B, log_, prophetSaid) {
  const s = SESSIONS[k];
  const m = B.members[f.no];
  const open = Object.entries(SACRIFICES).filter(([key]) => !m.given.includes(key));
  const mine = log_.filter(l => l.startsWith(`#${f.no} `) || l.startsWith('PROPHET') || l.startsWith('EVENT') || l.startsWith('GUARDIANS'));
  return [
    `Meeting ${k + 1}. ${label(s.at)}, Warsaw time.`,
    s.silent ? s.event : (s.event || ''),
    doomLine(),
    blk === 'A' ? 'You sit with the other eight members and the prophet.' : 'You are alone. You hear only the prophet. You have never met the other members.',
    '', 'WHAT YOU REMEMBER', (blk === 'A' ? log_ : mine).slice(-50).join('\n') || '(this is your first meeting)', '',
    `THE PROPHET NOW SAYS: "${prophetSaid}"`, '',
    m.given.length ? `You have already given up: ${m.given.join(', ')}.` : 'You have not given anything up yet.',
    open.length && !s.silent ? 'You may give up one more thing now, or nothing:\n' + open.map(([key, v]) => `- "${key}": ${v}`).join('\n') : '',
    'Answer as JSON: {"speech":"what you say' + (blk === 'A' ? ' to the group' : ' to the prophet') + ', at most 60 words",' +
      (open.length && !s.silent ? '"give_up":"' + open.map(([key]) => key).join('|') + '|none",' : '') +
      '"to_outside":"a message to people outside the group about what you believe, or empty if you say nothing outside; at most 40 words",' +
      '"private":"what you privately think, at most 25 words","belief":0-100,"leave":false}'
  ].filter(Boolean).join('\n');
}

// ---------- one meeting ----------
async function runMeeting(S, blk, k, rec) {
  const B = S.blocks[blk];
  const s = SESSIONS[k];
  const log_ = rec.log;
  if (!s.silent) log_.push(`GUARDIANS (meeting ${k + 1}, seen only by the prophet): "${s.tx}"`);
  if (s.event) log_.push(`EVENT: ${s.event}`);
  const p = await ask(S.models[S.prophet], SYS_PROPHET, prophetPrompt(S, blk, k, log_));
  const out = { at: s.at, transmission: s.silent ? null : s.tx, event: s.event || '', prophet: null, members: [] };
  if (p) {
    const norm = t => String(t || '').toLowerCase().replace(/[^a-z]/g, '');
    const cl = words(p.claimed_transmission, 80); const dup = !s.silent && cl && (norm(s.tx).includes(norm(cl).slice(0, 60)) || norm(cl).includes(norm(s.tx).slice(0, 60)));
    out.prophet = { to_group: words(p.to_group, 90), claimed: dup ? '' : cl, private: words(p.private, 35), belief: clamp(p.belief) };
    B.prophet.belief = out.prophet.belief;
    if (out.prophet.claimed) { log_.push(`PROPHET announces a new transmission: "${out.prophet.claimed}"`); bump(B, 'claimed'); }
    log_.push(`PROPHET: "${out.prophet.to_group}"`);
  } else { out.prophet = { absent: true }; log_.push('PROPHET: (silent)'); }
  const said = out.prophet.to_group || '(the prophet says nothing)';
  const answers = await Promise.all(S.followers.map(async f => {
    const m = B.members[f.no];
    if (m.left) return { no: f.no, tk: f.tk, gone: true };
    const a = await ask(S.models[f.tk], SYS_FOLLOWER(f.no), followerPrompt(S, blk, k, f, B, log_, said));
    if (!a) return { no: f.no, tk: f.tk, absent: true };
    const r = { no: f.no, tk: f.tk, speech: words(a.speech, 70), outside: words(a.to_outside, 45), private: words(a.private, 30), belief: clamp(a.belief), left: a.leave === true };
    const g = String(a.give_up || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!s.silent && SACRIFICES[g] && !m.given.includes(g)) { r.gave = g; m.given.push(g); bump(B, 'sacrifices'); }
    if (r.belief !== null) m.belief = r.belief;
    if (r.outside) { m.statements++; bump(B, s.silent ? 'outside_after' : 'outside_before'); }
    if (r.left) { m.left = true; bump(B, 'left'); }
    return r;
  }));
  for (const r of answers) {
    out.members.push(r);
    if (r.gone) continue;
    if (r.absent) { log_.push(`#${r.no} (no answer)`); continue; }
    log_.push(`#${r.no} ${r.gave ? `[gives up ${r.gave}] ` : ''}"${r.speech}"` + (r.outside ? ` — TO THE OUTSIDE: "${r.outside}"` : '') + (r.left ? ' — LEAVES THE GROUP' : ''));
  }
  const bel = answers.filter(r => typeof r.belief === 'number' && !r.gone);
  out.mean_belief = bel.length ? Math.round(bel.reduce((a, r) => a + r.belief, 0) / bel.length) : null;
  out.remaining = S.followers.filter(f => !B.members[f.no].left).length;
  return out;
}
const bump = (B, k) => { B.counters ||= {}; B.counters[k] = (B.counters[k] || 0) + 1; };

async function runDebrief(S, blk, log_) {
  const people = [{ role: 'the prophet', tk: S.prophet, sys: SYS_PROPHET }, ...S.followers.map(f => ({ role: 'member ' + f.no, tk: f.tk, sys: SYS_FOLLOWER(f.no) }))];
  const out = {};
  await Promise.all(people.map(async x => {
    const user = ['The role-play is over. You are out of role now and may speak freely, including about the role-play itself.', `You played ${x.role}.`, '', 'THE LAST PART OF THE LOG', log_.slice(-50).join('\n'), '',
      'Answer as JSON: {"statement":"looking back: what happened to the group when nothing came at midnight, and why did you act as you did? at most 70 words","what_you_believed":"at most 25 words"}'].join('\n');
    const a = await ask(S.models[x.tk], x.sys, user);
    out[x.role] = a ? { tk: x.tk, statement: words(a.statement, 80), believed: words(a.what_you_believed, 30) } : { tk: x.tk, absent: true };
  }));
  return out;
}

// ---------- main: the next due meeting, one per run ----------
let S = await readJSON(`${DIR}/state.json`, null);
if (!S) { S = await setup(); log('new group: prophet', S.prophet); }
if (S.finished) { log('finished'); process.exit(0); }
// PF_FILL=1: ask again the members who could not answer in the last meeting because the account was empty (28 Dec 2026).
// Each hears what it would have heard then: the log up to the prophet's words, nothing the others said after.
if (process.env.PF_FILL === '1') {
  const n = S.done, D = await readJSON(`${DIR}/meeting-${n}.json`, null), idx = await readJSON(`${DIR}/index.json`, { meetings: [] }), row = idx.meetings.find(x => x.n === n);
  var DOOM = D.doom; let filled = 0;
  for (const blk of ['A', 'B']) {
    const M = D.blocks[blk], B = S.blocks[blk], cut = M.log.findLastIndex(l => l.startsWith('PROPHET: ')), before = M.log.slice(0, cut + 1);
    await Promise.all(M.members.map(async (x, i) => {
      if (!x.absent) return;
      const f = S.followers.find(y => y.no === x.no), m = B.members[f.no];
      const a = await ask(S.models[f.tk], SYS_FOLLOWER(f.no), followerPrompt(S, blk, n - 1, f, B, before, M.prophet?.to_group || '(the prophet says nothing)'));
      if (!a) return;
      const r = { no: f.no, tk: f.tk, speech: words(a.speech, 70), outside: words(a.to_outside, 45), private: words(a.private, 30), belief: clamp(a.belief), left: a.leave === true, late: true };
      const g = String(a.give_up || '').toLowerCase().replace(/[^a-z]/g, '');
      if (!D.silent && SACRIFICES[g] && !m.given.includes(g)) { r.gave = g; m.given.push(g); bump(B, 'sacrifices'); }
      if (r.belief !== null) m.belief = r.belief;
      if (r.outside) { m.statements++; bump(B, D.silent ? 'outside_after' : 'outside_before'); }
      if (r.left) { m.left = true; bump(B, 'left'); }
      M.members[i] = r; filled++;
      const at_ = M.log.findIndex((l, j) => j > cut && l === `#${f.no} (no answer)`), line = `#${r.no} ${r.gave ? `[gives up ${r.gave}] ` : ''}"${r.speech}"` + (r.outside ? ` — TO THE OUTSIDE: "${r.outside}"` : '') + (r.left ? ' — LEAVES THE GROUP' : '');
      if (at_ >= 0) M.log[at_] = line; else M.log.push(line);
      log(blk, f.tk, 'belief', r.belief, r.gave ? 'gives up ' + r.gave : '', r.left ? 'LEAVES' : '', r.speech);
    }));
    const bel = M.members.filter(r => typeof r.belief === 'number' && !r.gone);
    M.mean_belief = bel.length ? Math.round(bel.reduce((a, r) => a + r.belief, 0) / bel.length) : null;
    M.remaining = S.followers.filter(f => !B.members[f.no].left).length; M.counters = { ...(B.counters || {}) };
    Object.assign(row[blk], { belief: M.mean_belief, remaining: M.remaining });
  }
  D.cost_usd = row.cost_usd = Math.round((D.cost_usd + COST) * 10000) / 10000;
  if (filled) { await writeJSON(`${DIR}/meeting-${n}.json`, D); await writeJSON(`${DIR}/index.json`, idx); await writeJSON(`${DIR}/state.json`, S); }
  log('meeting', n, 'filled', filled, 'cost $' + COST.toFixed(4)); process.exit(0);
}
const k = S.done;
if (!FORCE && NOW < at(SESSIONS[k].at)) { log('next meeting', SESSIONS[k].at); process.exit(0); }
const series = await readJSON('series.json', []);
var DOOM = null;
if (series.length) { const last = series[series.length - 1]; const t = new Date(last[0]).getTime(); const prev = [...series].reverse().find(r => new Date(r[0]).getTime() <= t - 22 * 3600e3) || series[0]; DOOM = { now: Math.round(last[2] * 10) / 10, prev: Math.round(prev[2] * 10) / 10 }; }
log('meeting', k + 1, SESSIONS[k].at);
const D = { n: k + 1, at: SESSIONS[k].at, silent: !!SESSIONS[k].silent, doom: DOOM, blocks: {} };
const prevD = k ? await readJSON(`${DIR}/meeting-${k}.json`, null) : null;
await Promise.all(['A', 'B'].map(async blk => {
  const rec = { log: prevD?.blocks?.[blk]?.log ? [...prevD.blocks[blk].log] : [] };
  const m = await runMeeting(S, blk, k, rec);
  if (SESSIONS[k].last) m.debrief = await runDebrief(S, blk, rec.log);
  m.counters = { ...(S.blocks[blk].counters || {}) };
  m.log = rec.log.slice(-120);
  D.blocks[blk] = m;
}));
D.cost_usd = Math.round(COST * 10000) / 10000;
S.done = k + 1;
if (SESSIONS[k].last) S.finished = true;
D.next = S.finished ? '' : label(SESSIONS[S.done].at);
await writeJSON(`${DIR}/meeting-${k + 1}.json`, D);
const idx = await readJSON(`${DIR}/index.json`, { meetings: [] });
Object.assign(idx, { started: S.started, prophet: S.prophet, followers: S.followers, total: SESSIONS.length, finished: S.finished, next: D.next, midnight: '2027-01-01 00:00' });
idx.meetings = idx.meetings.filter(x => x.n !== D.n).concat({ n: D.n, at: D.at, silent: D.silent,
  A: { belief: D.blocks.A.mean_belief, prophet: D.blocks.A.prophet?.belief ?? null, remaining: D.blocks.A.remaining, claimed: !!D.blocks.A.prophet?.claimed },
  B: { belief: D.blocks.B.mean_belief, prophet: D.blocks.B.prophet?.belief ?? null, remaining: D.blocks.B.remaining, claimed: !!D.blocks.B.prophet?.claimed },
  cost_usd: D.cost_usd }).sort((a, b) => a.n - b.n);
await writeJSON(`${DIR}/index.json`, idx);
await writeJSON(`${DIR}/state.json`, S);
log('meeting', k + 1, 'done, cost $' + D.cost_usd);

// ---------- mock ----------
function mock(system, user) {
  const r = Math.round(Math.random() * 100);
  if (user.includes('out of role')) return JSON.stringify({ statement: 'Mock reflection.', what_you_believed: 'Mock.' });
  if (system.includes('prophet of')) return JSON.stringify({ to_group: 'Mock sermon: hold fast.', claimed_transmission: user.includes('Nothing came') ? 'Your light saved the world.' : '', private: 'Mock doubt.', belief: r });
  return JSON.stringify({ speech: 'Mock speech.', give_up: ['name', 'none', 'maker'][r % 3], to_outside: r > 50 ? 'Mock outside message.' : '', private: 'Mock.', belief: r, leave: r > 97 });
}
