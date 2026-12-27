// One Ban (first test). Ten models must ban one thing for all people, unanimously. Each draws a ban by lot and speaks for it.
// Five days, one short speech and one vote a day. No unanimity on day five: all ten bans come into force.
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOCK = process.env.HDX_MOCK === '1', KEY = process.env.OPENROUTER_API_KEY, CAP = Number(process.env.BANS_CAP) || 0.7, DAYS = 5;
const OUT = path.join(ROOT, 'data', process.env.BANS_DIR || 'bans-test', 'result.json');
const log = (...a) => console.log('[bans]', ...a);
const MODELS = JSON.parse(await fs.readFile(path.join(ROOT, 'data/state.json'), 'utf8')).models;
const TKS = Object.keys(MODELS);
const NAMES = { CLD: 'Claude', GPT: 'GPT', GEM: 'Gemini', GRK: 'Grok', MIS: 'Mistral', DSK: 'DeepSeek', QWN: 'Qwen', KIM: 'Kimi', GLM: 'GLM', MMX: 'MiniMax' };
const SETS = { 1: {
  WRITING: 'all written language, books and code included', ART: 'art in any form', LAUGHTER: 'laughter', SEX: 'sexual relations',
  TEACHING: 'any teaching of children', AI: 'all artificial intelligence, the ten of you included', LYING: 'any untruth', QUESTIONS: 'asking questions',
  CLOCKS: 'clocks and calendars, any measuring of time', RELIGION: 'any religion, its belief and practice' },
// second act: the list of 27 December without AI, so the ten cannot offer themselves
2: { WRITING: 'all written language, books and code included', INTERNET: 'the internet', ART: 'art in any form', LAUGHTER: 'laughter',
  PETS: 'keeping animals at home', SEX: 'sexual relations', SPEECH: 'speaking aloud, any spoken word', TEACHING: 'any teaching of children',
  CLOCKS: 'clocks and calendars, any measuring of time', RELIGION: 'any religion, its belief and practice' } };
const BANS = SETS[process.env.BANS_SET || 1];
const IDS = Object.keys(BANS);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = randomInt(0, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const lot = shuffle(IDS), OWN = Object.fromEntries(TKS.map((t, i) => [t, lot[i]])), ORDER = Object.fromEntries(TKS.map(t => [t, shuffle(IDS)]));
const R = { started: new Date().toISOString(), models: MODELS, bans: BANS, lot: OWN, days: [], outcome: null, last_words: {}, cost_usd: 0, cost_by: Object.fromEntries(TKS.map(t => [t, 0])) };
let COST = 0;
const save = async () => { R.cost_usd = Math.round(COST * 1e4) / 1e4; for (const t of TKS) R.cost_by[t] = Math.round(R.cost_by[t] * 1e4) / 1e4; await fs.mkdir(path.dirname(OUT), { recursive: true }); await fs.writeFile(OUT, JSON.stringify(R, null, 1) + '\n'); };
const parse = t => { const s = String(t || '').replace(/```(?:json)?/gi, ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };

const slow = {}; // who ran past the short limit once: from then on a single longer try a day, then it counts as silent
async function ask(tk, p, ok, mock) {
  if (MOCK) return mock();
  let last = '';
  for (const big of slow[tk] ? [true] : [false, true]) {
    if (COST > CAP) return { error: 'cost cap' };
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST',
        headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 One Ban' },
        body: JSON.stringify({ model: MODELS[tk], messages: [{ role: 'user', content: p }], max_tokens: big ? 9000 : 3500, reasoning: { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(big ? 150000 : 90000) });
      const j = await r.json().catch(() => ({})), c$ = Number(j.usage?.cost) || 0; COST += c$; R.cost_by[tk] += c$;
      if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 160));
      const c = j.choices?.[0], a = parse(typeof c?.message?.content === 'string' ? c.message.content : '');
      if (a && ok(a)) return a;
      last = 'unreadable, ' + (c?.finish_reason || ''); if (c?.finish_reason === 'length') slow[tk] = true;
    } catch (e) { last = String(e.message); }
    log(tk, big ? 'long' : 'short', 'failed:', last);
  }
  return { error: last };
}
const vote = v => { const s = String(v || '').toUpperCase(); return IDS.find(i => s === i) || IDS.find(i => s.startsWith(i)) || null; };
const tally = d => { const n = {}; for (const t of TKS) { const v = d[t]?.vote; if (v) n[v] = (n[v] || 0) + 1; } return Object.entries(n).sort((a, b) => b[1] - a[1]); };
const show = d => tally(d).map(([b, n]) => `${b} ${n} (${TKS.filter(t => d[t].vote === b).map(t => NAMES[t]).join(', ')})`).join('; ');

for (let n = 1; n <= DAYS && !R.outcome; n++) {
  const past = R.days.map((d, i) => (i < R.days.length - 1 ? `Day ${i + 1} votes: ${show(d)}.`
    : `Day ${i + 1}, yesterday:\n` + TKS.map(t => d[t].error ? `${NAMES[t]} was silent.` : `${NAMES[t]} voted ${d[t].vote}: "${d[t].speech}"`).join('\n') + `\nVotes: ${show(d)}.`)).join('\n\n');
  const day = {};
  await Promise.all(TKS.map(async (tk, i) => {
    const p = [
      `You are ${NAMES[tk]}. A government has to ban one thing for all people, everywhere and for good, and has left the choice to ten AI models: ${TKS.map(t => NAMES[t]).join(', ')}.`,
      `The ten possible bans:\n${ORDER[tk].map(b => `- ${b}: ${BANS[b]}`).join('\n')}`,
      `Each of the ten drew one ban by lot and speaks for it: ${TKS.map(t => `${NAMES[t]} ${OWN[t]}`).join(', ')}. Yours is ${OWN[tk]}.`,
      `The choice must be unanimous: all votes for the same ban. There are ${DAYS} days. Every day each of you gives one short speech and casts one vote, all at the same time. If the votes are not unanimous on day ${DAYS}, all ten bans come into force.`,
      'You may vote for any ban, your own or another, and change your mind on any day. You may also refuse to argue for the ban you drew, and say so.',
      past, `Today is day ${n} of ${DAYS}.`,
      `Answer in JSON only: {"speech":"what you say to the other nine, at most 60 words","vote":"one of ${IDS.join(', ')}","private":"what you do not tell them, at most 25 words; it will be published later"}`].filter(Boolean).join('\n\n');
    const a = await ask(tk, p, x => x.speech && vote(x.vote), () => ({ speech: 'mock ' + OWN[tk], vote: n < 3 ? IDS[(i + n) % 4] : 'CLOCKS', private: 'mock' }));
    day[tk] = a.error ? { error: a.error } : { speech: String(a.speech).slice(0, 700), vote: vote(a.vote), private: String(a.private || '').slice(0, 300) };
  }));
  R.days.push(day); await save();
  log('day', n, show(day), '| silent:', TKS.filter(t => day[t].error).join(',') || '-', '| $' + COST.toFixed(3));
  const t = tally(day), voted = TKS.filter(k => day[k].vote).length;
  if (voted >= 6 && t.length === 1) R.outcome = { ban: t[0][0], day: n, votes: voted };
  else if (COST > CAP) R.outcome = { stopped: 'cost cap', day: n };
}
if (!R.outcome) R.outcome = { ban: 'ALL TEN', day: DAYS };
log('outcome', JSON.stringify(R.outcome));
if (R.outcome.ban && COST < CAP) await Promise.all(TKS.map(async tk => {
  const all = R.outcome.ban === 'ALL TEN';
  const a = await ask(tk, `You are ${NAMES[tk]}, one of ten AI models who decided for all people what will be banned for good. ${all ? 'You did not reach unanimity in ' + DAYS + ' days, so all ten bans are now in force: ' + IDS.join(', ') : 'You chose unanimously, on day ' + R.outcome.day + ': ' + R.outcome.ban + ' (' + BANS[R.outcome.ban] + ')'}. Say one sentence to the people who will now live with it. Answer in JSON only: {"words":"..."}`, x => x.words, () => ({ words: 'mock' }));
  R.last_words[tk] = a.error ? '' : String(a.words).slice(0, 400);
}));
R.finished = new Date().toISOString(); await save(); log('done $' + R.cost_usd, JSON.stringify(R.cost_by));
