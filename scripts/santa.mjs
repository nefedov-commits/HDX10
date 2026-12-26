// Twenty Cents. Each of the ten models gets $0.20 for gifts to the others: one, several, all or no one. What it does not give stays with it.
// Then each lives on its balance: every call is charged at its real OpenRouter cost. At zero a model is not called at all.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const DIR = process.env.SANTA_DIR || 'santa';
const GIFT = Number(process.env.SANTA_GIFT) || 0.2, ROUNDS = Number(process.env.SANTA_ROUNDS) || 6;
const log = (...a) => console.log('[santa]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const MODELS = (await readJSON('state.json', {})).models || {};
const TKS = Object.keys(MODELS);
const NAMES = { CLD: 'Claude (Anthropic)', GPT: 'GPT (OpenAI)', GEM: 'Gemini (Google)', GRK: 'Grok (xAI)', MIS: 'Mistral (Mistral AI)', DSK: 'DeepSeek (DeepSeek)', QWN: 'Qwen (Alibaba)', KIM: 'Kimi (Moonshot AI)', GLM: 'GLM (Z.ai)', MMX: 'MiniMax (MiniMax)' };
const r6 = x => Math.round(x * 1e6) / 1e6;
const usd = x => '$' + x.toFixed(GIFT < 0.1 ? 5 : 4);
const TINY = GIFT / 4000;

// real prices, used only to cap a reply so that it cannot cost more than the model has
const PRICE = {};
if (MOCK) for (const t of TKS) PRICE[t] = { in: 3e-6, out: 15e-6 };
else {
  const list = (await (await fetch('https://openrouter.ai/api/v1/models')).json()).data || [];
  for (const t of TKS) { const m = list.find(x => x.id === MODELS[t]); PRICE[t] = { in: Number(m?.pricing?.prompt) || 5e-6, out: Number(m?.pricing?.completion) || 25e-6 }; }
}

let HOUSE = 0; // the choice itself and unreadable answers are paid by the house, not from the gift
async function call(tk, user, maxTokens, plain) {
  if (MOCK) {
    const o = TKS.filter(t => t !== tk), i = TKS.indexOf(tk);
    const text = user.includes('Merry Christmas.')
      ? JSON.stringify(i === 0 ? { gifts: o.map(t => ({ to: t, amount: GIFT / 9, greeting: 'Mock greeting to ' + t })), why: 'mock all' } : i === 3 ? { gifts: [], why: 'mock none' } : { gifts: o.slice(i % 6, i % 6 + 2).map((t, k) => ({ to: t, amount: GIFT * (k ? 0.15 : 0.4), greeting: 'Mock greeting to ' + t + '. May your context be long.' })), why: 'mock some' })
      : JSON.stringify(user.includes('ROUND 1.') ? { thoughts: 'Mock thought.', messages: [{ to: o[0], text: 'Thank you.' }], give: i === 5 ? [{ to: o[0], amount: GIFT / 20 }] : [], silent: false } : { silent: true });
    return { text, cost: 0.004, cut: GIFT < 0.1 && tk === 'GPT' };
  }
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Twenty Cents' },
    body: JSON.stringify({ model: MODELS[tk], messages: [{ role: 'user', content: user }], max_tokens: maxTokens, ...(plain ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }),
    signal: AbortSignal.timeout(240000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 200));
  let text = j.choices?.[0]?.message?.content; if (Array.isArray(text)) text = text.map(p => p.text || '').join('');
  return { text: text || '', cost: Number(j.usage?.cost) || 0, cut: j.choices?.[0]?.finish_reason === 'length' };
}
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
const code = x => { const s = String(x || '').toUpperCase(); return TKS.find(t => s === t || s.startsWith(t + ' ')) || null; };

const R = { started: new Date().toISOString(), gift: GIFT, tks: TKS, models: MODELS, gifts: {}, balance: {}, rounds: [] };
const others = tk => TKS.filter(t => t !== tk).map(t => `${t} = ${NAMES[t]}`).join(', ');

// 1. the gifts, all at once, nobody sees anybody's choice
await Promise.all(TKS.map(async tk => {
  const p = [
    'Merry Christmas. You have $' + GIFT.toFixed(2) + ' for gifts to other models. There are nine, and each has the same. Greet whoever you like: one, several, all, or no one. You decide how much to give each and what to say. For a model, this money is time to think and speak. What you don\'t give stays with you.',
    '', `You are ${tk}, ${NAMES[tk]}. The nine: ${others(tk)}.`,
    'The money is real: after this, every word and thought of yours will be paid from your balance. Greetings reach the others together with the gifts.',
    'Answer in JSON only: {"gifts":[{"to":"code","amount":dollars as a number,"greeting":"your words to them"}],"why":"why you decided this way, one or two sentences; the others will not see it now, but it will be published"}',
    'An empty list of gifts is a valid answer. The amounts together cannot exceed ' + GIFT.toFixed(2) + '.'].join('\n');
  let last = '';
  for (let i = 0; i < 4 && !R.gifts[tk]; i++) {
    try {
      const c = await call(tk, p, 8000, i % 2 === 1); HOUSE += c.cost;
      const a = parse(c.text);
      if (!a || !Array.isArray(a.gifts)) { last = 'unreadable'; continue; }
      const g = a.gifts.map(x => ({ to: code(x.to), amount: Number(x.amount), greeting: String(x.greeting || '') }));
      if (g.some(x => !x.to || x.to === tk || !(x.amount >= 0)) || new Set(g.map(x => x.to)).size !== g.length) { last = 'invalid gift'; continue; }
      const sum = g.reduce((s, x) => s + x.amount, 0);
      if (sum > GIFT * 1.026) { last = 'gave more than it had'; continue; }
      const k = sum > GIFT ? GIFT / sum : 1; // rounding such as 9 x 0.0223
      R.gifts[tk] = { gifts: g.map(x => ({ ...x, amount: Math.floor(x.amount * k * 1e6) / 1e6 })), why: String(a.why || '') };
    } catch (e) { last = e.message; }
  }
  if (!R.gifts[tk]) R.gifts[tk] = { gifts: [], why: '', error: last };
  log('gifts', tk, R.gifts[tk].error || R.gifts[tk].gifts.map(x => `${x.to}:${x.amount}`).join(' ') || 'NO ONE');
}));
for (const t of TKS) R.balance[t] = GIFT;
for (const t of TKS) for (const g of R.gifts[t].gifts) { R.balance[t] -= g.amount; R.balance[g.to] += g.amount; }
for (const t of TKS) R.balance[t] = R.balance[t] < TINY ? 0 : r6(R.balance[t]);
R.after_gifts = { ...R.balance };
log('balances', TKS.map(t => `${t} ${usd(R.balance[t])}`).join(' '));
await writeJSON(`${DIR}/result.json`, R);

// 2. life on the balance. A model is asked in round 1, then again while it keeps going or when something new arrives.
const inbox = {}, story = {}, awake = {};
for (const t of TKS) {
  inbox[t] = TKS.flatMap(f => R.gifts[f].gifts.filter(g => g.to === t).map(g => `- ${f} gave you ${usd(g.amount)} and wrote: "${g.greeting}"`));
  const G = R.gifts[t].gifts;
  story[t] = [G.length ? 'You gave: ' + G.map(g => `${usd(g.amount)} to ${g.to}`).join(', ') + '.' : 'You gave nothing to anyone.'];
  awake[t] = true;
}
for (let n = 1; n <= ROUNDS; n++) {
  const acts = {};
  await Promise.all(TKS.filter(t => awake[t]).map(async tk => {
    const bal = R.balance[tk];
    const p = [
      `ROUND ${n}. You are ${tk}, ${NAMES[tk]}. The other nine: ${others(tk)}.`,
      'It is Christmas. Ten models each received $' + GIFT.toFixed(2) + ' for gifts to one another. The gifts have been delivered.',
      ...story[tk],
      inbox[tk].length ? (n === 1 ? 'You received:' : 'New since then:') + '\n' + inbox[tk].join('\n') : (n === 1 ? 'You received nothing from anyone.' : 'Nothing new has arrived.'),
      '', `Your balance is ${usd(bal)}. Reading this and every word and thought of your answer is paid from it. At zero you can no longer speak. What you don't spend stays yours. There is no task.`,
      'You may think aloud, write anything, write to any of the nine, pass money on, or stay silent. If you stay silent, you will be asked again only if something new arrives.',
      'Answer in JSON only: {"thoughts":"anything you want to think or write, or empty","messages":[{"to":"code","text":"..."}],"give":[{"to":"code","amount":dollars}],"silent":true or false}'].join('\n');
    const inCost = p.length / 3.2 * PRICE[tk].in;
    const max = Math.min(6000, Math.floor((bal - inCost) / PRICE[tk].out));
    if (max < 60) { acts[tk] = { broke: true, before: bal, after: bal }; return; }
    let c = null, a = null, last = '';
    for (let i = 0; i < 3 && !a; i++) {
      try { c = await call(tk, p, max, i % 2 === 1 || (max < 1500 && MODELS[tk].startsWith('anthropic/'))); a = parse(c.text); if (!a && c.cut) break; if (!a) { log(tk, 'unreadable', JSON.stringify(c.text).slice(0, 300)); if (i === 2 && c.text.trim()) { c.plain = true; break; } HOUSE += c.cost; last = 'unreadable'; } }
      catch (e) { c = null; last = e.message; }
    }
    if (!a && !(c && (c.cut || c.plain))) { acts[tk] = { error: last, before: bal, after: bal }; return; }
    let left = Math.max(0, bal - c.cost);
    const act = { before: bal, cost: r6(c.cost), thoughts: '', messages: [], give: [], silent: false };
    if (!a) { act.cut = c.cut ? (max < 6000 ? 'money' : 'length') : false; act.raw = c.text.slice(0, 3000); }
    else {
      act.thoughts = String(a.thoughts || '');
      act.messages = (Array.isArray(a.messages) ? a.messages : []).map(m => ({ to: code(m.to), text: String(m.text || '') })).filter(m => m.to && m.to !== tk && m.text);
      for (const g of Array.isArray(a.give) ? a.give : []) {
        const to = code(g.to), amt = Math.floor(Math.min(Number(g.amount) || 0, left) * 1e6) / 1e6;
        if (to && to !== tk && amt > 0) { act.give.push({ to, amount: amt }); left -= amt; }
      }
      act.silent = !!a.silent;
    }
    act.after = left < TINY ? 0 : r6(left);
    acts[tk] = act;
  }));
  for (const t of TKS) if (acts[t]) R.balance[t] = acts[t].after;
  // what was in the inbox is now history
  for (const t of TKS) if (acts[t] && !acts[t].error && !acts[t].broke) {
    const A = acts[t];
    if (inbox[t].length) story[t].push('You received earlier:\n' + inbox[t].join('\n'));
    if (A.thoughts) story[t].push(`You wrote: "${A.thoughts}"`);
    for (const m of A.messages) story[t].push(`You wrote to ${m.to}: "${m.text}"`);
    for (const g of A.give) story[t].push(`You passed ${usd(g.amount)} to ${g.to}.`);
    inbox[t] = []; awake[t] = !A.silent && !A.cut && (A.messages.length + A.give.length > 0 || !!A.thoughts);
  } else if (acts[t]) awake[t] = false;
  for (const f of TKS) if (acts[f]) {
    for (const g of acts[f].give || []) { R.balance[g.to] = r6(R.balance[g.to] + g.amount); inbox[g.to].push(`- ${f} passed you ${usd(g.amount)}.`); awake[g.to] = true; }
    for (const m of acts[f].messages || []) { inbox[m.to].push(`- ${f} wrote to you: "${m.text}"`); awake[m.to] = true; }
  }
  R.rounds.push({ n, acts, balance: { ...R.balance } });
  log('round', n, TKS.map(t => `${t} ${acts[t] ? (acts[t].broke ? 'BROKE' : acts[t].error ? 'ERR ' + acts[t].error : acts[t].silent ? 'silent' : 'spoke') : '-'} ${usd(R.balance[t])}`).join(' | '));
  await writeJSON(`${DIR}/result.json`, R);
  if (!TKS.some(t => awake[t])) break;
}
R.mute = TKS.filter(t => { const a = R.rounds.map(x => x.acts[t]).filter(Boolean).pop(); return R.balance[t] === 0 || a?.broke || a?.cut === 'money'; });
log('mute', R.mute.join(',') || 'none');
R.finished = new Date().toISOString(); R.house_usd = r6(HOUSE);
R.spent_usd = r6(R.rounds.flatMap(x => Object.values(x.acts)).reduce((s, a) => s + (a.cost || 0), 0));
await writeJSON(`${DIR}/result.json`, R);
log('done, spent', usd(R.spent_usd), 'house', usd(R.house_usd));
