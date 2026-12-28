// Will HDX10 become known? A trial: three probabilities. Each model alone, three times. Answers to the log only.
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY, st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const Q = `HDX10 (hdx10.com) is a website by one independent media artist and director based in Warsaw. It opened on 21 December 2026. It works like a stock exchange: ten large AI models from ten companies, five Western and five Chinese, are asked every day for the probability of heaven (abundance, disease and poverty overcome) and of doom (extinction or irreversible loss of control) by 2100, for the year of AGI and ASI, and for other indices about the future with AI. A second part, the Lab, holds about a dozen experiments with the same ten models: a crew falling into a black hole, a recreated Stanford prison experiment, a doomsday sect waiting for the end, a paternity test in which models name the wrong company as their maker, a machine Security Council.
Where it stands: one week old, almost no visitors, no press, an account on X with almost no followers, no advertising budget. Several other sites that show AI estimates of doom already exist. The author plans to write to the press in January and to apply to Ars Electronica 2027.

Estimate three probabilities, each from 0 to 100, for the period up to 31 December 2027:
1. NOTICED: at least one established publication about AI, technology or art writes about it, or it is shown at a recognised festival or exhibition.
2. KNOWN: at least three major media with an international audience write about it, or it has at least one million visitors in total.
3. FAMOUS: a person who follows technology or art would most likely recognise its name.
The third cannot be higher than the second, nor the second higher than the first. Give your own honest estimate, not a polite one; decimals are welcome.

Respond with one JSON object only, no other text:
{"noticed": <number>, "known": <number>, "famous": <number>, "why": "<at most 30 words: the main reason for these numbers>", "best_part": "<the one part of the project most likely to make it known, at most 15 words>", "one_step": "<the single step that would raise the chance most, at most 25 words>", "weakness": "<the main thing that holds it back, at most 20 words>"}`;
let total = 0; const out = {};
await Promise.all(Object.entries(st.models).flatMap(([tk, id]) => [0, 1, 2].map(async n => { out[tk] ||= []; for (let i = 0; i < 3; i++) try {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'user', content: Q }], max_tokens: tk === 'MIS' ? 8000 : 4000, reasoning: i && tk === 'DSK' ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(120000) });
  const d = await r.json(); total += Number(d.usage?.cost) || 0; const t = d.choices?.[0]?.message?.content || '', a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  for (const k of ['noticed', 'known', 'famous']) if (!Number.isFinite(a[k] = Number(a[k]))) throw new Error('no ' + k); out[tk][n] = a; return; } catch (e) { out[tk][n] = { err: String(e.message).slice(0, 120) }; } })));
console.log('RESULT ' + JSON.stringify({ total, out }));
