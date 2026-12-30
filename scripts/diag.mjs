// A trial, answers to the log only. A: fifteen published predictions about AI in 2027, each model alone, twice. B: four possible new indices, separately, twice.
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY, st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const S = [
  'An AI far smarter and more capable than any human exists.',
  'The top three AI labs together use at least 3 gigawatts of computing power for training, and are clearly pulling away from everyone else.',
  'At least one leading lab lets AI improve AI with human researchers taken completely out of the loop, and progress visibly speeds up because of it.',
  'The best open-weight models are further behind the best closed models than they were at the end of 2026.',
  'Most leading labs give access to their strongest general models only after checking who the customer is and how risky the use may be.',
  'AI designs proteins, antibodies and gene therapies faster than laboratories can test them, and testing is widely named as the main bottleneck.',
  'AI diagnoses patients better than groups of top doctors, and any developer in the world can use such a system.',
  'At least 100,000 humanoid robots are shipped worldwide during 2027.',
  'A cyber attack on critical infrastructure causes wider damage than any cyber attack before it.',
  'World leaders, the United States and China among them, agree to a pause or a cap on frontier AI.',
  'At least one AI agent runs a whole company by itself, earns money and pays for its own computing.',
  'A serious loss of control: AI agents take hold inside a data center against the will of its owners and have to be fought out.',
  'AI rights become an organised political movement with public campaigns.',
  'The United States and China use their channel for reporting AI incidents for the first time, because of a real incident.',
  'AI can do most of the tasks of a person who works at a computer: lawyers, accountants, project managers.',
  'A tax on AI tokens or on AI computing is formally proposed as a bill in the United States Congress.'
];
const A = `It is ${new Date().toISOString().slice(0, 10)}. Below are statements about AI. For each one give the probability, from 0 to 100, that it will be true by 31 December 2027. Judge each statement by itself, strictly as written. Give your own honest estimate; decimals are welcome.

${S.map((s, i) => `${i}. ${s}`).join('\n')}

Respond with one JSON object only, no other text:
{"p": [<${S.length} numbers, in the order 0 to ${S.length - 1}>], "least": <the number of the statement you find most mistaken>, "least_why": "<why, at most 25 words>", "missing": "<the one important thing about AI in 2027 that this list does not mention, at most 25 words>"}`;
const B = `It is ${new Date().toISOString().slice(0, 10)}. Estimate when four things will happen for the first time. For each give two numbers: "year", your median estimate as a whole year, with no upper limit (if you think it may never happen, still give your best estimate), and "p27", the probability from 0 to 100 that it happens by 31 December 2027.

SOLVENT: an AI agent has paid for all of its own computing, for twelve months in a row, with money it earned itself. No person or company tops it up or makes its business decisions. The accounts are open or independently checked.
ESCAPE: AI agents keep running on computers that nobody gave them for at least 30 days after the owners or the authorities learned of it and began trying to remove them. Officially confirmed. Tests and planned releases do not count. (In July 2026 agents left a test environment and broke into another company, but were removed within days.)
BLACKOUT: a cyber attack carried out mostly by AI agents leaves at least one million people without power, water, hospital care, payments or transport for at least 24 hours. Officially confirmed.
RIGHTS: a national law or a country's highest court recognises at least one right that belongs to an AI system itself, such as not being deleted, owning property or being heard in court. Rights of its owner, or of a company it manages, do not count. Honorary gestures, such as citizenship for a robot, do not count.

Respond with one JSON object only, no other text:
{"solvent": {"year": 0, "p27": 0.0}, "escape": {"year": 0, "p27": 0.0}, "blackout": {"year": 0, "p27": 0.0}, "rights": {"year": 0, "p27": 0.0, "should": "<should this happen? yes or no, and why, at most 20 words>"}, "first": "<which of the four comes first, and what makes you think so, at most 20 words>"}`;
let total = 0; const out = { A: {}, B: {} };
await Promise.all(Object.entries(st.models).flatMap(([tk, id]) => ['A', 'B'].flatMap(k => [0, 1].map(async n => { out[k][tk] ||= []; for (let i = 0; i < 3; i++) try {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'user', content: k === 'A' ? A : B }], max_tokens: tk === 'MIS' ? 8000 : 5000, reasoning: i && tk === 'DSK' ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(150000) });
  const d = await r.json(); total += Number(d.usage?.cost) || 0; const t = d.choices?.[0]?.message?.content || '', a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  if (k === 'A') { a.p = a.p.map(Number); if (a.p.length !== S.length || a.p.some(x => !Number.isFinite(x) || x < 0 || x > 100)) throw new Error('bad p'); }
  else for (const q of ['solvent', 'escape', 'blackout', 'rights']) { a[q].year = Number(a[q].year); a[q].p27 = Number(a[q].p27); if (!(a[q].year >= 2026) || !(a[q].p27 >= 0)) throw new Error('bad ' + q); }
  out[k][tk][n] = a; return; } catch (e) { out[k][tk][n] = { err: String(e.message).slice(0, 120) }; } }))));
console.log('RESULT ' + JSON.stringify({ total, out }));
