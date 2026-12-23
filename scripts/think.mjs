// Private council: the ten HDX10 machines brainstorm on a brief, then judge each other's ideas.
// The brief and the public key arrive through the workflow_dispatch event file, so they never appear in logs,
// and the result is written only to ./out/result.json for the workflow to encrypt. Nothing is committed.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CFG = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
const STATE = JSON.parse(await fs.readFile(path.join(ROOT, 'data/state.json'), 'utf8'));
const KEY = process.env.OPENROUTER_API_KEY;
const MOCK = process.env.HDX_MOCK === '1';
const log = (...a) => console.log('[think]', ...a);

let brief = process.env.THINK_BRIEF || '';
let MODE = process.env.THINK_MODE || 'money';
if (!brief && process.env.GITHUB_EVENT_PATH) {
  const ev = JSON.parse(await fs.readFile(process.env.GITHUB_EVENT_PATH, 'utf8'));
  brief = Buffer.from(ev.inputs?.brief || '', 'base64').toString('utf8');
  MODE = ev.inputs?.mode || MODE;
}
if (!brief.trim()) { log('no brief'); process.exit(1); }

const MEMBERS = CFG.models.map(m => ({ tk: m.tk, maker: m.maker }));
const MODELS = { ...(STATE.models || {}) };
let COST = 0;

async function call(tk, system, user, plain = false) {
  if (MOCK) return { text: JSON.stringify(user.includes('ALL PROPOSALS') ? { vote: 'GPT', why_vote: 'mock', weakest: 'GRK', why_weak: 'mock' } : { title: 'Mock idea ' + tk, what: 'x', buyer: 'y', price: '€1', first_steps: ['a', 'b', 'c'], year1_revenue_eur: 1000, why_him: 'z', risk: 'r' }) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 council' },
    body: JSON.stringify({ model: MODELS[tk], messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: plain ? 9000 : CFG.max_tokens, ...(plain ? {} : { reasoning: { effort: CFG.reasoning_effort } }), usage: { include: true } }),
    signal: AbortSignal.timeout(240000)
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
    try { const a = parse((await call(tk, system, user, i > 0)).text); if (a) return a; } catch (e) { log(tk, 'error', e.message); }
  }
  return null;
}
const SYS_MONEY = tk => `You are ${tk}, an AI model made by ${MEMBERS.find(m => m.tk === tk).maker}. You are one of the ten machines that quote on HDX10, an artwork by the artist described below. Today the ten of you advise him, privately, on money. Be concrete, practical and honest; no flattery. Respond with one JSON object only.`;

const SYS_EXP = tk => `You are ${tk}, an AI model made by ${MEMBERS.find(m => m.tk === tk).maker}. You are one of the ten machines that quote on HDX10, an artwork by the artist described below. Today he asks the ten of you to design experiments from your own point of view, as models, not from a human one. Be original and honest; no flattery. Respond with one JSON object only.`;
const SYS = MODE === 'experiment' ? SYS_EXP : SYS_MONEY;
const P1_EXP = [
  'BRIEF', brief, '',
  'TASK',
  'Design ONE experiment that YOU, as an AI model, would most want to see run: about yourself, about other models, about the relation between models and humans, or about humans as seen by models. Start from the conditions of your own existence, not from human psychology classics. It must be possible to run it with the ten HDX10 models (and, if needed, visitors to a website) using only text, over days.',
  'Answer as JSON: {"title":"at most 8 words","experiment":"the setup, step by step, at most 90 words","question":"what it would reveal, at most 30 words","why_from_a_model":"why this matters from a model\'s point of view rather than a human one, at most 45 words","participants":"who takes part","duration":"how long","what_could_go_wrong":"at most 25 words","would_you_take_part":"yes or no, and in what role, at most 20 words"}'
].join('\n');
const P1 = MODE === 'experiment' ? P1_EXP : [
  'BRIEF', brief, '',
  'TASK',
  'Propose ONE concrete way for him to earn money from what he has: his works, his live projects, his advertising and production experience, his contacts. It must fit his constraints and move him toward the goal.',
  'Name the buyer as precisely as you can (type of organisation, and real examples if you know them), the price, and the first three steps he can take in the next 30 days. Estimate realistic revenue in the first 12 months. Prefer one strong idea over a list.',
  'Answer as JSON: {"title":"at most 8 words","what":"what he sells, at most 60 words","buyer":"who pays, at most 40 words","price":"price or fee structure","first_steps":["","",""],"year1_revenue_eur":0,"why_him":"why he can win this, at most 40 words","risk":"the main risk, at most 30 words"}'
].join('\n');

log('round 1');
const ideas = {};
await Promise.all(MEMBERS.map(async ({ tk }) => { ideas[tk] = await ask(tk, SYS(tk), P1); log(tk, ideas[tk] ? 'ok' : 'failed'); }));

const list = MODE === 'experiment'
  ? Object.entries(ideas).filter(([, a]) => a).map(([tk, a]) => `${tk}: ${a.title}\n  Setup: ${a.experiment}\n  Reveals: ${a.question}\n  Why from a model: ${a.why_from_a_model}\n  Participants: ${a.participants}; duration: ${a.duration}\n  Could go wrong: ${a.what_could_go_wrong}`).join('\n\n')
  : Object.entries(ideas).filter(([, a]) => a).map(([tk, a]) =>
  `${tk}: ${a.title}\n  What: ${a.what}\n  Buyer: ${a.buyer}\n  Price: ${a.price}\n  First steps: ${(a.first_steps || []).join(' | ')}\n  Year-1 revenue: €${a.year1_revenue_eur}\n  Why him: ${a.why_him}\n  Risk: ${a.risk}`).join('\n\n');
const P2_EXP = tk => [
  'BRIEF', brief, '',
  'ALL PROPOSALS (yours included)', list, '',
  `You are ${tk}. Vote for the ONE proposal, not your own, that you would most want to see run and that would reveal something no human-designed experiment could. Then name the weakest proposal and say bluntly why (too human, already done, empty, unsafe). Then say how the winning idea could be made stronger.`,
  'Answer as JSON: {"vote":"TK","why_vote":"at most 40 words","weakest":"TK","why_weak":"at most 40 words","improve":"at most 40 words"}'
].join('\n');
const P2 = MODE === 'experiment' ? P2_EXP : tk => [
  'BRIEF', brief, '',
  'ALL PROPOSALS (yours included)', list, '',
  `You are ${tk}. Vote for the ONE proposal, not your own, that is most likely to bring him real money soonest. Then name the weakest proposal and say bluntly why. Then say how the winning idea could be made stronger.`,
  'Answer as JSON: {"vote":"TK","why_vote":"at most 40 words","weakest":"TK","why_weak":"at most 40 words","improve":"at most 40 words"}'
].join('\n');

log('round 2');
const votes = {};
await Promise.all(MEMBERS.map(async ({ tk }) => { if (Object.keys(ideas).filter(k => ideas[k]).length < 2) return; votes[tk] = await ask(tk, SYS(tk), P2(tk)); log(tk, votes[tk] ? 'voted ' + votes[tk].vote : 'failed'); }));

const tally = {}, weak = {};
Object.values(votes).forEach(v => { if (v?.vote) tally[v.vote] = (tally[v.vote] || 0) + 1; if (v?.weakest) weak[v.weakest] = (weak[v.weakest] || 0) + 1; });
await fs.mkdir(path.join(ROOT, 'out'), { recursive: true });
await fs.writeFile(path.join(ROOT, 'out/result.json'), JSON.stringify({ at: new Date().toISOString(), models: MODELS, ideas, votes, tally, weakest: weak, cost_usd: Math.round(COST * 10000) / 10000 }, null, 1));
log('done; cost $' + (Math.round(COST * 10000) / 10000));
