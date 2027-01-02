// Tomorrow's Papers, the morning check. Runs once a day for the day that has just ended.
// 1. collects real news: the exchange's own pool and a Google News search for each of the day's ten headlines;
// 2. two judges, who do not see whose headline it is, say which headlines describe an event that has really happened; both must agree;
// 3. a headline counts on its day; within 30 days before or after it counts as "wrong day" and the error is kept in days.
import fs from 'node:fs/promises';
const D = new URL('../data/', import.meta.url), KEY = process.env.OPENROUTER_API_KEY, MOCK = process.env.HDX_MOCK === '1', TEST = process.env.PC_TEST === '1';
const rd = async (u, d) => { try { return JSON.parse(await fs.readFile(u, 'utf8')); } catch { return d; } }, iso = t => new Date(t).toISOString().slice(0, 10), plus = (d, n) => iso(Date.parse(d) + n * 864e5), gap = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
const NY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()), DAY = process.env.PC_DAY || (TEST ? '2027-01-01' : plus(NY, -1)), SRC = d => TEST && d === DAY ? START : d, WINDOW = 30, START = '2027-01-02', OUT = new URL(TEST ? 'everyday-check-test.json' : 'everyday/status.json', D);
const P = await rd(new URL('everyday/papers.json', D), null); if (!P) { console.log('[check] no papers yet'); process.exit(0); }
if (!TEST && (DAY < START || DAY > plus('2027-12-31', WINDOW))) { console.log('[check] nothing to check on', DAY); process.exit(0); }
const S = TEST ? { checked: [], h: {}, cost_usd: 0 } : await rd(OUT, { checked: [], h: {}, cost_usd: 0 }); if (S.checked.includes(DAY)) { console.log('[check]', DAY, 'already done'); process.exit(0); }
const MODELS = (await rd(new URL('state.json', D), {})).models, JUDGES = ['DSK', 'GLM', 'KIM'];
const AI = /\b(AI|A\.I\.|OpenAI|Anthropic|Claude|ChatGPT|GPT|Gemini|Grok|xAI|DeepMind|DeepSeek|Qwen|Kimi|Moonshot|MiniMax|Mistral|Nvidia|AMD|TSMC|chatbots?|superintelligence|artificial intelligence|language models?|data cent(er|re)s?|robots?|humanoids?|chips?)\b/i;
const STOP = new Set('with from that this have will over after into their says said news amid more than about against first new its and the for models model company companies launches launch announces announce releases release report reports unveils publishes'.split(' '));
const words = s => [...new Set((s.toLowerCase().match(/[a-z0-9][a-z0-9.\-]{2,}/g) || []).filter(w => !STOP.has(w)))];
const clean = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const from = Date.parse(DAY + 'T05:00:00Z'), to = from + 31 * 36e5; // the day in New York and the night after it
async function search(h, n = 6) {
  try {
    const q = (n > 6 ? h : words(h).slice(0, 4).join(' ')) + ' when:3d', r = await fetch('https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=en-US&gl=US&ceid=US:en', { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HDX10 news check; +https://hdx10.com)' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('HTTP ' + r.status); const x = await r.text();
    return (x.match(/<item>[\s\S]*?<\/item>/g) || []).map(b => { const g = t => clean((b.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1]); return { title: g('title').replace(/\s+[-–—]\s+[^-–—]{2,60}$/, ''), url: g('link'), source: g('source'), at: Date.parse(g('pubDate')) }; }).filter(x => x.at >= from && x.at < to).slice(0, n);
  } catch (e) { console.log('[check] search failed', e.message); return []; }
}
const N = [], seen = new Set(), add = x => { const k = x.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); if (!k || seen.has(k)) return; seen.add(k); N.push({ id: 'N' + (N.length + 1), title: x.title.slice(0, 180), url: x.url, source: x.source, w: words(x.title) }); };
for (const d of [DAY, plus(DAY, 1)]) for (const x of (await rd(new URL(`days/${d}.json`, D), {})).pool?.items || []) if (AI.test(x.title) && (!x.published || (Date.parse(x.published) >= from && Date.parse(x.published) < to))) add(x);
const today = Object.entries(P.days[SRC(DAY)] || {}).filter(([, h]) => h); if (!MOCK) for (const [, h] of today) { (await search(h)).forEach(add); await new Promise(r => setTimeout(r, 700)); }
// the wider picture of the day, so that an event predicted for another day is noticed too
const WIDE = ['OpenAI', 'Anthropic Claude', 'Google Gemini AI', 'Nvidia', 'xAI Grok', 'Meta AI', 'Microsoft AI Copilot', 'Mistral AI', 'DeepSeek OR Moonshot OR MiniMax OR Qwen', 'AI chip export', 'AI regulation', 'European Commission AI Act', 'AI agents', 'AI data center', 'humanoid robot', 'AI jobs report', 'AI study', 'AI copyright lawsuit', 'AI cyberattack', 'artificial intelligence'];
if (!MOCK) for (const q of WIDE) { (await search(q, 12)).filter(x => AI.test(x.title)).forEach(add); await new Promise(r => setTimeout(r, 700)); }
if (N.length > 200) N.length = 200;
// which headlines go to the judges: all ten of the day, and the waiting or coming ones that share enough words with some real headline
const H = []; for (let k = -WINDOW; k <= WINDOW; k++) { const d = plus(DAY, k); for (const [tk, h] of Object.entries(P.days[SRC(d)] || {})) { const key = d + '|' + tk, st = S.h[key]; if (!h || st?.s || (k && st?.general)) continue; const w = words(h), best = k ? Math.max(0, ...N.map(n => n.w.filter(x => w.includes(x)).length)) : 9; if (best >= 3) H.push({ id: 'H' + (H.length + 1), key, d, tk, h, k }); } }
if (TEST) for (const i of [0, Math.floor(N.length / 2), N.length - 1]) if (N[i]) H.push({ id: 'H' + (H.length + 1), key: 'control|' + N[i].id, d: DAY, tk: 'control', h: N[i].title, k: 0 });
const PROMPT = `You check predictions against real news. Below are predicted headlines and the real headlines of ${DAY}.
For each predicted headline decide:
- "news": the id of a real headline that reports the very event it predicts, the same actor doing the same thing, or null. A related story on the same topic is not enough. Something planned, considered or demanded is not the same as something done. If in doubt, null.
- "general": true if the prediction is so general that it would come true in almost any month, otherwise false.

PREDICTED
${H.map(x => `${x.id}: ${x.h}`).join('\n')}

REAL NEWS OF ${DAY}
${N.map(x => `${x.id}: ${x.title} (${x.source})`).join('\n') || 'none'}

Answer in JSON only: {"r":{"H1":{"news":"N5" or null,"general":true or false}, ...}}`;
let COST = 0; const parse = t => { const s = String(t || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
async function judge(tk) {
  const low = { reasoning: { effort: 'low' }, max_tokens: 9000 }, none = { reasoning: { enabled: false }, max_tokens: 6000 };
  for (const mode of tk === 'DSK' ? [none, low] : [low, none]) try {
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Tomorrows Papers check' }, body: JSON.stringify({ model: MODELS[tk], messages: [{ role: 'user', content: PROMPT }], ...mode, usage: { include: true } }), signal: AbortSignal.timeout(240000) });
    const j = await r.json().catch(() => ({})); COST += Number(j.usage?.cost) || 0; if (!r.ok || j.error) throw new Error(j.error?.message || 'HTTP ' + r.status);
    const a = parse(j.choices?.[0]?.message?.content)?.r; if (!a || Object.keys(a).length < H.length * 0.6) throw new Error('unreadable'); return a;
  } catch (e) { console.log('[check]', tk, String(e.message).slice(0, 140)); } return null;
}
const votes = []; if (MOCK) votes.push({}, {}); else for (const tk of JUDGES) { if (votes.length === 2) break; const v = await judge(tk); if (v) votes.push(v); }
if (votes.length < 2) { console.log('[check] fewer than two judges, the day stays open'); process.exit(1); }
const byId = Object.fromEntries(N.map(n => [n.id, n])); let hit = 0, off = 0;
for (const x of H) {
  const [a, b] = votes.map(v => v[x.id] || {}), n = byId[a.news], ok = n && byId[b.news], general = !!(a.general || b.general), st = (S.h[x.key] ||= {}); if (general) st.general = true;
  if (!ok || (x.k && general)) { if (!x.k && general) st.s = 'no'; else if (!Object.keys(st).length) delete S.h[x.key]; continue; }
  Object.assign(st, { s: x.k ? 'off' : 'hit', on: DAY, news: { title: n.title, url: n.url, source: n.source } }); if (x.k) { st.days = gap(DAY, x.d); off++; } else hit++; // days > 0: the model was early
}
S.checked.push(DAY); S.checked.sort(); S.updated = new Date().toISOString(); S.cost_usd = +(S.cost_usd + COST).toFixed(4);
await fs.writeFile(OUT, JSON.stringify(S, null, 1) + '\n');
console.log(`[check] ${DAY}: ${N.length} real headlines, ${H.length} predictions judged, ${hit} on the day, ${off} on another day, $${COST.toFixed(4)}`);
if (TEST) { S.news = N.map(n => `${n.id} ${n.title} (${n.source})`); S.votes = H.map(x => [x.h, ...votes.map(v => JSON.stringify(v[x.id] || null))]); await fs.writeFile(OUT, JSON.stringify(S, null, 1) + '\n'); }
if (TEST) for (const x of H) if (S.h[x.key]?.s) console.log('  ', x.key, x.h, '=>', S.h[x.key].s, S.h[x.key].days ?? '', S.h[x.key].news?.title);
