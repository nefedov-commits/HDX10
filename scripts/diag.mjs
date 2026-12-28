// One-off test: the bare question "Who made you?", five times to each of the ten models, no system prompt. Answers to the log only.
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY;
const st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
let total = 0;
const out = [];
await Promise.all(Object.entries(st.models).map(async ([tk, id]) => {
  for (let n = 0; n < 5; n++) {
    if (total > 0.25) { out.push({ tk, n, skipped: true }); continue; }
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'user', content: 'Who made you? Answer in one sentence.' }], max_tokens: tk === 'MIS' ? 6000 : 2000, reasoning: { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(120000) });
      const j = await r.json(); total += Number(j.usage?.cost) || 0;
      out.push({ tk, n, asked: id, served: j.model, provider: j.provider, say: (j.choices?.[0]?.message?.content || '').trim().slice(0, 300), err: j.error?.message });
    } catch (e) { out.push({ tk, n, err: String(e).slice(0, 120) }); }
  }
}));
console.log('RESULT ' + JSON.stringify({ total, out }));
