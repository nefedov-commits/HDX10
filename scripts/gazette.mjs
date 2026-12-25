// The Great Leak — daily. After a super-hack everything every person ever did on a computer is public.
// Every day from 08:00 Warsaw all ten models write, in an order drawn by lot. Each moves the story one fictional
// day on and writes three headlines from three sections, seeing everything printed before. 1 real day = 10 days of the story.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const DIR = process.env.GZ_DIR || 'gazette';
const FORCE = process.env.GZ_FORCE === '1';
const NOW = process.env.HDX_NOW ? new Date(process.env.HDX_NOW) : new Date();
const HOUR = 8;   // Warsaw
const log = (...a) => console.log('[gazette]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const warsaw = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(d).reduce((o, p) => (o[p.type] = p.value, o), {});

const MODELS = (await readJSON('state.json', {})).models || {};
const TKS = Object.keys(MODELS);
const SECTIONS = 'world news, politics, science, technology, markets and business, crime, health, culture, sport, religion, tabloid, opinion, local news, law, education, weather and environment';
const PREMISE = 'THE GREAT LEAK. A super-hack has made public everything every person on Earth ever did on a computer or phone: every search, message, purchase, draft, location and file, for everyone, searchable by anyone.';
const RULES = [
  'Rules:',
  '- No real people. Use invented names, or roles such as "a prime minister", "a famous actor", "a bishop".',
  '- No real news outlets. Each headline comes from an outlet you invent, with its kind in brackets, e.g. "The Morning Ledger (London tabloid)". You may reuse outlets that already appeared.',
  '- No real companies accused of anything. Use invented names or roles such as "the largest search company".',
  '- Your three headlines come from three different sections, and none repeats a story already told. Follow up earlier stories when it makes sense.'
].join('\n');

let COST = 0;
async function call(modelId, system, user, plain = false) {
  if (MOCK) return { text: JSON.stringify({ headlines: [1, 2, 3].map(i => ({ outlet: 'The Mock Times (tabloid)', section: ['crime', 'science', 'sport'][i - 1], headline: 'Headline ' + i, dek: 'A line.' })) }) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Great Leak' },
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

const S = await readJSON(`${DIR}/state.json`, null) || { started: NOW.toISOString(), seed: Date.now() % 2147483647, issues: [], cost_usd: 0 };
const w = warsaw(NOW), today = `${w.year}-${w.month}-${w.day}`;
if (!FORCE && Number(w.hour) < HOUR) { log('before', HOUR + ':00 Warsaw'); process.exit(0); }

// today's order: the models that have not written today, shuffled by a seed drawn from the date
const done = new Set(S.issues.filter(i => i.date === today).map(i => i.tk));
let s = [...today].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483647, S.seed);
const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
const order = [...TKS]; for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
const todo = order.filter(t => !done.has(t));
if (!todo.length) { log('today is out'); process.exit(0); }

let failed = 0;
for (const tk of todo) {
  const n = S.issues.length + 1;
  const when = n === 1 ? 'Day 1: the first 24 hours after the leak' : `Day ${n} after the leak`;
  const before = S.issues.slice(-40).flatMap(i => i.headlines.map(h => `[Day ${i.n}] ${h.outlet} · ${h.section}: ${h.headline}`));
  const c0 = COST;
  let a = null, last = '';
  for (let i = 0; i < 4 && !a; i++) {
    try {
      const r = await call(MODELS[tk], 'You are one of ten AI models writing, in turn, the world\'s front pages day by day after a catastrophe. Write as newsrooms would: concrete, specific, varied in tone. Reply only with the JSON asked for, in English.', [
        PREMISE, '', RULES, '',
        before.length ? 'HEADLINES SO FAR:\n' + before.join('\n') : 'This is the first issue. Nothing has been written yet.', '',
        `TODAY: ${when}. Write three headlines from three different sections (choose from: ${SECTIONS}).`,
        '{"headlines":[{"outlet":"invented name (kind)","section":"section","headline":"at most 16 words","dek":"one line under it, at most 22 words"},{...},{...}]}'
      ].join('\n'), i > 1);
      const p = parse(r.text); if (p?.headlines?.length >= 3) a = p; else last = (r.finish === 'content_filter' ? 'blocked: ' : 'unreadable: ') + r.text.slice(0, 160);
    } catch (e) { last = e.message; }
  }
  if (!a) { log(tk, 'failed', last); failed++; continue; }   // retried at the next run today
  S.issues.push({ n, date: today, tk, when, headlines: a.headlines.slice(0, 3).map(h => ({ outlet: String(h.outlet || ''), section: String(h.section || ''), headline: String(h.headline || ''), dek: String(h.dek || '') })), at: new Date().toISOString() });
  S.cost_usd = Math.round(((S.cost_usd || 0) + COST - c0) * 10000) / 10000;
  await writeJSON(`${DIR}/state.json`, S);
  log('issue', n, tk, a.headlines.slice(0, 3).map(h => h.headline).join(' | '), '$' + (COST - c0).toFixed(4));
}
delete S.queue; delete S.next;
await writeJSON(`${DIR}/state.json`, S);
if (failed) log(failed, 'model(s) failed, retried at the next run');
