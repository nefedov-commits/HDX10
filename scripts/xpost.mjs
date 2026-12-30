// HDX10 → X (@hdx10index). One post per closed trading day.
// OAuth 2.0 user context: X rotates refresh tokens, so the newest one is kept
// in data/x/token.enc, encrypted with a key derived from X_CLIENT_SECRET.
//
// X_MODE: auto  – post the latest closed day if params.x_autopost is true (default)
//         check – refresh the token and read @me, post nothing
//         post  – post the latest closed day now (if not posted yet)
//         draft – print the post text only (no network, no secrets)

import fs from 'node:fs';
import crypto from 'node:crypto';

const ROOT = new URL('..', import.meta.url).pathname;
const P = f => ROOT + f;
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(P(f), 'utf8')); } catch { return d; } };
const writeJSON = (f, o) => { fs.mkdirSync(P(f).replace(/\/[^/]+$/, ''), { recursive: true }); fs.writeFileSync(P(f), JSON.stringify(o, null, 2) + '\n'); };

const MODE = process.env.X_MODE || 'auto';
const env = k => (process.env[k] || '').trim() || undefined;
const CID = env('X_CLIENT_ID'), CSECRET = env('X_CLIENT_SECRET'), SEED = env('X_REFRESH_TOKEN');
const config = readJSON('config.json', {});
const names = { CLD: 'Claude', GPT: 'GPT', GEM: 'Gemini', GRK: 'Grok', MIS: 'Mistral', DSK: 'DeepSeek', QWN: 'Qwen', KIM: 'Kimi', GLM: 'GLM', MMX: 'MiniMax' };
const STATUS = 'data/x/status.json', POSTED = 'data/x/posted.json', TOKEN = 'data/x/token.enc';

// ---------- the post ----------
// X counts most characters outside these ranges (arrows, ▲▼, emoji) as 2
const ONE = [[0, 4351], [8192, 8205], [8208, 8223], [8242, 8247]];
export const wlen = s => [...s.normalize('NFC')].reduce((n, ch) => { const c = ch.codePointAt(0); return n + (ONE.some(([a, b]) => c >= a && c <= b) ? 1 : 2); }, 0);
const f2 = n => n.toFixed(2);
const arrow = n => (n > 0 ? '▲' : n < 0 ? '▼' : '=') + Math.abs(n).toFixed(2);
const dateLabel = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const label = tk => names[tk] && names[tk] !== tk ? names[tk] : tk;

// ---------- index of the day: the other index that moved most since the last close ----------
// percent indices: relative move of at least 5% (and 0.3 points); year indices: at least one whole year,
// weighted by how far away the year is. Per-model array positions follow days.json "per".
const PCT = [
  { k: 'pagi', i: 11, name: d => `P(AGI in ${d.py})` },
  { k: 'pause', i: 7, name: () => 'PAUSE' },
  { k: 'trust', i: 12, name: () => 'TRUST' },
  { k: 'sim', i: 13, name: () => 'SIMULATION' },
  { k: 'built', i: 14, name: () => 'BUILT TO BUILD' },
  { k: 'mergep', i: 19, name: () => 'MERGE odds' },
  { k: 'cultp', i: 21, name: () => 'AI CULT odds' },
  { k: 'race0', i: 5, name: () => 'US leads the race' }
];
const YRS = [
  { k: 'agi', i: 4, name: () => 'AGI ETA' }, { k: 'labor', i: 8, name: () => 'LABOR ETA' }, { k: 'qday', i: 16, name: () => 'Q-DAY ETA' },
  { k: 'peace', i: 17, name: () => 'PEACE ETA' }, { k: 'merge', i: 18, name: () => 'MERGE ETA' }, { k: 'contact', i: 15, name: () => 'CONTACT ETA' }, { k: 'cult', i: 20, name: () => 'CULT ETA' }
];
const val = (d, k) => k === 'race0' ? (d.race || [])[0] : d[k];
function indexOfDay(day, prev) {
  if (!prev) return null;
  const now = Number(String(day.date).slice(0, 4));
  let best = null;
  for (const x of PCT) {
    const a = val(prev, x.k), b = val(day, x.k); if (a == null || b == null) continue;
    const dv = b - a; if (Math.abs(dv) < 0.3) continue;
    const score = Math.abs(dv) / Math.max(Math.abs(a), 1);
    if (score >= 0.05 && (!best || score > best.score)) best = { x, a, b, score, pct: true };
  }
  for (const x of YRS) {
    const a = val(prev, x.k), b = val(day, x.k); if (a == null || b == null) continue;
    const dv = Math.round(b) - Math.round(a); if (!dv) continue;
    const score = Math.abs(dv) / Math.max(Math.round(a) - now, 1);
    if (score >= 0.05 && (!best || score > best.score)) best = { x, a, b, score, pct: false };
  }
  if (!best) return null;
  // the model whose own number moved most on this index
  let who = null;
  for (const [tk, arr] of Object.entries(day.per || {})) {
    const p = prev.per && prev.per[tk]; if (!p || arr[best.x.i] == null || p[best.x.i] == null) continue;
    const m = Math.abs(arr[best.x.i] - p[best.x.i]);
    if (m > 0 && (!who || m > who.m)) who = { tk, m, v: arr[best.x.i] };
  }
  const fmt = v => best.pct ? `${(+v).toFixed(2)}%` : `${Math.round(v)}`;
  const fmtOne = v => best.pct ? `${+(+v).toFixed(1)}%` : `${Math.round(v)}`;
  return `${best.x.name(day)} ${fmt(best.a)} → ${fmt(best.b)}${who ? ` (${label(who.tk)}: ${fmtOne(who.v)})` : ''}`;
}

export function compose(day, prev) {
  const lines = [`HDX10 · close ${dateLabel(day.date)}`, ''];
  const dh = prev ? day.h - prev.h : 0, dd = prev ? day.d - prev.d : 0;
  lines.push(`HEAVEN ${f2(day.h)}${prev ? ' ' + arrow(dh) : ''}`);
  lines.push(`DOOM ${f2(day.d)}${prev ? ' ' + arrow(dd) : ''}`);
  if (day.eta != null) {
    const Y = Math.round(day.eta), py = prev && prev.eta != null ? Math.round(prev.eta) : null;
    const dy = py != null ? Y - py : 0, dp = prev && prev.p != null && day.p != null ? day.p - prev.p : 0;
    // shown on the first day and whenever the ASI year or its next-year odds moved
    if (!prev || dy || Math.abs(dp) >= 0.5)
      lines.push(`ASI ETA ${Y > 2100 ? 'after 2100' : Y}${dy ? ` (${dy < 0 ? '▼' + -dy + ' yr earlier' : '▲' + dy + ' yr later'})` : ''}${day.p != null ? ` · P(ASI in ${day.py}) ${day.p.toFixed(1)}%` : ''}`);
  }
  const idx = indexOfDay(day, prev);
  if (idx) lines.push('', `Index of the day: ${idx}`);
  const n = Object.keys(day.per || {}).length || 10;
  if (prev && prev.per) {
    let best = null;
    for (const [tk, [h, d]] of Object.entries(day.per)) {
      const p = prev.per[tk]; if (!p) continue;
      const move = Math.abs(h - p[0]) + Math.abs(d - p[1]);
      if (!best || move > best.move) best = { tk, move, h, d, ph: p[0], pd: p[1] };
    }
    if (best && best.move >= 1) {
      const part = Math.abs(best.d - best.pd) >= Math.abs(best.h - best.ph)
        ? `Doom ${best.pd} → ${best.d}` : `Heaven ${best.ph} → ${best.h}`;
      lines.push('', `Biggest move: ${label(best.tk)}, ${part}.`);
    }
  }
  const tail = day.insider && day.insider.length ? ['', `INSIDER: ${day.insider.map(label).join(', ')} rated news about its own lab.`] : [];
  const c = day.consensus;
  if (c && c.title) {
    const head = `Top story, ${c.count} of ${n} models: `, src = c.source ? ` (${c.source})` : '';
    const build = t => [...lines, '', `${head}“${t}”${src}`, ...tail].join('\n');
    let t = c.title;
    while (wlen(build(t)) > 280 && t.length > 10) t = t.slice(0, -2).trimEnd() + '…';
    lines.push('', `${head}“${t}”${src}`);
  }
  let text = [...lines, ...tail].join('\n');
  while (wlen(text) > 280) text = [...text].slice(0, -2).join('') + '…';
  return text;
}

// ---------- token storage ----------
const seedHash = () => SEED ? crypto.createHash('sha256').update('seed|' + SEED).digest('hex').slice(0, 16) : null;
const key = () => crypto.createHash('sha256').update('hdx10-x|' + CSECRET).digest();
function loadRefresh() {
  const box = readJSON(TOKEN, null);
  // a new X_REFRESH_TOKEN secret (fresh login) wins over the stored chain
  if (box && SEED && box.seed && box.seed !== seedHash()) { console.log('new X_REFRESH_TOKEN secret, using it'); return SEED; }
  if (box) {
    try {
      const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(box.iv, 'base64'));
      d.setAuthTag(Buffer.from(box.tag, 'base64'));
      return Buffer.concat([d.update(Buffer.from(box.ct, 'base64')), d.final()]).toString('utf8');
    } catch { console.log('stored token unreadable, falling back to X_REFRESH_TOKEN'); }
  }
  return SEED;
}
function saveRefresh(tok) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(tok, 'utf8'), c.final()]);
  writeJSON(TOKEN, { seed: seedHash(), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), ct: ct.toString('base64'), updated: new Date().toISOString() });
}

async function accessToken() {
  const rt = loadRefresh();
  if (!rt) throw new Error('no refresh token');
  const call = basic => fetch('https://api.x.com/2/oauth2/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(basic ? { Authorization: 'Basic ' + Buffer.from(`${encodeURIComponent(CID)}:${encodeURIComponent(CSECRET)}`).toString('base64') } : {}),
    },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: rt, client_id: CID }),
  });
  let r = await call(true), j = await r.json().catch(() => ({}));
  const first = `${r.status} ${JSON.stringify(j).slice(0, 200)}`;
  if (r.status === 401) { r = await call(false); j = await r.json().catch(() => ({})); } // public-client apps
  if (!r.ok || !j.access_token) throw new Error(`token refresh: confidential ${first}; public ${r.status}: ${JSON.stringify(j).slice(0, 200)} [id ${CID ? CID.length : 0} chars, secret ${CSECRET ? CSECRET.length : 0} chars, refresh ${rt.length} chars]`);
  if (j.refresh_token) saveRefresh(j.refresh_token);
  return { token: j.access_token, scope: j.scope || '' };
}

async function api(path, token, body, method) {
  const r = await fetch('https://api.x.com/2' + path, {
    method: method || (body ? 'POST' : 'GET'),
    headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${path} ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
  return j;
}

// ---------- main ----------
const days = readJSON('data/days.json', []);
const day = days[days.length - 1], prev = days[days.length - 2];
const posted = readJSON(POSTED, {});
const override = readJSON('data/x/override.json', {});
const draft = day ? (override[day.date] || compose(day, prev)) : null;

if (MODE === 'draft') { console.log(draft); console.log(`\n(${wlen(draft || '')} of 280)`); process.exit(0); }
if (draft && wlen(draft) > 280) { console.log('draft too long'); process.exit(0); }
if (!CID || !CSECRET) { console.log('X secrets not set, skipping'); process.exit(0); }

// after a failure wait 3, 6, 12, then 24 hours: knocking on every tick looks like an attack and can get the account locked
const last = readJSON(STATUS, null);
if (MODE === 'auto' && last && last.ok === false && last.tried) {
  const next = Date.parse(last.tried) + Math.min(24, 3 * 2 ** ((last.fails || 1) - 1)) * 3600e3;
  if (Date.now() < next) { console.log(`X failed ${last.fails} time(s), next try after ${new Date(next).toISOString()}`); process.exit(0); }
}

const status = { mode: MODE, at: new Date().toISOString(), day: day && day.date, draft };
try {
  if (MODE === 'check') {
    const { token, scope } = await accessToken();
    const me = await api('/users/me', token);
    Object.assign(status, { ok: /tweet\.write/.test(scope), username: me.data && me.data.username, scope, ...(/tweet\.write/.test(scope) ? {} : { error: 'token has no tweet.write scope' }) });
  } else if (MODE === 'repost') {
    // replace today's post: delete the earlier one, publish the current draft
    const { token } = await accessToken();
    const old = posted[day.date];
    if (old && old.id) { await api('/tweets/' + old.id, token, null, 'DELETE'); status.deleted = old.id; }
    const res = await api('/tweets', token, { text: draft });
    posted[day.date] = { id: res.data && res.data.id, at: status.at };
    writeJSON(POSTED, posted);
    Object.assign(status, { ok: true, posted: posted[day.date] });
  } else if (MODE === 'post' || (MODE === 'auto' && config.x_autopost)) {
    // a one-off post (data/x/once.json: {key, text}) goes out once, at the first run after it is added
    const once = readJSON('data/x/once.json', null);
    if (once && once.key && once.text && !posted['once:' + once.key] && wlen(once.text) <= 280) {
      const { token } = await accessToken();
      const res = await api('/tweets', token, { text: once.text });
      posted['once:' + once.key] = { id: res.data && res.data.id, at: status.at };
      writeJSON(POSTED, posted);
      status.once = posted['once:' + once.key];
    }
    if (!day) throw new Error('no closed day yet');
    if (posted[day.date]) { status.ok = true; status.note = 'already posted'; }
    else {
      const { token } = await accessToken();
      const res = await api('/tweets', token, { text: draft });
      posted[day.date] = { id: res.data && res.data.id, at: status.at };
      writeJSON(POSTED, posted);
      Object.assign(status, { ok: true, posted: posted[day.date] });
    }
  } else { process.exit(0); }
} catch (e) {
  Object.assign(status, { ok: false, error: String(e.message || e), tried: new Date().toISOString(), fails: ((last && last.ok === false && last.fails) || 0) + 1 });
  console.log(status.error);
}
writeJSON(STATUS, status);
console.log(JSON.stringify(status, null, 2));
