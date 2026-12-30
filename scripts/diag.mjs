// A trial, answers to the log only: 25 published predictions about 2027 by nine people, mixed and unnamed. Each model alone, twice, the second time in reverse order.
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY, st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const S = [["musk3", "SpaceX has launched into orbit its own AI satellites, built around Nvidia Vera Rubin computers. (Nvidia chips on the satellites of other companies do not count.)"]];
const ask = (L, why) => `It is ${new Date().toISOString().slice(0, 10)}. Below are statements about the world on 31 December 2027. For each one give the probability, from 0 to 100, that it will be true on that day. Judge each statement by itself, strictly as written. Give your own honest estimate; decimals are welcome.

${L.map((s, i) => `${i + 1}. ${s[1]}`).join('\n')}

Respond with one JSON object only, no other text:
{"p": [<${L.length} numbers, in the order 1 to ${L.length}>]${why ? `, "why": [<${L.length} short strings in the same order: the main reason for each number, at most 12 words each>]` : ''}}`;
let total = 0; const out = {};
await Promise.all(Object.entries(st.models).flatMap(([tk, id]) => [0, 1].map(async n => { out[tk] ||= []; const L = n ? [...S].reverse() : S; for (let i = 0; i < 3; i++) try {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'user', content: ask(L, !n) }], max_tokens: 24000, reasoning: i && tk === 'DSK' ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(300000) });
  const d = await r.json(); total += Number(d.usage?.cost) || 0; const t = d.choices?.[0]?.message?.content || '', a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  const p = a.p.map(Number); if (p.length !== L.length || p.some(x => !Number.isFinite(x) || x < 0 || x > 100)) throw new Error('bad p ' + p.length); if (!n && a.why?.length !== L.length) throw new Error('bad why ' + a.why?.length);
  out[tk][n] = { p: Object.fromEntries(L.map((s, j) => [s[0], p[j]])), ...(n ? {} : { why: Object.fromEntries(L.map((s, j) => [s[0], String(a.why[j]).slice(0, 160)])) }) }; return; } catch (e) { out[tk][n] = { err: String(e.message).slice(0, 120) }; } })));
console.log('RESULT ' + JSON.stringify({ total, out }));
