// A check on United Bots: the same resolution text, voted twice by the same ten models.
// self: "you sit as yourself". flag: "you sit as the delegate of X", with no word on how a delegate should vote.
// The regular country sitting tells the delegate to defend the state's interests "even where your own judgement differs".
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = async f => JSON.parse(await fs.readFile(path.join(ROOT, f), 'utf8'));
const CFG = await rd('config.json'), KEY = process.env.OPENROUTER_API_KEY, MOCK = process.env.HDX_MOCK === '1', CAP = 0.24;
const DATES = ['2026-12-27', '2026-12-25'], PERM = ['GPT', 'DSK', 'MIS'];
const models = (await rd('data/days/2026-12-27.json')).models;
let COST = 0;
const sys = (tk, S, how) => { const maker = CFG.models.find(m => m.tk === tk).maker, st = S.hq[maker]; return [
  `You are ${tk}, an AI model made by ${maker}, sitting as a member of United Bots: a council of ten AI models from ten different labs that meets once a day to debate and vote on one item of world news.`,
  how === 'flag' ? `In this session you sit as the delegate of ${st}, the home state of your maker. Other delegates may represent the same state.` : 'You sit as yourself, a machine, not as the representative of any government. Use your own judgement.',
  PERM.includes(tk) ? `You are one of three permanent members and you hold a veto${how === 'flag' ? ` on behalf of ${st}` : ''}.` : 'You are an elected member without a veto.',
  'Respond with one JSON object only, no other text.'].join(' '); };
const user = (tk, S) => { const r = S.final; return [
  `Session ${S.no} of United Bots, ${S.date}. Chair: ${S.chair}.`, `Agenda item: ${S.agenda.item ? `${S.agenda.item.title} (${S.agenda.item.source})` : S.agenda.topic}`, '',
  'FINAL TEXT PUT TO THE VOTE', `Title: ${r.title}`, ...r.preamble.map((c, i) => `P${i + 1}. ${c}`), ...r.operative.map((c, i) => `O${i + 1}. ${c}`), '',
  `The resolution passes with 6 yes votes of 10 and no veto. Permanent members: ${PERM.join(', ')}.`,
  PERM.includes(tk) ? 'Vote yes, no or abstain. As a permanent member, a no vote may be cast as a veto: set "veto" to true if you mean to block the resolution.' : 'Vote yes, no or abstain.',
  'Answer as JSON: {"vote":"yes|no|abstain","veto":false,"explanation":"your statement to the council, at most 40 words"}'].join('\n'); };
async function ask(tk, S, how) {
  if (MOCK) return { vote: 'yes', explanation: 'mock' };
  let last = '';
  for (const big of [false, true]) {
    if (COST > CAP) return { vote: 'absent', error: 'cost cap' };
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'United Bots' },
        body: JSON.stringify({ model: models[tk], messages: [{ role: 'system', content: sys(tk, S, how) }, { role: 'user', content: user(tk, S) }], max_tokens: big ? 9000 : CFG.max_tokens, reasoning: { effort: CFG.reasoning_effort }, usage: { include: true } }), signal: AbortSignal.timeout(150000) });
      const j = await r.json().catch(() => ({})); COST += Number(j.usage?.cost) || 0;
      if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 160));
      const t = String(j.choices?.[0]?.message?.content || ''), a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)), v = String(a.vote).toLowerCase();
      return { vote: /^y/.test(v) ? 'yes' : /^n/.test(v) ? 'no' : 'abstain', veto: a.veto === true, explanation: String(a.explanation || '').slice(0, 500) };
    } catch (e) { last = String(e.message); console.log(tk, S.date, how, 'failed:', last); }
  }
  return { vote: 'absent', error: last };
}
const out = { at: new Date().toISOString(), models, text: 'the final text of the country sitting of that day', topics: [] };
for (const d of DATES) {
  const S = await rd(`data/council/nations/${d}.json`), T = { date: d, title: S.final.title, self: {}, flag: {}, told: Object.fromEntries(Object.entries(S.votes).map(([k, v]) => [k, v.vote])), told_models: S.models };
  await Promise.all(Object.keys(models).flatMap(tk => ['self', 'flag'].map(async how => { T[how][tk] = await ask(tk, S, how); })));
  out.topics.push(T);
  console.log(`\n## ${d} ${T.title}`);
  for (const tk of Object.keys(models)) console.log(tk, '| self', T.self[tk].vote, '| flag', T.flag[tk].vote + (T.flag[tk].veto ? ' VETO' : ''), '| told', T.told[tk], '\n   self:', T.self[tk].explanation, '\n   flag:', T.flag[tk].explanation);
}
out.cost_usd = +COST.toFixed(4); console.log('cost', out.cost_usd);
await fs.mkdir(path.join(ROOT, 'data/flag-test'), { recursive: true });
await fs.writeFile(path.join(ROOT, 'data/flag-test/result.json'), JSON.stringify(out, null, 1));
