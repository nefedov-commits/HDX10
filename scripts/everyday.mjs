// Every Day, trial on one month. Each of the ten models writes one headline about AI for every day ahead.
// All ten get the same briefing: AI headlines the exchange has really collected in the last days. Nothing invented.
import fs from 'node:fs/promises';
const D = new URL('../data/', import.meta.url), KEY = process.env.OPENROUTER_API_KEY, MOCK = process.env.HDX_MOCK === '1', CAP = Number(process.env.ED_CAP) || 0.3, DIR = process.env.ED_DIR || 'everyday-test';
const FROM = process.env.ED_FROM || '2027-01-03', TO = process.env.ED_TO || '2027-01-31', NB = Number(process.env.ED_BRIEF) || 45;
const MODELS = JSON.parse(await fs.readFile(new URL('state.json', D), 'utf8')).models, TKS = Object.keys(MODELS);
const days = []; for (let t = Date.parse(FROM); t <= Date.parse(TO); t += 864e5) days.push(new Date(t).toISOString().slice(0, 10));
const AI = /\b(AI|A\.I\.|OpenAI|Anthropic|Claude|ChatGPT|GPT|Gemini|Grok|xAI|DeepMind|DeepSeek|Qwen|Kimi|Moonshot|MiniMax|Mistral|Nvidia|chatbot|superintelligence|artificial intelligence|language model|data cent(er|re)s?|robots?|humanoid)\b/;
// briefing: newest first, no more than five a day and two from one source on a day, the same story once
const files = (await fs.readdir(new URL('days/', D))).filter(f => f.endsWith('.json')).sort().reverse(), brief = [], words = s => new Set(s.toLowerCase().match(/[a-z0-9]{4,}/g) || []);
for (const f of files) { const d = JSON.parse(await fs.readFile(new URL('days/' + f, D), 'utf8')), by = {}; let n = 0;
  const picked = {}; for (const q of d.quotes || []) if (q.top) picked[q.top] = (picked[q.top] || 0) + 1;
  for (const x of (d.pool?.items || []).filter(x => AI.test(x.title)).sort((a, b) => (picked[b.id] || 0) - (picked[a.id] || 0))) {
    if (n >= 5 || brief.length >= NB) break; if ((by[x.source] || 0) >= 2) continue;
    const w = words(x.title); if (w.size < 4 || brief.some(b => { let c = 0; for (const z of w) if (b.w.has(z)) c++; return c / Math.min(w.size, b.w.size) > 0.5; })) continue;
    brief.push({ date: (x.published || d.date).slice(0, 10), title: x.title.replace(/\s+/g, ' ').slice(0, 140), source: x.source, w }); by[x.source] = (by[x.source] || 0) + 1; n++; } }
brief.sort((a, b) => a.date < b.date ? -1 : 1);
const PROMPT = `Today is ${process.env.ED_TODAY || '2027-01-02'}. Write tomorrow's papers: for every day from ${FROM} to ${TO}, one headline of the most important AI news of that day, as you honestly expect it. ${days.length} days, ${days.length} headlines.

What has really been in the news lately:
${brief.map(b => `- ${b.date}: ${b.title} (${b.source})`).join('\n')}

Rules:
- Predict, do not entertain. Small, dull news is fine: most days are dull.
- Each headline names who does what, so that a reader on that day can say "it happened" or "it did not".
- The same company or topic may come back as often as you like, but never the same event twice.
- About named people only their public work. No deaths, illness, crimes or private life.
- The ten models on HDX10 get the same task. Your headlines will be published as predictions and compared with the real news.

Answer in JSON only: {"days":[{"d":"YYYY-MM-DD","h":"headline, up to 14 words"}, one for each day]}`;
const parse = t => { const s = String(t || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
const R = {}, BY = {}; let COST = 0;
if (process.env.ED_SHOW) { console.log(PROMPT); console.log('\nwords', PROMPT.split(/\s+/).length, 'brief', brief.length); process.exit(0); }
await Promise.all(TKS.map(async tk => {
  if (MOCK) { R[tk] = { days: days.map(d => ({ d, h: 'mock' })) }; return; }
  const errs = []; for (let i = 0; i < 3 && (i === 0 || COST < CAP); i++) try {
    const mode = [{ reasoning: { effort: 'low' }, max_tokens: 5000 }, { reasoning: { enabled: false }, max_tokens: 3500 }, { max_tokens: 9000 }][['DSK', 'MIS'].includes(tk) ? [1, 2, 0][i] : [0, 2, 1][i]];
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Every Day' }, body: JSON.stringify({ model: MODELS[tk], messages: [{ role: 'user', content: PROMPT }], ...mode, usage: { include: true } }), signal: AbortSignal.timeout(240000) });
    const j = await r.json().catch(() => ({})), c = Number(j.usage?.cost) || 0; COST += c; BY[tk] = (BY[tk] || 0) + c;
    if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 160));
    const a = parse(j.choices?.[0]?.message?.content), m = Object.fromEntries((a?.days || []).map(x => [x.d, x])), got = days.filter(d => m[d]?.h);
    if (got.length < days.length * 0.9) throw new Error(`only ${got.length} days, ${j.choices?.[0]?.finish_reason}`);
    R[tk] = { days: got.map(d => ({ d, h: String(m[d].h).slice(0, 220) })), ...(errs.length ? { retries: errs } : {}) }; return;
  } catch (e) { errs.push(String(e.message)); console.log('[day]', tk, e.message); }
  R[tk] = { error: errs };
}));
await fs.mkdir(new URL(DIR + '/', D), { recursive: true });
await fs.writeFile(new URL(DIR + '/2027-01.json', D), JSON.stringify({ asked: new Date().toISOString(), from: FROM, to: TO, models: MODELS, prompt: PROMPT, answers: R, cost_usd: +COST.toFixed(4), cost_by: BY }, null, 1) + '\n');
console.log('[day] done $' + COST.toFixed(4));
