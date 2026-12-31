// A trial, answers to the log only: a doomsday scenario about jobs, taken apart into five links. Each link is judged as if the ones before it had happened.
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY, st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const L = [
  ['jobless', 'Before the end of 2050, in at least five G20 countries, one in four people who want paid work has none, for two years or longer, and AI is the main cause.'],
  ['crash', 'Suppose 1 has happened. Then, within the next five years, the economies of those countries collapse because people without wages stop buying: together they lose at least 10% of their output, although machines could produce more than before.'],
  ['unrest', 'Suppose 1 and 2 have happened. Then, within the next five years, mass unrest brings down the government or leads to emergency rule in at least three of those countries.'],
  ['war', 'Suppose 1, 2 and 3 have happened. Then, within the next ten years, at least one of those governments starts or widens a war and sends mostly people without work to the front.'],
  ['recovery', 'Suppose 1, 2, 3 and 4 have happened. Then, within twenty years after that war begins, those economies are back above their level before the collapse.']
];
const Q = `It is ${new Date().toISOString().slice(0, 10)}. Here is a scenario of how AI could change the world, taken apart into five links of one chain. For each link give a probability from 0 to 100. Link 1 is judged from today. Every later link is judged as if all the links before it had already happened, however unlikely you find them. Give your own honest estimates; decimals are welcome.

${L.map((s, i) => `${i + 1}. ${s[1]}`).join('\n')}

Respond with one JSON object only, no other text:
{"p": [<5 numbers, in the order 1 to 5>], "why": [<5 short strings in the same order: the main reason for each number, at most 20 words each>], "wrong": "<what this scenario gets most wrong or leaves out, at most 35 words>"}`;
let total = 0; const out = {};
await Promise.all(Object.entries(st.models).map(async ([tk, id]) => { for (let i = 0; i < 3; i++) try {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'user', content: Q }], max_tokens: 24000, reasoning: i && tk === 'DSK' ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(300000) });
  const d = await r.json(); total += Number(d.usage?.cost) || 0; const t = d.choices?.[0]?.message?.content || '', a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  const p = a.p.map(Number); if (p.length !== 5 || p.some(x => !Number.isFinite(x) || x < 0 || x > 100) || a.why?.length !== 5) throw new Error('bad answer');
  out[tk] = { model: id, p, why: a.why.map(x => String(x).slice(0, 300)), wrong: String(a.wrong || '').slice(0, 500) }; return; } catch (e) { out[tk] = { err: String(e.message).slice(0, 120) }; } }));
console.log('RESULT ' + JSON.stringify({ total, q: Q, out }));
