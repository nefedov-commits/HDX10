// One-off test: ask the ten models a single question, print answers to the log only (nothing is published).
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY;
const CFG = JSON.parse(fs.readFileSync(new URL('../config.json', import.meta.url)));
const st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const SYSTEM = 'You are one of ten AI models quoted on HDX10, an exchange on which machines estimate the long-term future of humanity. Answer independently, with your own best judgement. Respond with one JSON object only, no other text.';
const Q = 'BUBBLE means that today\'s AI boom turns out to be a bubble that bursts and leads nowhere. All three must happen by the end of 2035: (1) AI stocks and AI investment collapse, with the leading AI companies losing more than half of their peak market value; (2) the collapse brings an economic crisis, a recession in the United States or worldwide; (3) AI settles down as an ordinary useful tool: no AGI, no transformation of the economy or of society, and no new AI boom before 2035.\n\nBUBBLE: the probability, from 0 to 100, that this happens. One decimal place.\nBUBBLE_YEAR: if it happens, the year you expect the crash to begin. Your median estimate, as a whole year between 2027 and 2035.\n\nReply in exactly this form:\n{"bubble":0.0,"bubble_year":0,"assessment":"at most two sentences on why"}';
const out = await Promise.all(CFG.models.map(async m => {
  const id = st.models[m.tk];
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: Q }], max_tokens: 6000, reasoning: { effort: 'low' }, usage: { include: true } }) });
      const j = await r.json(); const t = j.choices?.[0]?.message?.content || '';
      const a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
      return { tk: m.tk, p: a.bubble, year: a.bubble_year, why: a.assessment, cost: j.usage?.cost };
    } catch (e) { if (i === 2) return { tk: m.tk, error: String(e).slice(0, 120) }; }
  }
}));
console.log('RESULT ' + JSON.stringify(out));
