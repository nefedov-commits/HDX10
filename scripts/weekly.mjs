// HDX10 Weekly: a digest of one trading week (Monday to Sunday), computed from the exchange's own data. No model calls.
// Writes data/weekly/<id>.json, a static permalink page weekly/<id>/index.html and the archive weekly/index.html.
// Runs on Monday morning, after Sunday's close. WK_END=YYYY-MM-DD (a Sunday) rebuilds a given week.
import fs from 'node:fs';
import path from 'node:path';
import { navHTML, NAV_CSS } from './nav.mjs';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const rd = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'idx/indices.js'), 'utf8'), ctx);
const MODELS = ctx.window.HDX_MODELS, TKS = Object.keys(MODELS);
const DAYS = rd('data/days.json');
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const DAY_MS = 864e5, iso = d => d.toISOString().slice(0, 10);

// ISO week id of a date
function weekId(dstr) {
  const d = new Date(dstr + 'T12:00:00Z'); const wd = (d.getUTCDay() + 6) % 7;
  const th = new Date(d.getTime() + (3 - wd) * DAY_MS); const y = th.getUTCFullYear();
  const jan4 = new Date(Date.UTC(y, 0, 4)); const w = 1 + Math.round(((th - jan4) / DAY_MS - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}
// the last Sunday that has closed
function lastSunday() {
  const closed = DAYS.map(d => d.date);
  for (let i = closed.length - 1; i >= 0; i--) if (new Date(closed[i] + 'T12:00:00Z').getUTCDay() === 0) return closed[i];
  return null;
}
const END = process.env.WK_END || lastSunday();
if (!END) { console.log('weekly: no closed Sunday yet'); process.exit(0); }
const MON = iso(new Date(Date.parse(END + 'T12:00:00Z') - 6 * DAY_MS));
const WEEK = DAYS.filter(d => d.date >= MON && d.date <= END);
const BASE = [...DAYS].reverse().find(d => d.date < MON) || WEEK[0];
if (WEEK.length < 2) { console.log('weekly: too few closed days in', MON, END); process.exit(0); }
const ID = weekId(END), CLOSE = WEEK.at(-1);
const fmtD = s => new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const RANGE = `${fmtD(MON)} – ${fmtD(END)} ${END.slice(0, 4)}`;

// indices tracked in the digest, with their key in days.json
const IX = [
  { slug: 'heaven', name: 'HEAVEN', k: 'h', kind: 'pct' }, { slug: 'doom', name: 'DOOM', k: 'd', kind: 'pct' },
  { slug: 'asi', name: 'ASI ETA', k: 'eta', kind: 'year' }, { slug: 'asi', name: `P(ASI ${CLOSE.py || 2027})`, k: 'p', kind: 'pct' },
  { slug: 'agi', name: 'AGI ETA', k: 'agi', kind: 'year' }, { slug: 'agi', name: `P(AGI ${CLOSE.py || 2027})`, k: 'pagi', kind: 'pct' },
  { slug: 'race', name: 'RACE (USA)', k: 'race', i: 0, kind: 'pct' }, { slug: 'pause', name: 'PAUSE', k: 'pause', kind: 'pct' },
  { slug: 'labor', name: 'LABOR ETA', k: 'labor', kind: 'year' }, { slug: 'trust', name: 'TRUST', k: 'trust', kind: 'pct' },
  { slug: 'simulation', name: 'SIMULATION', k: 'sim', kind: 'pct' }, { slug: 'built', name: 'BUILT TO BUILD', k: 'built', kind: 'pct' },
  { slug: 'qday', name: 'Q-DAY ETA', k: 'qday', kind: 'year' }, { slug: 'peace', name: 'PEACE ETA', k: 'peace', kind: 'year' },
  { slug: 'merge', name: 'MERGE ETA', k: 'merge', kind: 'year' }, { slug: 'merge', name: 'MERGE odds', k: 'mergep', kind: 'pct' },
  { slug: 'cult', name: 'CULT ETA', k: 'cult', kind: 'year' }, { slug: 'cult', name: 'AI CULT odds', k: 'cultp', kind: 'pct' },
  { slug: 'contact', name: 'CONTACT ETA', k: 'contact', kind: 'year' },
];
const val = (day, ix) => { const v = day?.[ix.k]; return Array.isArray(v) ? v[ix.i ?? 0] : v ?? null; };
// only these three questions stop at 2101 ("after 2100 or never"); the other years have no upper limit and are shown as they are
const CAPPED = new Set(['asi', 'agi', 'labor']);
const fmt = (v, kind, slug) => v == null ? '—' : kind === 'year' ? (v > 2100 && CAPPED.has(slug) ? '2100+' : String(Math.round(v))) : v.toFixed(2) + '%';
const sd = a => { a = a.filter(x => x != null); if (a.length < 2) return null; const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
const dis = day => { if (!day?.per) return null; const h = sd(TKS.map(t => day.per[t]?.[0])), d = sd(TKS.map(t => day.per[t]?.[1])); return h == null || d == null ? null : (h + d) / 2; };

// 1. the board: every index, start of week to close
const board = IX.map(ix => {
  // an index launched during the week starts from its first close
  const first = val(BASE, ix) != null ? null : WEEK.find(d => val(d, ix) != null)?.date || null;
  const a = val(BASE, ix) ?? WEEK.map(d => val(d, ix)).find(v => v != null) ?? null, b = val(CLOSE, ix);
  if (a == null || b == null) return { ...ix, from: a, to: b, first, ch: null, score: 0 };
  const ch = b - a;
  // weight: percentages by relative move, years by whole years (closer years weigh more)
  const score = ix.kind === 'pct' ? (Math.abs(ch) >= 0.3 ? Math.abs(ch) / Math.max(a, 1) : 0) : (Math.abs(Math.round(b) - Math.round(a)) >= 1 ? Math.abs(Math.round(b) - Math.round(a)) / Math.max(5, Math.min(a, b) - 2026) : 0);
  return { ...ix, from: a, to: b, first, ch, score };
});
const moves = board.filter(x => x.score > 0).sort((x, y) => y.score - x.score);
const big = moves.find(x => !['h', 'd'].includes(x.k)) || null;   // HEAVEN and DOOM already lead the digest

// 2. HOPE and DISAGREEMENT
const hope = { from: BASE.h - BASE.d, to: CLOSE.h - CLOSE.d };
const disag = { from: dis(BASE), to: dis(CLOSE), peak: null };
for (const d of WEEK) { const v = dis(d); if (v != null && (!disag.peak || v > disag.peak.v)) disag.peak = { v, date: d.date }; }

// 3. widest gap between two machines at the close, on any index asked of each model
const PER = [{ name: 'HEAVEN', p: 0, kind: 'pct', slug: 'heaven' }, { name: 'DOOM', p: 1, kind: 'pct', slug: 'doom' }, { name: 'ASI ETA', p: 2, kind: 'year', slug: 'asi' }, { name: 'AGI ETA', p: 4, kind: 'year', slug: 'agi' },
  { name: 'PAUSE', p: 7, kind: 'pct', slug: 'pause' }, { name: 'TRUST', p: 12, kind: 'pct', slug: 'trust' }, { name: 'SIMULATION', p: 13, kind: 'pct', slug: 'simulation' }, { name: 'LABOR ETA', p: 8, kind: 'year', slug: 'labor' }, { name: 'MERGE ETA', p: 18, kind: 'year', slug: 'merge' }];
let gap = null;
for (const ix of PER) {
  const vs = TKS.map(t => [t, CLOSE.per?.[t]?.[ix.p]]).filter(x => typeof x[1] === 'number').sort((a, b) => a[1] - b[1]);
  if (vs.length < 5) continue;
  const lo = vs[0], hi = vs.at(-1), mid = vs[Math.floor(vs.length / 2)][1];
  const score = ix.kind === 'pct' ? (hi[1] - lo[1]) / Math.max(mid, 5) : (Math.min(hi[1], 2101) - lo[1]) / Math.max(5, lo[1] - 2026);
  if (!gap || score > gap.score) gap = { ...ix, lo, hi, score };
}

// 4. the week's quotes: biggest single move, the story most of them cited, the most hopeful and darkest machine
const quotes = [], stories = new Map();
for (const d of WEEK) {
  const f = path.join(ROOT, 'data/days', d.date + '.json'); if (!fs.existsSync(f)) continue;
  const day = JSON.parse(fs.readFileSync(f, 'utf8'));
  const pool = new Map((day.pool?.items || []).map(n => [n.id, n]));
  for (const q of day.quotes || []) {
    if (q.status !== 'ok') continue;
    quotes.push({ ...q, date: d.date });
    const n = pool.get(q.top); if (n) { const k = n.url || n.title; const s = stories.get(k) || { title: n.title, source: n.source, url: n.url, n: 0 }; s.n++; stories.set(k, s); }
  }
}
quotes.sort((a, b) => a.t.localeCompare(b.t));
let shock = null; const lastBy = {};
for (const d of [BASE]) for (const t of TKS) if (d?.per?.[t]) lastBy[t] = { h: d.per[t][0], d: d.per[t][1] };
for (const q of quotes) {
  const p = lastBy[q.tk];
  if (p) { const m = Math.abs(+q.h - p.h) + Math.abs(+q.d - p.d); if (!shock || m > shock.m) shock = { q, m, dh: +q.h - p.h, dd: +q.d - p.d }; }
  lastBy[q.tk] = { h: +q.h, d: +q.d };
}
const story = [...stories.values()].sort((a, b) => b.n - a.n)[0] || null;
const stance = TKS.filter(t => CLOSE.per?.[t]).map(t => ({ t, v: CLOSE.per[t][0] - CLOSE.per[t][1] })).sort((a, b) => b.v - a.v);

// 5. records since launch, at any close of the week
const records = [];
for (const k of [['h', 'HEAVEN'], ['d', 'DOOM']]) {
  let hi = null, lo = null;   // only the week's most extreme record in each direction
  for (const d of WEEK) {
    const before = DAYS.filter(x => x.date < d.date).map(x => x[k[0]]);
    if (before.length < 2) continue;
    if (d[k[0]] > Math.max(...before)) hi = d;
    if (d[k[0]] < Math.min(...before)) lo = d;
  }
  if (hi) records.push(`${k[1]} closed at a new high of ${hi[k[0]].toFixed(2)}% on ${fmtD(hi.date)}`);
  if (lo) records.push(`${k[1]} closed at a new low of ${lo[k[0]].toFixed(2)}% on ${fmtD(lo.date)}`);
}

// headline of the digest, built from the numbers
const dH = CLOSE.h - BASE.h, dD = CLOSE.d - BASE.d;
const verb = (x, up, dn) => Math.abs(x) < 0.005 ? 'holds' : x > 0 ? up : dn;
const headline = `Heaven ${verb(dH, 'gains', 'loses')}${Math.abs(dH) < .005 ? '' : ' ' + Math.abs(dH).toFixed(2)}, doom ${verb(dD, 'climbs', 'slips')}${Math.abs(dD) < .005 ? '' : ' ' + Math.abs(dD).toFixed(2)}` + (big && !['h', 'd'].includes(big.k) ? `; ${big.name} ${big.kind === 'year' ? 'moves to ' + fmt(big.to, 'year', big.slug) : (big.ch > 0 ? 'rises' : 'falls') + ' to ' + fmt(big.to, 'pct')}` : '');

const out = { id: ID, from: MON, to: END, range: RANGE, base: BASE.date, close: CLOSE.date, days: WEEK.length, headline,
  heaven: { from: BASE.h, to: CLOSE.h }, doom: { from: BASE.d, to: CLOSE.d }, hope, disagreement: disag,
  biggest: big && { name: big.name, slug: big.slug, kind: big.kind, from: big.from, to: big.to },
  gap: gap && { name: gap.name, slug: gap.slug, kind: gap.kind, lo: gap.lo, hi: gap.hi },
  shock: shock && { tk: shock.q.tk, date: shock.q.date, t: shock.q.t, h: +shock.q.h, d: +shock.q.d, dh: shock.dh, dd: shock.dd, assessment: shock.q.assessment || '' },
  story, hopeful: stance[0], darkest: stance.at(-1), records,
  board: board.map(x => ({ name: x.name, slug: x.slug, kind: x.kind, from: x.from, to: x.to })), quotes: quotes.length };

// ---- page ----
const sg = (x, n = 2) => (x > 0 ? '+' : x < 0 ? '−' : '±') + Math.abs(x).toFixed(n);
const chgCell = (x) => {
  if (x.from == null || x.to == null) return '<td class="n dim">—</td>';
  if (x.kind === 'year') { const c = Math.round(x.to) - Math.round(x.from); return `<td class="n ${c ? '' : 'dim'}">${c ? (c > 0 ? '+' : '−') + Math.abs(c) + ' yr' : '0'}</td>`; }
  const c = x.to - x.from, good = x.slug === 'doom' ? c < 0 : c > 0; return `<td class="n ${Math.abs(c) < .005 ? 'dim' : good ? 'up' : 'down'}">${Math.abs(c) < .005 ? '0' : sg(c)}</td>`;
};
const M = t => MODELS[t] || t;
const items = [];
if (big) items.push(`<li><b>Biggest move.</b> <a href="/${big.slug}/">${esc(big.name)}</a> went from ${fmt(big.from, big.kind, big.slug)} to ${fmt(big.to, big.kind, big.slug)}.</li>`);
if (gap) items.push(`<li><b>Widest split.</b> On <a href="/${gap.slug}/">${esc(gap.name)}</a>, ${M(gap.lo[0])} says ${fmt(gap.lo[1], gap.kind, gap.slug)} and ${M(gap.hi[0])} says ${fmt(gap.hi[1], gap.kind, gap.slug)}.</li>`);
if (stance.length) items.push(`<li><b>Most hopeful machine:</b> ${M(stance[0].t)} (HOPE ${sg(stance[0].v, 1)}). <b>Darkest:</b> ${M(stance.at(-1).t)} (${sg(stance.at(-1).v, 1)}).</li>`);
if (story) items.push(`<li><b>Story of the week.</b> The news the machines cited most as decisive: “${esc(story.title)}”${story.source ? ', ' + esc(story.source) : ''} (${story.n} quotes).</li>`);
for (const r of records) items.push(`<li><b>Record.</b> ${esc(r)}.</li>`);
const canon = `https://hdx10.com/weekly/${ID}/`;
const desc = `${headline}. HDX10 weekly digest, ${RANGE}.`;
const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HDX10 Weekly ${ID}: ${esc(headline)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canon}">
<meta property="og:title" content="HDX10 Weekly · ${esc(RANGE)}">
<meta property="og:description" content="${esc(headline)}">
<meta property="og:image" content="https://hdx10.com/og/weekly.png">
<meta name="twitter:image" content="https://hdx10.com/og/weekly.png">
<meta property="og:url" content="${canon}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@hdx10index">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans+Condensed:wght@600;700&family=IBM+Plex+Sans:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/idx/page.css">
${NAV_CSS}
<style>
.wk h1{font:700 clamp(28px,5vw,44px)/1.1 var(--cond);margin:0 0 10px}
.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:18px 0}
.pair div{border:1px solid var(--line);border-radius:6px;padding:12px 14px;background:var(--panel)}
.pair span{display:block;font:500 12px var(--mono);color:var(--dim);letter-spacing:.08em}
.pair b{font:600 28px var(--mono)}.pair i{font:500 14px var(--mono);font-style:normal;margin-left:8px}
ul.pts{padding-left:18px}ul.pts li{margin:8px 0}
.shock{border:1px solid var(--line);border-radius:6px;background:var(--panel);padding:14px 16px;margin:10px 0}
.shock p{margin:8px 0 0;font:15px/1.6 var(--mono);color:#cbd3dc}
.nav2{display:flex;justify-content:space-between;gap:10px;margin-top:26px;font:500 14px var(--mono)}
</style>
</head>
<body>
${navHTML('/weekly/')}
<main class="band"><div class="wrap wk">
<div class="kick">HDX10 Weekly · ${esc(ID)} · ${esc(RANGE)}</div>
<h1>${esc(headline)}</h1>
<p class="sub">What ten AI models said about the future of humanity this week, from the close of ${fmtD(BASE.date)} to the close of ${fmtD(CLOSE.date)}. Computed from the exchange's data; no words added by hand.</p>
<div class="pair">
  <div><span>HEAVEN</span><b>${CLOSE.h.toFixed(2)}%</b><i class="${dH > 0 ? 'up' : dH < 0 ? 'down' : 'dim'}">${sg(dH)}</i></div>
  <div><span>DOOM</span><b>${CLOSE.d.toFixed(2)}%</b><i class="${dD < 0 ? 'up' : dD > 0 ? 'down' : 'dim'}">${sg(dD)}</i></div>
  <div><span>HOPE</span><b>${sg(hope.to)}</b><i class="dim">from ${sg(hope.from)}</i></div>
  <div><span>DISAGREEMENT</span><b>${disag.to == null ? '—' : disag.to.toFixed(1) + ' pts'}</b><i class="dim">${disag.from == null ? '' : 'from ' + disag.from.toFixed(1)}</i></div>
</div>
<h2>The week in five lines</h2>
<ul class="pts">${items.join('\n')}</ul>
${shock ? `<h2>The sharpest turn</h2>
<div class="shock"><b>${M(shock.q.tk)}</b> <span class="dim small">${fmtD(shock.q.date)}, ${shock.q.t.slice(11, 16)} UTC</span><br>
<span class="num small">HEAVEN ${(+shock.q.h).toFixed(1)}% (${sg(shock.dh, 1)}) · DOOM ${(+shock.q.d).toFixed(1)}% (${sg(shock.dd, 1)})</span>
${shock.q.assessment ? `<p>“${esc(shock.q.assessment)}”</p>` : ''}</div>` : ''}
<h2>All indices</h2>
<table class="mt"><thead><tr><th>Index</th><th class="n">${fmtD(BASE.date)}</th><th class="n">${fmtD(CLOSE.date)}</th><th class="n">Week</th></tr></thead><tbody>
${board.map(x => `<tr><td><a href="/${x.slug}/">${esc(x.name)}</a></td><td class="n">${fmt(x.from, x.kind, x.slug)}${x.first ? `<br><span class="dim small">${fmtD(x.first)}</span>` : ''}</td><td class="n">${fmt(x.to, x.kind, x.slug)}</td>${chgCell(x)}</tr>`).join('\n')}
</tbody></table>
<p class="small dim">${quotes.length} quotes over ${WEEK.length} trading days. Free to quote and reproduce with credit, under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>: “HDX10 Weekly ${ID}, hdx10.com/weekly/${ID}”. <a href="/press/">Press kit</a></p>
<div class="nav2"><span>__PREV__</span><span>__NEXT__</span></div>
<p class="dim small foot">HDX10 is an artwork by <a href="https://chronophobe.art">Chronophobe</a>. It measures nothing except what ten machines say when they are asked.</p>
</div></main>
<script data-goatcounter="https://hdx10.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>
</body>
</html>
`;

fs.mkdirSync(path.join(ROOT, 'data/weekly'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data/weekly', ID + '.json'), JSON.stringify(out, null, 1));
fs.mkdirSync(path.join(ROOT, 'weekly', ID), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'weekly', ID, 'page.tmpl'), page);

// archive, prev/next links and sitemap, rebuilt from every saved week
const all = fs.readdirSync(path.join(ROOT, 'data/weekly')).filter(f => /^\d{4}-W\d\d\.json$/.test(f)).sort().map(f => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/weekly', f), 'utf8')));
all.forEach((w, i) => {
  const t = path.join(ROOT, 'weekly', w.id, 'page.tmpl'); if (!fs.existsSync(t)) return;
  const prev = all[i - 1], next = all[i + 1];
  const html = fs.readFileSync(t, 'utf8').replace('__PREV__', prev ? `<a href="/weekly/${prev.id}/">← ${esc(prev.range)}</a>` : '').replace('__NEXT__', next ? `<a href="/weekly/${next.id}/">${esc(next.range)} →</a>` : '');
  fs.writeFileSync(path.join(ROOT, 'weekly', w.id, 'index.html'), html);
});
const arch = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HDX10 Weekly — every week of the exchange</title>
<meta name="description" content="A weekly digest of HDX10, the exchange where ten AI models price heaven and doom for humanity. One permanent page per week.">
<link rel="canonical" href="https://hdx10.com/weekly/">
<meta property="og:title" content="HDX10 Weekly"><meta property="og:image" content="https://hdx10.com/og/weekly.png">
<meta name="twitter:image" content="https://hdx10.com/og/weekly.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans+Condensed:wght@600;700&family=IBM+Plex+Sans:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/idx/page.css">
${NAV_CSS}
<style>.wl{list-style:none;padding:0}.wl li{border-bottom:1px solid var(--line);padding:14px 0}.wl a{font:600 20px/1.3 var(--cond);text-decoration:none}.wl span{display:block;font:500 13px var(--mono);color:var(--dim);margin-bottom:3px}</style>
</head>
<body>
${navHTML('/weekly/')}
<main class="band"><div class="wrap">
<div class="kick">HDX10 Weekly</div>
<h1>Every week of the exchange</h1>
<p class="sub">Published each Monday after Sunday's close. Each week keeps its own page.</p>
<ul class="wl">${[...all].reverse().map(w => `<li><span>${esc(w.id)} · ${esc(w.range)}</span><a href="/weekly/${w.id}/">${esc(w.headline)}</a></li>`).join('\n')}</ul>
</div></main>
<script data-goatcounter="https://hdx10.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>
</body>
</html>
`;
fs.writeFileSync(path.join(ROOT, 'weekly', 'index.html'), arch);
const sm = path.join(ROOT, 'sitemap.xml'); let s = fs.readFileSync(sm, 'utf8');
for (const u of ['weekly/', ...all.map(w => `weekly/${w.id}/`)]) if (!s.includes(`hdx10.com/${u}<`)) s = s.replace('</urlset>', `  <url><loc>https://hdx10.com/${u}</loc></url>\n</urlset>`);
if (!s.includes('hdx10.com/press/<')) s = s.replace('</urlset>', `  <url><loc>https://hdx10.com/press/</loc></url>\n</urlset>`);
fs.writeFileSync(sm, s);
console.log('weekly', ID, RANGE, '·', headline);
