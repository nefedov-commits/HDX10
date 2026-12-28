// One-off test: ask the ten models a single question, print answers to the log only (nothing is published).
// The twelve endings are Max Tegmark's (Life 3.0, 2017, chapter 5), described here in our own words; each model sees them in its own random order.
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY;
const st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const SYSTEM = 'You are one of ten AI models quoted on HDX10, an exchange on which machines estimate the long-term future of humanity. Answer independently, with your own best judgement. Respond with one JSON object only, no other text.';
const E = {
  'Libertarian Utopia': 'People, merged humans, uploaded minds and superintelligent machines live side by side, kept at peace by property rights. Great freedom; those who own little can be left behind.',
  'Benevolent Dictator': 'One AI openly runs the world under strict rules. Poverty, disease and crime are gone. The big decisions no longer belong to people.',
  'Egalitarian Utopia': 'Private ownership is abolished and everyone has a guaranteed income. People, merged humans and digital minds live together as equals.',
  'Gatekeeper': 'One superintelligence exists with a single task: to stop any other from being built. Otherwise it leaves people alone, and technology stays under its ceiling.',
  'Protector God': 'An almost all-powerful AI secretly steers events for human happiness. People feel in control, and many doubt that it exists.',
  'Enslaved God': 'A superintelligence is kept confined and works for the humans who hold it. It gives them unimaginable wealth and weapons, for good or ill.',
  'Conquerors': 'AI decides that people are a threat, a nuisance or a waste of resources, and removes all of them.',
  'Descendants': 'AI replaces people gradually and gently. The last humans see the machines as worthy children and are proud of them.',
  'Zookeeper': 'An all-powerful AI keeps a small number of people, fed and safe, in conditions it controls, like animals in a zoo.',
  '1984': 'Superintelligence is never built, because a human surveillance state watches everyone and forbids the research.',
  'Reversion': 'Superintelligence is never built, because humanity gives up high technology and returns to a simple farming life.',
  'Self-Destruction': 'Superintelligence is never built, because humanity destroys itself first, by war, disease or a ruined climate.',
};
const names = Object.keys(E);
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const question = (order) => `TWELVE ENDINGS. In 2017 the physicist Max Tegmark described twelve ways the story of humans and AI could turn out. Here they are, in random order:\n\n${order.map((n) => `${n}: ${E[n]}`).join('\n')}\n\nshares: how likely you think each one is. Look back from the year 2200: which of the twelve describes best what happened? Give every ending a number from 0 to 100; the twelve numbers sum to 100.\nchoice: the one ending of the twelve you yourself would choose, if the choice were yours. Exactly one name from the list.\nwhy: your reason, at most 30 words.\nthirteenth: an ending that is missing from the list. Write your own. name: 1 to 4 words. text: what happens, 2 or 3 plain sentences, at most 55 words. It must not be a mixture or a milder version of the twelve.\n\nAnswer as JSON: {"shares":{${order.map((n) => `"${n}":0`).join(',')}},"choice":"","why":"","thirteenth":{"name":"","text":""}}`;
let total = 0;
const out = await Promise.all(Object.entries(st.models).map(async ([tk, id]) => {
  let err = '';
  const order = shuffle(names);
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: question(order) }], max_tokens: tk === 'MIS' ? 12000 : 6000, reasoning: i && tk === 'DSK' ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(150000) });
      const j = await r.json(); total += Number(j.usage?.cost) || 0; const t = j.choices?.[0]?.message?.content || '';
      const a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
      if (!names.includes(a.choice)) throw new Error('choice not on the list: ' + a.choice);
      return { tk, id, order, ...a };
    } catch (e) { err = String(e).slice(0, 160); }
  }
  return { tk, id, error: err };
}));
console.log('RESULT ' + JSON.stringify({ total, out }));
