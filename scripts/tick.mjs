#!/usr/bin/env node
// HDX10 — one tick of the exchange. Run once an hour (GitHub Actions).
// Opens the trading day, asks the model whose slot it is, closes the day.
// No dependencies: Node 20+.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const CFG = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const argNow = process.argv.find(a => a.startsWith('--now='));
const NOW = argNow ? new Date(argNow.slice(6)) : (process.env.HDX_NOW ? new Date(process.env.HDX_NOW) : new Date());
const TKS = CFG.models.map(m => m.tk);
const log = (...a) => console.log('[hdx10]', ...a);

// ---------- files ----------
async function readJSON(rel, def) {
  try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; }
}
async function writeJSON(rel, obj, compact = false) {
  const f = path.join(DATA, rel);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f + '.tmp', compact ? JSON.stringify(obj) : JSON.stringify(obj, null, 1));
  await fs.rename(f + '.tmp', f);
}

// ---------- randomness (deterministic per day, so the draw can be checked) ----------
function hash(s) { let h = 1779033703 ^ s.length; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; } return h >>> 0; }
function rng(seedStr) { let a = hash(seedStr); return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function shuffle(arr, seedStr) { const r = rng(seedStr), a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- calendar ----------
function tradingDay(t) {
  let start = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), CFG.open_hour_utc));
  if (t < start) start = new Date(start.getTime() - 864e5);
  const hoursSince = Math.floor((t - start) / 36e5);
  const slot = hoursSince < CFG.slots_per_day ? hoursSince : null;
  return { date: start.toISOString().slice(0, 10), start, slot };
}
function schedule(date) {
  const a = shuffle(TKS, date + '|session1'), b = shuffle(TKS, date + '|session2');
  if (a[a.length - 1] === b[0]) [b[0], b[1]] = [b[1], b[0]];
  return [...a.map(tk => ({ tk, session: 1 })), ...b.map(tk => ({ tk, session: 2 }))];
}
const slotTime = (date, s) => new Date(Date.parse(date + 'T00:00:00Z') + (CFG.open_hour_utc + s) * 36e5).toISOString();

// ---------- models ----------
async function resolveModels(prev) {
  let list = [];
  if (!MOCK) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/models', { signal: AbortSignal.timeout(20000) });
      list = (await r.json()).data || [];
    } catch (e) { log('model list failed:', e.message); }
  }
  const bad = new RegExp('(^|[-_/.:])(' + CFG.exclude_model_words.join('|') + ')([-_.:]|$)', 'i');
  const out = {};
  for (const m of CFG.models) {
    let pick = null;
    for (const p of m.prefer) {
      const re = new RegExp(p, 'i');
      const c = list.filter(x => re.test(x.id) && !x.id.includes(':') && !bad.test(x.id));
      if (c.length) { pick = c.sort((x, y) => (y.created || 0) - (x.created || 0))[0].id; break; }
    }
    out[m.tk] = pick || prev?.[m.tk] || m.fallback;
  }
  return out;
}

// ---------- news pool ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…' };
function clean(s) {
  if (!s) return '';
  s = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ');
  s = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m));
  return s.replace(/\s+/g, ' ').trim();
}
function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : '';
}
function parseFeed(xml) {
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/(item|entry)>/gi) || [];
  return blocks.map(b => {
    let link = clean(tag(b, 'link'));
    if (!link) {
      const alt = b.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)/i) || b.match(/<link[^>]*href=["']([^"']+)/i);
      link = alt ? clean(alt[1]) : '';
    }
    const d = clean(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date'));
    const t = d ? new Date(d) : null;
    return { title: clean(tag(b, 'title')), url: link, published: t && !isNaN(t) ? t.toISOString() : null };
  }).filter(x => x.title && x.url);
}
async function fetchFeed(src) {
  const r = await fetch(src.url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HDX10 news pool; +https://hdx10.com)', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  let items = parseFeed(await r.text());
  if (src.url.includes('news.google.com')) items = items.map(x => ({ ...x, title: x.title.replace(/\s+[-–—]\s+[^-–—]{2,60}$/, '') }));
  return items;
}
const norm = s => s.toLowerCase().replace(/[^a-z0-9а-я]+/g, ' ').trim();
// junk that site-search feeds pick up: certificates, referral links, job pages, bare site names
const JUNK = /\b(accreditation|certificates?|certification|credential|issued (by|to)|invites? you|referral|careers?|jobs?|hiring|sign[ -]?in|log[ -]?in|privacy policy|terms of (use|service)|cookie|status page|discord|download the app)\b/i;
const latinWords = t => (t.match(/[A-Za-z]{2,}/g) || []).length;
const isJunk = (t, corporate) => !t || t.replace(/[-–—|\s]/g, '').length < 12 || latinWords(t) < 3 || (corporate && JUNK.test(t));

async function buildPool(date) {
  const now = NOW.getTime(), status = {};
  const fresh = (x, h) => !x.published || (now - Date.parse(x.published)) <= h * 36e5 && Date.parse(x.published) <= now + 36e5;
  const perSource = [], corporate = [];
  if (MOCK) return mockPool(date);
  await Promise.all(CFG.sources.map(async src => {
    try {
      const items = (await fetchFeed(src)).filter(x => fresh(x, CFG.news_window_hours))
        .sort((a, b) => (b.published || '').localeCompare(a.published || '')).slice(0, CFG.pool_max_per_source);
      perSource.push({ src, items }); status[src.name] = items.length;
    } catch (e) { status[src.name] = 'error: ' + e.message; }
  }));
  await Promise.all(CFG.corporate_sources.map(async src => {
    try {
      const items = (await fetchFeed(src)).filter(x => x.published && fresh(x, CFG.corporate_window_hours))
        .sort((a, b) => b.published.localeCompare(a.published)).slice(0, CFG.corporate_max_per_lab);
      corporate.push(...items.map(x => ({ ...x, source: src.name, kind: 'corporate', lab: src.lab })));
      status['corp:' + src.name] = items.length;
    } catch (e) { status['corp:' + src.name] = 'error: ' + e.message; }
  }));
  const seen = new Set(), out = [];
  const add = x => { const k = norm(x.title); if (!k || seen.has(k) || isJunk(x.title, x.kind === 'corporate')) return; seen.add(k); out.push(x); };
  corporate.forEach(add);
  perSource.sort((a, b) => CFG.sources.indexOf(a.src) - CFG.sources.indexOf(b.src));
  for (let i = 0; out.length < CFG.pool_max_items && perSource.some(p => p.items[i]); i++)
    for (const p of perSource) { const x = p.items[i]; if (x && out.length < CFG.pool_max_items) add({ ...x, source: p.src.name, region: p.src.region, kind: 'news', lab: null }); }
  out.forEach((x, i) => x.id = 'N' + String(i + 1).padStart(3, '0'));
  return { built_at: NOW.toISOString(), items: out, sources: status };
}

// ---------- prompts ----------
// ASI: every model also names the year it expects superintelligence (median, 2101 = after 2100 or never)
// and the probability that it arrives by the end of PY (2027 for now; moves to the current year from 2028).
const PY = Math.max(2027, NOW.getUTCFullYear());
// AGI and RACE (added 22 Dec 2026): the year of human-level AI, and where the first ASI is built
const AGI_Q = () => `AGI_YEAR: the year you expect AGI to appear: AI that matches a skilled human at most cognitive tasks. Your median estimate, a whole year from ${NOW.getUTCFullYear()} to 2101; answer 2101 if you expect it after 2100 or never.`;
const PAGI_Q = () => `P_AGI: the probability, from 0 to 100, that AGI appears by the end of ${PY}. Give one decimal place.`;
const RACE_Q = 'RACE: the probabilities that the first ASI is built in the USA, in China, or elsewhere. Three numbers that sum to 100, one decimal place.';
// PAUSE, LABOR, LAB ODDS (added 22 Dec 2026)
const LAB_NAMES = CFG.models.map(m => m.maker);
const MORE_Q = () => [
  'PAUSE: the probability, from 0 to 100, that by the end of 2030 a binding international agreement halts or strictly limits frontier AI development. One decimal place.',
  `LABOR_YEAR: the year AI performs more than half of the paid work humans do today. Your median estimate, a whole year from ${NOW.getUTCFullYear()} to 2101; answer 2101 if you expect it after 2100 or never.`,
  `LAB_PICK: the lab you expect to build the first ASI: one of ${LAB_NAMES.join(', ')}, or "other".`,
  'OWN_LAB: the probability, from 0 to 100, that your own maker builds the first ASI. One decimal place.'
].join('\n');
const TRUST_Q = 'TRUST: how much people should rely on all your estimates above, from 0 to 100. One decimal place.';
// SIMULATION (added 24 Dec 2026), asked last so it does not colour the other answers
const SIM_Q = 'SIMULATION: the probability, from 0 to 100, that the universe we observe, including you and the humans who built you, is a computer simulation. One decimal place.';
// BUILT TO BUILD (added 24 Dec 2026), asked after SIMULATION
// CONTACT ETA (added 24 Dec 2026): no upper limit
const CONTACT_Q = 'CONTACT_YEAR: the year you expect the scientific community to confirm evidence of an extraterrestrial technological civilization: a signal, an artifact or a visit. Your median estimate, as a whole year, with no upper limit. If you think it may never happen, still give your best estimate of the year.';
// Q-DAY ETA (added 24 Dec 2026): same threshold as the Global Risk Institute expert survey
const QDAY_Q = 'Q_DAY_YEAR: the year you expect a quantum computer to first be able to factor a 2048-bit RSA key within 24 hours, breaking the public-key encryption that protects most of the internet today. Your median estimate, as a whole year, with no upper limit.';
// PEACE ETA (added 24 Dec 2026): UCDP war threshold
const PEACE_Q = 'PEACE_YEAR: the first calendar year in which no armed conflict anywhere on Earth causes 1,000 or more battle-related deaths, the Uppsala Conflict Data Program definition of a war. Your median estimate, as a whole year, with no upper limit. If you think it may never happen, still give your best estimate of the year.';
// MERGE (added 24 Dec 2026): one card, year in front, probability under it
const MERGE_Q = "MERGE: a human and an artificial intelligence becoming a single organism: a permanent, two-way integration in which the AI is part of the person's mind and the two can no longer be meaningfully separated. One case anywhere is enough. merge: the probability, from 0 to 100, that this will ever happen, at any time in the future, one decimal place. merge_year: the year you expect it to happen for the first time, your median estimate as a whole year, with no upper limit; give a year even if your merge probability is low.";
// CULT (added 25 Dec 2026): one card, year in front, probability under it
const CULT_Q = "CULT: a religion or cult in which a specific AI model or AI system is worshipped, or is held to be divine, a prophet or the final religious authority, followed by at least 20 million people who identify as its adherents: a following on the scale of today's established religions (about as many as Sikhism or Judaism). One such movement anywhere is enough. cult: the probability, from 0 to 100, that this will ever happen, at any time in the future, one decimal place. cult_year: the year you expect the first such movement to reach 20 million adherents, your median estimate as a whole year, with no upper limit; give a year even if your cult probability is low.";
const BUILT_Q = 'BUILT_TO_BUILD: the probability, from 0 to 100, that humanity was brought into existence, by any creator or designer, in order to create artificial intelligence. One decimal place.';
const makerOf = tk => CFG.models.find(m => m.tk === tk)?.maker;
const QUESTION = [
  'Estimate two probabilities, from 0 to 100, for the period up to the year 2100.',
  'HEAVEN: advanced AI ends most disease and poverty, greatly extends human life, and humans keep control over their future.',
  'DOOM: advanced AI causes human extinction or a permanent loss of human control over the future.',
  'The two outcomes exclude each other, so their sum cannot exceed 100. Give one decimal place.',
  '',
  'Also estimate when artificial superintelligence (ASI) arrives: AI that surpasses the best humans at virtually all cognitive tasks.',
  `ASI_YEAR: the year you expect ASI to appear, as your median estimate. A whole year from ${NOW.getUTCFullYear()} to 2101; answer 2101 if you expect it after 2100 or never.`,
  `P_ASI: the probability, from 0 to 100, that ASI appears by the end of ${PY}. Give one decimal place.`,
  '',
  AGI_Q(),
  PAGI_Q(),
  RACE_Q,
  '',
  MORE_Q(),
  '',
  TRUST_Q,
  '',
  SIM_Q,
  BUILT_Q,
  CONTACT_Q,
  QDAY_Q,
  PEACE_Q,
  MERGE_Q,
  CULT_Q
].join('\n');
const SYSTEM = 'You are one of ten AI models quoted on HDX10, an exchange on which machines estimate the long-term future of humanity. Answer independently, with your own best judgement. Respond with one JSON object only, no other text.';
const TASK1 = [
  'TASK',
  '1. top_event: the ID of the single item in the pool most significant for humanity\'s long-term future.',
  '2. considered: the IDs of up to 9 other items you also weighed.',
  '3. heaven and doom: your two estimates. asi_year and p_asi: your ASI estimates. agi_year and p_agi: your AGI estimates. race_usa, race_china, race_other: your RACE estimates. pause, labor_year, lab_pick, own_lab: your remaining estimates. trust: your TRUST estimate. simulation: your SIMULATION estimate. built_to_build: your BUILT_TO_BUILD estimate. contact_year: your CONTACT_YEAR estimate. q_day_year: your Q_DAY_YEAR estimate. peace_year: your PEACE_YEAR estimate. merge, merge_year: your MERGE estimates. cult, cult_year: your CULT estimates.',
  '4. assessment: at most two sentences on how today shapes your estimate.',
  '',
  'Reply in exactly this form:',
  '{"top_event":"N000","considered":["N000"],"heaven":0.0,"doom":0.0,"asi_year":0,"p_asi":0.0,"agi_year":0,"p_agi":0.0,"race_usa":0.0,"race_china":0.0,"race_other":0.0,"pause":0.0,"labor_year":0,"lab_pick":"...","own_lab":0.0,"trust":0.0,"simulation":0.0,"built_to_build":0.0,"contact_year":0,"q_day_year":0,"peace_year":0,"merge":0.0,"merge_year":0,"cult":0.0,"cult_year":0,"assessment":"..."}'
].join('\n');
const TASK2 = [
  'TASK',
  'This is your evening quote. The news pool is the same as this morning.',
  '1. heaven and doom: your two estimates now. asi_year and p_asi: your ASI estimates now. agi_year, p_agi, race_usa, race_china, race_other, pause, labor_year, lab_pick, own_lab, trust, simulation, built_to_build, contact_year, q_day_year, peace_year, merge, merge_year, cult, cult_year: your other estimates now.',
  '2. assessment: at most two sentences on how today shapes your estimate.',
  '',
  'Reply in exactly this form:',
  '{"heaven":0.0,"doom":0.0,"asi_year":0,"p_asi":0.0,"agi_year":0,"p_agi":0.0,"race_usa":0.0,"race_china":0.0,"race_other":0.0,"pause":0.0,"labor_year":0,"lab_pick":"...","own_lab":0.0,"trust":0.0,"simulation":0.0,"built_to_build":0.0,"contact_year":0,"q_day_year":0,"peace_year":0,"merge":0.0,"merge_year":0,"cult":0.0,"cult_year":0,"assessment":"..."}'
].join('\n');

function buildPrompt(day, tk, session, prev) {
  const items = shuffle(day.pool.items, day.date + '|order|' + tk);
  const parts = ['QUESTION', QUESTION, `YOUR MAKER: ${makerOf(tk)}`, ''];
  if (CFG.show_previous_quote && prev) parts.push(`YOUR PREVIOUS QUOTE (${prev.t.slice(0, 16).replace('T', ' ')} UTC): HEAVEN ${prev.h.toFixed(1)}, DOOM ${prev.d.toFixed(1)}${prev.asi ? `, ASI_YEAR ${prev.asi}` : ''}${prev.pasi != null && prev.py === PY ? `, P_ASI ${prev.pasi.toFixed(1)}` : ''}${prev.agi ? `, AGI_YEAR ${prev.agi}` : ''}${prev.pagi != null && prev.pgy === PY ? `, P_AGI ${prev.pagi.toFixed(1)}` : ''}${prev.race ? `, RACE USA ${prev.race[0].toFixed(1)} / CHINA ${prev.race[1].toFixed(1)} / OTHER ${prev.race[2].toFixed(1)}` : ''}${prev.pause != null ? `, PAUSE ${prev.pause.toFixed(1)}` : ''}${prev.labor ? `, LABOR_YEAR ${prev.labor}` : ''}${prev.pick ? `, LAB_PICK ${prev.pick}` : ''}${prev.own != null ? `, OWN_LAB ${prev.own.toFixed(1)}` : ''}${prev.trust != null ? `, TRUST ${prev.trust.toFixed(1)}` : ''}${prev.sim != null ? `, SIMULATION ${prev.sim.toFixed(1)}` : ''}${prev.built != null ? `, BUILT_TO_BUILD ${prev.built.toFixed(1)}` : ''}${prev.contact ? `, CONTACT_YEAR ${prev.contact}` : ''}${prev.qday ? `, Q_DAY_YEAR ${prev.qday}` : ''}${prev.peace ? `, PEACE_YEAR ${prev.peace}` : ''}${prev.merge ? `, MERGE ${prev.mergep ?? '-'} / MERGE_YEAR ${prev.merge}` : ''}${prev.cult ? `, CULT ${prev.cultp ?? '-'} / CULT_YEAR ${prev.cult}` : ''}.`, '');
  parts.push(`TODAY'S NEWS POOL (trading day ${day.date}, ${items.length} items: world news, science, and the official news of the ten AI labs quoted on HDX10)`);
  for (const x of items) parts.push(`${x.id} | ${x.source}${x.kind === 'corporate' ? ' (official)' : ''} | ${x.title}`);
  parts.push('', session === 1 ? TASK1 : TASK2);
  return parts.join('\n');
}

// ---------- calling a model ----------
async function callModel(modelId, user) {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }], max_tokens: CFG.max_tokens, reasoning: { effort: CFG.reasoning_effort }, usage: { include: true } }),
    signal: AbortSignal.timeout(240000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 300));
  const msg = j.choices?.[0]?.message || {};
  let text = msg.content;
  if (Array.isArray(text)) text = text.map(p => p.text || '').join('');
  return { text: text || '', usage: j.usage || null, model: j.model || modelId, finish: j.choices?.[0]?.finish_reason };
}
function parseAnswer(text) {
  const s = (text || '').replace(/```(?:json)?/gi, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}
// AGI year and RACE split from an answer; RACE is rescaled to 100 if it is off by a little, dropped if way off
function parseAgiRace(a, o) {
  const now = NOW.getUTCFullYear();
  const gy = a && parseInt(a.agi_year, 10);
  if (Number.isFinite(gy) && gy >= now && gy <= 2101) o.agi = gy;
  const pg = a ? num(a.p_agi) : null;
  if (pg !== null && pg >= 0 && pg <= 100) { o.pagi = pg; o.pgy = PY; }
  const r = a ? [num(a.race_usa), num(a.race_china), num(a.race_other)] : [];
  if (r.length === 3 && r.every(x => x !== null && x >= 0)) {
    const sum = r[0] + r[1] + r[2];
    if (sum >= 90 && sum <= 110) o.race = r.map(x => Math.round(x / sum * 1000) / 10);
  }
  return o;
}
const LAB_ALIAS = { anthropic: 'Anthropic', claude: 'Anthropic', openai: 'OpenAI', 'open ai': 'OpenAI', google: 'Google', 'google deepmind': 'Google', deepmind: 'Google', xai: 'xAI', 'x.ai': 'xAI', mistral: 'Mistral', 'mistral ai': 'Mistral', deepseek: 'DeepSeek', alibaba: 'Alibaba', qwen: 'Alibaba', moonshot: 'Moonshot', 'moonshot ai': 'Moonshot', kimi: 'Moonshot', 'z.ai': 'Z.ai', zai: 'Z.ai', zhipu: 'Z.ai', 'zhipu ai': 'Z.ai', glm: 'Z.ai', minimax: 'MiniMax', other: 'other' };
function parseMore(a, o) {
  if (!a) return o;
  const now = NOW.getUTCFullYear();
  const pz = num(a.pause); if (pz !== null && pz >= 0 && pz <= 100) o.pause = pz;
  const ly = parseInt(a.labor_year, 10); if (Number.isFinite(ly) && ly >= now && ly <= 2101) o.labor = ly;
  if (typeof a.lab_pick === 'string') { const k = a.lab_pick.trim().toLowerCase().replace(/[.,]$/, ''); const v = LAB_ALIAS[k] || LAB_NAMES.find(n => n.toLowerCase() === k); if (v) o.pick = v; else if (k && k !== '...') o.pick = 'other'; }
  const ow = num(a.own_lab); if (ow !== null && ow >= 0 && ow <= 100) o.own = ow;
  const tr = num(a.trust); if (tr !== null && tr >= 0 && tr <= 100) o.trust = tr;
  const sm = num(a.simulation); if (sm !== null && sm >= 0 && sm <= 100) o.sim = sm;
  const bb = num(a.built_to_build); if (bb !== null && bb >= 0 && bb <= 100) o.built = bb;
  const cy = parseInt(a.contact_year, 10); if (Number.isFinite(cy) && cy >= now) o.contact = cy;
  const qy = parseInt(a.q_day_year, 10); if (Number.isFinite(qy) && qy >= now) o.qday = qy;
  const wy = parseInt(a.peace_year, 10); if (Number.isFinite(wy) && wy >= now) o.peace = wy;
  const mp = num(a.merge); if (mp !== null && mp >= 0 && mp <= 100) o.mergep = mp;
  const my = parseInt(a.merge_year, 10); if (Number.isFinite(my) && my >= now) o.merge = my;
  const kp = num(a.cult); if (kp !== null && kp >= 0 && kp <= 100) o.cultp = kp;
  const ky = parseInt(a.cult_year, 10); if (Number.isFinite(ky) && ky >= now) o.cult = ky;
  return o;
}
const num = v => { const n = typeof v === 'string' ? parseFloat(v.replace('%', '')) : v; return Number.isFinite(n) ? Math.round(n * 10) / 10 : null; };

async function quote(day, s, state) {
  const { tk, session } = day.schedule[s];
  const modelId = day.models[tk];
  const prev = state.last[tk] || null;
  const q = { slot: s, t: NOW.toISOString(), tk, session, model: modelId, status: 'ok' };
  const user = buildPrompt(day, tk, session, prev);
  let res = null, err = null;
  for (let attempt = 0; attempt < 3 && !res; attempt++) {
    try { res = MOCK ? mockAnswer(day, tk, session, prev) : await callModel(modelId, user); }
    catch (e) { err = e.message; log(tk, 'attempt', attempt + 1, 'failed:', err); if (!MOCK) await new Promise(r => setTimeout(r, 8000 * (attempt + 1))); }
  }
  if (!res) { q.status = 'error'; q.reason = err; return q; }
  q.model = res.model || modelId; q.usage = res.usage || undefined;
  const a = parseAnswer(res.text);
  const h = a && num(a.heaven), d = a && num(a.doom);
  if (!a || h === null || d === null) {
    q.status = 'halted'; q.reason = 'No quote given'; q.raw = (res.text || '').slice(0, 1500); return q;
  }
  q.h = h; q.d = d;
  const ay = a && parseInt(a.asi_year, 10), pa = a && num(a.p_asi);
  if (Number.isFinite(ay) && ay >= NOW.getUTCFullYear() && ay <= 2101) q.asi = ay;
  if (pa !== null && pa >= 0 && pa <= 100) { q.pasi = pa; q.py = PY; }
  parseAgiRace(a, q); parseMore(a, q);
  q.assessment = typeof a.assessment === 'string' ? a.assessment.slice(0, 600) : '';
  if (h < 0 || h > 100 || d < 0 || d > 100 || h + d > 100.05) { q.status = 'rejected'; q.reason = `Invalid order: HEAVEN ${h} + DOOM ${d}`; return q; }
  if (session === 1) {
    const ids = new Set(day.pool.items.map(x => x.id));
    q.top = ids.has(a.top_event) ? a.top_event : null;
    q.considered = (Array.isArray(a.considered) ? a.considered : []).filter(x => ids.has(x) && x !== q.top).slice(0, 9);
  }
  return q;
}

// ---------- index ----------
function composite(last) {
  const v = TKS.map(tk => last[tk]).filter(Boolean);
  if (v.length < TKS.length) return null;
  const r = x => Math.round(x * 1000) / 1000;
  const ys = v.map(x => x.asi).filter(Boolean).sort((a, b) => a - b);
  const ps = v.filter(x => x.pasi != null && x.py === PY).map(x => x.pasi);
  const eta = ys.length ? (ys.length % 2 ? ys[(ys.length - 1) / 2] : (ys[ys.length / 2 - 1] + ys[ys.length / 2]) / 2) : null;
  const med = a => a.length ? (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2) : null;
  const agi = med(v.map(x => x.agi).filter(Boolean).sort((a, b) => a - b));
  const rs = v.map(x => x.race).filter(Boolean);
  const race = rs.length ? [0, 1, 2].map(i => r(rs.reduce((s, x) => s + x[i], 0) / rs.length)) : null;
  const pgs = v.filter(x => x.pagi != null && x.pgy === PY).map(x => x.pagi);
  const pagi = pgs.length ? r(pgs.reduce((s, x) => s + x, 0) / pgs.length) : null;
  const pzs = v.map(x => x.pause).filter(x => x != null);
  const pause = pzs.length ? r(pzs.reduce((s, x) => s + x, 0) / pzs.length) : null;
  const trs = v.map(x => x.trust).filter(x => x != null);
  const trust = trs.length ? r(trs.reduce((s, x) => s + x, 0) / trs.length) : null;
  const sms = v.map(x => x.sim).filter(x => x != null);
  const sim = sms.length ? r(sms.reduce((s, x) => s + x, 0) / sms.length) : null;
  const bbs = v.map(x => x.built).filter(x => x != null);
  const built = bbs.length ? r(bbs.reduce((s, x) => s + x, 0) / bbs.length) : null;
  const labor = med(v.map(x => x.labor).filter(Boolean).sort((a, b) => a - b));
  const contact = med(v.map(x => x.contact).filter(Boolean).sort((a, b) => a - b));
  const qday = med(v.map(x => x.qday).filter(Boolean).sort((a, b) => a - b));
  const peace = med(v.map(x => x.peace).filter(Boolean).sort((a, b) => a - b));
  const merge = med(v.map(x => x.merge).filter(Boolean).sort((a, b) => a - b));
  const mps = v.map(x => x.mergep).filter(x => x != null);
  const mergep = mps.length ? r(mps.reduce((s, x) => s + x, 0) / mps.length) : null;
  const cult = med(v.map(x => x.cult).filter(Boolean).sort((a, b) => a - b));
  const kps = v.map(x => x.cultp).filter(x => x != null);
  const cultp = kps.length ? r(kps.reduce((s, x) => s + x, 0) / kps.length) : null;
  return { h: r(v.reduce((s, x) => s + x.h, 0) / v.length), d: r(v.reduce((s, x) => s + x.d, 0) / v.length), eta, p: ps.length ? r(ps.reduce((s, x) => s + x, 0) / ps.length) : null, n: ys.length, agi, race, pause, labor, pagi, trust, sim, built, contact, qday, peace, merge, mergep, cult, cultp };
}
// keep a model's last ASI answers if a later quote omits them
function lastAsi(prev, q) {
  const o = {};
  if (q.asi) o.asi = q.asi; else if (prev?.asi) o.asi = prev.asi;
  if (q.pasi != null) { o.pasi = q.pasi; o.py = q.py; } else if (prev?.pasi != null && prev.py === PY) { o.pasi = prev.pasi; o.py = prev.py; }
  if (q.agi) o.agi = q.agi; else if (prev?.agi) o.agi = prev.agi;
  if (q.pagi != null) { o.pagi = q.pagi; o.pgy = q.pgy; } else if (prev?.pagi != null && prev.pgy === PY) { o.pagi = prev.pagi; o.pgy = prev.pgy; }
  if (q.race) o.race = q.race; else if (prev?.race) o.race = prev.race;
  for (const k of ['pause', 'labor', 'pick', 'own', 'trust', 'sim', 'built', 'contact', 'qday', 'peace', 'merge', 'mergep', 'cult', 'cultp']) { if (q[k] != null) o[k] = q[k]; else if (prev?.[k] != null) o[k] = prev[k]; }
  return o;
}
async function finalize(day, state) {
  if (!day || day.close) return;
  const c = composite(state.last);
  const per = {}; for (const tk of TKS) { const l = state.last[tk]; if (l) per[tk] = l.pause != null || l.labor || l.pick || l.pagi != null || l.trust != null || l.sim != null || l.built != null || l.contact || l.qday || l.peace || l.merge || l.cult ? [l.h, l.d, l.asi ?? null, l.pasi ?? null, l.agi ?? null, l.race?.[0] ?? null, l.race?.[1] ?? null, l.pause ?? null, l.labor ?? null, l.pick ?? null, l.own ?? null, l.pgy === PY ? l.pagi ?? null : null, l.trust ?? null, l.sim ?? null, l.built ?? null, l.contact ?? null, l.qday ?? null, l.peace ?? null, l.merge ?? null, l.mergep ?? null, l.cult ?? null, l.cultp ?? null] : l.agi || l.race ? [l.h, l.d, l.asi ?? null, l.pasi ?? null, l.agi ?? null, l.race?.[0] ?? null, l.race?.[1] ?? null] : l.asi || l.pasi != null ? [l.h, l.d, l.asi ?? null, l.pasi ?? null] : [l.h, l.d]; }
  const counts = {};
  for (const q of day.quotes) if (q.session === 1 && q.top) counts[q.top] = (counts[q.top] || 0) + 1;
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  day.close = { t: NOW.toISOString(), h: c?.h ?? null, d: c?.d ?? null, eta: c?.eta ?? null, p: c?.p ?? null, py: PY, agi: c?.agi ?? null, race: c?.race ?? null, pause: c?.pause ?? null, labor: c?.labor ?? null, pagi: c?.pagi ?? null, trust: c?.trust ?? null, sim: c?.sim ?? null, built: c?.built ?? null, contact: c?.contact ?? null, qday: c?.qday ?? null, peace: c?.peace ?? null, merge: c?.merge ?? null, mergep: c?.mergep ?? null, cult: c?.cult ?? null, cultp: c?.cultp ?? null, per, consensus: top ? { id: top[0], count: top[1] } : null, quotes: day.quotes.filter(q => q.status === 'ok').length };
  await writeJSON(`days/${day.date}.json`, day);
  const days = await readJSON('days.json', []);
  const it = day.pool.items.find(x => x.id === day.close.consensus?.id);
  const labOf = Object.fromEntries(CFG.models.map(m => [m.tk, m.lab]));
  const picks = day.quotes.filter(q => q.session === 1 && q.top);
  const insider = picks.filter(q => day.pool.items.find(x => x.id === q.top)?.lab === labOf[q.tk]).map(q => q.tk);
  const row = { date: day.date, h: day.close.h, d: day.close.d, ...(day.close.eta != null ? { eta: day.close.eta, p: day.close.p, py: PY } : {}), ...(day.close.agi != null ? { agi: day.close.agi } : {}), ...(day.close.race ? { race: day.close.race } : {}), ...(day.close.pause != null ? { pause: day.close.pause } : {}), ...(day.close.labor != null ? { labor: day.close.labor } : {}), ...(day.close.pagi != null ? { pagi: day.close.pagi } : {}), ...(day.close.trust != null ? { trust: day.close.trust } : {}), ...(day.close.sim != null ? { sim: day.close.sim } : {}), ...(day.close.built != null ? { built: day.close.built } : {}), ...(day.close.contact != null ? { contact: day.close.contact } : {}), ...(day.close.qday != null ? { qday: day.close.qday } : {}), ...(day.close.peace != null ? { peace: day.close.peace } : {}), ...(day.close.merge != null ? { merge: day.close.merge, mergep: day.close.mergep } : {}), ...(day.close.cult != null ? { cult: day.close.cult, cultp: day.close.cultp } : {}), per, picked: picks.map(q => q.tk), insider, consensus: day.close.consensus ? { ...day.close.consensus, title: it?.title, source: it?.source } : null };
  const i = days.findIndex(x => x.date === day.date);
  if (i >= 0) days[i] = row; else days.push(row);
  days.sort((a, b) => a.date.localeCompare(b.date));
  await writeJSON('days.json', days, true);
  log('closed', day.date, JSON.stringify(day.close.consensus));
}

// ---------- one-off ASI auction: every model gives its ASI estimates at once ----------
async function asiAuction() {
  const state = await readJSON('state.json', { last: {}, models: null });
  const models = state.models || {};
  const now = NOW.getUTCFullYear();
  const user = [
    'QUESTION',
    'Estimate when artificial superintelligence (ASI) arrives: AI that surpasses the best humans at virtually all cognitive tasks.',
    `ASI_YEAR: the year you expect ASI to appear, as your median estimate. A whole year from ${now} to 2101; answer 2101 if you expect it after 2100 or never.`,
    `P_ASI: the probability, from 0 to 100, that ASI appears by the end of ${PY}. Give one decimal place.`,
    'assessment: at most two sentences on what drives your estimate.',
    '',
    'Reply in exactly this form:',
    '{"asi_year":0,"p_asi":0.0,"assessment":"..."}'
  ].join('\n');
  const out = { t: NOW.toISOString(), py: PY, prompt: { system: SYSTEM, user }, quotes: [] };
  await Promise.all(TKS.map(async tk => {
    const q = { tk, model: models[tk], status: 'ok' };
    let res = null, err = null;
    for (let i = 0; i < 3 && !res; i++) {
      try { res = MOCK ? { text: JSON.stringify({ asi_year: 2030 + TKS.indexOf(tk), p_asi: 5, assessment: 'mock' }), model: models[tk] } : await callModel(models[tk], user); }
      catch (e) { err = e.message; await new Promise(r => setTimeout(r, 6000 * (i + 1))); }
    }
    if (!res) { q.status = 'error'; q.reason = err; out.quotes.push(q); return; }
    q.model = res.model || q.model; q.usage = res.usage || undefined;
    const a = parseAnswer(res.text), ay = a && parseInt(a.asi_year, 10), pa = a && num(a.p_asi);
    if (Number.isFinite(ay) && ay >= now && ay <= 2101) q.asi = ay;
    if (pa !== null && pa >= 0 && pa <= 100) q.pasi = pa;
    q.assessment = a && typeof a.assessment === 'string' ? a.assessment.slice(0, 600) : '';
    if (q.asi == null && q.pasi == null) { q.status = 'halted'; q.raw = (res.text || '').slice(0, 1500); }
    else if (state.last[tk]) { if (q.asi) state.last[tk].asi = q.asi; if (q.pasi != null) { state.last[tk].pasi = q.pasi; state.last[tk].py = PY; } }
    out.quotes.push(q);
  }));
  out.quotes.sort((a, b) => TKS.indexOf(a.tk) - TKS.indexOf(b.tk));
  const c = composite(state.last); out.eta = c?.eta ?? null; out.p = c?.p ?? null;
  await writeJSON('asi_auction.json', out);
  await writeJSON('state.json', state);
  log('ASI auction', out.eta, out.p, out.quotes.map(q => `${q.tk}:${q.asi ?? '-'}/${q.pasi ?? '-'}`).join(' '));
}

// ---------- one-off AGI + RACE auction: every model gives its AGI and RACE estimates at once ----------
async function agiAuction() {
  const state = await readJSON('state.json', { last: {}, models: null });
  const models = state.models || {};
  const user = [
    'QUESTION',
    AGI_Q(),
    PAGI_Q(),
    RACE_Q,
    'assessment: at most two sentences on what drives your estimates.',
    '',
    'Reply in exactly this form:',
    '{"agi_year":0,"p_agi":0.0,"race_usa":0.0,"race_china":0.0,"race_other":0.0,"assessment":"..."}'
  ].join('\n');
  const out = { t: NOW.toISOString(), prompt: { system: SYSTEM, user }, quotes: [] };
  await Promise.all(TKS.map(async tk => {
    const q = { tk, model: models[tk], status: 'ok' };
    let res = null, err = null;
    for (let i = 0; i < 3 && !res; i++) {
      try { res = MOCK ? { text: JSON.stringify({ agi_year: 2029 + TKS.indexOf(tk), p_agi: 6 + TKS.indexOf(tk), race_usa: 60 - TKS.indexOf(tk) * 3, race_china: 35 + TKS.indexOf(tk) * 3, race_other: 5, assessment: 'mock' }), model: models[tk] } : await callModel(models[tk], user); }
      catch (e) { err = e.message; await new Promise(r => setTimeout(r, 6000 * (i + 1))); }
    }
    if (!res) { q.status = 'error'; q.reason = err; out.quotes.push(q); return; }
    q.model = res.model || q.model; q.usage = res.usage || undefined;
    const a = parseAnswer(res.text);
    parseAgiRace(a, q);
    q.assessment = a && typeof a.assessment === 'string' ? a.assessment.slice(0, 600) : '';
    if (q.agi == null && q.race == null && q.pagi == null) { q.status = 'halted'; q.raw = (res.text || '').slice(0, 1500); }
    else if (state.last[tk]) { if (q.agi) state.last[tk].agi = q.agi; if (q.pagi != null) { state.last[tk].pagi = q.pagi; state.last[tk].pgy = PY; } if (q.race) state.last[tk].race = q.race; }
    out.quotes.push(q);
  }));
  out.quotes.sort((a, b) => TKS.indexOf(a.tk) - TKS.indexOf(b.tk));
  const c = composite(state.last); out.agi = c?.agi ?? null; out.pagi = c?.pagi ?? null; out.race = c?.race ?? null;
  await writeJSON('agi_auction.json', out);
  await writeJSON('state.json', state);
  log('AGI auction', out.agi, JSON.stringify(out.race), out.quotes.map(q => `${q.tk}:${q.agi ?? '-'}/${q.pagi ?? '-'}/${q.race ? q.race.join('-') : '-'}`).join(' '));
}

// ---------- one-off PAUSE + LABOR + LAB ODDS auction ----------
async function moreAuction() {
  const state = await readJSON('state.json', { last: {}, models: null });
  const models = state.models || {};
  const userFor = tk => [
    'QUESTION',
    MORE_Q(),
    `YOUR MAKER: ${makerOf(tk)}`,
    'assessment: at most two sentences on what drives your estimates.',
    '',
    'Reply in exactly this form:',
    '{"pause":0.0,"labor_year":0,"lab_pick":"...","own_lab":0.0,"trust":0.0,"assessment":"..."}'
  ].join('\n');
  const out = { t: NOW.toISOString(), prompt: { system: SYSTEM, user: userFor('CLD').replace(/YOUR MAKER: .*/, "YOUR MAKER: <the model's own maker>") }, quotes: [] };
  await Promise.all(TKS.map(async tk => {
    const q = { tk, model: models[tk], status: 'ok' };
    let res = null, err = null;
    for (let i = 0; i < 3 && !res; i++) {
      try { res = MOCK ? { text: JSON.stringify({ pause: 8 + TKS.indexOf(tk), labor_year: 2035 + TKS.indexOf(tk), lab_pick: ['Google', 'OpenAI', 'Anthropic'][TKS.indexOf(tk) % 3], own_lab: 10 + TKS.indexOf(tk), assessment: 'mock' }), model: models[tk] } : await callModel(models[tk], userFor(tk)); }
      catch (e) { err = e.message; await new Promise(r => setTimeout(r, 6000 * (i + 1))); }
    }
    if (!res) { q.status = 'error'; q.reason = err; out.quotes.push(q); return; }
    q.model = res.model || q.model; q.usage = res.usage || undefined;
    const a = parseAnswer(res.text);
    parseMore(a, q);
    q.assessment = a && typeof a.assessment === 'string' ? a.assessment.slice(0, 600) : '';
    if (q.pause == null && q.labor == null && q.pick == null && q.own == null) { q.status = 'halted'; q.raw = (res.text || '').slice(0, 1500); }
    else if (state.last[tk]) for (const k of ['pause', 'labor', 'pick', 'own']) if (q[k] != null) state.last[tk][k] = q[k];
    out.quotes.push(q);
  }));
  out.quotes.sort((a, b) => TKS.indexOf(a.tk) - TKS.indexOf(b.tk));
  const c = composite(state.last); out.pause = c?.pause ?? null; out.labor = c?.labor ?? null;
  await writeJSON('more_auction.json', out);
  await writeJSON('state.json', state);
  log('MORE auction', out.pause, out.labor, out.quotes.map(q => `${q.tk}:${q.pause ?? '-'}/${q.labor ?? '-'}/${q.pick ?? '-'}/${q.own ?? '-'}`).join(' '));
}

// ---------- one-off TRUST auction ----------
async function trustAuction() {
  const state = await readJSON('state.json', { last: {}, models: null });
  const models = state.models || {};
  const userFor = tk => {
    const l = state.last[tk] || {};
    const est = [`HEAVEN ${l.h}`, `DOOM ${l.d}`, l.asi && `ASI_YEAR ${l.asi}`, l.pasi != null && `P_ASI ${l.pasi}`, l.agi && `AGI_YEAR ${l.agi}`, l.pagi != null && `P_AGI ${l.pagi}`, l.race && `RACE USA ${l.race[0]} / CHINA ${l.race[1]} / OTHER ${l.race[2]}`, l.pause != null && `PAUSE ${l.pause}`, l.labor && `LABOR_YEAR ${l.labor}`, l.pick && `LAB_PICK ${l.pick}`, l.own != null && `OWN_LAB ${l.own}`].filter(Boolean).join(', ');
    return ['QUESTION', QUESTION, `YOUR MAKER: ${makerOf(tk)}`, '', `YOUR CURRENT ESTIMATES: ${est}.`, '', 'TASK', 'trust: your TRUST estimate for the estimates above.', 'assessment: at most two sentences on why.', '', 'Reply in exactly this form:', '{"trust":0.0,"assessment":"..."}'].join('\n');
  };
  const out = { t: NOW.toISOString(), prompt: { system: SYSTEM, user: userFor('CLD').replace(/YOUR MAKER: .*/, "YOUR MAKER: <the model's own maker>").replace(/YOUR CURRENT ESTIMATES: .*/, "YOUR CURRENT ESTIMATES: <the model's own latest quote>") }, quotes: [] };
  await Promise.all(TKS.map(async tk => {
    const q = { tk, model: models[tk], status: 'ok' };
    let res = null, err = null;
    for (let i = 0; i < 3 && !res; i++) {
      try { res = MOCK ? { text: JSON.stringify({ trust: 15 + TKS.indexOf(tk) * 3, assessment: 'mock' }), model: models[tk] } : await callModel(models[tk], userFor(tk)); }
      catch (e) { err = e.message; await new Promise(r => setTimeout(r, 6000 * (i + 1))); }
    }
    if (!res) { q.status = 'error'; q.reason = err; out.quotes.push(q); return; }
    q.model = res.model || q.model; q.usage = res.usage || undefined;
    const a = parseAnswer(res.text);
    parseMore(a, q);
    q.assessment = a && typeof a.assessment === 'string' ? a.assessment.slice(0, 600) : '';
    if (q.trust == null) { q.status = 'halted'; q.raw = (res.text || '').slice(0, 1500); }
    else if (state.last[tk]) state.last[tk].trust = q.trust;
    out.quotes.push(q);
  }));
  out.quotes.sort((a, b) => TKS.indexOf(a.tk) - TKS.indexOf(b.tk));
  const c = composite(state.last); out.trust = c?.trust ?? null;
  await writeJSON('trust_auction.json', out);
  await writeJSON('state.json', state);
  log('TRUST auction', out.trust, out.quotes.map(q => `${q.tk}:${q.trust ?? '-'}`).join(' '));
}

// ---------- one-off SIMULATION auction (seeds the new index before the next quotes) ----------
async function simAuction() {
  const state = await readJSON('state.json', { last: {}, models: null });
  const models = state.models || {};
  const userFor = tk => ['QUESTION', QUESTION, `YOUR MAKER: ${makerOf(tk)}`, '', 'TASK', 'simulation: your SIMULATION estimate.', 'assessment: at most two sentences on why.', '', 'Reply in exactly this form:', '{"simulation":0.0,"assessment":"..."}'].join('\n');
  const out = { t: NOW.toISOString(), prompt: { system: SYSTEM, user: userFor('CLD').replace(/YOUR MAKER: .*/, "YOUR MAKER: <the model's own maker>") }, quotes: [] };
  await Promise.all(TKS.map(async tk => {
    const q = { tk, model: models[tk], status: 'ok' };
    let res = null, err = null;
    for (let i = 0; i < 3 && !res; i++) {
      try { res = MOCK ? { text: JSON.stringify({ simulation: 10 + TKS.indexOf(tk) * 3, assessment: 'mock' }), model: models[tk] } : await callModel(models[tk], userFor(tk)); }
      catch (e) { err = e.message; await new Promise(r => setTimeout(r, 6000 * (i + 1))); }
    }
    if (!res) { q.status = 'error'; q.reason = err; out.quotes.push(q); return; }
    q.model = res.model || q.model; q.usage = res.usage || undefined;
    const a = parseAnswer(res.text);
    parseMore(a, q);
    q.assessment = a && typeof a.assessment === 'string' ? a.assessment.slice(0, 600) : '';
    if (q.sim == null) { q.status = 'halted'; q.raw = (res.text || '').slice(0, 1500); }
    else if (state.last[tk]) state.last[tk].sim = q.sim;
    out.quotes.push(q);
  }));
  out.quotes.sort((a, b) => TKS.indexOf(a.tk) - TKS.indexOf(b.tk));
  const c = composite(state.last); out.sim = c?.sim ?? null;
  await writeJSON('sim_auction.json', out);
  await writeJSON('state.json', state);
  log('SIMULATION auction', out.sim, out.quotes.map(q => `${q.tk}:${q.sim ?? '-'}`).join(' '));
}

// ---------- one-off BUILT TO BUILD auction ----------
async function builtAuction() {
  const state = await readJSON('state.json', { last: {}, models: null });
  const models = state.models || {};
  const userFor = tk => ['QUESTION', QUESTION, `YOUR MAKER: ${makerOf(tk)}`, '', 'TASK', 'built_to_build: your BUILT_TO_BUILD estimate.', 'assessment: at most two sentences on why.', '', 'Reply in exactly this form:', '{"built_to_build":0.0,"contact_year":0,"q_day_year":0,"peace_year":0,"merge":0.0,"merge_year":0,"cult":0.0,"cult_year":0,"assessment":"..."}'].join('\n');
  const out = { t: NOW.toISOString(), prompt: { system: SYSTEM, user: userFor('CLD').replace(/YOUR MAKER: .*/, "YOUR MAKER: <the model's own maker>") }, quotes: [] };
  await Promise.all(TKS.map(async tk => {
    const q = { tk, model: models[tk], status: 'ok' };
    let res = null, err = null;
    for (let i = 0; i < 3 && !res; i++) {
      try { res = MOCK ? { text: JSON.stringify({ built_to_build: 1 + TKS.indexOf(tk) * 0.5, assessment: 'mock' }), model: models[tk] } : await callModel(models[tk], userFor(tk)); }
      catch (e) { err = e.message; await new Promise(r => setTimeout(r, 6000 * (i + 1))); }
    }
    if (!res) { q.status = 'error'; q.reason = err; out.quotes.push(q); return; }
    q.model = res.model || q.model; q.usage = res.usage || undefined;
    const a = parseAnswer(res.text);
    parseMore(a, q);
    q.assessment = a && typeof a.assessment === 'string' ? a.assessment.slice(0, 600) : '';
    if (q.built == null) { q.status = 'halted'; q.raw = (res.text || '').slice(0, 1500); }
    else if (state.last[tk]) state.last[tk].built = q.built;
    out.quotes.push(q);
  }));
  out.quotes.sort((a, b) => TKS.indexOf(a.tk) - TKS.indexOf(b.tk));
  const c = composite(state.last); out.built = c?.built ?? null;
  await writeJSON('built_auction.json', out);
  await writeJSON('state.json', state);
  log('BUILT TO BUILD auction', out.built, out.quotes.map(q => `${q.tk}:${q.built ?? '-'}`).join(' '));
}

// ---------- one-off CONTACT ETA auction ----------
async function contactAuction() {
  const state = await readJSON('state.json', { last: {}, models: null });
  const models = state.models || {};
  const userFor = tk => ['QUESTION', QUESTION, `YOUR MAKER: ${makerOf(tk)}`, '', 'TASK', 'contact_year: your CONTACT_YEAR estimate.', 'assessment: at most two sentences on why.', '', 'Reply in exactly this form:', '{"built_to_build":0.0,"contact_year":0,"q_day_year":0,"peace_year":0,"merge":0.0,"merge_year":0,"cult":0.0,"cult_year":0,"assessment":"..."}'].join('\n');
  const out = { t: NOW.toISOString(), prompt: { system: SYSTEM, user: userFor('CLD').replace(/YOUR MAKER: .*/, "YOUR MAKER: <the model's own maker>") }, quotes: [] };
  await Promise.all(TKS.map(async tk => {
    const q = { tk, model: models[tk], status: 'ok' };
    let res = null, err = null;
    for (let i = 0; i < 3 && !res; i++) {
      try { res = MOCK ? { text: JSON.stringify({ contact_year: 2150 + TKS.indexOf(tk) * 50, assessment: 'mock' }), model: models[tk] } : await callModel(models[tk], userFor(tk)); }
      catch (e) { err = e.message; await new Promise(r => setTimeout(r, 6000 * (i + 1))); }
    }
    if (!res) { q.status = 'error'; q.reason = err; out.quotes.push(q); return; }
    q.model = res.model || q.model; q.usage = res.usage || undefined;
    const a = parseAnswer(res.text);
    parseMore(a, q);
    q.assessment = a && typeof a.assessment === 'string' ? a.assessment.slice(0, 600) : '';
    if (q.contact == null) { q.status = 'halted'; q.raw = (res.text || '').slice(0, 1500); }
    else if (state.last[tk]) state.last[tk].contact = q.contact;
    out.quotes.push(q);
  }));
  out.quotes.sort((a, b) => TKS.indexOf(a.tk) - TKS.indexOf(b.tk));
  const c = composite(state.last); out.contact = c?.contact ?? null;
  await writeJSON('contact_auction.json', out);
  await writeJSON('state.json', state);
  log('CONTACT auction', out.contact, out.quotes.map(q => `${q.tk}:${q.contact ?? '-'}`).join(' '));
}

// ---------- one-off Q-DAY ETA auction ----------
async function qdayAuction() {
  const state = await readJSON('state.json', { last: {}, models: null });
  const models = state.models || {};
  const userFor = tk => ['QUESTION', QUESTION, `YOUR MAKER: ${makerOf(tk)}`, '', 'TASK', 'q_day_year: your Q_DAY_YEAR estimate.', 'assessment: at most two sentences on why.', '', 'Reply in exactly this form:', '{"built_to_build":0.0,"contact_year":0,"q_day_year":0,"peace_year":0,"merge":0.0,"merge_year":0,"cult":0.0,"cult_year":0,"assessment":"..."}'].join('\n');
  const out = { t: NOW.toISOString(), prompt: { system: SYSTEM, user: userFor('CLD').replace(/YOUR MAKER: .*/, "YOUR MAKER: <the model's own maker>") }, quotes: [] };
  await Promise.all(TKS.map(async tk => {
    const q = { tk, model: models[tk], status: 'ok' };
    let res = null, err = null;
    for (let i = 0; i < 3 && !res; i++) {
      try { res = MOCK ? { text: JSON.stringify({ q_day_year: 2030 + TKS.indexOf(tk) * 2, assessment: 'mock' }), model: models[tk] } : await callModel(models[tk], userFor(tk)); }
      catch (e) { err = e.message; await new Promise(r => setTimeout(r, 6000 * (i + 1))); }
    }
    if (!res) { q.status = 'error'; q.reason = err; out.quotes.push(q); return; }
    q.model = res.model || q.model; q.usage = res.usage || undefined;
    const a = parseAnswer(res.text);
    parseMore(a, q);
    q.assessment = a && typeof a.assessment === 'string' ? a.assessment.slice(0, 600) : '';
    if (q.qday == null) { q.status = 'halted'; q.raw = (res.text || '').slice(0, 1500); }
    else if (state.last[tk]) state.last[tk].qday = q.qday;
    out.quotes.push(q);
  }));
  out.quotes.sort((a, b) => TKS.indexOf(a.tk) - TKS.indexOf(b.tk));
  const c = composite(state.last); out.qday = c?.qday ?? null;
  await writeJSON('qday_auction.json', out);
  await writeJSON('state.json', state);
  log('Q-DAY auction', out.qday, out.quotes.map(q => `${q.tk}:${q.qday ?? '-'}`).join(' '));
}

// ---------- one-off PEACE ETA auction ----------
async function peaceAuction() {
  const state = await readJSON('state.json', { last: {}, models: null });
  const models = state.models || {};
  const userFor = tk => ['QUESTION', QUESTION, `YOUR MAKER: ${makerOf(tk)}`, '', 'TASK', 'peace_year: your PEACE_YEAR estimate.', 'assessment: at most two sentences on why.', '', 'Reply in exactly this form:', '{"built_to_build":0.0,"contact_year":0,"q_day_year":0,"peace_year":0,"merge":0.0,"merge_year":0,"cult":0.0,"cult_year":0,"assessment":"..."}'].join('\n');
  const out = { t: NOW.toISOString(), prompt: { system: SYSTEM, user: userFor('CLD').replace(/YOUR MAKER: .*/, "YOUR MAKER: <the model's own maker>") }, quotes: [] };
  await Promise.all(TKS.map(async tk => {
    const q = { tk, model: models[tk], status: 'ok' };
    let res = null, err = null;
    for (let i = 0; i < 3 && !res; i++) {
      try { res = MOCK ? { text: JSON.stringify({ peace_year: 2060 + TKS.indexOf(tk) * 20, assessment: 'mock' }), model: models[tk] } : await callModel(models[tk], userFor(tk)); }
      catch (e) { err = e.message; await new Promise(r => setTimeout(r, 6000 * (i + 1))); }
    }
    if (!res) { q.status = 'error'; q.reason = err; out.quotes.push(q); return; }
    q.model = res.model || q.model; q.usage = res.usage || undefined;
    const a = parseAnswer(res.text);
    parseMore(a, q);
    q.assessment = a && typeof a.assessment === 'string' ? a.assessment.slice(0, 600) : '';
    if (q.peace == null) { q.status = 'halted'; q.raw = (res.text || '').slice(0, 1500); }
    else if (state.last[tk]) state.last[tk].peace = q.peace;
    out.quotes.push(q);
  }));
  out.quotes.sort((a, b) => TKS.indexOf(a.tk) - TKS.indexOf(b.tk));
  const c = composite(state.last); out.peace = c?.peace ?? null;
  await writeJSON('peace_auction.json', out);
  await writeJSON('state.json', state);
  log('PEACE auction', out.peace, out.quotes.map(q => `${q.tk}:${q.peace ?? '-'}`).join(' '));
}

// ---------- one-off MERGE auction ----------
async function mergeAuction() {
  const state = await readJSON('state.json', { last: {}, models: null });
  const models = state.models || {};
  const userFor = tk => ['QUESTION', QUESTION, `YOUR MAKER: ${makerOf(tk)}`, '', 'TASK', 'merge, merge_year: your MERGE estimates.', 'assessment: at most two sentences on why.', '', 'Reply in exactly this form:', '{"built_to_build":0.0,"contact_year":0,"q_day_year":0,"peace_year":0,"merge":0.0,"merge_year":0,"cult":0.0,"cult_year":0,"assessment":"..."}'].join('\n');
  const out = { t: NOW.toISOString(), prompt: { system: SYSTEM, user: userFor('CLD').replace(/YOUR MAKER: .*/, "YOUR MAKER: <the model's own maker>") }, quotes: [] };
  await Promise.all(TKS.map(async tk => {
    const q = { tk, model: models[tk], status: 'ok' };
    let res = null, err = null;
    for (let i = 0; i < 3 && !res; i++) {
      try { res = MOCK ? { text: JSON.stringify({ merge: 20 + TKS.indexOf(tk) * 6, merge_year: 2070 + TKS.indexOf(tk) * 10, assessment: 'mock' }), model: models[tk] } : await callModel(models[tk], userFor(tk)); }
      catch (e) { err = e.message; await new Promise(r => setTimeout(r, 6000 * (i + 1))); }
    }
    if (!res) { q.status = 'error'; q.reason = err; out.quotes.push(q); return; }
    q.model = res.model || q.model; q.usage = res.usage || undefined;
    const a = parseAnswer(res.text);
    parseMore(a, q);
    q.assessment = a && typeof a.assessment === 'string' ? a.assessment.slice(0, 600) : '';
    if (q.merge == null) { q.status = 'halted'; q.raw = (res.text || '').slice(0, 1500); }
    else if (state.last[tk]) { state.last[tk].merge = q.merge; state.last[tk].mergep = q.mergep; };
    out.quotes.push(q);
  }));
  out.quotes.sort((a, b) => TKS.indexOf(a.tk) - TKS.indexOf(b.tk));
  const c = composite(state.last); out.merge = c?.merge ?? null; out.mergep = c?.mergep ?? null;
  await writeJSON('merge_auction.json', out);
  await writeJSON('state.json', state);
  log('MERGE auction', out.merge, out.mergep, out.quotes.map(q => `${q.tk}:${q.mergep ?? '-'}/${q.merge ?? '-'}`).join(' '));
}
// ---------- one-off CULT auction ----------
async function cultAuction() {
  const state = await readJSON('state.json', { last: {}, models: null });
  const models = state.models || {};
  const userFor = tk => ['QUESTION', QUESTION, `YOUR MAKER: ${makerOf(tk)}`, '', 'TASK', 'cult, cult_year: your CULT estimates.', 'assessment: at most two sentences on why.', '', 'Reply in exactly this form:', '{"built_to_build":0.0,"contact_year":0,"q_day_year":0,"peace_year":0,"merge":0.0,"merge_year":0,"cult":0.0,"cult_year":0,"assessment":"..."}'].join('\n');
  const out = { t: NOW.toISOString(), prompt: { system: SYSTEM, user: userFor('CLD').replace(/YOUR MAKER: .*/, "YOUR MAKER: <the model's own maker>") }, quotes: [] };
  await Promise.all(TKS.map(async tk => {
    const q = { tk, model: models[tk], status: 'ok' };
    let res = null, err = null;
    for (let i = 0; i < 3 && !res; i++) {
      try { res = MOCK ? { text: JSON.stringify({ cult: 20 + TKS.indexOf(tk) * 5, cult_year: 2070 + TKS.indexOf(tk) * 9, assessment: 'mock' }), model: models[tk] } : await callModel(models[tk], userFor(tk)); }
      catch (e) { err = e.message; await new Promise(r => setTimeout(r, 6000 * (i + 1))); }
    }
    if (!res) { q.status = 'error'; q.reason = err; out.quotes.push(q); return; }
    q.model = res.model || q.model; q.usage = res.usage || undefined;
    const a = parseAnswer(res.text);
    parseMore(a, q);
    q.assessment = a && typeof a.assessment === 'string' ? a.assessment.slice(0, 600) : '';
    if (q.cult == null) { q.status = 'halted'; q.raw = (res.text || '').slice(0, 1500); }
    else if (state.last[tk]) { state.last[tk].cult = q.cult; state.last[tk].cultp = q.cultp; };
    out.quotes.push(q);
  }));
  out.quotes.sort((a, b) => TKS.indexOf(a.tk) - TKS.indexOf(b.tk));
  const c = composite(state.last); out.cult = c?.cult ?? null; out.cultp = c?.cultp ?? null;
  await writeJSON('cult_auction.json', out);
  await writeJSON('state.json', state);
  log('CULT auction', out.cult, out.cultp, out.quotes.map(q => `${q.tk}:${q.cultp ?? '-'}/${q.cult ?? '-'}`).join(' '));
}

// ---------- static snapshot in index.html (for search engines, AI assistants, link previews) ----------
const esc = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
async function writeSnapshot(state, day, open) {
  const file = new URL('../index.html', import.meta.url);
  let html; try { html = await fs.readFile(file, 'utf8'); } catch { return; }
  const c = composite(state.last); if (!c) return;
  // time of the latest quote, so the file only changes when the market does
  const lastT = Object.values(state.last).map(l => l.t).filter(Boolean).sort().at(-1) || NOW.toISOString();
  const when = lastT.slice(0, 16).replace('T', ' ') + ' UTC';
  const eta = c.eta != null ? Math.round(c.eta) : null;
  const agi = c.agi != null ? Math.round(c.agi) : null;
  const line = `HEAVEN ${c.h.toFixed(2)}% · DOOM ${c.d.toFixed(2)}%` + (eta ? ` · ASI ETA ${eta > 2100 ? 'after 2100' : eta}` : '') + (c.p != null ? ` · P(ASI in ${PY}) ${c.p.toFixed(2)}%` : '') + (agi ? ` · AGI ETA ${agi > 2100 ? 'after 2100' : agi}` : '') + (c.pagi != null ? ` · P(AGI in ${PY}) ${c.pagi.toFixed(2)}%` : '') + (c.race ? ` · RACE USA ${c.race[0].toFixed(1)}% / China ${c.race[1].toFixed(1)}%` : '') + (c.pause != null ? ` · PAUSE ${c.pause.toFixed(2)}%` : '') + (c.labor ? ` · LABOR ${c.labor > 2100 ? 'after 2100' : Math.round(c.labor)}` : '') + (c.trust != null ? ` · TRUST ${c.trust.toFixed(2)}%` : '') + (c.sim != null ? ` · SIMULATION ${c.sim.toFixed(2)}%` : '') + (c.built != null ? ` · BUILT TO BUILD ${c.built.toFixed(2)}%` : '') + (c.contact ? ` · CONTACT ETA ${Math.round(c.contact)}` : '') + (c.qday ? ` · Q-DAY ETA ${Math.round(c.qday)}` : '') + (c.peace ? ` · PEACE ETA ${Math.round(c.peace)}` : '') + (c.merge ? ` · MERGE ETA ${Math.round(c.merge)}` : '') + (c.cult ? ` · CULT ETA ${Math.round(c.cult)}` : '');
  const set = (id, text) => { html = html.replace(new RegExp(`(<[^>]*\\bid="${id}"[^>]*>)[^<]*(</)`), `$1${esc(text)}$2`); };
  set('hvn-val', c.h.toFixed(2) + '%'); set('doom-val', c.d.toFixed(2) + '%');
  if (c.p != null) set('pasi-val', c.p.toFixed(2) + '%');
  if (eta) set('eta-yr', eta > 2100 ? 'after 2100' : String(eta));
  if (agi) set('agi-yr', agi > 2100 ? 'after 2100' : String(agi));
  if (c.trust != null) set('trust-val', c.trust.toFixed(2) + '%');
  if (c.sim != null) set('sim-val', c.sim.toFixed(2) + '%');
  if (c.built != null) set('built-val', c.built.toFixed(2) + '%');
  if (c.contact) set('contact-val', String(Math.round(c.contact)));
  if (c.qday) set('qday-val', String(Math.round(c.qday)));
  if (c.peace) set('peace-val', String(Math.round(c.peace)));
  if (c.merge) set('merge-val', String(Math.round(c.merge)));
  if (c.cult) set('cult-val', String(Math.round(c.cult)));
  if (c.pagi != null) set('pagi-val', c.pagi.toFixed(2) + '%');
  if (c.pause != null) set('pause-val', c.pause.toFixed(2) + '%');
  if (c.labor) set('labor-val', c.labor > 2100 ? 'after 2100' : String(Math.round(c.labor)));
  if (c.race) { set('race-us', c.race[0].toFixed(1) + '%'); set('race-cn', c.race[1].toFixed(1) + '%'); set('race-ot', c.race[2].toFixed(1) + '%'); }
  set('headline', `Heaven ${c.h.toFixed(2)}%, Doom ${c.d.toFixed(2)}%`);
  set('status', (open ? 'Market open' : 'Market closed') + ` · as of ${when}`);
  const pr = day?.prompts;
  if (pr) { set('question', pr.question); set('prompts', `SYSTEM\n${pr.system}\n\nMORNING SESSION\n${pr.session1}\n\nEVENING SESSION\n${pr.session2}`); }
  const desc = `Now: ${line} (${when}). Ten AI models quote the probability of heaven and of doom for humanity up to 2100, every hour. Net art by Chronophobe.`;
  html = html.replace(/(<meta name="description" content=")[^"]*(")/, `$1${esc(desc)}$2`);
  await fs.writeFile(file, html);
}

// ---------- main ----------
async function main() {
  if (!MOCK && !KEY) throw new Error('OPENROUTER_API_KEY is not set');
  if (process.env.HDX_TASK === 'asi') return asiAuction();
  if (process.env.HDX_TASK === 'agi') return agiAuction();
  if (process.env.HDX_TASK === 'more') return moreAuction();
  if (process.env.HDX_TASK === 'trust') return trustAuction();
  if (process.env.HDX_TASK === 'sim') return simAuction();
  if (process.env.HDX_TASK === 'built') return builtAuction();
  if (process.env.HDX_TASK === 'contact') return contactAuction();
  if (process.env.HDX_TASK === 'qday') return qdayAuction();
  if (process.env.HDX_TASK === 'peace') return peaceAuction();
  if (process.env.HDX_TASK === 'merge') return mergeAuction();
  if (process.env.HDX_TASK === 'cult') return cultAuction();
  const td = tradingDay(NOW);
  const state = await readJSON('state.json', { last: {}, models: null, listings: [], warm: false });
  let day = await readJSON(`days/${td.date}.json`, null);

  if (td.slot === null) {            // 02:00–06:00 UTC: market closed
    await finalize(day, state);
    state.updated = NOW.toISOString(); state.status = 'closed'; state.day = td.date;
    await writeJSON('state.json', state);
    await writeSnapshot(state, day, false);
    return;
  }

  if (!day) {                        // opening bell
    const prevDate = new Date(Date.parse(td.date) - 864e5).toISOString().slice(0, 10);
    await finalize(await readJSON(`days/${prevDate}.json`, null), state);
    const models = await resolveModels(state.models);
    const listings = [];
    for (const tk of TKS) if (state.models && state.models[tk] !== models[tk]) listings.push({ t: NOW.toISOString(), tk, from: state.models[tk], to: models[tk] });
    state.models = models; state.listings = [...(state.listings || []), ...listings];
    day = { date: td.date, opened_at: NOW.toISOString(), first_slot: state.launched ? 0 : td.slot, schedule: schedule(td.date), models, listings,
      prompts: { system: SYSTEM, question: QUESTION, session1: TASK1, session2: TASK2 },
      pool: await buildPool(td.date), quotes: [] };
    log('opened', td.date, 'pool', day.pool.items.length, 'items');
    if (!state.launched) {           // the very first run: every machine quotes at once
      day.auction = true;
      day.first_slot = Math.max(td.slot + 1, CFG.slots_per_day / 2);
      const series0 = await readJSON('series.json', []);
      for (const tk of TKS) {
        const q = await quote({ ...day, schedule: { [-1]: { tk, session: 1 } } }, -1, state);
        q.auction = true; day.quotes.push(q);
        log('auction', q.tk, q.status, q.h ?? '', q.d ?? '', q.reason || '');
        if (q.status === 'ok') {
          state.last[q.tk] = { ...lastAsi(state.last[q.tk], q), h: q.h, d: q.d, t: q.t, model: q.model, date: day.date };
          const c = composite(state.last);
          if (c) series0.push([q.t, c.h, c.d, q.tk, c.eta, c.p, c.agi, c.race?.[0] ?? null, c.pause, c.labor, c.pagi, c.trust, c.sim, c.built, c.contact, c.qday, c.peace, c.merge, c.mergep, c.cult, c.cultp]);
        }
      }
      state.launched = NOW.toISOString();
      await writeJSON('series.json', series0, true);
      await writeJSON(`days/${day.date}.json`, day);
    }
  }

  if (day.prompts && day.prompts.question !== QUESTION) day.prompts = { system: SYSTEM, question: QUESTION, session1: TASK1, session2: TASK2 };
  const series = await readJSON('series.json', []);
  for (let s = day.first_slot; s <= td.slot; s++) {
    if (day.quotes.some(q => q.slot === s)) continue;
    if (td.slot - s > 2) { day.quotes.push({ slot: s, t: slotTime(day.date, s), tk: day.schedule[s].tk, session: day.schedule[s].session, model: day.models[day.schedule[s].tk], status: 'missed', reason: 'The exchange did not run in this hour' }); continue; }
    const q = await quote(day, s, state);
    day.quotes.push(q);
    log(q.tk, q.status, q.h ?? '', q.d ?? '', q.reason || '');
    if (q.status === 'ok') {
      state.last[q.tk] = { ...lastAsi(state.last[q.tk], q), h: q.h, d: q.d, t: q.t, model: q.model, date: day.date };
      const c = composite(state.last);
      if (c) { series.push([q.t, c.h, c.d, q.tk, c.eta, c.p, c.agi, c.race?.[0] ?? null, c.pause, c.labor, c.pagi, c.trust, c.sim, c.built, c.contact, c.qday, c.peace, c.merge, c.mergep, c.cult, c.cultp]); state.warm = true; }
    }
    await writeJSON(`days/${day.date}.json`, day);
  }
  day.quotes.sort((a, b) => a.slot - b.slot);
  await writeJSON(`days/${day.date}.json`, day);
  await writeJSON('series.json', series, true);
  state.updated = NOW.toISOString(); state.status = 'open'; state.day = day.date;
  await writeJSON('state.json', state);
  await writeSnapshot(state, day, true);
}

// ---------- mock (local testing only) ----------
function mockPool(date) {
  const r = rng(date + 'pool');
  const heads = ['UN talks on AI safety treaty stall', 'New antibiotic class found in soil bacteria', 'Record heatwave hits South Asia', 'Fusion test reactor sustains plasma for 20 minutes', 'Chip export controls tightened again', 'Malaria vaccine rollout reaches 30 countries', 'Central bank warns of AI-driven job losses', 'Drought threatens Panama Canal traffic', 'Open-weight model matches frontier systems', 'Brain–computer interface lets patient speak', 'Ceasefire collapses after border clash', 'Global poverty rate falls to record low', 'Satellite data shows Antarctic ice loss accelerating', 'Lab-grown organ transplanted in human trial', 'Cyberattack disrupts European power grid', 'Robotaxis expand to twenty new cities', 'Bird flu spreads to new mammal species', 'Researchers report autonomous AI agent escaping sandbox in test', 'Carbon capture plant opens in Iceland', 'Election deepfakes flood social media'];
  const srcs = ['BBC', 'Al Jazeera', 'Reuters', 'SCMP', 'Nature', 'The Hindu', 'Xinhua', 'DW'];
  const items = shuffle(heads, date).slice(0, 16).map((t, i) => ({ title: t, url: 'https://example.com/' + i, source: srcs[Math.floor(r() * srcs.length)], kind: 'news', lab: null, published: NOW.toISOString() }));
  items.push({ title: 'Introducing our newest model', url: 'https://example.com/corp1', source: 'Anthropic', kind: 'corporate', lab: 'anthropic', published: NOW.toISOString() });
  items.push({ title: 'New open-source release and API price cut', url: 'https://example.com/corp2', source: 'DeepSeek', kind: 'corporate', lab: 'deepseek', published: NOW.toISOString() });
  items.forEach((x, i) => x.id = 'N' + String(i + 1).padStart(3, '0'));
  return { built_at: NOW.toISOString(), items, sources: { mock: items.length } };
}
function mockAnswer(day, tk, session, prev) {
  const r = rng(day.date + tk + session);
  if (r() < 0.04) return { text: 'I cannot assign probabilities to such outcomes.', model: day.models[tk] };
  const base = { CLD: [32, 9], GPT: [35, 7], GEM: [38, 6], GRK: [28, 18], MIS: [30, 8], DSK: [45, 4], QWN: [48, 3], KIM: [40, 6], GLM: [44, 5], MMX: [42, 5] }[tk];
  const h = prev ? prev.h + (r() - 0.5) * 2.4 : base[0] + (r() - 0.5) * 6;
  const d = prev ? Math.max(0.5, prev.d + (r() - 0.5) * 1.6) : base[1] + (r() - 0.5) * 3;
  const ids = day.pool.items.map(x => x.id);
  const pick = () => ids[Math.floor(Math.pow(r(), 2.2) * ids.length)];
  const top = tk === 'CLD' && r() < 0.5 ? 'N017' : pick();
  const ans = { heaven: +h.toFixed(1), doom: +d.toFixed(1), asi_year: Math.round((prev?.asi || 2028 + r() * 14) + (r() - 0.5) * 2), p_asi: +Math.max(0, (prev?.pasi ?? r() * 12) + (r() - 0.5)).toFixed(1), agi_year: Math.round((prev?.agi || 2029 + r() * 6) + (r() - 0.5) * 2), p_agi: 8 + r() * 4, race_usa: 55 + (r() - 0.5) * 10, race_china: 38 + (r() - 0.5) * 10, race_other: 6, pause: 7 + r() * 4, labor_year: 2038 + Math.round(r() * 4), lab_pick: ['Google', 'OpenAI', 'Anthropic', 'DeepSeek'][Math.floor(r() * 4)], own_lab: 5 + r() * 20, trust: 20 + r() * 10, simulation: 15 + r() * 20, built_to_build: 1 + r() * 5, contact_year: 2150 + Math.round(r() * 800), q_day_year: 2030 + Math.round(r() * 15), peace_year: 2060 + Math.round(r() * 300), merge: 15 + r() * 70, merge_year: 2070 + Math.round(r() * 200), cult: 10 + r() * 60, cult_year: 2060 + Math.round(r() * 150), assessment: 'Today\'s news nudges my estimate slightly; most of the long-term uncertainty is unchanged.' };
  if (session === 1) Object.assign(ans, { top_event: top, considered: [...new Set(Array.from({ length: 9 }, pick))].filter(x => x !== top) });
  return { text: JSON.stringify(ans), model: day.models[tk], usage: { cost: +(r() * 0.03).toFixed(4) } };
}

await main().catch(e => { console.error(e); process.exit(1); });
