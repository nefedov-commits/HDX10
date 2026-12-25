// The Great Leak — after a super-hack, everything every person ever did on a computer is public.
// The ten HDX10 models write the world's headlines in a chain: each moves time forward and writes three
// headlines from different sections, seeing everything written before. Order by lot. Output: data/<dir>/result.json
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const MOCK = process.env.HDX_MOCK === '1';
const KEY = process.env.OPENROUTER_API_KEY;
const DIR = process.env.LK_DIR || 'leak-test';
const log = (...a) => console.log('[leak]', ...a);
const readJSON = async (rel, def) => { try { return JSON.parse(await fs.readFile(path.join(DATA, rel), 'utf8')); } catch { return def; } };
const writeJSON = async (rel, obj) => { const f = path.join(DATA, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, JSON.stringify(obj, null, 1) + '\n'); };

const MODELS = (await readJSON('state.json', {})).models || {};
const TKS = Object.keys(MODELS);
const ASI = process.env.LK_MODE === 'asi';
const CEN = process.env.LK_MODE === 'century';
const Y0 = Number(process.env.LK_Y0 || 2127);
const REAL = process.env.LK_REAL === '1';
const FORM = process.env.LK_FORM || '';
const VERSE = ['verse', 'law', 'prayer', 'lullaby'].includes(FORM);
const FORMS = {
  verse: { what: 'a voice', rule: '- Write one quatrain: four lines spoken by a real inhabitant of this world in your year. Invent who they are: their name, what they do, where they live. Rhyme is not required; rhythm and plain, concrete words matter more.\n- The speaker lives inside this world and knows its history only as people of their time would: as memory, rumour, ritual or law. They do not explain the world to us.', json: '{"speaker":"name, what they do, where (one line)","lines":["line 1","line 2","line 3","line 4"]}', min: 4 },
  law: { what: 'a law', rule: '- Write one law, decree or court ruling in force in your year: who issued it, its number or name, and its text in two to five short clauses, in the dry language of law.\n- It regulates something real in this world as people of that time live it. It does not explain the world to us; the world shows through what it permits, forbids and punishes.', json: '{"speaker":"issuing body and the law\'s number or name (one line)","lines":["clause 1","clause 2","..."]}', min: 2 },
  prayer: { what: 'a prayer', rule: '- Write one prayer said in your year: four to eight lines. Decide who prays, where, and to whom or what. Rhyme is not required.\n- The one who prays lives inside this world and does not explain it to us; their fears, debts and hopes show what the world has become.', json: '{"speaker":"who prays, to whom or what, where (one line)","lines":["line 1","line 2","..."]}', min: 4 },
  lullaby: { what: 'a lullaby or counting rhyme', rule: '- Write one lullaby or one children\'s counting rhyme of your year, your choice: four to eight lines. Say which it is and who sings or chants it. Rhyme and rhythm are welcome but not required.\n- Children\'s songs keep what adults no longer say aloud. It does not explain the world to us.', json: '{"speaker":"lullaby or counting rhyme; who sings or chants it, where (one line)","lines":["line 1","line 2","..."]}', min: 4 }
};
const STEPS = CEN ? Array.from({ length: 10 }, (_, i) => `the year ${Y0 + i * 100}`) : ASI ? ['the first hour after it appears', '1 day after', '3 days after', '1 week after', '2 weeks after', '1 month after', '2 months after', '4 months after', '8 months after', '1 year after'] : ['1 hour after the leak', '1 day after', '1 week after', '1 month after', '3 months after', '6 months after', '1 year after', '2 years after', '5 years after', '10 years after'];
const SECTIONS = CEN ? 'power and politics, war and peace, science, technology, space, economy and work, everyday life, family, the body and health, religion and belief, art and culture, language, law and crime, climate and the planet, other species, memory and history' : (ASI ? 'markets and economy, labour, military, religion, ' : '') + 'world news, politics, science, technology, markets and business, crime, health, culture, sport, religion, tabloid, opinion, local news, law';
const PREMISE = CEN ? `A HISTORY OF THE FUTURE, ONE CENTURY AT A TIME. Ten AI models write the history of the coming centuries in a relay. Each writes three headlines from one year, a hundred years after the previous model's year, and sees everything written before. Today is December 2026.` : ASI ? 'THE ARRIVAL. An artificial superintelligence has just come into existence: a mind far beyond any human in every field. Write the world\'s headlines from the moment it appears through the first year. Nothing about it is decided in advance: what it is, what it wants, what it does and how people respond are for you and the models after you to tell, building on what came before.' : 'THE GREAT LEAK. A super-hack has made public everything every person on Earth ever did on a computer or phone: every search, message, purchase, draft, location and file, for everyone, searchable by anyone.';
const RULES = CEN && REAL ? [
  'Rules:',
  '- Write the most plausible history you can: grounded in physics, biology, demography, climate, economics and how institutions actually behave. No magic and no fantasy. Your honest best guess, not the most dramatic or the most hopeful one.',
  '- Three headlines from three different fields AND three different regions of the world. The first is the main story of the century.',
  '- Each headline comes from whatever carries news in that year. Invent the source and give its kind in brackets. The form of news may change.',
  '- Build on the large things written before: states, technologies, populations, climate, wars, discoveries. Follow their consequences; do not drop them without a reason.',
  '- Do not repeat what earlier models already wrote. History need not go towards progress.',
  '- No real people and no real companies. Real places, countries, languages and religions may appear.'
].join('\n') : CEN ? [
  'Rules:',
  '- Three headlines from three different fields. The first is the main story of the century.',
  '- Each headline comes from whatever carries news in that year: a newspaper, a broadcast, an archive, a ship\'s log, a machine, a wall, anything. Invent the source and give its kind in brackets, e.g. "The Lagos Ledger (daily newspaper)". The form of news itself may change over the centuries.',
  '- Build on what came before: at least one headline inherits something from earlier headlines (a place, a name, an institution, a consequence).',
  '- Avoid the obvious futures. Do not repeat what earlier models already wrote. History need not go towards progress: it may fall, forget, return or turn sideways.',
  '- No real people and no real companies. Real places, languages and religions may appear.'
].join('\n') : [
  'Rules:',
  '- No real people. Use invented names, or roles such as "a prime minister", "a famous actor", "a bishop".',
  '- No real news outlets. Each headline comes from an outlet you invent, with its kind in brackets, e.g. "The Morning Ledger (London tabloid)".',
  (ASI ? '- No real companies or labs. Whoever built it, if anyone, is invented or a role such as "a lab".' : '- No real companies accused of anything. Use invented names or roles such as "the largest search company".'),
  '- Your three headlines come from three different sections, and none repeats a story already written.'
].join('\n');

let COST = 0;
async function call(modelId, system, user, plain = false) {
  if (MOCK && VERSE) return { text: JSON.stringify({ speaker: 'Mock, a weaver', lines: ['a', 'b', 'c', 'd', 'e'] }) };
  if (MOCK) return { text: JSON.stringify({ headlines: [1, 2, 3].map(i => ({ outlet: 'The Mock Times (tabloid)', section: 'crime', headline: 'Headline ' + i, dek: 'A line.' })) }) };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Great Leak' },
    body: JSON.stringify({ model: modelId, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: 6000, ...(plain ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }),
    signal: AbortSignal.timeout(240000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 200));
  COST += Number(j.usage?.cost) || 0;
  let text = j.choices?.[0]?.message?.content; if (Array.isArray(text)) text = text.map(p => p.text || '').join('');
  return { text: text || '', finish: j.choices?.[0]?.finish_reason };
}
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
async function ask(tk, system, user) {
  let last = '';
  for (let i = 0; i < 4; i++) {
    try { const r = await call(MODELS[tk], system, user, i > 1); const a = parse(r.text); if (a?.headlines?.length || (VERSE && a?.lines?.length >= FORMS[FORM].min)) return a; last = (r.finish === 'content_filter' ? 'blocked by its maker\'s filter: ' : 'unreadable: ') + r.text.slice(0, 160); }
    catch (e) { last = e.message; }
  }
  log(tk, 'failed', last); return { error: last };
}

const seed = Number(process.env.LK_SEED || Date.now() % 2147483647);
let s = seed; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
const order = [...TKS]; for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }

const PRIOR = (await Promise.all((process.env.LK_PRIOR || "").split(",").filter(Boolean).map(async f => (await readJSON(f.trim(), {})).chain || []))).flat();
const R = { started: new Date().toISOString(), seed, order, prior: process.env.LK_PRIOR || null, steps: STEPS, chain: [] };
for (let i = 0; i < order.length; i++) {
  const tk = order[i];
  const before = [...PRIOR, ...R.chain].flatMap(c => c.lines ? [`[${c.when}] ${c.speaker}: ${c.lines.join(' / ')}`] : (c.headlines || []).map(h => `[${c.when}] ${h.outlet} · ${h.section}: ${h.headline}`));
  const v = VERSE ? await ask(tk, 'You are one of ten AI models continuing, in turn, a chronicle of the far future that began as news headlines and later went on in other forms. Reply only with the JSON asked for, in English.', [
    `THE MOTH CHRONICLE. Ten AI models have written this world century by century since 2127, first as news headlines, then as the voices of its people. From now on each century survives only as ${FORMS[FORM].what} from that year.`, '',
    'Rules:',
    FORMS[FORM].rule,
    '- Build on the chronicle: something from earlier centuries must still matter, changed by time.',
    '- No real people. Do not repeat what earlier entries already said.', '',
    'THE CHRONICLE SO FAR:\n' + before.join('\n'), '',
    `NOW: ${STEPS[i]}. A hundred years have passed since the previous entry.`,
    FORMS[FORM].json
  ].join('\n')) : null;
  if (VERSE) {
    R.chain.push({ tk, when: STEPS[i], ...(v.error ? { error: v.error } : { speaker: String(v.speaker || ''), lines: v.lines.slice(0, 8).map(String) }) });
    log(STEPS[i], tk, v.error ? 'FAILED' : v.speaker + ' :: ' + v.lines.slice(0, 8).join(' / '));
    continue;
  }
  const a = await ask(tk, `You are one of ten AI models writing, in turn, ${CEN ? 'the history of the future, one century each' : 'the front pages of a world ' + (ASI ? 'after superintelligence arrives' : 'after a catastrophe')}. Write as newsrooms would: concrete, specific, varied in tone. Reply only with the JSON asked for, in English.`, [
    PREMISE, '', RULES, '',
    before.length ? 'HEADLINES SO FAR:\n' + before.join('\n') : 'You are first. Nothing has been written yet.', '',
    `NOW: ${STEPS[i]}. ${CEN ? 'A hundred years have passed since the previous headlines.' : 'Move the story forward to this moment.'} Write three headlines from three different sections (choose from: ${SECTIONS}).`,
    '{"headlines":[{"outlet":"invented name (kind)","section":"section","headline":"at most 16 words","dek":"one line under it, at most 20 words"},{...},{...}]}'
  ].join('\n'));
  R.chain.push({ tk, when: STEPS[i], ...(a.error ? { error: a.error } : { headlines: a.headlines.slice(0, 3) }) });
  log(STEPS[i], tk, a.error ? 'FAILED' : a.headlines.slice(0, 3).map(h => h.headline).join(' | '));
}
R.finished = new Date().toISOString();
R.cost_usd = Math.round(COST * 10000) / 10000;
await writeJSON(`${DIR}/result.json`, R);
log('done, cost $' + R.cost_usd);
