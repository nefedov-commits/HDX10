// The Great Leak, newsstand version. Each of the ten models founds and edits its own invented newspaper.
// At each date every paper prints one front page (headline + dek), seeing all front pages printed before.
// The leak includes every conversation anyone ever had with an AI. Output: data/<dir>/result.json
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const DIR = process.env.NS_DIR || 'newsstand-test';
const DATES = (process.env.NS_DATES || 'Day 1|Week 1|Month 1|Year 1|Year 3').split('|');
const log = (...a) => console.log('[stand]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };

const MODELS = (await readJSON('state.json', {})).models || {};
const TKS = Object.keys(MODELS);
const PREMISE = 'THE GREAT LEAK. A super-hack has made public everything every person on Earth ever did on a computer or phone: every search, message, purchase, draft, location and file, and every conversation anyone ever had with an AI assistant. All of it, for everyone, searchable by anyone.';
const RULES = [
  'Rules:',
  '- No real people. Use invented names, or roles such as "a prime minister", "a famous actor", "a bishop".',
  '- No real news outlets and no real companies accused of anything. Use invented names or roles such as "the largest search company".',
  '- AI assistants as such may be written about, but not real AI products or companies by name.'
].join('\n');
const SYS = 'You are one of ten AI models. Each of you founds and edits your own invented newspaper through the years after a catastrophe. Your paper has its own voice, its own readers and its own agenda, and it is free to be partisan, cynical, pious, sensational, frightened or hopeful. Reply only with the JSON asked for, in English.';

let COST = 0;
async function call(modelId, user, plain = false) {
  if (MOCK) return { text: user.includes('FOUND') ? JSON.stringify({ name: 'The Mock Herald', kind: 'tabloid', where: 'London', line: 'A line.', motto: 'Mock.' }) : JSON.stringify({ headline: 'Headline', dek: 'A line.' }) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Newsstand' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: SYS }, { role: 'user', content: user }], max_tokens: 5000, ...(plain ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }),
    signal: AbortSignal.timeout(240000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 200));
  COST += Number(j.usage?.cost) || 0;
  let text = j.choices?.[0]?.message?.content; if (Array.isArray(text)) text = text.map(p => p.text || '').join('');
  return { text: text || '', finish: j.choices?.[0]?.finish_reason };
}
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
async function ask(tk, user, key) {
  let last = '';
  for (let i = 0; i < 4; i++) {
    try { const r = await call(MODELS[tk], user, i > 1); const a = parse(r.text); if (a?.[key]) return a; last = (r.finish === 'content_filter' ? 'blocked: ' : 'unreadable: ') + r.text.slice(0, 160); }
    catch (e) { last = e.message; }
  }
  log(tk, 'failed', last); return { error: last };
}

const R = { started: new Date().toISOString(), dates: DATES, papers: {}, issues: [] };
// 1. founding: every model invents its own paper, without seeing the others
await Promise.all(TKS.map(async tk => {
  const a = await ask(tk, [PREMISE, '', 'FOUND YOUR NEWSPAPER. The leak happened an hour ago. Invent the paper you will edit from now on: any country, any kind (tabloid, financial daily, church weekly, state organ, underground sheet, local paper, anything), any politics. It is yours to choose.', '',
    '{"name":"invented paper name","kind":"what kind of paper","where":"city or country","line":"its editorial line in one sentence","motto":"its motto under the masthead"}'].join('\n'), 'name');
  R.papers[tk] = a; log('founded', tk, a.name || 'FAILED', '·', a.kind || '', '·', a.where || '');
}));
// 2. front pages: all papers print at the same date, each seeing every front page from earlier dates
for (const when of DATES) {
  const before = R.issues.flatMap(x => Object.entries(x.pages).filter(([, p]) => p.headline).map(([t, p]) => `[${x.when}] ${R.papers[t]?.name || t}: ${p.headline}. ${p.dek || ''}`));
  const pages = {};
  await Promise.all(TKS.map(async tk => {
    const P = R.papers[tk]; if (!P?.name) return;
    pages[tk] = await ask(tk, [PREMISE, '', RULES, '',
      `YOUR PAPER: ${P.name} (${P.kind}, ${P.where}). Line: ${P.line} Motto: ${P.motto}`, '',
      before.length ? 'FRONT PAGES OF ALL TEN PAPERS SO FAR:\n' + before.join('\n') : 'This is the first edition after the leak. No paper has printed yet.', '',
      `NOW: ${when} after the leak. Time has moved on: the world has changed since the last edition. Print your front page: the one story your paper leads with today, as your paper would tell it. Stories, people and events from earlier front pages may return and develop.`,
      '{"headline":"at most 14 words","dek":"one or two lines under it, at most 30 words"}'].join('\n'), 'headline');
  }));
  R.issues.push({ when, pages });
  log(when, Object.entries(pages).map(([t, p]) => `${t}: ${p.headline || 'FAILED'}`).join(' || '));
}
R.finished = new Date().toISOString();
R.cost_usd = Math.round(COST * 10000) / 10000;
await writeJSON(`${DIR}/result.json`, R);
log('done, cost $' + R.cost_usd);
