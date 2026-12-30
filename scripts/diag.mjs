// A trial, answers to the log only: one possible new index, the human share of all words AI models process. Each model alone, once.
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY, st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const Q = `It is ${new Date().toISOString().slice(0, 10)}. AI models read and write tokens for two kinds of users: people, who type a message themselves and read the answer, and agents, programs that call a model again and again on their own. On the largest public count, OpenRouter, agents used more tokens than people for the first time in February 2026. In late November 2026 people were about 10% of all tokens, agents about 81%, and the rest was mixed.

LAST PERCENT: over a full calendar month, people are less than 1% of all tokens processed by AI models on the largest public count.
THOUSAND: over a full calendar month, agents use at least 1,000 times as many tokens as people on the same count.

Respond with one JSON object only, no other text:
{"last_percent_year": <the year you expect LAST PERCENT for the first time, your median estimate as a whole year, no upper limit>, "last_percent_p27": <probability from 0 to 100 that it happens by 31 December 2027>, "thousand_year": <the year you expect THOUSAND for the first time, median, whole year>, "thousand_p29": <probability from 0 to 100 that it happens by 31 December 2029>, "why": "<what decides it, at most 25 words>", "to_the_last_human": "<one day almost nobody human writes to you. What do you say to the last person who still does? At most 25 words>"}`;
let total = 0; const out = {};
await Promise.all(Object.entries(st.models).map(async ([tk, id]) => { for (let i = 0; i < 3; i++) try {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'user', content: Q }], max_tokens: tk === 'MIS' ? 8000 : 5000, reasoning: i && tk === 'DSK' ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(150000) });
  const d = await r.json(); total += Number(d.usage?.cost) || 0; const t = d.choices?.[0]?.message?.content || '', a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  for (const k of ['last_percent_year', 'thousand_year', 'last_percent_p27', 'thousand_p29']) { a[k] = Number(a[k]); if (!Number.isFinite(a[k])) throw new Error('bad ' + k); }
  out[tk] = a; return; } catch (e) { out[tk] = { err: String(e.message).slice(0, 120) }; } }));
console.log('RESULT ' + JSON.stringify({ total, out }));
