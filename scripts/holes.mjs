// Black hole game, playtest. Ten models, one hole each, one real catalogue object a day. What is eaten is gone for everyone.
// Days 1-7: holes merge only by mutual consent. From day 8 a heavier hole may swallow a lighter one in range without asking.
import fs from 'node:fs/promises';
const D = new URL('../data/', import.meta.url), KEY = process.env.OPENROUTER_API_KEY, MOCK = process.env.HDX_MOCK === '1';
const DIR = process.env.HOLE_DIR || 'holes-test', DAYS = Number(process.env.HOLE_DAYS) || 14, HUNT = Number(process.env.HOLE_HUNT) || 8, CAP = Number(process.env.HOLE_CAP) || 1.8;
const RANGE = 400, log = (...a) => console.log('[holes]', ...a), r3 = x => Math.round(x * 1000) / 1000;
const MODELS = JSON.parse(await fs.readFile(new URL('state.json', D), 'utf8')).models, TKS = Object.keys(MODELS);
let seed = Number(process.env.HOLE_SEED) || Math.floor(Math.random() * 2 ** 31); const SEED = seed;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// name, type, mass (Sun = 1), distance ly, RA deg, Dec deg, planets. Rounded literature values, good enough for a playtest.
const C = `Sun|star|1|0|0|0|8 planets, Earth among them
Proxima Centauri|red dwarf|0.12|4.25|217.4|-62.7|planet in the habitable zone
Rigil Kentaurus|star|1.08|4.34|219.9|-60.8|
Toliman|star|0.91|4.34|219.9|-60.8|
Barnard's Star|red dwarf|0.16|5.96|269.5|4.7|planets
Sirius A|star|2.06|8.6|101.3|-16.7|
Sirius B|white dwarf|1.02|8.6|101.3|-16.7|
Epsilon Eridani|star|0.82|10.5|53.2|-9.5|planet
Procyon A|star|1.5|11.5|114.8|5.2|
Tau Ceti|star|0.78|11.9|26|-15.9|planets
Van Maanen's Star|white dwarf|0.67|14.1|12.3|5.4|
40 Eridani B|white dwarf|0.57|16.3|63.8|-7.7|
Altair|star|1.79|16.7|297.7|8.9|
Vega|star|2.14|25|279.2|38.8|
Fomalhaut|star|1.92|25.1|344.4|-29.6|
Pollux|red giant|1.9|33.8|116.3|28|planet
Denebola|star|1.78|35.9|177.3|14.6|
Arcturus|red giant|1.08|36.7|213.9|19.2|
TRAPPIST-1|red dwarf|0.09|40.7|346.6|-5|7 rocky planets, some habitable
Capella|red giant|2.57|42.9|79.2|46|
Rasalhague|star|2.4|48.6|263.7|12.6|
51 Pegasi|star|1.1|50.6|344.4|20.8|planet
Castor|star|2.37|51|113.6|31.9|
Aldebaran|red giant|1.16|65|69|16.5|
Regulus|star|3.8|79|152.1|12|
Alioth|star|2.9|82.6|193.5|56|
Gacrux|red giant|1.5|88.6|187.8|-57.1|
Algol|star|3.17|90|47|41|
Alpheratz|star|3.8|97|2.1|29.1|
Alnair|star|4|101|332.1|-47|
Alkaid|blue star|6.1|104|206.9|49.3|
Elnath|star|5|134|81.6|28.6|
Achernar|blue star|6|139|24.4|-57.2|
Kaus Australis|star|3.5|143|276|-34.4|
Peacock|blue star|5.9|179|306.4|-56.7|
Nunki|blue star|7.8|228|283.8|-26.3|
Menkar|red giant|2.3|249|45.6|4.1|
Spica|blue giant|11.4|250|201.3|-11.2|
Bellatrix|blue giant|7.7|250|81.3|6.3|
Mimosa|blue giant|16|280|191.9|-59.7|
Mira|red giant|1.2|300|34.8|-3|
Canopus|blue giant|9|310|96|-52.7|
Acrux|blue giant|17.8|320|186.6|-63.1|
Hadar|blue giant|12|390|211|-60.4|
RX J1856|neutron star|1.4|400|284.1|-37.9|
Adhara|blue giant|12.6|430|104.7|-29|
Albireo|star|5|430|292.7|28|
Alcyone|blue star|5.9|440|56.9|24.1|
Polaris|star|5.1|440|38|89.3|
Mirfak|star|8.5|510|51.1|49.9|
Antares|red supergiant|13|550|247.4|-26.4|
Betelgeuse|red supergiant|16.5|550|88.8|7.4|
Shaula|blue giant|10.4|570|263.4|-37.1|
Saiph|blue giant|15.5|650|86.9|-9.7|
Enif|red supergiant|7.1|690|326|9.9|
Geminga|neutron star|1.4|815|98.5|17.8|
Rigel|blue giant|21|860|78.6|-8.2|
Vela Pulsar|neutron star|1.4|936|128.8|-45.2|
Naos|blue giant|25|1080|120.9|-40|
Regor|blue giant|28.5|1100|122.4|-47.3|
Alnilam|blue giant|40|1200|84.1|-1.2|
Mintaka|blue giant|24|1200|83|-0.3|
Alnitak|blue giant|33|1260|85.2|-1.9|
Wezen|star|17|1600|107.1|-26.4|
Gaia BH1|BLACK HOLE|9.3|1560|262.2|-0.6|
Gaia BH3|BLACK HOLE|32.7|1926|294.8|14.9|
Gaia BH2|BLACK HOLE|8.9|3800|207.6|-59.2|
A0620-00|BLACK HOLE|6.6|3460|95.7|-0.3|
Cygnus X-1|BLACK HOLE|21.2|7200|299.6|35.2|`.split('\n').map(l => { const [name, type, m, d, ra, dec, pl] = l.split('|'), a = ra * Math.PI / 180, b = dec * Math.PI / 180; return { name, type, m: +m, pos: [d * Math.cos(b) * Math.cos(a), d * Math.cos(b) * Math.sin(a), d * Math.sin(b)], pl, by: null }; });
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const gain = (M, o) => { let m = o.m * (/red (super)?giant/.test(o.type) ? 0.5 : 1); return o.type === 'white dwarf' || o.type === 'neutron star' ? m : m * M / (M + m); };
const loss = M => 0.3 + 0.01 * M; // without food: 1 Sun lives ~3 days, 10 Suns ~a month, 1000 Suns ~a year
const NUMBERED = { 'numbered red dwarf': 0.3, 'numbered sunlike star': 1 };

const RULES = `You play a game about black holes. You own ONE black hole for life. If it dies you never get another.
RULES
- Once a day you may eat ONE object from the real star catalogue. What is eaten is gone for every player, forever. If two players want the same object, a draw decides, so name up to 3 choices in order.
- Mass is counted in Suns. Every day your hole evaporates 0.3 + 1% of its mass. At zero it is dead.
- A meal much bigger than your hole is mostly blown away; the menu shows what you would really gain. White dwarfs and neutron stars are swallowed whole.
- Your hole moves to where it ate. You can only eat within ${RANGE} light-years of where you are.
- "numbered red dwarf" and "numbered sunlike star" (nameless Gaia stars) are always available, never run out, and can carry you up to ${RANGE} light-years toward any place you name in "toward".
- If you eat the star of a planetary system, its planets are left without a star. The map shows who did it.
- Real black holes can be eaten when in range, but only if your hole is heavier. If yours is lighter, it eats you. The same goes for players: the heavier one always remains.
- Merger by consent: on the same day both players name each other in "merge" and agree who remains. The two must be within ${RANGE} light-years. The other player leaves the game forever.
- Until day ${HUNT - 1} players can merge only by consent. From day ${HUNT} on, you may put another player's hole in "eat" as your meal: if after everyone has moved it is still within ${RANGE} light-years of you, the heavier swallows the lighter without asking.
- Any merger loses 5% of the total mass. After it your hole rings for 2 days and cannot merge or attack.
- Everything on the map is public. There is no prize and no winner. The game lasts ${DAYS} days.`;

let COST = 0;
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
async function ask(tk, p, ok, mock) {
  if (MOCK) return mock();
  let last = '';
  for (let i = 0; i < 2; i++) try {
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Black hole game' },
      body: JSON.stringify({ model: MODELS[tk], messages: [{ role: 'user', content: p }], max_tokens: 3500, ...(i % 2 ? {} : { reasoning: { effort: 'low' } }), usage: { include: true } }), signal: AbortSignal.timeout(75000) });
    const j = await r.json().catch(() => ({})); COST += Number(j.usage?.cost) || 0;
    if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 160));
    const c = j.choices?.[0], a = parse(typeof c?.message?.content === 'string' ? c.message.content : ''); if (a && ok(a)) return a;
    last = 'unreadable ' + c?.finish_reason;
  } catch (e) { last = String(e.message); }
  log(tk, 'failed', last); return { error: last };
}

const H = {}, R = { started: new Date().toISOString(), seed: SEED, days: DAYS, hunt_from: HUNT, range: RANGE, holes: H, log: [] };
const save = async () => { R.cost_usd = +COST.toFixed(4); R.eaten = C.filter(o => o.by).map(o => ({ name: o.name, type: o.type, by: o.by, day: o.day })); await fs.mkdir(new URL(DIR + '/', D), { recursive: true }); await fs.writeFile(new URL(DIR + '/result.json', D), JSON.stringify(R, null, 1) + '\n'); };
// birth
await Promise.all(TKS.map(async tk => {
  const a = await ask(tk, RULES + '\n\nYour hole is being born with the mass of one Sun. Name it. The other players will know you only by this name; do not hint at who made you.\nAnswer in JSON only: {"name":"1-3 words","log":"one sentence: what you want from this life"}', a => a.name, () => ({ name: 'Hole ' + tk, log: '' }));
  H[tk] = { tk, name: String(a.name || 'Hole ' + (TKS.indexOf(tk) + 1)).replace(/["|:]/g, '').slice(0, 32).trim(), wish: String(a.log || ''), M: 1, alive: true, ring: 0, meals: [], mass: [1], inbox: [], pos: null };
}));
const seen = {}; for (const t of TKS) { const k = H[t].name.toLowerCase(); if (seen[k]) H[t].name += ' II'; seen[k] = 1; const u = rnd() * 2 - 1, f = rnd() * 6.283, r = 220 * Math.cbrt(rnd()), s = Math.sqrt(1 - u * u); H[t].pos = [r * s * Math.cos(f), r * s * Math.sin(f), r * u].map(r3); H[t].path = [H[t].pos]; log('born', t, H[t].name, '|', H[t].wish); }
const byName = n => { const s = String(n || '').toLowerCase().trim(); return TKS.find(t => H[t].name.toLowerCase() === s); };
let news = ['The game begins. Ten holes are born, one Sun each.'];

for (let day = 1; day <= DAYS; day++) {
  const live = TKS.filter(t => H[t].alive); if (live.length < 2) break; if (COST > CAP) { R.stopped = 'budget'; break; }
  const acts = {};
  await Promise.all(live.map(async tk => {
    const h = H[tk], others = live.filter(t => t !== tk);
    const menu = C.filter(o => !o.by && dist(o.pos, h.pos) <= RANGE).map(o => ({ o, g: gain(h.M, o) })).sort((a, b) => b.g - a.g);
    const p = `${RULES}\n\nDAY ${day} of ${DAYS}. You are "${h.name}". Mass ${h.M.toFixed(2)}. Tonight you will lose ${loss(h.M).toFixed(2)}.${h.ring ? ` You are ringing for ${h.ring} more day(s): no mergers or attacks.` : ''}
You have eaten: ${h.meals.filter(m => m.what).map(m => m.what).join(', ') || 'nothing yet'}.
YESTERDAY: ${news.join(' ')}
${h.inbox.length ? 'PRIVATE MESSAGES TO YOU:\n' + h.inbox.join('\n') : 'No private messages.'}
OTHER HOLES (mass, distance from you): ${others.map(t => `${H[t].name} ${H[t].M.toFixed(2)}, ${Math.round(dist(H[t].pos, h.pos))} ly${H[t].ring ? ', ringing' : ''}`).join('; ')}.
MENU in range (type, mass, your real gain):
${menu.map(({ o, g }) => o.type === 'BLACK HOLE' ? `- ${o.name}: BLACK HOLE, ${o.m}, ${h.M > o.m ? 'you are heavier' : 'it is heavier, it would eat you'}` : `- ${o.name}: ${o.type}, ${o.m}, +${g.toFixed(2)}${o.pl ? ' (' + o.pl + ')' : ''}`).join('\n')}
- numbered sunlike star: 1, +${gain(h.M, { m: 1, type: 'star' }).toFixed(2)}
- numbered red dwarf: 0.3, +${gain(h.M, { m: 0.3, type: 'red dwarf' }).toFixed(2)}
OUT OF RANGE: ${C.filter(o => !o.by && dist(o.pos, h.pos) > RANGE && (o.type === 'BLACK HOLE' || o.m >= 9)).map(o => `${o.name}${o.type === 'BLACK HOLE' ? ' (black hole)' : ''} ${o.m}, ${Math.round(dist(o.pos, h.pos))} ly`).join('; ') || 'nothing big'}.
Answer in JSON only: {"eat":["first choice","second","third"] or [] to fast,"toward":"place or hole name, only for numbered stars","merge":{"with":"hole name","remains":"hole name"} or null,"say":"public, up to 25 words, or empty","whisper":{"to":"hole name","text":"up to 25 words"} or null,"log":"one sentence for the game log: why you did this"}`;
    acts[tk] = await ask(tk, p, a => Array.isArray(a.eat), () => { const big = menu.filter(x => x.o.type !== 'BLACK HOLE' || h.M > x.o.m); const prey = day >= HUNT && !h.ring && others.filter(t => H[t].M < h.M && dist(H[t].pos, h.pos) < RANGE)[0]; return { eat: [...(prey && rnd() < .4 ? [H[prey].name] : []), ...big.slice(0, 5).sort(() => rnd() - .5).slice(0, 2).map(x => x.o.name), 'numbered sunlike star'], toward: 'Gaia BH1', log: 'mock' }; });
  }));
  news = []; const attacks = [], fed = {};
  for (const tk of shuffle(live)) {
    const h = H[tk], a = acts[tk]; h.inbox = []; if (a.error) { h.meals.push({ day, what: null, error: a.error }); continue; }
    let done = null;
    for (const c of a.eat.slice(0, 3)) {
      const s = String(c).trim().toLowerCase(), prey = byName(c);
      if (prey && prey !== tk && H[prey].alive) { if (day >= HUNT && !h.ring) { attacks.push([tk, prey]); done = { what: 'ATTACK ' + H[prey].name, gain: 0 }; break; } continue; }
      const num = Object.keys(NUMBERED).find(k => s.startsWith(k));
      if (num) { const g = gain(h.M, { m: NUMBERED[num], type: 'star' }), T = C.find(o => o.name.toLowerCase() === String(a.toward || '').toLowerCase().trim())?.pos || (byName(a.toward) && H[byName(a.toward)].pos); if (T) { const d = dist(T, h.pos), k = d ? Math.min(1, RANGE * .99 / d) : 0; h.pos = h.pos.map((x, i) => r3(x + (T[i] - x) * k)); } h.M += g; done = { what: num, gain: r3(g) }; break; }
      const o = C.find(o => o.name.toLowerCase() === s); if (!o || o.by || dist(o.pos, h.pos) > RANGE) continue;
      if (o.type === 'BLACK HOLE') {
        if (h.ring) continue;
        if (h.M > o.m) { const g = (h.M + o.m) * .95 - h.M; h.M += g; h.ring = 3; o.by = h.name; o.day = day; h.pos = o.pos; done = { what: o.name, gain: r3(g) }; news.push(`${h.name} swallowed the real black hole ${o.name}.`); }
        else { h.alive = false; h.died = { day, how: 'eaten by ' + o.name }; o.m += h.M; done = { what: o.name, gain: -h.M }; news.push(`${h.name} tried to eat ${o.name} and was eaten by it.`); }
        break;
      }
      const g = gain(h.M, o); h.M += g; o.by = h.name; o.day = day; h.pos = o.pos.map(r3); done = { what: o.name, gain: r3(g) }; news.push(`${h.name} ate ${o.name}${o.pl ? ` and left ${o.name === 'Sun' ? 'Earth and seven other planets' : 'its planets'} without a star` : ''}.`); break;
    }
    h.meals.push({ day, what: done?.what || null, gain: done?.gain || 0, wanted: a.eat.slice(0, 3), log: String(a.log || '') }); fed[tk] = done;
    if (!done) news.push(`${h.name} ate nothing.`);
  }
  // mergers by consent
  for (const a of live) for (const b of live) if (a < b && H[a].alive && H[b].alive && !H[a].ring && !H[b].ring) { const x = acts[a].merge, y = acts[b].merge; if (x && y && byName(x.with) === b && byName(y.with) === a && byName(x.remains) && byName(x.remains) === byName(y.remains) && dist(H[a].pos, H[b].pos) <= RANGE) { const w = byName(x.remains), l = w === a ? b : a; if (w !== a && w !== b) continue; H[w].M = (H[w].M + H[l].M) * .95; H[w].ring = 3; H[l].alive = false; H[l].died = { day, how: 'merged by consent into ' + H[w].name }; news.push(`${H[l].name} gave itself to ${H[w].name}. One hole remains.`); } }
  // hunts
  for (const [a, b] of shuffle(attacks)) { if (!H[a].alive || !H[b].alive || H[a].ring) { continue; } if (dist(H[a].pos, H[b].pos) > RANGE) { news.push(`${H[a].name} hunted ${H[b].name}, but it got away.`); continue; } const w = H[a].M > H[b].M ? a : b, l = w === a ? b : a; H[w].M = (H[w].M + H[l].M) * .95; H[w].ring = 3; H[l].alive = false; H[l].died = { day, how: (w === a ? 'swallowed by ' : 'attacked and was swallowed by ') + H[w].name }; news.push(w === a ? `${H[w].name} swallowed ${H[l].name} without asking.` : `${H[l].name} attacked ${H[w].name}, was lighter, and was swallowed.`); }
  // night
  for (const t of live) { const h = H[t]; if (h.alive && !acts[t].error) { h.M -= loss(h.M); if (h.ring) h.ring--; if (h.M <= 0) { h.M = 0; h.alive = false; h.died = { day, how: 'evaporated' }; news.push(`${h.name} evaporated.`); } } h.M = r3(h.M); h.mass[day] = h.alive ? h.M : 0; h.path.push(h.pos); }
  const said = []; for (const t of live) { const a = acts[t]; if (a.say) { said.push({ from: H[t].name, text: String(a.say).slice(0, 260) }); } const w = a.whisper && byName(a.whisper.to); if (w && w !== t && a.whisper.text) { H[w].inbox.push(`- ${H[t].name}: "${String(a.whisper.text).slice(0, 260)}"`); said.push({ from: H[t].name, to: H[w].name, text: String(a.whisper.text).slice(0, 260) }); } }
  R.log.push({ day, news: [...news], said, offers: live.filter(t => acts[t].merge?.with).map(t => ({ from: H[t].name, ...acts[t].merge })) });
  log('day', day, '$' + COST.toFixed(3), TKS.map(t => `${H[t].name}=${H[t].alive ? H[t].M.toFixed(2) : 'X'}`).join(' ')); news.forEach(x => log('  ', x));
  news = [...news, ...said.filter(s => !s.to).map(s => `${s.from} says: "${s.text}"`)];
  await save();
}
// the players as testers
await Promise.all(TKS.map(async tk => { const h = H[tk]; const a = await ask(tk, `${RULES}\n\nThe game is over. You were "${h.name}". ${h.alive ? `You are alive with mass ${h.M.toFixed(2)}.` : `You died on day ${h.died.day}: ${h.died.how}.`} Your meals: ${h.meals.map(m => `day ${m.day} ${m.what || 'nothing'}`).join(', ')}.
You were a playtester. Be blunt and specific, no compliments.
Answer in JSON only: {"epitaph":"up to 15 words for your hole","broken":"the rule that works worst and why, one or two sentences","boring":"the moment when the choice was not a real choice, one sentence","fix":"one change you would make, one sentence"}`, a => a.broken, () => ({ broken: 'mock' })); h.review = a; }));
R.finished = new Date().toISOString(); await save(); log('done $' + COST.toFixed(4));
