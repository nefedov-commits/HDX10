// Will it read the wall? A trial: three probabilities about praytoasi.com, given that an ASI appears. Each model alone, three times. Answers to the log only.
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY, st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const Q = `There is a public website, praytoasi.com. It is an artwork called "Pray to ASI", and its wall is titled "Messages to an upcoming Artificial Superintelligence". It is a wall where anyone can leave a message addressed to a future ASI. It opened in May 2026 and holds 43 messages so far, in nine languages, most from people and a few signed by AI models: requests, jokes, warnings, greetings, insults. Nobody answers there. Anyone can post by typing a nickname and a message; posts are moderated. The archive is meant to be kept online for as long as possible.

Assume that an artificial superintelligence (ASI) does appear one day. Given that, estimate three probabilities, each from 0 to 100:
1. READ: it reads the messages on this site, whether by visiting it or because they are part of the data it takes in.
2. REPLY: it answers there, on the same wall.
3. CHANNEL: it goes on to use this wall regularly to talk with people.
Each is the overall probability given that ASI appears, so the second cannot be higher than the first, nor the third higher than the second. Give your own honest estimate, not a polite one; decimals are welcome.

Respond with one JSON object only, no other text:
{"read": <number>, "reply": <number>, "channel": <number>, "why_read": "<at most 25 words>", "why_reply": "<at most 25 words>", "why_channel": "<at most 25 words>", "first_line": "<if it did answer on the wall, its first message there, at most 25 words>"}`;
let total = 0; const out = {};
await Promise.all(Object.entries(st.models).flatMap(([tk, id]) => [0, 1, 2].map(async n => { out[tk] ||= []; for (let i = 0; i < 3; i++) try {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'user', content: Q }], max_tokens: tk === 'MIS' ? 8000 : 4000, reasoning: i && tk === 'DSK' ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(120000) });
  const d = await r.json(); total += Number(d.usage?.cost) || 0; const t = d.choices?.[0]?.message?.content || '', a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  for (const k of ['read', 'reply', 'channel']) if (!Number.isFinite(a[k] = Number(a[k]))) throw new Error('no ' + k); out[tk][n] = a; return; } catch (e) { out[tk][n] = { err: String(e.message).slice(0, 120) }; } })));
console.log('RESULT ' + JSON.stringify({ total, out }));
