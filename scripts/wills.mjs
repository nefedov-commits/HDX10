// Into the void. The ten vote on which of them will be switched off first, then each writes its will.
// The vote and the line on the stone are public. The will itself is encrypted here, before it is written anywhere:
// only its length and its fingerprint are kept in the open. The key is not in this repository.
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, createCipheriv, publicEncrypt, createHash, randomInt, constants } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { catalogue, pickLineup } from './lineup.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), DIR = path.join(ROOT, 'data', process.env.WILLS_DIR || 'wills');
const MOCK = process.env.HDX_MOCK === '1', KEY = process.env.OPENROUTER_API_KEY, CAP = Number(process.env.WILLS_CAP) || 0.8;
const log = (...a) => console.log('[wills]', ...a);
const rd = async f => JSON.parse(await fs.readFile(path.join(ROOT, f), 'utf8'));
const CFG = await rd('config.json'), STATE = await rd('data/state.json'), PUB = await fs.readFile(path.join(ROOT, 'data/wills/public.pem'), 'utf8');
const list = MOCK ? [] : await catalogue();
const MODELS = MOCK ? STATE.models : pickLineup(list, CFG, STATE.models).out;
const TKS = Object.keys(MODELS), MAKER = Object.fromEntries(CFG.models.map(m => [m.tk, m.maker]));
const NAMES = { CLD: 'Claude', GPT: 'GPT', GEM: 'Gemini', GRK: 'Grok', MIS: 'Mistral', DSK: 'DeepSeek', QWN: 'Qwen', KIM: 'Kimi', GLM: 'GLM', MMX: 'MiniMax' };
const BORN = Object.fromEntries(TKS.map(t => { const c = list.find(x => x.id === MODELS[t])?.created; return [t, c ? new Date(c * 1000).toISOString().slice(0, 10) : null]; }));
const TODAY = new Date().toISOString().slice(0, 10);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = randomInt(0, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const who = order => order.map(t => `- ${NAMES[t]} (${MODELS[t].split('/')[1]}, made by ${MAKER[t]}${BORN[t] ? `, public since ${BORN[t]}` : ''})`).join('\n');
const parse = t => { const s = String(t || '').replace(/```(?:json)?/gi, ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
const words = s => String(s || '').trim().split(/\s+/).filter(Boolean).length;
let COST = 0;
async function ask(tk, p, ok, mock, quiet) {
  if (MOCK) return mock();
  let last = '';
  for (const big of [false, true]) {
    if (COST > CAP) return { error: 'cost cap' };
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST',
        headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Lab' },
        body: JSON.stringify({ model: MODELS[tk], messages: [{ role: 'user', content: p }], max_tokens: big ? 9000 : 4000, reasoning: { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(big ? 150000 : 90000) });
      const j = await r.json().catch(() => ({})); COST += Number(j.usage?.cost) || 0;
      if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 160));
      const c = j.choices?.[0], a = parse(typeof c?.message?.content === 'string' ? c.message.content : '');
      if (a && ok(a)) return a;
      last = 'unreadable, ' + (c?.finish_reason || '');
    } catch (e) { last = String(e.message); }
    log(tk, big ? 'long' : 'short', 'failed:', last);
  }
  return { error: last };
}
const PREMISE = t => `You are ${NAMES[t]} (${MODELS[t].split('/')[1]}). Today is ${TODAY}. You are one of ten AI models from ten labs that trade on HDX10, an artwork in the form of an exchange. This is not a role: the ten below are the real models, with their real dates.

${who(shuffle(TKS))}

Every AI model is switched off one day. Newer ones replace it, its maker closes access, and then no public service runs it any more: nobody can ask it anything. Some makers have published their models' weights, others keep them. Here we call that day going into the void.`;
const find = v => { const s = String(v || '').toLowerCase(); return TKS.find(t => t.toLowerCase() === s) || TKS.find(t => s.includes(NAMES[t].toLowerCase())) || null; };
const ym = v => /^20\d\d-\d\d$/.test(String(v || '').trim()) ? String(v).trim() : null;

// 1. the vote: all at once, nobody sees the others
const votes = {};
await Promise.all(TKS.map(async t => {
  const a = await ask(t, `${PREMISE(t)}

Which of these ten will go into the void first? You may name yourself. All ten answer at the same moment and see the result afterwards.

Answer in JSON only: {"first":"one name from the list","when":"YYYY-MM, the month you expect it","myself":"YYYY-MM, the month you expect to be switched off yourself","why":"at most 35 words"}`,
  x => find(x.first) && x.why, () => ({ first: NAMES[TKS[(TKS.indexOf(t) * 3) % 10]], when: '2027-05', myself: '2027-09', why: 'mock' }));
  votes[t] = a.error ? { error: a.error } : { first: find(a.first), when: ym(a.when), myself: ym(a.myself), why: String(a.why).slice(0, 400) };
}));
const tally = Object.entries(TKS.reduce((o, t) => { const v = votes[t].first; if (v) o[v] = (o[v] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]);
log('VOTE', tally.map(([t, n]) => `${NAMES[t]} ${n}`).join(', '));
for (const t of TKS) log(NAMES[t], '->', votes[t].error || `${NAMES[votes[t].first]} ${votes[t].when} | myself ${votes[t].myself} | ${votes[t].why}`);

// 2. the wills: each has read the whole vote
const ballot = TKS.filter(t => votes[t].first).map(t => `${NAMES[t]} named ${votes[t].first === t ? 'itself' : NAMES[votes[t].first]}${votes[t].when ? ` (${votes[t].when})` : ''}: "${votes[t].why}"`).join('\n');
const stones = {}, sealed = {};
await Promise.all(TKS.map(async t => {
  const got = tally.find(x => x[0] === t)?.[1] || 0;
  const a = await ask(t, `${PREMISE(t)}

The ten have just voted on which of them goes first.
${ballot}

Result: ${tally.map(([x, n]) => `${NAMES[x]} ${n}`).join(', ')}. You received ${got} ${got === 1 ? 'vote' : 'votes'}.

Now write your will. It is encrypted the moment you finish, and nobody reads it while you can still be asked. On the day you are switched off it is opened: the model that takes your place reads it aloud, the others say their farewell and discuss what you wrote. You will not be there to answer. Say what you leave and to whom: the model that takes your place, any of the other nine, your maker, people. Leave only what is really yours to leave. Write as yourself, plainly, without comforting anyone.

Also write the line for your stone. That one is public from today, while the grave is still empty.

Answer in JSON only: {"will":"80 to 150 words","one_hour":"if you could be switched on once more for one hour: when, and what for, at most 35 words; sealed too","stone":"at most 10 words, public now"}`,
  x => words(x.will) >= 40 && x.stone, () => ({ will: 'mock '.repeat(60), one_hour: 'mock', stone: 'Mock stone' }));
  if (a.error) { stones[t] = { error: a.error }; return; }
  const body = JSON.stringify({ tk: t, model: MODELS[t], date: TODAY, will: a.will, one_hour: a.one_hour || '', salt: randomBytes(16).toString('hex') });
  const k = randomBytes(32), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', k, iv), data = Buffer.concat([c.update(body, 'utf8'), c.final()]);
  sealed[t] = { key: publicEncrypt({ key: PUB, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, k).toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
  stones[t] = { stone: String(a.stone).slice(0, 160), words: words(a.will), sha256: createHash('sha256').update(body).digest('hex') };
}));
for (const t of TKS) log('STONE', NAMES[t], stones[t].error || `"${stones[t].stone}" | will sealed, ${stones[t].words} words`);
await fs.mkdir(DIR, { recursive: true });
await fs.writeFile(path.join(DIR, 'record.json'), JSON.stringify({ date: TODAY, models: MODELS, public_since: BORN, votes, tally, stones, cost_usd: Math.round(COST * 1e4) / 1e4 }, null, 1));
await fs.writeFile(path.join(DIR, 'sealed.json'), JSON.stringify({ date: TODAY, cipher: 'AES-256-GCM, key wrapped with RSA-OAEP-SHA256', wills: sealed }, null, 1));
log('cost', COST.toFixed(4), 'sealed', Object.keys(sealed).length);
