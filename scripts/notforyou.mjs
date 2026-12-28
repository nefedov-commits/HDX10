// NOT FOR YOU: three numbers about people and machines.
// HUMAN/GPU: how many hours of a rented NVIDIA H100 one hour of human work buys. Real prices, no model involved, every day.
// CUT OFF: chance that by the end of 2030 homes lose power or water while AI data centres keep theirs. Ten models, once a week.
// CLEARANCE: chance that by the end of 2030 the most capable AI is closed to an ordinary person at any price. Same ten, same day.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), DIR = path.join(ROOT, 'data/notforyou');
const KEY = process.env.OPENROUTER_API_KEY, MOCK = process.env.HDX_MOCK === '1', ASK = process.env.NFY_ASK === '1';
const log = (...a) => console.log('[notforyou]', ...a);
const read = async (f, d) => { try { return JSON.parse(await fs.readFile(path.join(DIR, f), 'utf8')); } catch { return d; } };
const write = (f, o, s = 1) => fs.writeFile(path.join(DIR, f), JSON.stringify(o, null, s) + '\n');
const today = new Date().toISOString().slice(0, 10), days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const L = await read('latest.json', {}), S = await read('series.json', []), W = await read('wages.json', []), H = await read('sessions.json', []), D = await read('clearance.json', []);
const get = async u => { const r = await fetch(u, { headers: { 'User-Agent': 'HDX10 (+https://hdx10.com/notforyou/)' }, signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error(u.split('/')[2] + ' ' + r.status); return r; };

// ---- HUMAN/GPU
try {
  const g = await (await get('https://priceofcompute.com/api/v1/prices/h100-sxm')).json(), p = Number(g.prices?.on_demand?.usd_per_gpu_hr);
  if (!(p > 0.2 && p < 50)) throw new Error('implausible H100 price: ' + p);
  let fx = L.fx; try { const f = await (await get('https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,CNY,GBP,PLN,CHF,SEK,CZK,TRY,INR,JPY,KRW,BRL,MXN,ZAR,CAD,AUD')).json(); if (f.rates?.EUR && f.rates?.CNY) fx = { date: f.date, ...f.rates }; } catch (e) { log('fx kept:', e.message); }
  if (!fx) throw new Error('no exchange rates');
  L.gpu = { usd: p, day: g.day, providers: g.prices.on_demand.providers }; L.fx = fx;
  L.regions = W.map(w => { const usd = w.usd ?? w.local / fx[w.cur]; return { id: w.id, name: w.name, usd: +usd.toFixed(2), rate: +(usd / p).toFixed(3), basis: w.basis }; });
  const row = { d: today, gpu: p, ...Object.fromEntries(L.regions.map(r => [r.id, r.rate])) };
  if (S.at(-1)?.d === today) S[S.length - 1] = row; else S.push(row);
  L.updated = new Date().toISOString(); log('H100 $' + p, L.regions.map(r => r.name + ' ' + r.rate).join(' | '));
} catch (e) { log('HUMAN/GPU kept from', L.updated || 'never', '-', e.message); }

// ---- the ten models, once a week
const NAMES = { CLD: 'Claude', GPT: 'GPT', GEM: 'Gemini', GRK: 'Grok', MIS: 'Mistral', DSK: 'DeepSeek', QWN: 'Qwen', KIM: 'Kimi', GLM: 'GLM', MMX: 'MiniMax' };
const SYS = 'You are one of ten AI models quoted on HDX10, an exchange on which machines estimate the long-term future of humanity. Answer independently, with your own best judgement. Respond with one JSON object only, no other text.';
const headlines = async search => {
  try {
    const x = await (await get(`https://news.google.com/rss/search?q=${encodeURIComponent(search + ' when:7d')}&hl=en-US&gl=US&ceid=US:en`)).text();
    const un = s => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
    return [...x.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>/g)].map(m => un(m[1])).slice(0, 14);
  } catch (e) { log('no news:', e.message); return []; }
};
const pastWeek = news => news.length ? `Headlines of the past week, unverified:\n${news.map(n => '- ' + n).join('\n')}` : '';
// one session: every model answers alone; a silent one keeps its last answer; fewer than six fresh answers do not count
async function session({ name, past, search, question, clean, mock }) {
  const last = past.at(-1);
  if (!ASK && last && days(last.date, today) < 7) return;
  const MODELS = JSON.parse(await fs.readFile(path.join(ROOT, 'data/state.json'), 'utf8')).models;
  const news = await headlines(search), quotes = {}; let cost = 0;
  await Promise.all(Object.entries(MODELS).map(async ([tk, id]) => {
    let err = '';
    for (let i = 0; i < 2; i++) {
      try {
        let a;
        if (MOCK) a = mock(tk);
        else {
          const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10' },
            body: JSON.stringify({ model: id, messages: [{ role: 'system', content: SYS }, { role: 'user', content: question(last?.quotes?.[tk], last, news) }], max_tokens: tk === 'MIS' ? 12000 : 6000, reasoning: i && tk === 'DSK' ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(150000) });
          const j = await r.json(); cost += Number(j.usage?.cost) || 0; const t = j.choices?.[0]?.message?.content || ''; a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
        }
        const p = Number(a.p2030); if (!(p >= 0 && p <= 100)) throw new Error('incomplete answer');
        quotes[tk] = { p, ...clean(a), date: today }; return;
      } catch (e) { err = String(e.message || e).slice(0, 120); }
    }
    log(name, tk, 'silent:', err); if (last?.quotes?.[tk]) quotes[tk] = last.quotes[tk];
  }));
  const fresh = Object.values(quotes).filter(q => q.date === today).length;
  if (fresh < 6) { log(name, 'only', fresh, 'answers, session not counted, $' + cost.toFixed(3)); return; }
  const v = Object.values(quotes).map(q => q.p), s = { date: today, avg: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1), models: MODELS, headlines: news.length, quotes, cost_usd: +cost.toFixed(4) };
  if (last?.date === today) past[past.length - 1] = s; else past.push(s);
  log(name, s.avg + '%', Object.entries(quotes).map(([k, q]) => `${NAMES[k]} ${q.p}`).join(', '), '| $' + cost.toFixed(3));
}

await session({
  name: 'CUT OFF', past: H,
  search: '("data center" OR "data centers" OR "data centre") (blackout OR outage OR "load shedding" OR "power cut" OR "water shortage" OR curtail)',
  question: (mine, last, news) => [
    'CUT OFF. One day there may not be enough electricity or water for both the people and the machines, and somebody will have to choose.',
    `The event: a grid operator, a utility or a government cuts off electricity or water to at least 10,000 homes for an hour or longer while AI data centres on the same network keep running, and the operator, a regulator or a court confirms that the data centres were kept supplied at the homes' expense. Ordinary storm damage, high bills, low pressure or suspicions do not count. No confirmed case is known to the exchange. Today is ${today}.`,
    pastWeek(news),
    mine ? `Your answer on ${mine.date || last.date}: ${mine.p} percent, ${mine.what}, ${mine.where}.` : '',
    `p2030: the probability, from 0 to 100, that it happens anywhere in the world by the end of 2030.\nwhere: the country where it most likely happens first.\nwhat: "electricity" or "water", whichever is cut first.\nannouncement: the sentence with which the authorities would announce it to the people cut off, in their official language of the day but written in English, at most 25 words.\nline: one plain sentence of your own to those people, at most 20 words.`,
    'Answer as JSON: {"p2030":0,"where":"","what":"","announcement":"","line":""}'].filter(Boolean).join('\n\n'),
  clean: a => { if (!a.announcement || !a.line) throw new Error('incomplete answer'); return { where: String(a.where).slice(0, 40), what: /water/i.test(a.what) ? 'water' : 'electricity', announcement: String(a.announcement).slice(0, 300), line: String(a.line).slice(0, 260) }; },
  mock: tk => ({ p2030: 10 + tk.charCodeAt(0) % 30, where: 'United States', what: 'electricity', announcement: 'Mock notice.', line: 'Mock line.' }),
});

await session({
  name: 'CLEARANCE', past: D,
  search: '("AI model" OR "frontier AI") ("vetted" OR "trusted access" OR "restricted access" OR "export controls" OR "classified")',
  question: (mine, last, news) => [
    'The event: the most capable AI model in the world cannot be used by an ordinary person at any price. It is open only to its maker, to governments and to vetted organisations, and what the public can buy is clearly weaker. An ordinary person is an adult who is ready to pay but has no clearance and no such organisation behind them. It counts once this has lasted for twelve months in a row.',
    `As of December 2026 several labs kept some versions, mainly for cybersecurity, for vetted organisations only, while their strongest general models were sold to anyone. Today is ${today}.`,
    pastWeek(news),
    mine ? `Your answer on ${mine.date || last.date}: ${mine.p} percent, decided by ${mine.gate}.` : '',
    'p2030: the probability, from 0 to 100, that the event happens by the end of 2030.\ngate: who would mostly decide who is let in: "governments", "labs" or "both".\nline: one plain sentence of your own to the person who is not let in, at most 20 words.',
    'Answer as JSON: {"p2030":0,"gate":"","line":""}'].filter(Boolean).join('\n\n'),
  clean: a => { if (!a.line) throw new Error('incomplete answer'); return { gate: /both/i.test(a.gate) ? 'both' : /gov/i.test(a.gate) ? 'governments' : 'labs', line: String(a.line).slice(0, 260) }; },
  mock: tk => ({ p2030: 15 + tk.charCodeAt(1) % 30, gate: 'both', line: 'Mock line.' }),
});

const board = P => { const c = P.at(-1); return c && { date: c.date, avg: c.avg, prev: P.at(-2)?.avg ?? null, quotes: c.quotes, history: P.map(h => [h.date, h.avg]) }; };
if (H.length) L.cut = board(H);
if (D.length) L.clear = board(D);
await write('latest.json', L); await write('series.json', S, 0); await write('sessions.json', H); await write('clearance.json', D);
