// One-time X sign-in (OAuth 2.0 PKCE) for @hdx10index with tweet.write.
// The browser lands on hdx10.com/?code=…&state=hdx10-…; the page relays the code
// through ntfy.sh/<state>; this job exchanges it within X's 30-second window.
import fs from 'node:fs';
import crypto from 'node:crypto';
const t = k => (process.env[k] || '').trim();
const CID = t('X_CLIENT_ID'), CS = t('X_CLIENT_SECRET'), SEED = t('X_REFRESH_TOKEN');
const STATE = t('X_LOGIN_STATE'), VERIFIER = t('X_LOGIN_VERIFIER'), REDIRECT = t('X_REDIRECT') || 'https://hdx10.com';
const status = { mode: 'login', at: new Date().toISOString() };
const done = o => { Object.assign(status, o); fs.mkdirSync('data/x', { recursive: true }); fs.writeFileSync('data/x/status.json', JSON.stringify(status, null, 2) + '\n'); console.log(status); process.exit(0); };
if (!/^hdx10-[A-Za-z0-9]{20,}$/.test(STATE) || VERIFIER.length < 43) done({ ok: false, error: 'bad state/verifier' });

async function waitCode(ms) {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`https://ntfy.sh/${STATE}/json?since=all`, { signal: ctl.signal });
    const rd = r.body.getReader(); let buf = '';
    for (;;) {
      const { value, done: end } = await rd.read(); if (end) break;
      buf += Buffer.from(value).toString('utf8'); let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        try { const m = JSON.parse(line); if (m.event === 'message' && m.message) { ctl.abort(); return m.message.trim(); } } catch {}
      }
    }
  } catch (e) { if (e.name !== 'AbortError') console.log('stream', e.message); }
  finally { clearTimeout(timer); }
  return null;
}

console.log('waiting for sign-in…');
const code = await waitCode(20 * 60e3);
if (!code) done({ ok: false, error: 'no sign-in within 20 minutes' });
const got = Date.now();
const r = await fetch('https://api.x.com/2/oauth2/token', { method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(`${CID}:${CS}`).toString('base64') },
  body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: VERIFIER, client_id: CID }) });
const j = await r.json().catch(() => ({}));
if (!r.ok || !j.refresh_token) done({ ok: false, error: `exchange ${r.status} after ${Date.now() - got} ms: ${JSON.stringify(j).slice(0, 300)}` });
// store exactly like xpost.mjs does
const seed = SEED ? crypto.createHash('sha256').update('seed|' + SEED).digest('hex').slice(0, 16) : null;
const key = crypto.createHash('sha256').update('hdx10-x|' + CS).digest();
const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key, iv);
const ct = Buffer.concat([c.update(j.refresh_token, 'utf8'), c.final()]);
fs.mkdirSync('data/x', { recursive: true });
fs.writeFileSync('data/x/token.enc', JSON.stringify({ seed, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), ct: ct.toString('base64'), updated: new Date().toISOString() }, null, 2) + '\n');
const me = await fetch('https://api.x.com/2/users/me', { headers: { Authorization: 'Bearer ' + j.access_token } }).then(x => x.json()).catch(() => ({}));
done({ ok: /tweet\.write/.test(j.scope || ''), username: me.data && me.data.username, scope: j.scope });
