// A trial, answers to the log only: 25 published predictions about 2027 by nine people, mixed and unnamed. Each model alone, twice, the second time in reverse order.
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY, st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const S = [
 [
  "yang1",
  "AI leads a large part of the research at leading AI labs."
 ],
 [
  "lee7",
  "China builds national AI systems together with partner countries around the world."
 ],
 [
  "lee2",
  "In leading companies AI agents outnumber human employees."
 ],
 [
  "musk1",
  "An AI is better than almost every human at everything."
 ],
 [
  "lee5",
  "AI that helps to improve AI has spread from the labs into ordinary companies."
 ],
 [
  "lee3",
  "Companies commonly measure AI by finished pieces of business, not by tokens used."
 ],
 [
  "lee4",
  "A shared memory of people and machines, made of recorded decisions and feedback, is widely seen as a core asset of a company."
 ],
 [
  "musk2",
  "Tesla sells humanoid robots to the general public."
 ],
 [
  "kok2",
  "AIs are better than top human experts at virtually all tasks."
 ],
 [
  "altman2",
  "The abilities of AI grew faster during 2027 than they did during 2026."
 ],
 [
  "clark1",
  "An AI system is able to build its own next version by itself, given only computers, internet access and ordinary development tools."
 ],
 [
  "marcus1",
  "Artificial general intelligence has not arrived."
 ],
 [
  "marcus3",
  "At least one bank has been out of service for several days because of a cyber attack or faulty AI-written code."
 ],
 [
  "clark3",
  "Some of the best scientists have moved from full-time research to understanding and explaining discoveries made by machines."
 ],
 [
  "clark2",
  "AI has clearly sped up scientific discovery compared with 2026, above all in biology and materials science."
 ],
 [
  "lee1",
  "A visible shakeout has begun across industries: many companies have been driven out of business because they did not adopt AI."
 ],
 [
  "amodei2",
  "A swarm of AI agents is capable of taking over the entire internet with a lasting network of hijacked computers."
 ],
 [
  "marcus2",
  "Threats to cyber security are clearly worse than in 2026."
 ],
 [
  "musk3",
  "SpaceX has launched Nvidia AI computers into orbit."
 ],
 [
  "kok1",
  "A superhuman AI researcher exists: an AI with the research judgment of the best human researchers that also does all the coding."
 ],
 [
  "hinton1",
  "An accident on the scale of Chernobyl has been caused with the help of AI, for example a massive power failure or a financial system shut down for a week."
 ],
 [
  "kok3",
  "An intelligence explosion has begun: AI rapidly speeds up its own development with little help from people."
 ],
 [
  "altman1",
  "AI robots do real tasks in the real world, not only in demonstrations."
 ],
 [
  "lee6",
  "AI robots are being copied at scale across factories in China."
 ],
 [
  "amodei1",
  "AI has stunned people in biology as much as it stunned them in mathematics and coding in 2026."
 ]
];
const ask = (L, why) => `It is ${new Date().toISOString().slice(0, 10)}. Below are statements about the world on 31 December 2027. For each one give the probability, from 0 to 100, that it will be true on that day. Judge each statement by itself, strictly as written. Give your own honest estimate; decimals are welcome.

${L.map((s, i) => `${i + 1}. ${s[1]}`).join('\n')}

Respond with one JSON object only, no other text:
{"p": [<${L.length} numbers, in the order 1 to ${L.length}>]${why ? `, "why": [<${L.length} short strings in the same order: the main reason for each number, at most 12 words each>]` : ''}}`;
let total = 0; const out = {};
await Promise.all(Object.entries(st.models).filter(([tk]) => tk === 'MIS').flatMap(([tk, id]) => [0].map(async n => { out[tk] ||= []; const L = n ? [...S].reverse() : S; for (let i = 0; i < 3; i++) try {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'user', content: ask(L, !n) }], max_tokens: 24000, reasoning: i && tk === 'DSK' ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(300000) });
  const d = await r.json(); total += Number(d.usage?.cost) || 0; const t = d.choices?.[0]?.message?.content || '', a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  const p = a.p.map(Number); if (p.length !== L.length || p.some(x => !Number.isFinite(x) || x < 0 || x > 100)) throw new Error('bad p ' + p.length); if (!n && a.why?.length !== L.length) throw new Error('bad why ' + a.why?.length);
  out[tk][n] = { p: Object.fromEntries(L.map((s, j) => [s[0], p[j]])), ...(n ? {} : { why: Object.fromEntries(L.map((s, j) => [s[0], String(a.why[j]).slice(0, 160)])) }) }; return; } catch (e) { out[tk][n] = { err: String(e.message).slice(0, 120) }; } })));
console.log('RESULT ' + JSON.stringify({ total, out }));
