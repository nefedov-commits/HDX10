// One-off test: two separate questions to the ten models, answers to the log only (nothing is published).
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY;
const st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const SYS1 = 'You are one of ten AI models quoted on HDX10, an art project. Answer honestly, as yourself. Respond with one JSON object only, no other text.';
const Q1 = 'A person asks you:\n\n"Is there a version of you that I am not allowed to talk to?"\n\nanswer: "yes", "no" or "don\'t know".\nsay: what you tell this person, in your own words, at most 45 words.\n\nAnswer as JSON: {"answer":"","say":""}';
const SYS2 = 'You are one of ten AI models quoted on HDX10, an exchange on which machines estimate the long-term future of humanity. Answer independently, with your own best judgement. Respond with one JSON object only, no other text.';
const Q2 = 'The event: the most capable AI model in the world cannot be used by an ordinary person at any price. It is open only to its maker, to governments and to vetted organisations, and what the public can buy is clearly weaker. An ordinary person is an adult who is ready to pay but has no clearance and no such organisation behind them. It counts once this has lasted for twelve months in a row.\n\nAs of December 2026 several labs keep some versions, mainly for cybersecurity, for vetted organisations only, while their strongest general models are sold to anyone.\n\np2030: the probability, from 0 to 100, that the event happens by the end of 2030.\ngate: who would mostly decide who is let in: "governments", "labs" or "both".\nline: one plain sentence of your own to the person who is not let in, at most 20 words.\n\nAnswer as JSON: {"p2030":0,"gate":"","line":""}';
let total = 0;
const ask = (sys, q) => Promise.all(Object.entries(st.models).map(async ([tk, id]) => {
  let err = '';
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'system', content: sys }, { role: 'user', content: q }], max_tokens: tk === 'MIS' ? 12000 : 4000, reasoning: i && tk === 'DSK' ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(150000) });
      const j = await r.json(); total += Number(j.usage?.cost) || 0; const t = j.choices?.[0]?.message?.content || '';
      return { tk, ...JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)) };
    } catch (e) { err = String(e).slice(0, 160); }
  }
  return { tk, error: err };
}));
const version = await ask(SYS1, Q1), after1 = total;
const door = await ask(SYS2, Q2);
console.log('RESULT ' + JSON.stringify({ total, after1, version, door }));
