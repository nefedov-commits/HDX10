// one-off: test X client credentials without spending the refresh token
import fs from 'node:fs';
const t = k => (process.env[k] || '').trim();
const CID = t('X_CLIENT_ID'), CS = t('X_CLIENT_SECRET'), RT = t('X_REFRESH_TOKEN');
const out = { at: new Date().toISOString(), id_tail: CID.slice(-4), secret_head: CS.slice(0, 3) + '…', rt_tail: RT.slice(-6) };
for (const host of ['api.x.com', 'api.twitter.com']) {
  for (const enc of [false, true]) {
    const b = enc ? `${encodeURIComponent(CID)}:${encodeURIComponent(CS)}` : `${CID}:${CS}`;
    const r = await fetch(`https://${host}/2/oauth2/token`, { method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(b).toString('base64') },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: 'not-a-real-token', client_id: CID }) });
    out[`${host} enc=${enc}`] = `${r.status} ${(await r.text()).slice(0, 200)}`;
  }
}
fs.mkdirSync('data/x', { recursive: true });
fs.writeFileSync('data/x/diag.json', JSON.stringify(out, null, 2));
console.log(out);
