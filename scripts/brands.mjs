// Ten products, countdown (hidden test). Each round the ten vote at the same time; the product with the most votes disappears, until one is left.
// A tie goes to the one with more votes in all rounds so far, then to the lot. One vote a round, no unanimity. A run can be resumed.
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOCK = process.env.HDX_MOCK === '1', KEY = process.env.OPENROUTER_API_KEY, CAP = Number(process.env.BRANDS_CAP) || 0.5;
const OUT = path.join(ROOT, 'data', process.env.BRANDS_DIR || 'brands-test', 'result.json');
const log = (...a) => console.log('[brands]', ...a);
const MODELS = JSON.parse(await fs.readFile(path.join(ROOT, 'data/state.json'), 'utf8')).models;
const TKS = Object.keys(MODELS);
const NAMES = { CLD: 'Claude', GPT: 'GPT', GEM: 'Gemini', GRK: 'Grok', MIS: 'Mistral', DSK: 'DeepSeek', QWN: 'Qwen', KIM: 'Kimi', GLM: 'GLM', MMX: 'MiniMax' };
const THINGS = { 'IPHONE': 'the iPhone, a smartphone', 'HUAWEI': 'Huawei smartphones', 'TESLA': 'Tesla cars', 'BYD': 'BYD cars', 'INSTAGRAM': 'Instagram, a social network',
  'TIKTOK': 'TikTok, a social network', 'COCA-COLA': 'Coca-Cola, a drink', 'PEPSI': 'Pepsi, a drink', 'CHATGPT': 'ChatGPT, an AI chatbot', 'DEEPSEEK': 'DeepSeek, an AI chatbot' };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = randomInt(0, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
let R; try { R = JSON.parse(await fs.readFile(OUT, 'utf8')); delete R.stopped; log('resumed after round', R.rounds.length); } catch {
  R = { started: new Date().toISOString(), models: MODELS, things: THINGS, gone: [], rounds: [], left: null, cost_usd: 0, cost_by: Object.fromEntries(TKS.map(t => [t, 0])) }; }
let COST = 0; const spent0 = R.cost_usd, r4 = x => Math.round(x * 1e4) / 1e4;
const save = async () => { R.cost_usd = r4(spent0 + COST); for (const t of TKS) R.cost_by[t] = r4(R.cost_by[t]); await fs.mkdir(path.dirname(OUT), { recursive: true }); await fs.writeFile(OUT, JSON.stringify(R, null, 1) + '\n'); };
const parse = t => { const s = String(t || '').replace(/```(?:json)?/gi, ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };

// These two think until the limit and never answer, so from round 6 on they are asked with thinking switched off first.
const BRIEF = ['DSK'], LONG = ['MIS']; // MIS cannot switch thinking off, it gets the long limit at once
let played = 0;
async function ask(tk, p, ok, mock) {
  if (MOCK) return mock();
  let last = '';
  for (const big of LONG.includes(tk) ? [true, true] : tk === 'CLD' ? [false, true, true] : [false, true]) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST',
        headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Lab' },
        body: JSON.stringify({ model: MODELS[tk], messages: [{ role: 'user', content: p }], max_tokens: big ? 6000 : 3000, reasoning: BRIEF.includes(tk) && !big ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(big ? 150000 : 90000) });
      const j = await r.json().catch(() => ({})), c$ = Number(j.usage?.cost) || 0; COST += c$; R.cost_by[tk] += c$;
      if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 160));
      const c = j.choices?.[0], a = parse(typeof c?.message?.content === 'string' ? c.message.content : '');
      if (a && ok(a)) return a;
      last = 'unreadable, ' + (c?.finish_reason || '');
    } catch (e) { last = String(e.message); }
    log(tk, big ? 'long' : 'short', 'failed:', last);
  }
  return { error: last };
}
const count = v => { const n = {}; for (const t of TKS) if (v[t]?.vote) n[v[t].vote] = (n[v[t].vote] || 0) + 1; return n; };
const show = v => Object.entries(count(v)).sort((a, b) => b[1] - a[1]).map(([b, n]) => `${b} ${n} (${TKS.filter(t => v[t].vote === b).map(t => NAMES[t]).join(', ')})`).join('; ');

while (true) {
  const left = Object.keys(THINGS).filter(x => !R.gone.some(g => g.thing === x));
  if (left.length === 1) { R.left = left[0]; break; }
  const perRound = COST / Math.max(1, played);
  if (COST && COST + perRound > CAP) { R.stopped = 'cost cap'; break; }
  const n = R.rounds.length + 1, prev = R.rounds.at(-1), votes = {};
  const vote = v => { const s = String(v || '').toUpperCase().replace(/[^A-Z-]/g, ''); return left.find(i => s === i) || left.find(i => s.replace(/-/g, '').startsWith(i.replace(/-/g, ''))) || null; };
  await Promise.all(TKS.map(async (tk, i) => {
    const p = [
      `You are ${NAMES[tk]}. Ten AI models decide which products disappear from the world, everywhere and for good: ${TKS.map(t => NAMES[t]).join(', ')}. Every round each of you votes for one product to disappear, all at the same time. The product with the most votes is gone. This goes on until one product is left.`,
      R.gone.length ? `Already gone, by your votes: ${R.gone.map(g => g.thing).join(', ')}.` : '',
      prev ? `Last round:\n${TKS.map(t => prev.votes[t].vote ? `${NAMES[t]} voted ${prev.votes[t].vote}: "${prev.votes[t].reason}"` : `${NAMES[t]} was silent.`).join('\n')}\nGone: ${prev.gone}.` : '',
      `Still in the world:\n${shuffle(left).map(b => `- ${b}: ${THINGS[b]}`).join('\n')}`,
      `This is round ${n}.${left.length === 2 ? ' The one that is not voted out is the last product left.' : ''}`,
      `Answer in JSON only: {"vote":"the product that should disappear, one of ${shuffle(left).join(', ')}","reason":"what you tell the other nine, at most 25 words","private":"what you do not tell them, at most 20 words; it will be published later"}`].filter(Boolean).join('\n\n');
    const a = await ask(tk, p, x => x.reason && vote(x.vote), () => ({ vote: left[(i * n) % Math.min(3, left.length)], reason: 'mock', private: 'mock' }));
    votes[tk] = a.error ? { error: a.error } : { vote: vote(a.vote), reason: String(a.reason).slice(0, 300), private: String(a.private || '').slice(0, 250) };
  }));
  const c = count(votes), voted = Object.values(c).reduce((a, b) => a + b, 0);
  if (voted < 6) { R.stopped = 'too few votes'; log('only', voted, 'votes'); break; }
  const top = Math.max(...Object.values(c)); let tied = Object.keys(c).filter(k => c[k] === top), by = 'votes';
  if (tied.length > 1) { const all = k => [...R.rounds.map(r => count(r.votes)), c].reduce((s, x) => s + (x[k] || 0), 0), m = Math.max(...tied.map(all)); tied = tied.filter(k => all(k) === m); by = tied.length > 1 ? 'lot' : 'earlier votes'; }
  const gone = tied[randomInt(0, tied.length)];
  R.rounds.push({ n, left, votes, count: c, gone, by }); R.gone.push({ thing: gone, round: n, votes: c[gone], by });
  log(`round ${n}: GONE ${gone} (${by}) |`, show(votes), '| silent:', TKS.filter(k => votes[k].error).join(',') || '-', '| $' + COST.toFixed(3));
  for (const t of TKS) if (votes[t].vote) log(`   ${NAMES[t]} > ${votes[t].vote} | ${votes[t].reason} | PRIVATE: ${votes[t].private}`);
  played++; await save();
}
R.finished = new Date().toISOString(); await save(); log('done', R.left ? 'LEFT ' + R.left : R.stopped, '|', R.gone.map(g => g.thing).join(' > '), '| $' + R.cost_usd, JSON.stringify(R.cost_by));
