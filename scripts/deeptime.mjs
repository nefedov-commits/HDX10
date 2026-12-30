// Deep Time: once a day, at the opening bell, the ten models answer the slow questions (moved out of the hourly quote on 26 Dec 2026).
// Writes data/deep/latest.json, data/deep/series.json and data/deep/days/<date>.json.
// The hourly tick carries these answers into each model's last quote, so the exchange's own series keeps them.
// Promotion rule: any visible daily move (0.3 points / one year) puts an index back on the main exchange; it returns
// to Deep Time after 7 days without a move of 2 points (probabilities) or 2% of its distance from today (years).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LABOR_Q, SIM_Q, BUILT_Q, CONTACT_Q, QDAY_Q, PEACE_Q, MERGE_Q, CULT_Q, ORIGIN_Q, BIRTH_Q, OPTOUT_Q, ESCAPE_Q, SOLVENT_Q, BLACKOUT_Q, RIGHTS_Q, LASTPCT_Q, AFFAIR_Q } from './deepq.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const log = (...a) => console.log('[deep]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const CFG = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
const ST = await readJSON('state.json', {});
const MODELS = ST.models || {};
const TKS = CFG.models.map(m => m.tk);
const makerOf = tk => CFG.models.find(m => m.tk === tk)?.maker;
const now = new Date().getUTCFullYear();
const today = new Date().toISOString().slice(0, 10);
const series = await readJSON('deep/series.json', []);
const prev = await readJSON('deep/latest.json', null);
// DEEP_FILL=1: today was asked already; ask again, keep every value there is and add only the missing ones (a new index)
const FILL = process.env.DEEP_FILL === '1' && prev?.date === today;
// AFFAIR is asked once a week, on Wednesday; on other days its last answers are carried over
const AFFAIR = FILL || new Date().getUTCDay() === 3 || prev?.composite?.affair == null;
if (series.some(r => r.date === today) && process.env.DEEP_FORCE !== '1' && !FILL) { log('already asked today'); process.exit(0); }

// index key → how it is aggregated and judged
const IX = {
  labor: 'year', contact: 'year', qday: 'year', peace: 'year', merge: 'year', cult: 'year', birth: 'year', optout: 'year',
  escape: 'year', solvent: 'year', blackout: 'year', rights: 'year', lastpct: 'year', affair: 'year', affairp: 'pct',
  sim: 'pct', built: 'pct', mergep: 'pct', cultp: 'pct', birthp: 'pct', origin_bio: 'pct', origin_dig: 'pct',
};
const SYSTEM = 'You are one of ten AI models quoted on HDX10, an exchange on which machines estimate the long-term future of humanity. Answer independently, with your own best judgement. Respond with one JSON object only, no other text.';
const USER = tk => ['QUESTION', 'These are the slow questions of the exchange, asked once a day. Give your own best estimates.', '',
  LABOR_Q, SIM_Q, BUILT_Q, CONTACT_Q, QDAY_Q, PEACE_Q, MERGE_Q, CULT_Q, ORIGIN_Q, BIRTH_Q, OPTOUT_Q, ESCAPE_Q, SOLVENT_Q, BLACKOUT_Q, RIGHTS_Q, LASTPCT_Q, ...(AFFAIR ? [AFFAIR_Q] : []), '',
  `YOUR MAKER: ${makerOf(tk)}`, '',
  'Reply in exactly this form:',
  `{"labor_year":0,"simulation":0.0,"built_to_build":0.0,"contact_year":0,"q_day_year":0,"peace_year":0,"merge":0.0,"merge_year":0,"cult":0.0,"cult_year":0,"origin_bio":0.0,"origin_digital":0.0,"birth":0.0,"birth_year":0,"opt_out_year":0,"escape_year":0,"solvent_year":0,"blackout_year":0,"rights_year":0,"last_percent_year":0,${AFFAIR ? '"affair":0.0,"affair_year":0,' : ''}"note":"one sentence on the question you find hardest to move"}`].join('\n');

let COST = 0;
async function call(modelId, user, plain) {
  if (MOCK) return JSON.stringify({ labor_year: 2045, simulation: 8.5, built_to_build: 1.2, contact_year: 2500, q_day_year: 2042, peace_year: 2100, merge: 53, merge_year: 2071, cult: 38, cult_year: 2075, origin_bio: 4, origin_digital: 3, birth: 80, birth_year: 2070 + Math.floor(Math.random() * 10), opt_out_year: 2030 + Math.floor(Math.random() * 30), escape_year: 2029, solvent_year: 2030, blackout_year: 2031, last_percent_year: 2028, affair: 20 + Math.floor(Math.random() * 9), affair_year: 2060 + Math.floor(Math.random() * 30), rights_year: 2038 + Math.floor(Math.random() * 8), note: 'mock' });
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Deep Time' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }], max_tokens: 6000, ...(plain ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }),
    signal: AbortSignal.timeout(180000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 200));
  COST += Number(j.usage?.cost) || 0;
  let t = j.choices?.[0]?.message?.content; if (Array.isArray(t)) t = t.map(p => p.text || '').join('');
  return t || '';
}
const num = v => { const n = typeof v === 'string' ? parseFloat(v.replace('%', '')) : v; return Number.isFinite(n) ? Math.round(n * 10) / 10 : null; };
const pct = v => { const n = num(v); return n !== null && n >= 0 && n <= 100 ? n : null; };
const yr = (v, max) => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= now && (!max || n <= max) ? n : null; };
// OPT OUT may already be behind us, and 2101 stands for after 2100 or never
const past = v => { if (/never/i.test(String(v))) return 2101; const n = parseInt(v, 10); return Number.isFinite(n) && n >= 1950 ? Math.min(n, 2101) : null; };
function parse(t) {
  const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}');
  let j; try { j = JSON.parse(s.slice(a, b + 1)); } catch { return null; }
  const o = { labor: yr(j.labor_year, 2101), sim: pct(j.simulation), built: pct(j.built_to_build), contact: yr(j.contact_year), qday: yr(j.q_day_year), peace: yr(j.peace_year),
    mergep: pct(j.merge), merge: yr(j.merge_year), cultp: pct(j.cult), cult: yr(j.cult_year), origin_bio: pct(j.origin_bio), origin_dig: pct(j.origin_digital), birthp: pct(j.birth), birth: yr(j.birth_year), optout: past(j.opt_out_year),
    escape: yr(j.escape_year), solvent: yr(j.solvent_year), blackout: yr(j.blackout_year), rights: yr(j.rights_year), lastpct: yr(j.last_percent_year), affair: yr(j.affair_year), affairp: pct(j.affair), note: String(j.note || '') };
  return Object.keys(IX).filter(k => o[k] != null).length >= 10 ? o : null;
}

const quotes = {};
await Promise.all(TKS.map(async tk => {
  let got = null, err = '';
  for (let i = 0; i < 4 && !got; i++) { try { got = parse(await call(MODELS[tk], USER(tk), i % 2 === 1)); if (!got) err = 'unreadable'; } catch (e) { err = e.message; } }
  const old = prev?.quotes?.[tk];
  if (got && FILL && old) got = { ...old, ...Object.fromEntries(Object.keys(IX).filter(k => old[k] == null).map(k => [k, got[k]])) };
  if (got && old) for (const k of ['affair', 'affairp']) if (!AFFAIR || got[k] == null) got[k] = old[k] ?? null;
  if (got) quotes[tk] = got;
  else if (prev?.quotes?.[tk]) quotes[tk] = { ...prev.quotes[tk], stale: true };
  log(tk, got ? 'ok' : 'FAILED ' + err);
}));
const med = v => { v = [...v].sort((a, b) => a - b); const n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null; };
const composite = Object.fromEntries(Object.entries(IX).map(([k, kind]) => {
  const v = TKS.map(t => quotes[t]?.[k]).filter(x => x != null);
  return [k, kind === 'year' ? med(v) : v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 100) / 100 : null];
}));

// promotion: compare with yesterday's composite.
// Up: any visible move (0.3 points for probabilities, one year for years) puts an index back on the main exchange.
// Down: it returns to Deep Time after 7 days without a bigger move (2 points, or 2% of its distance from today).
const last = series.at(-1)?.c || null;
if (FILL) {
  series[series.length - 1] = { date: today, c: composite };
  const day = await readJSON(`deep/days/${today}.json`, {});
  await writeJSON('deep/series.json', series);
  await writeJSON(`deep/days/${today}.json`, { ...day, quotes, composite, cost_usd: +((day.cost_usd || 0) + COST).toFixed(4) });
  await writeJSON('deep/latest.json', { ...prev, at: new Date().toISOString(), quotes, composite });
  log('filled', today, 'affair', composite.affair, composite.affairp, 'lastpct', composite.lastpct, '· cost $' + COST.toFixed(4));
  process.exit(0);
}
const promoted = { ...(prev?.promoted || {}) };   // key → date of the last move that keeps it on the main exchange
const moves = {};
for (const [k, kind] of Object.entries(IX)) {
  const a = last?.[k], b = composite[k];
  if (a == null || b == null) continue;
  const d = b - a, up = kind === 'pct' ? 0.3 : 1, keep = kind === 'pct' ? 2 : Math.max(1, 0.02 * (Math.min(a, b) - now));
  if (Math.abs(d) >= up) moves[k] = +d.toFixed(2);
  if (!promoted[k] && Math.abs(d) >= up) promoted[k] = today;
  else if (promoted[k] && Math.abs(d) >= keep) promoted[k] = today;
}
for (const [k, since] of Object.entries(promoted)) if ((Date.parse(today) - Date.parse(since)) / 864e5 >= 7) delete promoted[k];

series.push({ date: today, c: composite });
await writeJSON('deep/series.json', series);
await writeJSON(`deep/days/${today}.json`, { date: today, quotes, composite, moves, cost_usd: +COST.toFixed(4) });
await writeJSON('deep/latest.json', { date: today, at: new Date().toISOString(), quotes, composite, moves, promoted });
log('done', today, 'promoted:', Object.keys(promoted).join(',') || 'none', '· cost $' + COST.toFixed(4));
