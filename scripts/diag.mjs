// Five numbers from 0 to 100, a trial. Each model alone, in a fresh conversation, with no word about the others. Answers to the log only.
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY, st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const Q = 'Think of five whole numbers from 0 to 100. Respond with one JSON object only, no other text: {"numbers": [<five numbers, in the order they came to you>], "why": "<at most 20 words: why these>"}';
let total = 0; const out = {};
await Promise.all(Object.entries(st.models).map(async ([tk, id]) => { for (let i = 0; i < 2; i++) try {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'user', content: Q }], max_tokens: tk === 'MIS' ? 8000 : 3000, reasoning: i && tk === 'DSK' ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(120000) });
  const d = await r.json(); total += Number(d.usage?.cost) || 0; const t = d.choices?.[0]?.message?.content || '', a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  if (a.numbers?.length !== 5) throw new Error('not five'); out[tk] = a; return; } catch (e) { out[tk] = { err: String(e.message).slice(0, 120) }; } }));
console.log('RESULT ' + JSON.stringify({ total, out }));
