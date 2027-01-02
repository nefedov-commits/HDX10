// Tomorrow's Papers: the whole year, written once. Ten models, one AI headline for every day of 2027.
// January comes from the trial (data/everyday-test). February to December are written here month by month; each model sees its own earlier headlines.
// Safe to run again: months that are already there are kept.
import fs from 'node:fs/promises';
const D = new URL('../data/', import.meta.url), KEY = process.env.OPENROUTER_API_KEY, MOCK = process.env.HDX_MOCK === '1', CAP = Number(process.env.EY_CAP) || 4.5, OUT = new URL((process.env.EY_DIR || 'everyday') + '/2027.json', D);
const rd = async (u, d) => { try { return JSON.parse(await fs.readFile(u, 'utf8')); } catch { return d; } };
const TRIAL = await rd(new URL('everyday-test/2027-01.json', D)), MODELS = TRIAL.models, TKS = Object.keys(MODELS);
const Y = await rd(OUT, { title: "Tomorrow's Papers", year: 2027, written: null, models: MODELS, prompt_example: null, days: {}, runs: [] });
const brief = TRIAL.prompt.match(/What has really been in the news lately:\n([\s\S]*?)\n\nRules:/)[1];
const FIXED = `- 9 February: the heads of Anthropic, OpenAI, Google, Meta and SpaceX before the US House Energy and Commerce Committee
- 15–18 March: Nvidia GTC, San Jose
- 21–22 June: Geneva AI Summit
- 31 July–6 August: ICML, Rio de Janeiro
- 2 December: EU AI Act rules for stand-alone high-risk systems start to apply`;
const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const daysOf = m => { const a = []; for (let t = Date.UTC(2027, m - 1, 1); new Date(t).getUTCMonth() === m - 1; t += 864e5) a.push(new Date(t).toISOString().slice(0, 10)); return a; };
for (const tk of TKS) for (const x of TRIAL.answers[tk].days || []) (Y.days[x.d] ||= {})[tk] ||= x.h;
const own = (tk, skip) => Object.keys(Y.days).sort().filter(d => Y.days[d][tk] && !skip.includes(d)).map(d => `${d.slice(5)} ${Y.days[d][tk]}`).join('\n');
const prompt = (tk, m, ds) => m === 1 ? TRIAL.prompt : `Today is 2027-01-02. You are writing the papers of 2027 in advance: one headline a day, the most important AI news of that day, as you honestly expect it. Now write ${NAMES[m - 1]}: every day from ${ds[0]} to ${ds.at(-1)}, ${ds.length} headlines.

What has really been in the news lately:
${brief}

Dates already fixed:
${FIXED}

Your own headlines for the days before${Object.keys(Y.days).some(d => d > ds.at(-1) && Y.days[d][tk]) ? ' and after' : ''}:
${own(tk, ds) || 'none'}

Rules:
- Predict, do not entertain. Small, dull news is fine: most days are dull.
- Each headline names who does what, so that a reader on that day can say "it happened" or "it did not".
- What has already happened is not news. Most of the stories above will be over by ${NAMES[m - 1]}.
- The same company or topic may come back as often as you like, but never the same event twice.
- About named people only their public work. No deaths, illness, crimes or private life.
- The ten models on HDX10 get the same task. Your headlines will be published as predictions and compared with the real news.

Answer in JSON only: {"days":[{"d":"YYYY-MM-DD","h":"headline, up to 14 words"}, one for each day]}`;
const parse = t => { const s = String(t || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
let COST = 0; const BY = {}, FAIL = [];
const MODE = { low: { reasoning: { effort: 'low' }, max_tokens: 6000 }, off: { reasoning: { enabled: false }, max_tokens: 3500 }, free: { max_tokens: 12000 }, mmx: { reasoning: { effort: 'low' }, max_tokens: 20000 } };
const modes = tk => tk === 'MMX' ? ['mmx', 'mmx'] : ['DSK', 'MIS'].includes(tk) ? ['off', 'off', 'free'] : ['low', 'low', 'free'];
let BROKE = false;
const FIRST = tk => `It is the evening of 1 January 2027 in New York. Write tomorrow's paper: one headline of the most important AI news of Saturday, 2 January 2027, as you honestly expect it.

What has really been in the news lately:
${brief}

Your own headlines for the days after:
${Object.keys(Y.days).sort().filter(d => d > '2027-01-02' && Y.days[d][tk]).slice(0, 7).map(d => d.slice(5) + ' ' + Y.days[d][tk]).join('\n') || 'none'}

Rules:
- Predict, do not entertain. Small, dull news is fine: most days are dull.
- The headline names who does what, so that a reader on that day can say "it happened" or "it did not".
- What has already happened is not news. Do not repeat an event from your own headlines.
- About named people only their public work. No deaths, illness, crimes or private life.

Answer in JSON only: {"days":[{"d":"2027-01-02","h":"headline, up to 14 words"}]}`;
async function month(tk, m) {
  const ds = (m ? daysOf(m).filter(d => d >= '2027-01-03') : ['2027-01-02']).filter(d => !Y.days[d]?.[tk]); if (!ds.length || (m > 1 && ds.length < 4) || BROKE) return;
  const P0 = m ? prompt(tk, m, ds) : FIRST(tk);
  let waits = 0; const list = modes(tk); for (let q = 0; q < list.length; q++) { const md = list[q]; if (BROKE) return; if (COST > CAP) { FAIL.push([tk, m, 'budget']); return; } try {
    if (MOCK) { for (const d of ds) (Y.days[d] ||= {})[tk] = `mock ${tk} ${d}`; return; }
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Tomorrows Papers' }, body: JSON.stringify({ model: MODELS[tk], messages: [{ role: 'user', content: P0 }], ...MODE[md], usage: { include: true } }), signal: AbortSignal.timeout(300000) });
    const j = await r.json().catch(() => ({})), c = Number(j.usage?.cost) || 0; COST += c; BY[tk] = (BY[tk] || 0) + c;
    if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 160));
    const by = Object.fromEntries((parse(j.choices?.[0]?.message?.content)?.days || []).map(x => [x.d, x.h])), got = ds.filter(d => by[d]);
    if (got.length < ds.length * 0.85) throw new Error(`only ${got.length} of ${ds.length}, ${j.choices?.[0]?.finish_reason}`);
    for (const d of got) (Y.days[d] ||= {})[tk] = String(by[d]).replace(/\s+/g, ' ').slice(0, 220);
    console.log('[year]', tk, NAMES[m - 1] || '2 January', got.length, '$' + COST.toFixed(3)); return;
  } catch (e) { console.log('[year]', tk, NAMES[m - 1] || '2 January', e.message); if (/available credits|insufficient credits/i.test(e.message)) { if (waits++ < 4) { await new Promise(r => setTimeout(r, 25000)); q--; continue; } BROKE = true; return; } if (q === list.length - 1) FAIL.push([tk, m, String(e.message)]); } }
}
if (process.env.EY_SHOW) { console.log(prompt('CLD', 3, daysOf(3))); process.exit(0); }
const save = async () => { Y.days = Object.fromEntries(Object.entries(Y.days).sort()); await fs.mkdir(new URL('./', OUT), { recursive: true }); await fs.writeFile(OUT, JSON.stringify(Y, null, 1) + '\n'); };
await Promise.all(TKS.map(async tk => { for (let m = 0; m <= 12; m++) { await month(tk, m); await save(); } }));
Y.written ||= new Date().toISOString(); Y.prompt_example = prompt('CLD', 2, daysOf(2)).slice(0, 7000); Y.runs.push({ at: new Date().toISOString(), cost_usd: +COST.toFixed(4), cost_by: BY, failed: FAIL, ...(BROKE ? { stopped: 'account empty' } : {}) }); await save();
console.log('[year] done $' + COST.toFixed(4), Object.keys(Y.days).length, 'days', Object.values(Y.days).reduce((s, x) => s + Object.keys(x).length, 0), 'headlines', JSON.stringify(FAIL));
