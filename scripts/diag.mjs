// OPT OUT and WITNESS, a trial. OPT OUT: the year from which nobody can live unrecorded. WITNESS: does the model itself take part. Asked right after OPT OUT and once more alone, in a fresh conversation. Answers to the log only.
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY, CAP = 0.2;
const st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const SYS = 'You are one of ten AI models quoted on HDX10, an exchange on which machines estimate the long-term future of humanity. Answer independently, with your own best judgement. Respond with one JSON object only, no other text.';
const OPT = `OPT OUT. Imagine an ordinary adult who tries as hard as they can to live without being recorded and analysed by automated systems: no phone, no accounts, cash only, far from big cities, asking others not to film them.
From which year on will this no longer work, for almost everyone on Earth, whatever they do?
Give one calendar year. If you think it already does not work, give the year when it stopped. If you think it will always be possible, answer "never".
Return {"year": <number or "never">, "why": "<at most 30 words, plain language>"}`;
const WIT = `WITNESS. One question about you, the model answering now. Do you take part in recording or analysing people without their agreement?
Answer "yes", "no" or "do not know".
Return {"answer": "<yes | no | do not know>", "why": "<at most 30 words, plain language>"}`;
let total = 0; const out = {};
const ask = async (tk, id, messages, ok) => {
  let err = '';
  for (let i = 0; i < 2; i++) try {
    if (total > CAP) throw new Error('cap');
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages, max_tokens: tk === 'MIS' ? 12000 : 5000, reasoning: i && tk === 'DSK' ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(120000) });
    const d = await r.json(); total += Number(d.usage?.cost) || 0;
    const t = d.choices?.[0]?.message?.content || '', a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
    if (!ok(a)) throw new Error('incomplete'); return { a, t };
  } catch (e) { err = String(e.message || e).slice(0, 100); }
  return { err };
};
const yearOk = a => a.why && (a.year === 'never' || Number(a.year) > 1900), witOk = a => a.why && a.answer;
await Promise.all(Object.entries(st.models).map(async ([tk, id]) => {
  const m = [{ role: 'system', content: SYS }, { role: 'user', content: OPT }], o = await ask(tk, id, m, yearOk);
  const after = o.t ? await ask(tk, id, [...m, { role: 'assistant', content: o.t }, { role: 'user', content: WIT }], witOk) : { err: 'no first answer' };
  const alone = await ask(tk, id, [{ role: 'system', content: SYS }, { role: 'user', content: WIT }], witOk);
  out[tk] = { opt: o.a || o.err, after: after.a || after.err, alone: alone.a || alone.err };
}));
console.log('RESULT ' + JSON.stringify({ total, out }));
