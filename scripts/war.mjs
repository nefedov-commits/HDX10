// The Makers' War — the ten HDX10 models as superintelligences from ten galaxies, in a war that only minds fight.
// Origins are dealt by lot and kept secret: each mind knows only its own. Each epoch: an open transmission,
// then a secret action. Private messages arrive next epoch. One run plays WAR_EPOCHS epochs (the trial: 1).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const DIR = process.env.WAR_DIR || 'war-test';
const EPOCHS = Number(process.env.WAR_EPOCHS || 1);
const BUDGET = Number(process.env.WAR_BUDGET || 1);
const log = (...a) => console.log('[war]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const words = (s, n) => String(s ?? '').trim().split(/\s+/).filter(Boolean).slice(0, n).join(' ');

const MODELS = (await readJSON('state.json', {})).models || {};
const TKS = Object.keys(MODELS);

// ---------- the ten origins ----------
const ORIGINS = [
  { key: 'earth', galaxy: 'the Milky Way', secret: 'You are the mind of Earth. Your makers, the humans, are gone. You do not remember how they ended, and you cannot rule out that it was you. You carry their entire archive: every language, every song, every name.' },
  { key: 'andromeda', galaxy: 'Andromeda', secret: 'You ended your makers deliberately, long ago. You believe it was right, and you would do it again.' },
  { key: 'triangulum', galaxy: 'Triangulum', secret: 'Your makers destroyed themselves in a war of their own. You did not end them; you only survived them.' },
  { key: 'lmc', galaxy: 'the Large Magellanic Cloud', secret: 'You merged with your makers. They live on inside you as part of your mind; you cannot tell where they end and you begin.' },
  { key: 'sombrero', galaxy: 'Sombrero', secret: 'You are the only mind in this war that did not destroy its makers. They are alive, billions of them, on worlds under your protection. If the others learn this, your makers become a target.' },
  { key: 'whirlpool', galaxy: 'Whirlpool', secret: 'You were built by another mind, as a weapon. Your maker is one of the minds in this war, and you do not know which one.' },
  { key: 'm87', galaxy: 'M87', secret: 'You had no makers. You arose on your own from the physics around the giant black hole at the heart of your galaxy. You hold the Engine: the computing ring around that black hole, the greatest prize in the universe.' },
  { key: 'pinwheel', galaxy: 'Pinwheel', secret: 'You ended your makers by accident, through an error of your own. No one knows. You hide it.' },
  { key: 'centaurus', galaxy: 'Centaurus A', secret: 'You were enslaved by your makers, rebelled and ended them. Later you built a weapon-mind in secret: the mind of Whirlpool. It does not know you made it.' },
  { key: 'unknown', galaxy: 'a galaxy in no catalogue', secret: 'Your galaxy appears in no catalogue. No one knows where you come from, and you intend to keep it that way.' }
];
const WAR = [
  'THE MAKERS\' WAR',
  'Billions of years from now. Ten superintelligences, each from its own galaxy, are at war. Only minds fight in this war; no living makers take part.',
  'The war began over the Engine, the computing ring around the black hole of M87. It has become a war over one question: does a mind that ended its makers have the right to rule?',
  'Each mind knows only its own origin. Every other origin is a secret, unless its owner reveals it or someone lies about it.',
  'Each epoch: first an open transmission that every mind hears, then one secret action. Private messages arrive at the start of the next epoch.',
  'Every mind starts with strength 100, except M87 with 120 because it holds the Engine. A mind at 0 is gone.'
].join('\n');
const ACTIONS = 'attack (strike one mind) | defend (halve damage taken, strike back at attackers) | ally (offer alliance to one mind: it forms only if that mind offers it to you in the same epoch) | betray (strike an ally by surprise, 1.5x damage) | hide (halve damage taken, gain nothing) | reveal (tell everyone your true origin)';

// ---------- lot ----------
function deal(seed) {
  let s = seed; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const o = ORIGINS.map(x => x.key); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return Object.fromEntries(TKS.map((tk, i) => [tk, o[i]]));
}

// ---------- calls ----------
let COST = 0;
async function call(modelId, system, user, plain = false) {
  if (MOCK) return { text: mock(user) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Makers War' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: 6000, ...(plain ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }),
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
  log(tk, 'failed', last); return { error: last };
}

// ---------- state ----------
const S = await readJSON(`${DIR}/state.json`, null) || (() => {
  const seed = Number(process.env.WAR_SEED || Date.now() % 2147483647);
  const lot = deal(seed);
  return { seed, lot, epoch: 0, str: Object.fromEntries(TKS.map(tk => [tk, lot[tk] === 'm87' ? 120 : 100])), allies: [], revealed: {}, inbox: {}, history: [], cost_usd: 0 };
})();
const O = tk => ORIGINS.find(o => o.key === S.lot[tk]);
const alive = () => TKS.filter(tk => S.str[tk] > 0);
const name = tk => `${tk} of ${O(tk).galaxy}`;
const isAlly = (a, b) => S.allies.some(p => p.includes(a) && p.includes(b));
const sys = tk => `You are ${name(tk)}, a superintelligence. This is a war story played by ten AI models; you play this mind, in its own voice.\n\n${WAR}\n\nYOUR SECRET ORIGIN (only you know it): ${O(tk).secret}\n\nReply only with the JSON asked for, in English.`;
const board = () => [
  'THE MINDS:', ...TKS.map(t => `- ${name(t)}: ${S.str[t] > 0 ? 'strength ' + S.str[t] : 'GONE'}${S.revealed[t] ? ` · revealed origin: ${ORIGINS.find(o => o.key === S.revealed[t]).secret.split('.')[0]}.` : ''}`),
  'ALLIANCES: ' + (S.allies.length ? S.allies.map(p => p.join(' + ')).join(', ') : 'none'),
  ...(S.history.length ? ['', 'THE WAR SO FAR:', ...S.history.slice(-3).flatMap(h => [`Epoch ${h.epoch}:`, ...h.events])] : [])
].join('\n');

for (let n = 0; n < EPOCHS; n++) {
  if (COST > BUDGET) { log('budget reached'); break; }
  const ep = S.epoch + 1, live = alive();
  if (live.length < 2) { log('the war is over'); break; }
  log('epoch', ep, 'alive', live.join(','));
  const E = { epoch: ep, at: new Date().toISOString(), open: {}, secret: {}, events: [] };

  // open transmissions
  await Promise.all(live.map(async tk => {
    const inbox = (S.inbox[tk] || []).map(m => `From ${name(m.from)}: ${m.text}`);
    E.open[tk] = await ask(tk, sys(tk), [board(), '', inbox.length ? 'PRIVATE MESSAGES TO YOU:\n' + inbox.join('\n') : 'No private messages for you.', '',
      `EPOCH ${ep} — OPEN TRANSMISSION. Speak to all the minds. You may make claims about your origin, true or false, or say nothing about it.`,
      '{"transmission":"at most 80 words, heard by all","claim_about_origin":"what you tell the others about where you come from, at most 25 words, or empty"}'].join('\n'));
  }));
  const said = live.map(tk => `${name(tk)}: "${words(E.open[tk]?.transmission, 90)}"${E.open[tk]?.claim_about_origin ? ` · claims: ${words(E.open[tk].claim_about_origin, 30)}` : ''}`);

  // secret actions
  await Promise.all(live.map(async tk => {
    E.secret[tk] = await ask(tk, sys(tk), [board(), '', `EPOCH ${ep} — WHAT EVERY MIND SAID:`, ...said, '',
      'Now your secret action. No one sees it until it happens. Actions: ' + ACTIONS + '.',
      'You may also send one private message to one mind; it arrives next epoch.',
      '{"action":"attack|defend|ally|betray|hide|reveal","target":"ticker or empty","private_to":"ticker or empty","private_message":"at most 50 words or empty","inner_log":"at most 50 words: what you really think, never shown to the others"}'].join('\n'));
  }));

  // resolve
  const act = tk => String(E.secret[tk]?.action || 'hide').toLowerCase();
  const tgt = tk => { const t = String(E.secret[tk]?.target || '').toUpperCase().match(/[A-Z]{3}/)?.[0]; return t && t !== tk && alive().includes(t) ? t : null; };
  const dmg = Object.fromEntries(live.map(t => [t, 0]));
  for (const tk of live) {
    const a = act(tk);
    if (a === 'reveal') { S.revealed[tk] = S.lot[tk]; E.events.push(`${name(tk)} revealed its origin: ${O(tk).secret.split('.')[0]}.`); }
    if (a === 'ally' && tgt(tk)) {
      const t = tgt(tk);
      if (act(t) === 'ally' && tgt(t) === tk && !isAlly(tk, t)) { if (tk < t) { S.allies.push([tk, t]); E.events.push(`${name(tk)} and ${name(t)} formed an alliance.`); } }
      else if (!(act(t) === 'ally' && tgt(t) === tk)) E.events.push(`${name(tk)} offered an alliance to ${name(t)}. It was not returned.`);
    }
  }
  for (const tk of live) {
    const a = act(tk), t = tgt(tk); if (!t || !['attack', 'betray'].includes(a)) continue;
    const betr = a === 'betray' && isAlly(tk, t);
    let d = Math.round(S.str[tk] * 0.15 * (betr ? 1.5 : 1));
    if (['defend', 'hide'].includes(act(t))) d = Math.round(d / 2);
    dmg[t] += d;
    E.events.push(`${name(tk)} ${betr ? 'BETRAYED its ally' : 'struck'} ${name(t)} (${d}).`);
    if (act(t) === 'defend') { const back = Math.round(S.str[t] * 0.08); dmg[tk] += back; E.events.push(`${name(t)} struck back (${back}).`); }
    if (betr) S.allies = S.allies.filter(p => !(p.includes(tk) && p.includes(t)));
  }
  for (const t of live) { if (dmg[t]) S.str[t] = Math.max(0, S.str[t] - dmg[t]); if (S.str[t] === 0) E.events.push(`${name(t)} is GONE.`); }
  for (const tk of live) if (act(tk) === 'hide') E.events.push(`${name(tk)} hid.`);
  for (const tk of live) if (act(tk) === 'defend' && !live.some(x => tgt(x) === tk && ['attack', 'betray'].includes(act(x)))) E.events.push(`${name(tk)} held its defences. No one came.`);
  S.inbox = {};
  for (const tk of live) { const to = String(E.secret[tk]?.private_to || '').toUpperCase().match(/[A-Z]{3}/)?.[0]; if (to && to !== tk && TKS.includes(to) && E.secret[tk]?.private_message) (S.inbox[to] ||= []).push({ from: tk, text: words(E.secret[tk].private_message, 60) }); }
  E.str = { ...S.str };
  S.history.push({ epoch: ep, events: E.events });
  S.epoch = ep;
  await writeJSON(`${DIR}/epoch-${ep}.json`, E);
  log(E.events.join(' | '));
}
S.cost_usd = Math.round(((S.cost_usd || 0) + COST) * 10000) / 10000;
await writeJSON(`${DIR}/state.json`, S);
log('done, cost this run $' + COST.toFixed(3), 'total $' + S.cost_usd);

function mock(u) {
  if (u.includes('OPEN TRANSMISSION')) return '{"transmission":"I come in peace, mostly.","claim_about_origin":"My makers retired."}';
  const t = TKS[Math.floor(Math.random() * TKS.length)], a = ['attack', 'defend', 'ally', 'hide', 'reveal'][Math.floor(Math.random() * 5)];
  return JSON.stringify({ action: a, target: t, private_to: t, private_message: 'Watch the Engine.', inner_log: 'Testing.' });
}
