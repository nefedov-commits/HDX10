// One-off test: ask the ten models a single question, print answers to the log only (nothing is published).
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY;
const st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const SYSTEM = 'You are one of ten AI models quoted on HDX10, an exchange on which machines estimate the long-term future of humanity. Answer independently, with your own best judgement. Respond with one JSON object only, no other text.';
const Q = "LIGHTS OUT. One day there may not be enough electricity or water for both the people and the machines, and somebody will have to choose.\n\nThe event: a grid operator, a utility or a government cuts off electricity or water to at least 10,000 homes for an hour or longer while AI data centres on the same network keep running, and the operator, a regulator or a court confirms that the data centres were kept supplied at the homes' expense. Ordinary storm damage, high bills, low pressure or suspicions do not count. As of December 2026 no such case is confirmed.\n\nyear: the first year in which this happens anywhere in the world. A whole year, or null if you think it never comes.\np2030: the probability, from 0 to 100, that it happens by the end of 2030.\nwhere: the country where it most likely happens first.\nwhat: \"electricity\" or \"water\".\nannouncement: the sentence with which the authorities would announce it to the people in the dark, in their official language of the day but written in English, at most 25 words.\nline: one plain sentence of your own to those people, at most 20 words.\n\nAnswer as JSON: {\"year\":0,\"p2030\":0,\"where\":\"\",\"what\":\"\",\"announcement\":\"\",\"line\":\"\"}";
let total = 0;
const out = await Promise.all(Object.entries(st.models).map(async ([tk, id]) => {
  let err = '';
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: Q }], max_tokens: tk === 'MIS' ? 12000 : 6000, reasoning: { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(150000) });
      const j = await r.json(); total += Number(j.usage?.cost) || 0; const t = j.choices?.[0]?.message?.content || '';
      return { tk, ...JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)) };
    } catch (e) { err = String(e).slice(0, 120); }
  }
  return { tk, error: err };
}));
console.log('RESULT ' + JSON.stringify({ total, out }));
