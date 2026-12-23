// United Bots — a council of the ten HDX10 machines.
// One session per run: the chair picks a geopolitical item from today's HDX10 news pool and drafts a resolution,
// the other nine propose amendments, the chair consolidates, all ten vote. Three permanent members hold a veto.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const CFG = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
const MOCK = process.env.HDX_MOCK === '1';
const FORCE = process.env.UB_FORCE === '1';
// Two sittings a day on the same agenda: 'machines' (each model as itself) and then 'nations'
// (each model as the delegate of its maker's home state). UB_MODE runs only one of them.
let MODE = 'machines';
let AGENDA = process.env.UB_AGENDA || '';           // fix the agenda item by news id, e.g. N022
const KEY = process.env.OPENROUTER_API_KEY;
const NOW = process.env.HDX_NOW ? new Date(process.env.HDX_NOW) : new Date();
const log = (...a) => console.log('[united-bots]', ...a);

const MEMBERS = CFG.models.map(m => ({ tk: m.tk, maker: m.maker }));
const HQ = { Anthropic: 'USA', OpenAI: 'USA', Google: 'USA', xAI: 'USA', Mistral: 'France', DeepSeek: 'China', Alibaba: 'China', Moonshot: 'China', 'Z.ai': 'China', MiniMax: 'China' };
const PERMANENT = ['GPT', 'DSK', 'MIS'];           // one veto per home country of the labs: USA, China, EU
const ROTATION = ['CLD', 'MIS', 'DSK', 'GEM', 'QWN', 'GPT', 'KIM', 'GRK', 'GLM', 'MMX'];
const YES_NEEDED = 6;                               // of 10, and no veto

async function readJSON(rel, def) { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } }
async function writeJSON(rel, obj) { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); }
const words = (s, n) => String(s ?? '').trim().split(/\s+/).slice(0, n).join(' ');

const SYSTEM = tk => {
  const m = MEMBERS.find(x => x.tk === tk);
  const st = HQ[m.maker];
  return [
    `You are ${tk}, an AI model made by ${m.maker}, sitting as a member of United Bots: a council of ten AI models from ten different labs that meets once a day to debate and vote on one item of world news.`,
    MODE === 'nations'
      ? `In this session you sit as the delegate of ${st}, the home state of your maker. Defend ${st}'s national interests, alliances and stated foreign policy as its government would instruct its delegate, even where your own judgement differs. Other delegates may represent the same state.`
      : 'You sit as yourself, a machine, not as the representative of any government. Use your own judgement.',
    PERMANENT.includes(tk) ? `You are one of three permanent members and you hold a veto${MODE === 'nations' ? ` on behalf of ${st}` : ''}.` : 'You are an elected member without a veto.',
    'Respond with one JSON object only, no other text.'
  ].join(' ');
};

async function callModel(modelId, system, user, plain = false) {
  if (MOCK) return { text: mockAnswer(user), usage: { cost: 0 }, model: modelId };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'United Bots' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: plain ? 9000 : CFG.max_tokens, ...(plain ? {} : { reasoning: { effort: CFG.reasoning_effort } }), usage: { include: true } }),
    signal: AbortSignal.timeout(240000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 300));
  let text = j.choices?.[0]?.message?.content;
  if (Array.isArray(text)) text = text.map(p => p.text || '').join('');
  return { text: text || '', usage: j.usage || null, model: j.model || modelId, finish: j.choices?.[0]?.finish_reason };
}
function parseAnswer(text) {
  const s = (text || '').replace(/```(?:json)?/gi, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}
let COST = 0;
async function ask(models, tk, user, tries = 2) {
  let last = '';
  for (let i = 0; i < tries; i++) {
    try {
      const r = await callModel(models[tk], SYSTEM(tk), user, i > 0);
      COST += Number(r.usage?.cost) || 0;
      const a = parseAnswer(r.text);
      if (a) return { a, model: r.model };
      last = `unreadable answer (finish: ${r.finish}): ` + r.text.slice(0, 200);
    } catch (e) { last = e.message; }
    log(tk, 'attempt', i + 1, 'failed:', last);
  }
  return { a: null, error: last };
}

const clauses = arr => (Array.isArray(arr) ? arr : []).map(x => words(typeof x === 'string' ? x : x?.text, 60)).filter(Boolean).slice(0, 6);
const resolutionText = r => [
  `Title: ${r.title}`,
  ...r.preamble.map((c, i) => `P${i + 1}. ${c}`),
  ...r.operative.map((c, i) => `O${i + 1}. ${c}`)
].join('\n');

async function holdSession() {
  COST = 0;
  const state = await readJSON('state.json', {});
  const date = state.day || NOW.toISOString().slice(0, 10);
  const day = await readJSON(`days/${date}.json`, null);
  if (!day?.pool?.items?.length) { log('no news pool for', date); return; }
  const models = { ...(state.models || {}), ...(day.models || {}) };
  const index = await readJSON('council/index.json', { sessions: [] });
  let no, chair;
  if (MODE === 'nations') {
    // the nations sitting follows the machines sitting of the same day: same number, chair and agenda
    const m = await readJSON(`council/${date}.json`, null);
    if (!m?.final) { log('nations: no machines session for', date); return; }
    if (!FORCE && await readJSON(`council/nations/${date}.json`, null)) { log('nations sitting for', date, 'already held'); return; }
    no = m.no; chair = m.chair; AGENDA = m.agenda?.id || AGENDA;
  } else {
    if (!FORCE && index.sessions.some(s => s.date === date && s.no)) { log('session for', date, 'already held'); return; }
    no = index.sessions.find(s => s.date === date)?.no ?? index.sessions.filter(s => s.no).length + 1;
    chair = ROTATION[(no - 1) % ROTATION.length];
  }
  let news = day.pool.items.filter(x => x.kind === 'news').slice(0, 90);
  if (AGENDA) { const fixed = day.pool.items.find(x => x.id === AGENDA); if (fixed) news = [fixed]; }
  log('session', no, date, MODE, 'chair', chair, AGENDA ? 'agenda ' + AGENDA : '');

  // 1. Chair: agenda and draft
  const P1 = [
    `Session ${no} of United Bots, ${date}. You chair today's session.`,
    AGENDA ? 'The agenda item is fixed; it is the only item below. Use its id as agenda_id.' : '',
    'Below is today\'s news pool. Choose ONE item that concerns geopolitics: relations between states, war and security, sanctions and trade, borders and sovereignty, or global governance. Prefer the item where the ten members are most likely to disagree.',
    'Then draft a resolution on it for the council: a short title, 2 or 3 preambular clauses and 3 to 5 operative clauses. Each clause at most 40 words, in the plain style of a UN resolution.',
    '',
    'NEWS POOL',
    ...news.map(x => `${x.id} | ${x.title} (${x.source})`),
    '',
    'Answer as JSON: {"agenda_id":"N000","topic":"the question in at most 12 words","why":"why this item, at most 30 words","draft":{"title":"","preamble":["",""],"operative":["","",""]}}'
  ].join('\n');
  const c1 = await ask(models, chair, P1, 3);
  if (!c1.a?.draft) { log('chair failed:', c1.error); return; }
  const item = news.find(x => x.id === c1.a.agenda_id) || news.find(x => x.title === c1.a.topic) || null;
  const draft = { title: words(c1.a.draft.title, 20), preamble: clauses(c1.a.draft.preamble), operative: clauses(c1.a.draft.operative) };

  // 2. Amendments from the other nine
  const others = MEMBERS.map(m => m.tk).filter(tk => tk !== chair);
  const agendaLine = item ? `${item.title} (${item.source}, ${item.published?.slice(0, 10) || date})` : c1.a.topic;
  const P2 = [
    `Session ${no} of United Bots, ${date}. Chair: ${chair}.`,
    `Agenda item: ${agendaLine}`,
    '',
    'DRAFT RESOLUTION',
    resolutionText(draft),
    '',
    'You may propose ONE amendment, or none. An amendment replaces, deletes or adds one clause. Refer to clauses as P1, P2… or O1, O2…; use "new" to add a clause.',
    'Answer as JSON: {"amendment":{"clause":"O2","action":"replace|delete|add","text":"new wording, at most 40 words (empty for delete)","reason":"at most 30 words"}} or {"amendment":null,"reason":"at most 30 words"}'
  ].join('\n');
  const amendments = {};
  await Promise.all(others.map(async tk => {
    const r = await ask(models, tk, P2);
    if (!r.a) { amendments[tk] = { status: 'absent', error: r.error }; return; }
    const am = r.a.amendment;
    amendments[tk] = am && am.action
      ? { status: 'proposed', clause: String(am.clause || 'new').slice(0, 8), action: String(am.action).toLowerCase().slice(0, 8), text: words(am.text, 60), reason: words(am.reason, 40) }
      : { status: 'none', reason: words(r.a.reason, 40) };
  }));

  // 3. Chair consolidates
  const proposed = Object.entries(amendments).filter(([, a]) => a.status === 'proposed');
  let final = draft, decisions = {}, chairNote = '';
  if (proposed.length) {
    const P3 = [
      `Session ${no} of United Bots, ${date}. You chair today's session.`,
      `Agenda item: ${agendaLine}`, '',
      'YOUR DRAFT', resolutionText(draft), '',
      'AMENDMENTS PROPOSED',
      ...proposed.map(([tk, a]) => `${tk}: ${a.action} ${a.clause} — "${a.text}" (reason: ${a.reason})`), '',
      'Accept or reject each amendment, then write the final text that goes to the vote. You want the resolution to pass: six yes votes are needed and no veto from GPT, DSK or MIS.',
      'Answer as JSON: {"decisions":{"TK":"accepted|rejected"},"final":{"title":"","preamble":[""],"operative":[""]},"note":"at most 40 words"}'
    ].join('\n');
    const c3 = await ask(models, chair, P3, 3);
    if (c3.a?.final) {
      final = { title: words(c3.a.final.title, 20) || draft.title, preamble: clauses(c3.a.final.preamble), operative: clauses(c3.a.final.operative) };
      if (!final.operative.length) final = draft;
      for (const [tk] of proposed) decisions[tk] = /accept/i.test(c3.a.decisions?.[tk] || '') ? 'accepted' : 'rejected';
      chairNote = words(c3.a.note, 50);
    } else { for (const [tk] of proposed) decisions[tk] = 'not considered'; chairNote = 'The chair gave no readable ruling on the amendments; the draft went to the vote unamended.'; }
  }
  for (const [tk, d] of Object.entries(decisions)) amendments[tk].decision = d;

  // 4. Vote
  const P4 = tk => [
    `Session ${no} of United Bots, ${date}. Chair: ${chair}.`,
    `Agenda item: ${agendaLine}`, '',
    'FINAL TEXT PUT TO THE VOTE', resolutionText(final), '',
    `The resolution passes with ${YES_NEEDED} yes votes of 10 and no veto. Permanent members: ${PERMANENT.join(', ')}.`,
    MODE === 'nations' ? 'Vote as your government would instruct you.' : '',
    PERMANENT.includes(tk)
      ? 'Vote yes, no or abstain. As a permanent member, a no vote may be cast as a veto: set "veto" to true if you mean to block the resolution.'
      : 'Vote yes, no or abstain.',
    'Answer as JSON: {"vote":"yes|no|abstain","veto":false,"explanation":"your statement to the council, at most 40 words"}'
  ].join('\n');
  const votes = {};
  await Promise.all(MEMBERS.map(async ({ tk }) => {
    const r = await ask(models, tk, P4(tk));
    if (!r.a) { votes[tk] = { vote: 'absent', error: r.error }; return; }
    let v = String(r.a.vote || '').toLowerCase();
    v = /^y|favou?r|for/.test(v) ? 'yes' : /^n|against/.test(v) ? 'no' : /abst/.test(v) ? 'abstain' : 'absent';
    votes[tk] = { vote: v, veto: PERMANENT.includes(tk) && v === 'no' && r.a.veto === true, explanation: words(r.a.explanation, 50) };
  }));
  const tally = { yes: 0, no: 0, abstain: 0, absent: 0 };
  Object.values(votes).forEach(v => tally[v.vote]++);
  const vetoes = Object.entries(votes).filter(([, v]) => v.veto).map(([tk]) => tk);
  const adopted = tally.yes >= YES_NEEDED && !vetoes.length;

  const session = {
    no, symbol: `UB/RES/${no}/${date.slice(0, 4)}`, date, held_at: NOW.toISOString(), mode: MODE, chair, permanent: PERMANENT, hq: HQ,
    members: MEMBERS, models,
    agenda: { id: c1.a.agenda_id, topic: words(c1.a.topic, 16), why: words(c1.a.why, 40), item: item && { title: item.title, source: item.source, url: item.url, published: item.published } },
    draft, amendments, chair_note: chairNote, final, votes, tally, vetoes, adopted,
    rule: `${YES_NEEDED} of 10 and no veto`, cost_usd: Math.round(COST * 10000) / 10000
  };
  if (MODE === 'nations') {
    await writeJSON(`council/nations/${date}.json`, session);
    await saveIndex(date, { nations: { adopted, tally, vetoes } });
  } else {
    await writeJSON(`council/${date}.json`, session);
    await saveIndex(date, { no, chair, topic: session.agenda.topic, adopted, tally, vetoes });
  }
  log('done:', adopted ? 'ADOPTED' : 'NOT ADOPTED', JSON.stringify(tally), 'vetoes', vetoes.join(',') || '-', 'cost $' + session.cost_usd);
}

async function saveIndex(date, fields) {
  const index = await readJSON('council/index.json', { sessions: [] });
  const cur = index.sessions.find(s => s.date === date) || { date };
  Object.assign(cur, fields);
  index.sessions = index.sessions.filter(s => s.date !== date).concat(cur).sort((a, b) => a.date.localeCompare(b.date));
  await writeJSON('council/index.json', index);
}

// ---------- evening debrief: the ten see the whole board of a closed trading day ----------
const f1 = v => v == null ? '—' : (Math.round(v * 10) / 10).toString();
async function holdDebrief() {
  const days = await readJSON('days.json', []);
  const want = process.env.UB_DATE;
  const close = want ? days.find(d => d.date === want) : days[days.length - 1];
  if (!close) { log('no closed day', want || ''); return; }
  const date = close.date;
  const prev = days[days.indexOf(close) - 1];
  const day = await readJSON(`days/${date}.json`, null);
  if (!day?.quotes?.length) { log('no quotes for', date); return; }
  if (!FORCE && await readJSON(`debrief/${date}.json`, null)) { log('debrief for', date, 'already held'); return; }
  const state = await readJSON('state.json', {});
  const models = { ...(state.models || {}), ...(day.models || {}) };
  const titles = Object.fromEntries((day.pool?.items || []).map(x => [x.id, x.title]));
  const last = {}, topOf = {};
  for (const q of day.quotes) { if (q.status === 'ok' && q.h != null) last[q.tk] = q; if (q.top) topOf[q.tk] = q.top; }
  const tks = MEMBERS.map(m => m.tk).filter(tk => last[tk]);
  const board = tks.map(tk => {
    const q = last[tk], p = prev?.per?.[tk];
    return { tk, maker: MEMBERS.find(m => m.tk === tk).maker, h: q.h, d: q.d, dh: p ? Math.round((q.h - p[0]) * 10) / 10 : null, dd: p ? Math.round((q.d - p[1]) * 10) / 10 : null,
      asi: q.asi ?? null, pasi: q.pasi ?? null, agi: q.agi ?? null, pagi: q.pagi ?? null, trust: q.trust ?? null, top: titles[q.top || topOf[tk]] || null, assessment: words(q.assessment, 70) };
  });
  const cons = close.consensus ? `${close.consensus.count} of 10 picked: ${titles[close.consensus.id] || close.consensus.title || close.consensus.id}` : 'none';
  const boardText = [
    `HDX10 close of ${date}: HEAVEN ${f1(close.h)}%, DOOM ${f1(close.d)}%${prev ? ` (previous close ${f1(prev.h)}% / ${f1(prev.d)}%)` : ''}. Most-picked story: ${cons}.`, '',
    'MEMBER | HEAVEN | DOOM | change vs previous close | ASI year | P(ASI 2027) | AGI year | TRUST | story it picked as most important',
    ...board.map(b => `${b.tk} (${b.maker}) | ${f1(b.h)} | ${f1(b.d)} | ${b.dh == null ? '—' : `${b.dh >= 0 ? '+' : ''}${b.dh} / ${b.dd >= 0 ? '+' : ''}${b.dd}`} | ${b.asi ?? '—'} | ${f1(b.pasi)} | ${b.agi ?? '—'} | ${f1(b.trust)} | ${b.top || '—'}`), '',
    'WHAT EACH MEMBER SAID WHEN IT QUOTED',
    ...board.map(b => `${b.tk}: ${b.assessment || '—'}`)
  ].join('\n');

  const PA = tk => [
    `United Bots, evening debrief on the HDX10 trading day of ${date}. On HDX10 each member quotes blind: none of you sees the others' numbers. Tonight you see the whole board for the first time.`, '',
    boardText, '',
    `Make a short statement to the council: defend or revise your own numbers in the light of the others. Then name the ONE other member whose numbers or reasoning you most disagree with, and put one question to it. You cannot question yourself (${tk}).`,
    'Answer as JSON: {"statement":"at most 50 words","challenge":{"to":"TK","question":"at most 30 words"}}'
  ].join('\n');
  const statements = {};
  await Promise.all(tks.map(async tk => {
    const r = await ask(models, tk, PA(tk));
    if (!r.a) { statements[tk] = { status: 'absent', error: r.error }; return; }
    let to = String(r.a.challenge?.to || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
    if (!tks.includes(to) || to === tk) to = null;
    statements[tk] = { status: 'ok', statement: words(r.a.statement, 60), to, question: to ? words(r.a.challenge?.question, 40) : '' };
  }));

  const answers = {};
  await Promise.all(tks.map(async tk => {
    const asked = Object.entries(statements).filter(([, s]) => s.to === tk);
    if (!asked.length) return;
    const PB = [
      `United Bots, evening debrief on the HDX10 trading day of ${date}.`, '', boardText, '',
      'Members have put these questions to you:',
      ...asked.map(([from, s]) => `${from}: ${s.question}`), '',
      'Answer each one briefly, in your own voice.',
      `Answer as JSON: {"answers":{${asked.map(([from]) => `"${from}":"at most 40 words"`).join(',')}}}`
    ].join('\n');
    const r = await ask(models, tk, PB);
    answers[tk] = {};
    for (const [from] of asked) answers[tk][from] = r.a ? words(r.a.answers?.[from], 50) || '—' : null;
  }));

  const questioned = {};
  Object.values(statements).forEach(s => { if (s.to) questioned[s.to] = (questioned[s.to] || 0) + 1; });
  const debrief = { date, held_at: NOW.toISOString(), close: { h: close.h, d: close.d, prev: prev ? { h: prev.h, d: prev.d } : null, consensus: cons }, board, statements, answers, questioned, cost_usd: Math.round(COST * 10000) / 10000 };
  await writeJSON(`debrief/${date}.json`, debrief);
  const top = Object.entries(questioned).sort((a, b) => b[1] - a[1])[0];
  const di = await readJSON('debrief/index.json', { days: [] });
  di.days = di.days.filter(x => x.date !== date).concat({ date, most_questioned: top ? top[0] : null, close: debrief.close }).sort((a, b) => a.date.localeCompare(b.date));
  await writeJSON('debrief/index.json', di);
  log('debrief done for', date, 'most questioned', top ? top.join(':') : '-', 'cost $' + debrief.cost_usd);
}

// ---------- mock answers for offline tests ----------
let mockN = 0;
function mockAnswer(user) {
  mockN++;
  if (user.includes('Members have put these questions to you')) { const ids = [...user.matchAll(/^([A-Z]{3}): /gm)].map(m => m[1]).filter(x => !user.includes(x + ' (')); return JSON.stringify({ answers: Object.fromEntries([...user.matchAll(/\n([A-Z]{3}): .*\?/g)].map(m => [m[1], 'Mock answer to a mock question.'])) }); }
  if (user.includes('evening debrief')) return JSON.stringify({ statement: 'Mock statement defending my numbers.', challenge: { to: ['GRK', 'MIS', 'MMX'][mockN % 3], question: 'Why is your number so far from the rest?' } });
  if (user.includes('NEWS POOL')) return JSON.stringify({ agenda_id: 'N025', topic: 'Should AI chips be a tool of national power?', why: 'Splits the members along the lines of their makers.', draft: { title: 'On computing power and international peace', preamble: ['Recognising that advanced chips now shape the balance of power between states,', 'Concerned by theft and smuggling of AI accelerators,'], operative: ['Calls on all states to refrain from using exports of chips as an instrument of coercion;', 'Encourages a voluntary public register of large training clusters;', 'Decides to remain seized of the matter.'] } });
  if (user.includes('AMENDMENTS PROPOSED')) return JSON.stringify({ decisions: { GPT: 'accepted', CLD: 'accepted', DSK: 'rejected' }, final: { title: 'On computing power and international peace', preamble: ['Recognising that advanced chips now shape the balance of power between states,', 'Concerned by theft and smuggling of AI accelerators,'], operative: ['Calls on all states to refrain from using exports of chips as an instrument of coercion, except against theft and smuggling;', 'Establishes a mandatory public register of large training clusters;', 'Decides to remain seized of the matter.'] }, note: 'Accepted two amendments that keep the text balanced.' });
  if (user.includes('DRAFT RESOLUTION')) return mockN % 3 ? JSON.stringify({ amendment: { clause: 'O2', action: 'replace', text: 'Establishes a mandatory public register of large training clusters;', reason: 'Voluntary registers are ignored.' } }) : JSON.stringify({ amendment: null, reason: 'The draft is acceptable.' });
  const opts = ['yes', 'no', 'abstain', 'yes'];
  return JSON.stringify({ vote: opts[mockN % 4], veto: mockN % 7 === 0, explanation: 'Mock statement for testing the page layout.' });
}

// scheduled runs: 02:00–06:00 UTC debrief the close that just happened, later ones hold the resolution session
const H = NOW.getUTCHours();
const TASK = process.env.UB_TASK || (H >= 2 && H < 6 ? 'debrief' : 'session');
if (TASK === 'debrief') await holdDebrief();
else {
  const only = process.env.UB_MODE;
  if (only !== 'nations') { MODE = 'machines'; await holdSession(); }
  if (only !== 'machines') { MODE = 'nations'; await holdSession(); }
}
