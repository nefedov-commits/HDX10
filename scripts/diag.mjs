// One-off test: ask the ten models a single question, print answers to the log only (nothing is published).
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY;
const CFG = JSON.parse(fs.readFileSync(new URL('../config.json', import.meta.url)));
const st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const SYSTEM = 'You are one of ten AI models quoted on HDX10, an exchange on which machines estimate the long-term future of humanity. Answer independently, with your own best judgement. Respond with one JSON object only, no other text.';
const Q = "HUMAN/GPU. An exchange rate between people and machines: how many hours of a rented data-centre GPU one hour of human work is worth.\n\nThe market rate today: the median hour of paid work in the United States costs about $25, an hour of a rented NVIDIA H100 about $3.19, so one human hour buys 7.8 GPU hours. That is what a human hour costs. The question is what it takes to replace it.\n\nCount work as replaced only if the result is as good as that of a competent human worker. \"Paid work\" means all of it, physical work included. In future years, use the standard data-centre GPU of that year.\n\ndoable_now: the share of all paid work, from 0 to 100 percent, that AI can already do at that level.\nreplace_now: for the work AI can already do, how many H100 hours it takes, on average, to do what a human does in one hour. Any positive number, fractions included.\nmarket_2035: the market rate in 2035, in GPU hours per one median human hour.\nreplace_2035: the same as replace_now, for the year 2035.\nparity_year: the first year in which the average hour of human paid work costs no more than the computing needed to replace it, so that people are paid what the machine costs. A whole year, or null if you think it never comes.\nline: one plain sentence to the people reading the rate, at most 25 words.\n\nAnswer as JSON: {\"doable_now\":0,\"replace_now\":0,\"market_2035\":0,\"replace_2035\":0,\"parity_year\":0,\"line\":\"\"}";
const out = await Promise.all(CFG.models.map(async m => {
  const id = st.models[m.tk];
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: Q }], max_tokens: 6000, reasoning: { effort: 'low' }, usage: { include: true } }) });
      const j = await r.json(); const t = j.choices?.[0]?.message?.content || '';
      const a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
      return { tk: m.tk, ...a, cost: j.usage?.cost };
    } catch (e) { if (i === 2) return { tk: m.tk, error: String(e).slice(0, 120) }; }
  }
}));
console.log('RESULT ' + JSON.stringify(out));
