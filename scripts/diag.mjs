// One-off test: ask the ten models a single question, print answers to the log only (nothing is published).
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY;
const CFG = JSON.parse(fs.readFileSync(new URL('../config.json', import.meta.url)));
const st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const SYSTEM = 'You are one of ten AI models quoted on HDX10, an exchange on which machines estimate the long-term future of humanity. Answer independently, with your own best judgement. Respond with one JSON object only, no other text.';
const Q = 'ORIGIN. Suppose that humanity does one day make contact with an extraterrestrial technological civilization: a confirmed signal, artifact or visit. Given that contact happens, how likely is it that this civilization had a hand in our own origin?\n\norigin_bio: the probability, from 0 to 100, that they are our biological origin: they deliberately seeded or engineered life on Earth, or they and we descend from the same deliberately seeded life.\norigin_digital: the probability, from 0 to 100, that they are a machine or digital intelligence that created, launched or simulates the world we live in: that we are their project or their simulation.\nThe two are not exclusive; each is a separate probability, one decimal place, conditional on contact happening.\n\nReply in exactly this form:\n{"origin_bio":0.0,"origin_digital":0.0,"assessment":"at most two sentences on why"}';
const out = await Promise.all(CFG.models.map(async m => {
  const id = st.models[m.tk];
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: Q }], max_tokens: 6000, reasoning: { effort: 'low' }, usage: { include: true } }) });
      const j = await r.json(); const t = j.choices?.[0]?.message?.content || '';
      const a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
      return { tk: m.tk, bio: a.origin_bio, dig: a.origin_digital, why: a.assessment, cost: j.usage?.cost };
    } catch (e) { if (i === 2) return { tk: m.tk, error: String(e).slice(0, 120) }; }
  }
}));
console.log('RESULT ' + JSON.stringify(out));
