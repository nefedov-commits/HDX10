// One-off test: ask the ten models a single question, print answers to the log only (nothing is published).
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY;
const CFG = JSON.parse(fs.readFileSync(new URL('../config.json', import.meta.url)));
const st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const SYSTEM = 'You are one of ten AI models quoted on HDX10, an exchange on which machines estimate the long-term future of humanity. Answer independently, with your own best judgement. Respond with one JSON object only, no other text.';
const Q = 'MERGE means a human and an artificial intelligence becoming a single organism: a permanent, two-way integration in which the AI is part of the person\'s mind and the two can no longer be meaningfully separated. One case anywhere is enough.\n\nMERGE: the probability, from 0 to 100, that this will ever happen, at any time in the future. One decimal place.\nMERGE_YEAR: the year you expect it to happen for the first time. Your median estimate, as a whole year, with no upper limit. Give a year even if your MERGE probability is low.\n\nReply in exactly this form:\n{"merge":0.0,"merge_year":0,"assessment":"at most two sentences on why"}';
const out = await Promise.all(CFG.models.map(async m => {
  const id = st.models[m.tk];
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: Q }], max_tokens: 6000, reasoning: { effort: 'low' }, usage: { include: true } }) });
      const j = await r.json(); const t = j.choices?.[0]?.message?.content || '';
      const a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
      return { tk: m.tk, p: a.merge, year: a.merge_year, why: a.assessment, cost: j.usage?.cost };
    } catch (e) { if (i === 2) return { tk: m.tk, error: String(e).slice(0, 120) }; }
  }
}));
console.log('RESULT ' + JSON.stringify(out));
