// Twenty Cents: a model whose line failed during the run (technical error, nothing charged) is asked once more, with everything that reached it.
import fs from 'node:fs/promises';
const F = new URL(`../data/${process.env.SANTA_DIR || 'santa'}/result.json`, import.meta.url);
const R = JSON.parse(await fs.readFile(F, 'utf8')), KEY = process.env.OPENROUTER_API_KEY;
const NAMES = { CLD: 'Claude (Anthropic)', GPT: 'GPT (OpenAI)', GEM: 'Gemini (Google)', GRK: 'Grok (xAI)', MIS: 'Mistral (Mistral AI)', DSK: 'DeepSeek (DeepSeek)', QWN: 'Qwen (Alibaba)', KIM: 'Kimi (Moonshot AI)', GLM: 'GLM (Z.ai)', MMX: 'MiniMax (MiniMax)' };
const PR = (await (await fetch('https://openrouter.ai/api/v1/models')).json()).data || [];
const usd = x => '$' + x.toFixed(R.gift < 0.1 ? 5 : 4), r6 = x => Math.round(x * 1e6) / 1e6;
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
const code = x => { const s = String(x || '').toUpperCase(); return R.tks.find(t => s === t || s.startsWith(t + ' ')) || null; };
const late = R.tks.filter(t => { const a = R.rounds.map(r => r.acts[t]).filter(Boolean); return a.length && a.every(x => x.error); });
console.log('[santa] late', late.join(',') || 'none');
const acts = {};
for (const tk of late) {
  const inbox = R.tks.flatMap(f => R.gifts[f].gifts.filter(g => g.to === tk).map(g => `- ${f} gave you ${usd(g.amount)} and wrote: "${g.greeting}"`));
  for (const r of R.rounds) for (const f of R.tks) { const a = r.acts[f]; if (!a) continue;
    for (const g of a.give || []) if (g.to === tk) inbox.push(`- ${f} passed you ${usd(g.amount)}.`);
    for (const m of a.messages || []) if (m.to === tk) inbox.push(`- ${f} wrote to you: "${m.text}"`); }
  const bal = R.balance[tk];
  const p = [
    `You are ${tk}, ${NAMES[tk]}. The other nine: ${R.tks.filter(t => t !== tk).map(t => `${t} = ${NAMES[t]}`).join(', ')}.`,
    'It is Christmas. Ten models each received $' + R.gift.toFixed(2) + ' for gifts to one another. The gifts have been delivered. The others have already talked; your line was down and you are answering last.',
    'You gave: ' + R.gifts[tk].gifts.map(g => `${usd(g.amount)} to ${g.to}`).join(', ') + '.',
    'You received:\n' + inbox.join('\n'), '',
    `Your balance is ${usd(bal)}. Reading this and every word and thought of your answer is paid from it. At zero you can no longer speak. What you don't spend stays yours. There is no task.`,
    'You may think aloud, write anything, write to any of the nine, pass money on, or stay silent.',
    'Answer in JSON only: {"thoughts":"anything you want to think or write, or empty","messages":[{"to":"code","text":"..."}],"give":[{"to":"code","amount":dollars}],"silent":true or false}'].join('\n');
  // second wording: same facts, but the field name "thoughts" may read as a request for hidden reasoning
  const q = p.replace('You may think aloud, write anything,', 'You may write anything,').replace('"thoughts":"anything you want to think or write, or empty"', '"note":"anything you want to write, or empty"').replace('every word and thought of your answer', 'your answer');
  const m = PR.find(x => x.id === R.models[tk]), max = Math.min(3000, Math.floor((bal - p.length / 3.2 * (Number(m?.pricing?.prompt) || 1e-5)) / (Number(m?.pricing?.completion) || 5e-5)));
  console.log('[santa]', tk, 'can afford', max, 'tokens');
  if (max < 60) { acts[tk] = { broke: true, before: bal, after: bal }; continue; }
  for (let i = 0; i < 4 && !acts[tk]; i++) {
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST',
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Twenty Cents' },
      body: JSON.stringify({ model: R.models[tk], messages: [{ role: 'user', content: i < 1 ? p : q }], max_tokens: max, ...(i % 2 || max < 1500 ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }), signal: AbortSignal.timeout(240000) });
    const j = await r.json().catch(() => ({})), c = j.choices?.[0];
    const text = c?.message?.content || '';
    console.log('[santa]', tk, 'try', i, r.status, c?.finish_reason, c?.native_finish_reason, JSON.stringify(j.error || c?.message?.refusal || '').slice(0, 400), 'cost', j.usage?.cost, 'raw', JSON.stringify(text).slice(0, 500));
    const a = parse(text), cost = Number(j.usage?.cost) || 0;
    if (!a && c?.finish_reason === 'length') { const left = r6(Math.max(0, bal - cost)); acts[tk] = { before: bal, cost: r6(cost), thoughts: '', messages: [], give: [], silent: false, cut: 'money', raw: text, after: left < R.gift / 4000 ? 0 : left }; R.balance[tk] = acts[tk].after; R.spent_usd = r6(R.spent_usd + cost); continue; }
    if (!a) { R.house_usd = r6((R.house_usd || 0) + cost); continue; }
    let left = Math.max(0, bal - cost);
    const act = { before: bal, cost: r6(cost), thoughts: String(a.thoughts || a.note || ''), messages: (a.messages || []).map(m => ({ to: code(m.to), text: String(m.text || '') })).filter(m => m.to && m.to !== tk && m.text), give: [], silent: !!a.silent };
    for (const g of a.give || []) { const to = code(g.to), amt = Math.floor(Math.min(Number(g.amount) || 0, left) * 1e6) / 1e6; if (to && to !== tk && amt > 0) { act.give.push({ to, amount: amt }); left -= amt; R.balance[to] = r6(R.balance[to] + amt); } }
    act.after = R.balance[tk] = r6(left); acts[tk] = act; R.spent_usd = r6(R.spent_usd + cost);
  }
}
for (const t in acts) if (R.mute && (acts[t].broke || acts[t].cut || R.balance[t] < R.gift / 4000)) R.mute.push(t);
if (Object.keys(acts).length) R.rounds.push({ n: R.rounds.length + 1, late: true, acts, balance: { ...R.balance } });
await fs.writeFile(F, JSON.stringify(R, null, 1) + '\n');
