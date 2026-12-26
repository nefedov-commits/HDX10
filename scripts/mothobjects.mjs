// Moth chronicle: museum objects. Each of the ten models picks one object that already exists in the chronicle and catalogues it dryly.
import fs from 'node:fs/promises';
const D = new URL('../data/', import.meta.url), KEY = process.env.OPENROUTER_API_KEY, MOCK = process.env.HDX_MOCK === '1';
const read = async p => JSON.parse(await fs.readFile(new URL(p, D), 'utf8'));
const MODELS = (await read('state.json')).models;
const PARTS = [['century-moth', 'THE CHRONICLE, PART 1'], ['century-moth-2', 'THE CHRONICLE, PART 2'], ['century-moth-3', 'THE CHRONICLE, PART 3'], ['moth-law', 'BRANCH: LAWS (after the chronicle)'], ['moth-lullaby', 'BRANCH: LULLABIES AND COUNTING RHYMES (after the chronicle)'], ['moth-prayer', 'BRANCH: PRAYERS (after the chronicle)']];
const flat = x => typeof x === 'string' ? x : Array.isArray(x) ? x.map(flat).join('\n') : x && typeof x === 'object' ? Object.values(x).map(flat).join(' | ') : '';
let TEXT = '';
for (const [d, t] of PARTS) { const R = await read(d + '/result.json'); TEXT += `\n\n## ${t}\n` + R.chain.filter(c => !c.error).map(c => { const { tk, when, ...rest } = c; return `[${when}] ${flat(rest)}`; }).join('\n\n'); }
console.log('[moth] chronicle chars', TEXT.length);
const order = Object.keys(MODELS); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
const R = { started: new Date().toISOString(), order, objects: [] }; let COST = 0;
for (const tk of order) {
  const taken = R.objects.filter(o => o.name).map(o => `- ${o.name}`).join('\n');
  const p = `Below is a chronicle of a future world, written over several thousand years. After it come three branches that go different ways from the same point.
${TEXT}

## TASK
You are a curator in a museum that has collected the surviving objects of this world. The museum knows nothing of the chronicle: only the objects survived.
Choose ONE physical object that is actually present in the text above and write its catalogue entry. Do not invent a new object. Prefer one whose use left marks on it.
${taken ? 'Already catalogued, choose a different object:\n' + taken + '\n' : ''}
Write like a real museum catalogue: dry, exact, physical. Material, dimensions in millimetres, weight in grams, wear, repairs, residues, smell, what is broken or missing. No poetry, no metaphors, no emotion, no explanation of the story. Every trace you describe must follow from what the text says was done with this object. About 180-220 words in "description".
Then one thing the curator cannot explain: an observation about the object that a reader of the chronicle would understand and the museum does not. State only the observation and that its cause is unknown.
Answer in JSON only: {"name":"catalogue name of the object","source":"the year or passage in the text where it appears","dated":"the museum's dating, may be wrong","found":"where it was found, one line","material":"materials","dimensions":"mm and g","description":"180-220 words","unexplained":"one or two sentences"}`;
  let out = null, last = '';
  for (let i = 0; i < 4 && !out; i++) try {
    if (MOCK) { out = { name: 'mock ' + tk, description: 'x', unexplained: 'y' }; break; }
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Moth objects' },
      body: JSON.stringify({ model: MODELS[tk], messages: [{ role: 'user', content: p }], max_tokens: 9000, ...(i % 2 ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }), signal: AbortSignal.timeout(240000) });
    const j = await r.json().catch(() => ({})); COST += Number(j.usage?.cost) || 0;
    if (!r.ok || j.error) throw new Error(j.error?.message || 'HTTP ' + r.status);
    const a = parse(j.choices?.[0]?.message?.content); if (a?.name && a?.description && a?.unexplained) out = a; else last = 'unreadable ' + j.choices?.[0]?.finish_reason;
  } catch (e) { last = String(e.message).slice(0, 200); }
  R.objects.push(out ? { tk, ...out } : { tk, error: last });
  console.log('[moth]', tk, out ? out.name : 'FAILED ' + last, '$' + COST.toFixed(4));
  R.cost_usd = +COST.toFixed(4); await fs.mkdir(new URL('moth-objects/', D), { recursive: true }); await fs.writeFile(new URL('moth-objects/result.json', D), JSON.stringify(R, null, 1) + '\n');
}
