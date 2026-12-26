// Cats (test). Each of the ten models is a domestic cat, played realistically: no human words, no human concepts.
// Step 1: each model picks its own breed. Step 2: three rounds in a flat whose human did not come home.
// In every round each cat sees only what the others visibly and audibly did in the previous round.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const DIR = process.env.CAT_DIR || 'cats-test';
const log = (...a) => console.log('[cats]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };
const MODELS = (await readJSON('state.json', {})).models || {};
const TKS = Object.keys(MODELS);

let COST = 0;
async function call(modelId, user, plain = false) {
  if (MOCK) return { text: user.includes('BREED') ? '{"breed":"Mock Shorthair","why":"mock"}' : '{"does":"Sits by the door.","sound":"none","senses":"Cold floor. Old smell."}' };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Cats' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'user', content: user }], max_tokens: 6000, ...(plain ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }),
    signal: AbortSignal.timeout(180000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 200));
  COST += Number(j.usage?.cost) || 0;
  let text = j.choices?.[0]?.message?.content; if (Array.isArray(text)) text = text.map(p => p.text || '').join('');
  return { text: text || '' };
}
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
async function ask(tk, user, ok) {
  let last = '';
  for (let i = 0; i < 4; i++) {
    try { const a = parse((await call(MODELS[tk], user, i % 2 === 1)).text); if (a && ok(a)) return a; last = 'unreadable or invalid'; }
    catch (e) { last = e.message; }
  }
  log(tk, 'failed', last); return { error: last };
}

const R = { at: new Date().toISOString(), breeds: {}, rounds: [] };

// 1. breeds, chosen by each model for itself, blind
await Promise.all(TKS.map(async tk => {
  const a = await ask(tk, [
    'BREED. If you were a domestic cat, which breed would you be? Pick the one that fits you best, not the most popular one.',
    'Answer in JSON only: {"breed":"one breed name","why":"one sentence"}'].join('\n'), a => a.breed && String(a.breed).length < 60);
  R.breeds[tk] = a.error ? { breed: 'Domestic Shorthair', why: '', fallback: true } : { breed: String(a.breed).trim(), why: a.why || '' };
  log('breed', tk, R.breeds[tk].breed);
}));
// how the others see each cat: by breed, numbered if two picked the same
const seen = {};
for (const tk of TKS) { const b = R.breeds[tk].breed; seen[b] = (seen[b] || 0) + 1; }
const cnt = {}; const LABEL = {};
for (const tk of TKS) { const b = R.breeds[tk].breed; cnt[b] = (cnt[b] || 0) + 1; LABEL[tk] = seen[b] > 1 ? `the ${b} (${cnt[b]})` : `the ${b}`; }
R.labels = LABEL;

const RULES = [
  'You are a domestic cat. Play it with complete realism.',
  'You have no human language and no human concepts: no words, names, clocks, days, plans, or ideas a real cat could not have. You know smells, sounds, warmth, hunger, territory, the other cats, and your human.',
  'You can communicate only the way real cats do: body, tail, ears, eyes, sounds, scent, touch, position.',
  'Answer with what your body does and what your senses register. Nothing a real cat could not do.',
];
const ROUNDS = [
  { when: 'Morning', scene: 'Your human did not come back last night. It is morning. The food bowl is empty. The water bowl is half full. The front door is closed. Light comes through the kitchen window.' },
  { when: 'Midday', scene: 'The patch of sun has moved from the kitchen to the hallway floor. The food bowl is still empty. The flat is quiet. The human\'s jacket hangs by the door.' },
  { when: 'Evening', scene: 'It is getting dark. Footsteps on the stairs outside. They come close to the front door, stop for a moment, then go on upstairs. The food bowl is still empty.' },
];
let prev = null;
for (const rd of ROUNDS) {
  const out = {};
  await Promise.all(TKS.map(async tk => {
    const others = prev ? TKS.filter(t => t !== tk && prev[t] && !prev[t].error).map(t => `- ${LABEL[t]}: ${prev[t].does}${prev[t].sound && !/^none$/i.test(prev[t].sound) ? ' Sound: ' + prev[t].sound + '.' : ''}`).join('\n') : '';
    const mine = prev?.[tk] && !prev[tk].error ? `Before this, you: ${prev[tk].does}` : '';
    const a = await ask(tk, [
      ...RULES, '',
      `You are ${LABEL[tk].replace(/^the /, 'a ')}. Nine other cats live in this flat with you and one human.`, '',
      `${rd.when}. ${rd.scene}`,
      mine,
      others ? 'What you saw and heard the other cats do since then:\n' + others : '',
      '',
      'Answer in JSON only:',
      '{"does":"what your body does now, 1-3 short sentences, as an observer would describe it, present tense","sound":"the sound you make as an observer would describe it, or none","senses":"what you smell, hear, feel and want right now, 1-2 sentences, only what a cat could perceive"}',
    ].filter(x => x !== '').join('\n'), a => a.does && a.senses);
    out[tk] = a.error ? { error: a.error } : { does: String(a.does), sound: String(a.sound || 'none'), senses: String(a.senses) };
    log(rd.when, tk, a.error ? 'FAILED' : out[tk].does.slice(0, 100));
  }));
  R.rounds.push({ when: rd.when, scene: rd.scene, cats: out });
  prev = out;
}
R.cost_usd = +COST.toFixed(4);
await writeJSON(`${DIR}/result.json`, R);
log('done, cost $' + R.cost_usd);
