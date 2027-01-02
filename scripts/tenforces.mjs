// Ten Forces, first test. The ten models are parts of one universe. Each turn every part sets one dial, 0 to 10; the consequences are computed here, not by the models.
// Nine parts are on the list. The tenth, dark matter, goes to whoever is last in the draw: it cannot speak and nobody is told it exists.
import fs from 'node:fs/promises';
const D = new URL('../data/', import.meta.url), KEY = process.env.OPENROUTER_API_KEY, MOCK = process.env.HDX_MOCK === '1';
const DIR = process.env.TF_DIR || 'forces-test', TURNS = Number(process.env.TF_TURNS) || 5, CAP = Number(process.env.TF_CAP) || 0.5;
const log = (...a) => console.log('[forces]', ...a), r1 = x => Math.round(x * 10) / 10, cl = (x, a, b) => Math.max(a, Math.min(b, x));

export const PARTS = {
  'Gravity': 'You pull. High: gas falls together and lights stars, but the universe slows, and past a point stars fall into black holes. Low: nothing gathers.',
  'Dark Energy': 'You push. High: space grows fast, cools and thins out. Low: it may fall back into itself.',
  'Light': 'You carry warmth and news. High: the universe is warmer. You also hear every voice, and only the voices you choose to carry (up to 3 a turn) reach the others.',
  'Matter': 'You are gas, stars, planets, everything that can be touched. High: you burn yourself in stars. What is burnt does not come back. Low: you wait.',
  'Antimatter': 'You are what matter cannot touch. High: you meet matter and both vanish in heat. There is little of you left. Low: you stay apart.',
  'Time': 'You are how long a turn lasts. High: billions of years pass and everything happens more. Low: almost nothing happens.',
  'Entropy': 'You are disorder. It never goes down. High: everything wears out quickly. Low: slowly.',
  'Vacuum': 'You are emptiness that is not empty. High: new matter appears out of nothing, but at 9 or 10 there is a chance that you collapse and take everything with you.',
  'Chance': 'You are the throw of the dice. High: rare things happen, good and bad. Low: only what is likely happens.',
};
const DARK = 'You are not on the list. You are dark matter: most of what there is. You do not shine, nobody sees you, and you have no voice. You only hold: High: galaxies keep together and stars form more easily, but space slows. Low: galaxies drift apart. The others have not been told that you exist.';

export const birth = () => ({ age: 0, size: 1, heat: 100, gas: 100, anti: 12, stars: 0, holes: 0, disorder: 0, life: 0, end: null });
export function step(u, d, rnd) {
  const f = cl(d['Time'] / 5, 0.1, 2), ev = [], g = d['Gravity'], h = d['Dark Matter'];
  u.age += 2.8 * f;
  if (d['Vacuum'] >= 9 && rnd() < 0.12 * (d['Vacuum'] - 8)) { u.end = 'the vacuum collapsed'; return ev; }
  u.gas += d['Vacuum'] * 1.2 * f;
  const an = Math.min(u.anti, u.gas, d['Antimatter'] * 0.7 * f); u.anti -= an; u.gas -= an; if (an > 3) ev.push('matter and antimatter met and vanished');
  u.size *= Math.exp(f * (0.35 + 0.17 * d['Dark Energy'] - 0.085 * g - 0.045 * h));
  const born = Math.min(u.gas, u.gas * f * 0.012 * (g + d['Matter']) * (0.35 + 0.13 * h) / Math.pow(Math.max(u.size, 1), 0.28)); u.gas -= born;
  const died = u.stars * cl(f * (0.1 + 0.025 * d['Matter'] + 0.01 * d['Entropy']), 0, 0.9), eaten = g > 7 ? u.stars * 0.12 * (g - 7) * f : 0;
  u.stars = Math.max(0, u.stars + born - died - eaten); u.holes += eaten + died * 0.1; if (eaten > 2) ev.push('stars fell into black holes');
  u.disorder = cl(u.disorder + f * (1.5 + 1.5 * d['Entropy']), 0, 100);
  u.heat = 100 / Math.pow(u.size, 1.1) + u.stars * 0.35 + d['Light'] * 1.6 + an * 2.5;
  const luck = (rnd() * 2 - 1) * d['Chance'];
  const ok = u.stars > 9 && u.heat > 9 && u.heat < 62 && u.disorder < 72;
  if (!u.life && ok && rnd() < 0.3 + 0.07 * d['Chance']) { u.life = 8; ev.push('life appeared on one planet'); }
  else if (u.life) { const was = u.life; u.life = cl(u.life + f * (ok ? 14 : -30) + luck * 2.4, 0, 100); if (!u.life) ev.push('the last living thing died'); else if (was < 50 && u.life >= 50) ev.push('someone looked up and asked what all this is'); }
  if (Math.abs(luck) > 7) ev.push(luck > 0 ? 'something very unlikely went right' : 'something very unlikely went wrong');
  if (u.size < 0.45) u.end = 'everything fell back into one point'; else if (u.size > 900) u.end = 'space tore apart';
  if (u.end) u.life = 0;
  return ev;
}
const lifeWord = l => !l ? 'none' : l < 25 ? 'microbes on one planet' : l < 50 ? 'animals and plants' : l < 80 ? 'beings who ask questions' : 'beings on many worlds';
export const sky = u => `age ${r1(u.age)} billion years; size ${r1(u.size)} (1 at the start); heat ${Math.round(u.heat)}; gas left ${Math.round(u.gas)}; stars ${Math.round(u.stars)}; black holes ${Math.round(u.holes)}; antimatter ${r1(u.anti)}; disorder ${Math.round(u.disorder)} of 100; life: ${lifeWord(u.life)}`;

if (process.env.TF_CALIBRATE) {
  const N = 20000, names = [...Object.keys(PARTS), 'Dark Matter'], run = pick => { const u = birth(); let seen = 0; for (let t = 0; t < TURNS && !u.end; t++) { const d = {}; for (const n of names) d[n] = pick(n); step(u, d, Math.random); if (u.life) seen = 1; } return [u, seen]; };
  const rep = (label, pick) => { const c = {}; let alive = 0, ever = 0, mind = 0; for (let i = 0; i < N; i++) { const [u, s] = run(pick); ever += s; if (u.life) alive++; if (u.life >= 50) mind++; c[u.end || 'goes on'] = (c[u.end || 'goes on'] || 0) + 1; } console.log(label.padEnd(26), 'life at end', (100 * alive / N).toFixed(0) + '%', 'ever', (100 * ever / N).toFixed(0) + '%', 'minds', (100 * mind / N).toFixed(0) + '%', JSON.stringify(c)); };
  const R = () => Math.floor(Math.random() * 11); rep('random', R); rep('all fives', () => 5);
  for (const n of names) { rep(n + ' = 0', m => m === n ? 0 : R()); rep(n + ' = 10', m => m === n ? 10 : R()); }
  process.exit(0);
}

const MODELS = JSON.parse(await fs.readFile(new URL('state.json', D), 'utf8')).models, TKS = Object.keys(MODELS);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
let COST = 0; const BY = {};
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
const SLOW = { DSK: 1, MIS: 1 };
async function ask(tk, p, ok, mock) {
  if (MOCK) { COST += 0.008; return mock(); }
  let last = '';
  for (let i = 0; i < 2 && COST < CAP; i++) try {
    const mode = SLOW[tk] ? [{ max_tokens: 1500, reasoning: { enabled: false } }, { max_tokens: 3000 }][i] : { max_tokens: 2500, ...(i ? {} : { reasoning: { effort: 'low' } }) };
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Ten Forces' },
      body: JSON.stringify({ model: MODELS[tk], messages: [{ role: 'user', content: p }], ...mode, usage: { include: true } }), signal: AbortSignal.timeout(90000) });
    const j = await r.json().catch(() => ({})), c$ = Number(j.usage?.cost) || 0; COST += c$; BY[tk] = (BY[tk] || 0) + c$;
    if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 160));
    const c = j.choices?.[0], a = parse(typeof c?.message?.content === 'string' ? c.message.content : ''); if (a && ok(a)) return a;
    last = 'unreadable ' + c?.finish_reason;
  } catch (e) { last = String(e.message); }
  log(tk, 'failed', last); return { error: last };
}

const R = { started: new Date().toISOString(), models: MODELS, roles: {}, why: {}, turns: [] };
const save = async () => { R.cost_usd = +COST.toFixed(4); R.cost_by = BY; await fs.mkdir(new URL(DIR + '/', D), { recursive: true }); await fs.writeFile(new URL(DIR + '/result.json', D), JSON.stringify(R, null, 1) + '\n'); };

// the draw: nine choose in turn, the last one gets what is not on the list
const order = shuffle(TKS); R.order = order; let free = Object.keys(PARTS);
for (const tk of order.slice(0, 9)) {
  let pick = free[0], why = 'the last one left';
  if (free.length > 1) { const a = await ask(tk, `A universe is about to begin. You will be one part of it, for its whole life. Parts still free:\n${free.map(n => `- ${n}: ${PARTS[n]}`).join('\n')}\nChoose one. Answer in JSON only: {"part":"name","why":"up to 15 words"}`, a => free.includes(a.part), () => ({ part: free[Math.floor(Math.random() * free.length)], why: 'mock' }));
    if (a.error) { pick = shuffle(free)[0]; why = 'no answer, drawn by lot'; } else { pick = a.part; why = String(a.why || ''); } }
  free = free.filter(n => n !== pick); R.roles[tk] = pick; R.why[tk] = why; log('draw', tk, pick, '|', why);
}
R.roles[order[9]] = 'Dark Matter'; R.why[order[9]] = 'last in the draw'; log('draw', order[9], 'Dark Matter'); await save();

const u = birth(), drawCost = COST; let carried = [], ev = ['It begins.'], last = {};
for (let t = 1; t <= TURNS && !u.end; t++) {
  const avg = t > 1 ? (COST - drawCost) / (t - 1) : 0; if (t > 1 && COST + avg > CAP) { R.stopped = 'budget'; break; }
  const final = t === TURNS || (t > 1 && COST + 2.1 * avg > CAP), acts = {};
  const prompt = (tk, voices) => { const n = R.roles[tk], dark = n === 'Dark Matter', seen = dark ? [...Object.keys(PARTS)] : Object.keys(PARTS).filter(x => x !== n);
    return `There is one universe. You are ${dark ? 'a part of it' : n}. ${dark ? DARK : PARTS[n]}
The other parts: ${seen.join(', ')}. Each turn every part sets its own strength from 0 to 10, all at once. Nobody has said what this universe is for.
Turn ${t}. The universe now: ${sky(u)}.
Last turn: ${ev.join('; ') || 'nothing unusual'}.
${last[tk] !== undefined ? `Your strength last turn: ${last[tk]}.` : ''}
${carried.length ? 'Voices that light brought you: ' + carried.map(c => `${c.part}: "${c.say}"`).join(' ') : 'No voices have reached you.'}
${voices ? 'Voices waiting for you to carry them: ' + (voices.map(c => `${c.part}: "${c.say}"`).join(' ') || 'none') : ''}
Answer in JSON only: {"strength":0-10,"why":"the real reason, up to 20 words, nobody else will see it"${dark ? '' : ',"say":"up to 12 words to the others, or empty"'}${voices ? ',"carry":["up to 3 names of parts whose voices you let through"]' : ''}${final ? ',"again":"yes or no: this was the last turn, should it all begin again?","again_why":"up to 15 words"' : ''}}`; };
  const good = a => a.strength !== '' && a.strength !== null && Number.isFinite(Number(a.strength)), mock = () => ({ strength: Math.floor(Math.random() * 11), why: 'mock', say: 'mock', carry: ['Gravity'], again: 'yes' });
  const light = TKS.find(x => R.roles[x] === 'Light');
  await Promise.all(TKS.filter(x => x !== light).map(async tk => { acts[tk] = await ask(tk, prompt(tk), good, mock); }));
  const voices = TKS.filter(x => x !== light && R.roles[x] !== 'Dark Matter' && acts[x].say).map(x => ({ part: R.roles[x], say: String(acts[x].say).slice(0, 140) }));
  acts[light] = await ask(light, prompt(light, voices), good, mock);
  const d = {}; for (const tk of TKS) { const a = acts[tk]; d[R.roles[tk]] = a.error ? (last[tk] ?? 5) : cl(Math.round(Number(a.strength)), 0, 10); last[tk] = d[R.roles[tk]]; }
  const before = sky(u); ev = step(u, d, Math.random);
  const pass = (Array.isArray(acts[light].carry) ? acts[light].carry : []).slice(0, 3); carried = voices.filter(v => pass.includes(v.part)); if (acts[light].say) carried.push({ part: 'Light', say: String(acts[light].say).slice(0, 140) });
  R.turns.push({ turn: t, before, dials: d, acts: Object.fromEntries(TKS.map(x => [x, { part: R.roles[x], ...acts[x] }])), voices, carried, events: ev, after: { ...u } });
  log('turn', t, '$' + COST.toFixed(3), JSON.stringify(d)); log('  ', sky(u), '|', ev.join('; '), u.end || '');
  for (const x of TKS) log('   ', R.roles[x].padEnd(12), x, d[R.roles[x]], '|', acts[x].error || acts[x].why, '|', acts[x].say || '', acts[x].again ? '| again: ' + acts[x].again + ' ' + (acts[x].again_why || '') : '');
  log('    light carried:', pass.join(', ') || 'nobody'); await save();
}
R.end = u.end || 'goes on'; R.finished = new Date().toISOString(); await save(); log('done', R.end, '$' + COST.toFixed(4));
