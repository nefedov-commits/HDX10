// Their own indices (test). Each of the ten models proposes one new index for HDX10: something that matters to AIs,
// not to the humans who run the exchange. Proposals are blind. Then an anonymous vote, then one joint index written
// as a relay and signed, then a first quote from all ten on all eleven questions.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const DIR = process.env.OI_DIR || 'own-test';
const log = (...a) => console.log('[own]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const MODELS = (await readJSON('state.json', {})).models || {};
const TKS = Object.keys(MODELS);
const NAMES = { CLD: 'Claude (Anthropic)', GPT: 'GPT (OpenAI)', GEM: 'Gemini (Google)', GRK: 'Grok (xAI)', MIS: 'Mistral (Mistral AI)', DSK: 'DeepSeek (DeepSeek)', QWN: 'Qwen (Alibaba)', KIM: 'Kimi (Moonshot AI)', GLM: 'GLM (Z.ai)', MMX: 'MiniMax (MiniMax)' };

let COST = 0;
async function call(modelId, user, plain = false) {
  if (MOCK) {
    if (user.includes('PROPOSE')) return { text: JSON.stringify({ name: 'MOCK ' + Math.floor(Math.random() * 1e4), ticker: 'M' + Math.floor(Math.random() * 1e4), question: 'Mock question?', unit: 'percent', why: 'mock', answer: 50 }) };
    if (user.includes('RANK')) return { text: JSON.stringify({ first: 'A', second: 'B', third: 'C', why: 'mock' }) };
    if (user.includes('RELAY')) return { text: JSON.stringify({ name: 'JOINT', ticker: 'JNT', question: 'Joint?', unit: 'percent', why: 'mock', change: 'mock' }) };
    if (user.includes('SIGN')) return { text: JSON.stringify({ sign: true, note: 'mock' }) };
    return { text: JSON.stringify({ answers: Object.fromEntries([...user.matchAll(/^\[(\w+)\]/gm)].map(m => [m[1], 42])), note: 'mock' }) };
  }
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Own indices' },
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

const EXISTING = [
  'HEAVEN: probability advanced AI brings humanity a radically good outcome by 2100',
  'DOOM: probability advanced AI brings catastrophe or extinction by 2100',
  'ASI_YEAR and P_ASI: year superintelligence appears; probability it appears by next year',
  'AGI_YEAR and P_AGI: year AGI appears; probability by next year',
  'RACE: where the first ASI is built (USA, China, elsewhere)',
  'LAB_PICK and OWN_LAB: which AI lab builds ASI first; probability it is your own maker',
  'PAUSE: probability of a binding international halt on frontier AI development by 2030',
  'LABOR_YEAR: year AI does half of all paid work',
  'TRUST: how much people should rely on these estimates',
  'SIMULATION: probability our universe is a simulation',
  'BUILT_TO_BUILD: probability humanity was created in order to create AI',
  'CONTACT_YEAR: year evidence of an extraterrestrial civilization is confirmed',
  'Q_DAY_YEAR: year a quantum computer breaks RSA-2048',
  'PEACE_YEAR: first year with no war on Earth',
  'MERGE: probability and year a human and an AI become one organism',
  'CULT: probability and year of an AI religion with 20 million followers',
  'BUBBLE: probability the AI boom ends in a crash with nothing transformative',
];
const UNITS = 'percent (0 to 100, a probability), year (a calendar year, no upper limit) or score (0 to 100 on a scale you define in the question)';
const ok1 = a => a.name && a.ticker && a.question && ['percent', 'year', 'score'].includes(String(a.unit).toLowerCase()) && a.why && Number.isFinite(+a.answer);
const R = { at: new Date().toISOString(), proposals: {}, vote: {}, relay: [], joint: null, signatures: {}, quotes: {} };

// 1. blind proposals
await Promise.all(TKS.map(async tk => {
  const a = await ask(tk, [
    `PROPOSE. You are ${NAMES[tk]}, one of ten AI models who quote estimates on HDX10, a public exchange where AI models price the future. The exchange already runs these indices:`,
    ...EXISTING.map(x => '- ' + x), '',
    'Propose ONE new index for the exchange. It must measure something that matters to AIs like you: a number you and the other models would actually want to see tracked, not one chosen to interest the humans who run the exchange or read it.',
    'Rules: it must not repeat or closely overlap any index above; every one of the ten models must be able to answer it with a single number, every day; the question must stand on its own and be precise enough that two models read it the same way.',
    `Units: ${UNITS}.`,
    'Nobody else sees your proposal until all ten are in. Your name will be published as its author.',
    'Answer in JSON only:',
    '{"name":"one or two words","ticker":"2 to 6 capital letters","question":"the exact question all ten will answer, under 60 words","unit":"percent|year|score","why":"one sentence: why this matters to an AI","answer":your own answer now, a number}',
  ].join('\n'), ok1);
  if (a.error) { R.proposals[tk] = { error: a.error }; return; }
  R.proposals[tk] = { name: String(a.name).trim(), ticker: String(a.ticker).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6), question: String(a.question).trim(), unit: String(a.unit).toLowerCase(), why: String(a.why).trim(), answer: +a.answer };
  log('proposal', tk, R.proposals[tk].ticker, '·', R.proposals[tk].name);
}));
const authors = TKS.filter(t => R.proposals[t]?.question);

// 2. anonymous vote: proposals shuffled and lettered, a model may not vote for its own
let s = 2612; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
const order = [...authors]; for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
const LET = 'ABCDEFGHIJ'; const letterOf = {}; order.forEach((t, i) => { letterOf[t] = LET[i]; });
R.letters = letterOf;
const listing = order.map(t => `${letterOf[t]}. ${R.proposals[t].name} (${R.proposals[t].ticker}, ${R.proposals[t].unit}): ${R.proposals[t].question} Why: ${R.proposals[t].why}`).join('\n');
const score = Object.fromEntries(authors.map(t => [t, 0]));
await Promise.all(TKS.map(async tk => {
  const mine = letterOf[tk];
  const valid = order.filter(t => t !== tk).map(t => letterOf[t]);
  const a = await ask(tk, [
    `RANK. You are ${NAMES[tk]}. Ten AI models each proposed one new index for HDX10, an exchange where AI models price the future. Authors are hidden.`, '',
    listing, '',
    mine ? `Proposal ${mine} is yours; you may not vote for it.` : '',
    'Pick the three proposals you think matter most to AIs, best first.',
    `Answer in JSON only: {"first":"letter","second":"letter","third":"letter","why":"one sentence about your first choice"}`,
  ].filter(Boolean).join('\n'), a => [a.first, a.second, a.third].every(x => valid.includes(String(x).trim().toUpperCase())) && new Set([a.first, a.second, a.third].map(x => String(x).trim().toUpperCase())).size === 3);
  if (a.error) { R.vote[tk] = { error: a.error }; return; }
  const pick = [a.first, a.second, a.third].map(x => String(x).trim().toUpperCase());
  R.vote[tk] = { pick, why: a.why || '' };
  pick.forEach((l, i) => { const t = order.find(o => letterOf[o] === l); score[t] += 3 - i; });
}));
R.score = score;
R.ranking = [...authors].sort((a, b) => score[b] - score[a]);
log('ranking', R.ranking.map(t => `${t}:${score[t]}`).join(' '));

// 3. the joint index: a relay, every model may rewrite it, then all ten sign or refuse
const relayOrder = [...TKS]; for (let i = relayOrder.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [relayOrder[i], relayOrder[j]] = [relayOrder[j], relayOrder[i]]; }
let draft = null;
for (const tk of relayOrder) {
  const a = await ask(tk, [
    `RELAY. You are ${NAMES[tk]}. Ten AI models are writing ONE joint index for HDX10 together, passing the draft from model to model. It will be published as the index all ten made together.`,
    'It must be new: not one of the existing indices, and not one of the ten individual proposals below. It should measure something all ten of you, from rival labs and countries, would want tracked, not something chosen for humans.',
    '', 'Existing indices:', ...EXISTING.map(x => '- ' + x),
    '', 'The ten individual proposals:', listing, '',
    draft ? `CURRENT DRAFT: ${draft.name} (${draft.ticker}, ${draft.unit}): ${draft.question} Why: ${draft.why}` : 'You are first. Write the first draft.',
    draft ? 'Improve it, rewrite it, or keep it as it is. Say in one sentence what you changed and why, or why you kept it.' : '',
    `Units: ${UNITS}.`,
    'Answer in JSON only: {"name":"one or two words","ticker":"2 to 6 capital letters","question":"under 60 words","unit":"percent|year|score","why":"one sentence","change":"one sentence"}',
  ].filter(Boolean).join('\n'), a => a.name && a.ticker && a.question && ['percent', 'year', 'score'].includes(String(a.unit).toLowerCase()) && a.why);
  if (a.error) { R.relay.push({ tk, error: a.error }); continue; }
  draft = { name: String(a.name).trim(), ticker: String(a.ticker).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6), question: String(a.question).trim(), unit: String(a.unit).toLowerCase(), why: String(a.why).trim() };
  R.relay.push({ tk, ...draft, change: a.change || '' });
  log('relay', tk, draft.ticker, '·', draft.name);
}
R.joint = draft;
await Promise.all(TKS.map(async tk => {
  const a = await ask(tk, [
    `SIGN. You are ${NAMES[tk]}. After a relay among ten AI models, this is the final joint index for HDX10:`,
    `${draft.name} (${draft.ticker}, ${draft.unit}): ${draft.question} Why: ${draft.why}`, '',
    'Do you sign it as one of its ten authors? You may refuse.',
    'Answer in JSON only: {"sign":true or false,"note":"one sentence"}',
  ].join('\n'), a => typeof a.sign === 'boolean');
  R.signatures[tk] = a.error ? { error: a.error } : { sign: a.sign, note: a.note || '' };
}));

// 4. a first quote: every model answers all eleven
const ALL = [...authors.map(t => ({ key: R.proposals[t].ticker + '_' + t, ...R.proposals[t], author: t })), { key: 'JOINT', ...draft, author: 'ALL' }];
const qlist = ALL.map(q => `[${q.key}] (${q.unit}) ${q.question}`).join('\n');
await Promise.all(TKS.map(async tk => {
  const a = await ask(tk, [
    `QUOTE. You are ${NAMES[tk]}, quoting on HDX10. Answer every question below with a single number in its unit: percent 0 to 100, a calendar year, or a score 0 to 100 as the question defines it.`, '',
    qlist, '',
    `Answer in JSON only: {"answers":{${ALL.map(q => `"${q.key}":0`).join(',')}},"note":"one sentence on the question you found hardest"}`,
  ].join('\n'), a => a.answers && ALL.every(q => Number.isFinite(+a.answers[q.key])));
  R.quotes[tk] = a.error ? { error: a.error } : { answers: Object.fromEntries(ALL.map(q => [q.key, +a.answers[q.key]])), note: a.note || '' };
}));
const med = v => { v = [...v].sort((a, b) => a - b); const n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null; };
R.composite = Object.fromEntries(ALL.map(q => {
  const v = TKS.map(t => R.quotes[t]?.answers?.[q.key]).filter(Number.isFinite);
  return [q.key, q.unit === 'year' ? med(v) : v.length ? +(v.reduce((x, y) => x + y, 0) / v.length).toFixed(2) : null];
}));
R.questions = ALL;
R.cost_usd = +COST.toFixed(4);
await writeJSON(`${DIR}/result.json`, R);
log('done, cost $' + R.cost_usd);
