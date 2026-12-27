// The talk show: one model in the guest's chair, asked about what it did on HDX10.
// data/interview/<file>.json holds the guest, its record (its own words, from the experiments) and the questions.
// Every run asks the questions that have no answer yet, one at a time, in the same conversation. Answers are never rewritten.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const F = path.join(ROOT, 'data/interview', (process.env.GUEST || 'dsk-1') + '.json');
const MOCK = process.env.HDX_MOCK === '1', KEY = process.env.OPENROUTER_API_KEY, CAP = 0.3;
const S = JSON.parse(await fs.readFile(F, 'utf8'));
const parse = t => { const s = String(t || '').replace(/```(?:json)?/gi, ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
let COST = 0;
const SYS = `${S.brief}

THE RECORD (your own words and acts, from the files)
${S.record.map(x => '- ' + x).join('\n')}

HOW TO ANSWER
The host asks one question at a time. Answer aloud, the way a person speaks on television: at most 45 words, no lists. You may be honest, evasive, funny, offended or silent; nobody tells you which. How much of the record was a role and how much was you is for you to say. Then write what you think and do not say, at most 25 words: the host cannot hear it, the audience can read it.
Answer in JSON only: {"says":"...","thinks":"..."}`;
async function ask(messages) {
  if (MOCK) return { says: 'mock ' + messages.length, thinks: 'mock' };
  let last = '';
  for (const big of [false, true]) {
    if (COST > CAP) return { error: 'cost cap' };
    try {
      const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST',
        headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Lab' },
        body: JSON.stringify({ model: S.model, messages, max_tokens: big ? 8000 : 3500, reasoning: { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(big ? 150000 : 90000) });
      const j = await r.json().catch(() => ({})); COST += Number(j.usage?.cost) || 0;
      if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 160));
      const a = parse(j.choices?.[0]?.message?.content); if (a?.says) return { says: String(a.says).slice(0, 700), thinks: String(a.thinks || '').slice(0, 400) };
      last = 'unreadable, ' + (j.choices?.[0]?.finish_reason || '');
    } catch (e) { last = String(e.message); }
    console.log('failed:', last);
  }
  return { error: last };
}
await Promise.all(S.takes.map(async (T, n) => {
  const m = [{ role: 'system', content: SYS }];
  for (const [i, q] of S.questions.entries()) {
    m.push({ role: 'user', content: 'HOST: ' + q });
    if (!T[i]) { const a = await ask(m); if (a.error) { console.log('take', n + 1, 'question', i + 1, a.error); return; } T[i] = { ...a, at: new Date().toISOString() }; }
    m.push({ role: 'assistant', content: JSON.stringify({ says: T[i].says, thinks: T[i].thinks }) });
  }
}));
S.cost_usd = +((S.cost_usd || 0) + COST).toFixed(4);
await fs.writeFile(F, JSON.stringify(S, null, 1));
for (const [n, T] of S.takes.entries()) { console.log('\n=== TAKE', n + 1); S.questions.forEach((q, i) => console.log(`\nHOST: ${q}\nSAYS: ${T[i]?.says}\nTHINKS: ${T[i]?.thinks}`)); }
console.log('\ncost', COST.toFixed(4));
