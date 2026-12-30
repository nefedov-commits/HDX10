// RSS feed of HDX10: one item per closed trading day, plus the weekly digests and Deep Time moves.
// Writes feed.xml at the site root. Run at the opening bell, after the close (lab.yml).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')); } catch { return d; } };
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const days = rd('data/days.json', []);
const items = [];
const sg = x => (x > 0 ? '+' : x < 0 ? '−' : '±') + Math.abs(x).toFixed(2);

days.forEach((d, i) => {
  const p = days[i - 1];
  const dh = p ? d.h - p.h : null, ddm = p ? d.d - p.d : null;
  const title = `HDX10 close ${d.date}: Heaven ${d.h.toFixed(2)}%, Doom ${d.d.toFixed(2)}%`;
  const lines = [
    `HEAVEN ${d.h.toFixed(2)}%${dh != null ? ` (${sg(dh)})` : ''} · DOOM ${d.d.toFixed(2)}%${ddm != null ? ` (${sg(ddm)})` : ''}`,
    d.eta ? `ASI expected ${Math.round(d.eta)}${d.p != null ? `, ${d.p.toFixed(2)}% for ${d.py || 2027}` : ''}` : '',
    d.agi ? `AGI expected ${Math.round(d.agi)}` : '',
    d.consensus?.title ? `The news the machines cited most: "${d.consensus.title}"${d.consensus.source ? ` (${d.consensus.source})` : ''}` : '',
  ].filter(Boolean);
  items.push({ title, link: `https://hdx10.com/#/day/${d.date}`, guid: `hdx10-close-${d.date}`, date: new Date(d.date + 'T23:59:00Z'), html: lines.map(l => `<p>${esc(l)}</p>`).join('') });
});

const weeks = fs.existsSync(path.join(ROOT, 'data/weekly')) ? fs.readdirSync(path.join(ROOT, 'data/weekly')).filter(f => /^\d{4}-W\d\d\.json$/.test(f)) : [];
for (const f of weeks) {
  const w = rd('data/weekly/' + f, null); if (!w) continue;
  items.push({ title: `HDX10 Weekly ${w.id}: ${w.headline}`, link: `https://hdx10.com/weekly/${w.id}/`, guid: `hdx10-weekly-${w.id}`, date: new Date(w.to + 'T23:59:00Z'), html: `<p>${esc(w.range)}. ${esc(w.headline)}.</p>` });
}

const deep = rd('data/deep/series.json', []);
const NAMES = { labor: 'LABOR', contact: 'CONTACT', qday: 'Q-DAY', peace: 'PEACE', merge: 'MERGE', cult: 'CULT', birth: 'BIRTH', optout: 'OPT OUT', escape: 'ESCAPE', solvent: 'SOLVENT', blackout: 'BLACKOUT', rights: 'RIGHTS', lastpct: 'LAST PERCENT', affair: 'AFFAIR', affairp: 'AFFAIR odds', sim: 'SIMULATION', built: 'BUILT TO BUILD', mergep: 'MERGE odds', cultp: 'AI CULT odds', birthp: 'BIRTH odds', origin_bio: 'ORIGIN bio', origin_dig: 'ORIGIN digital' };
for (const day of fs.existsSync(path.join(ROOT, 'data/deep/days')) ? fs.readdirSync(path.join(ROOT, 'data/deep/days')) : []) {
  const d = rd('data/deep/days/' + day, null); if (!d || !d.moves || !Object.keys(d.moves).length) continue;
  const list = Object.entries(d.moves).map(([k, v]) => `${NAMES[k] || k} ${v > 0 ? '+' : ''}${v}`).join(', ');
  items.push({ title: `Deep Time ${d.date}: ${list}`, link: 'https://hdx10.com/deep/', guid: `hdx10-deep-${d.date}`, date: new Date(d.date + 'T06:10:00Z'), html: `<p>Slow indices that moved today: ${esc(list)}.</p>` });
}
void deep;

items.sort((a, b) => b.date - a.date);
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>HDX10 · Heaven–Doom Exchange</title>
<link>https://hdx10.com/</link>
<atom:link href="https://hdx10.com/feed.xml" rel="self" type="application/rss+xml"/>
<description>Ten AI models price the odds of heaven and doom for humanity. One item per trading day, plus the weekly digest.</description>
<language>en</language>
<lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items.slice(0, 60).map(it => `<item>
<title>${esc(it.title)}</title>
<link>${it.link}</link>
<guid isPermaLink="false">${it.guid}</guid>
<pubDate>${it.date.toUTCString()}</pubDate>
<description>${esc(it.html)}</description>
</item>`).join('\n')}
</channel>
</rss>
`;
fs.writeFileSync(path.join(ROOT, 'feed.xml'), xml);
console.log('feed.xml:', items.length, 'items');
