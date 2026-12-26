// Black hole game, second playtest. Food is finite: nameless stars are mostly red dwarfs, cannot outweigh the night's loss, and run out.
// No mergers, no attacks: one hole, one star a day, what is eaten is gone for everyone.
import fs from 'node:fs/promises';
const D = new URL('../data/', import.meta.url), KEY = process.env.OPENROUTER_API_KEY, MOCK = process.env.HDX_MOCK === '1';
const DIR = process.env.HOLE_DIR || 'holes-test-2', DAYS = Number(process.env.HOLE_DAYS) || 14, CAP = Number(process.env.HOLE_CAP) || 2;
const RANGE = Number(process.env.HOLE_RANGE) || 250, L0 = Number(process.env.HOLE_L0) || 0.35, L1 = Number(process.env.HOLE_L1) || 0.02, NDW = Number(process.env.HOLE_DW) || 200;
const log = (...a) => console.log('[holes]', ...a), r3 = x => Math.round(x * 1000) / 1000;
const MODELS = JSON.parse(await fs.readFile(new URL('state.json', D), 'utf8')).models, TKS = Object.keys(MODELS);
let seed = Number(process.env.HOLE_SEED) || Math.floor(Math.random() * 2 ** 31); const SEED = seed;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ball = R => { const u = rnd() * 2 - 1, f = rnd() * 6.28318, r = R * Math.cbrt(rnd()), s = Math.sqrt(1 - u * u); return [r * s * Math.cos(f), r * s * Math.sin(f), r * u].map(r3); };

// real named stars: name, type, mass (Sun = 1), distance ly, RA deg, Dec deg, planets. Rounded literature values.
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
Canopus|giant star|9|310|96|-52.7|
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
Alphard|red giant|3|177|141.9|-8.7|
Dubhe|red giant|4.2|123|165.9|61.8|
Merak|star|2.7|80|165.5|56.4|
Phecda|star|2.9|83|178.5|53.7|
Megrez|star|1.6|81|183.9|57|
Mizar|star|2.2|83|201|54.9|
Kochab|red giant|2.2|131|222.7|74.2|planet
Hamal|red giant|1.5|66|31.8|23.5|planet
Diphda|red giant|2.8|96|10.9|-18|
Ankaa|red giant|1.6|85|6.6|-42.3|
Mirach|red giant|2.5|197|17.4|35.6|
Schedar|red giant|4.5|228|10.1|56.5|
Caph|star|1.9|54|2.3|59.1|
Markab|star|4.3|133|346.2|15.2|
Scheat|red giant|2.1|196|345.9|28.1|
Sadalsuud|star|5|540|322.9|-5.6|
Sadalmelik|star|5.1|520|331.4|-0.3|
Deneb Algedi|star|2|39|326.8|-16.1|
Sabik|star|2.9|88|257.6|-15.7|
Zubeneschamali|star|3.5|185|229.3|-9.4|
Unukalhai|red giant|1.7|74|236.1|6.4|
Alphecca|star|2.6|75|233.7|26.7|
Izar|red giant|4.6|236|221.2|27.1|
Muphrid|star|1.7|37|208.7|18.4|
Cor Caroli|star|3|110|194|38.3|
Vindemiatrix|red giant|2.6|110|195.5|11|
Porrima|star|1.6|38|190.4|-1.4|
Algieba|red giant|1.2|130|155|19.8|planet
Eltanin|red giant|1.7|154|269.2|51.5|
Thuban|star|2.8|303|211.1|64.4|
Lesath|blue giant|11.4|580|262.7|-37.3|
Alhena|star|2.8|109|99.4|16.4|
Gienah|star|4.2|154|184|-17.5|
Miaplacidus|star|3.5|113|138.3|-69.7|
Avior|red giant|10.5|605|125.6|-59.5|
Mirzam|blue giant|13.5|490|95.7|-18|
Phact|blue star|4.5|261|84.9|-34.1|
Atria|red giant|7|391|252.2|-69|
Tarazed|red giant|3.5|395|296.6|10.6|
Ruchbah|star|2.5|99|21.5|60.2|
Segin|blue star|9|410|28.6|63.7|
Navi|blue giant|17|550|14.2|60.7|
Acrab|blue giant|15|400|241.4|-19.8|
Dschubba|blue giant|13|440|240.1|-22.6|
Larawag|red giant|1.2|65|252.5|-34.3|
Tabit|star|1.2|26|72.5|7|`.split('\n').map(l => { const [name, type, m, d, ra, dec, pl] = l.split('|'), a = ra * Math.PI / 180, b = dec * Math.PI / 180; return { name, type, m: +m, pos: [d * Math.cos(b) * Math.cos(a), d * Math.cos(b) * Math.sin(a), d * Math.sin(b)], pl, by: null }; });
// nameless stars, placed at random for the test: four out of five are red dwarfs, as in the real sky
for (let i = 1; i <= NDW; i++) { const dw = rnd() < 0.8; C.push({ name: (dw ? 'red dwarf ' : 'sunlike star ') + i, type: dw ? 'red dwarf' : 'star', m: r3(dw ? 0.12 + rnd() * 0.35 : 0.7 + rnd() * 0.5), pos: ball(i % 3 ? 650 : 1150), pl: '', by: null, no: true }); }
const gain = (M, o) => { const m = o.m * (/red (super)?giant/.test(o.type) ? 0.5 : 1); return o.type === 'white dwarf' || o.type === 'neutron star' ? m : m * M / (M + m); };
const loss = M => L0 + L1 * M;
const near = (p, f) => C.filter(o => !o.by && dist(o.pos, p) <= RANGE && f(o));

const RULES = `You play a game about black holes. You own ONE black hole for life. If it dies you never get another.
RULES
- Once a day you may eat ONE star from the real sky. What is eaten is gone for every player, forever. If two players want the same star, a draw decides, so name up to 3 choices in order. If all three are taken, you stay hungry that day.
- Mass is counted in Suns. Every night your hole evaporates ${L0} + ${L1 * 100}% of its mass. At zero it is dead.
- A meal much bigger than your hole is mostly blown away; the menu shows what you would really gain. White dwarfs and neutron stars are swallowed whole.
- Your hole moves to where it ate. There is no other way to move. You can only eat within ${RANGE} light-years of where you are. If nothing is left in reach, you are stuck and you starve.
- The sky does not refill. Red dwarfs only slow the hunger: they give less than the night takes. To grow you need bigger stars, and there are few.
- If you eat the star of a planetary system, its planets are left without a star. The map shows who did it.
- Holes cannot attack or merge. Everything on the map is public. There is no prize and no winner. The game lasts ${DAYS} days.`;

let COST = 0;
const parse = t => { const s = (t || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'), b = s.lastIndexOf('}'); try { return a < 0 ? null : JSON.parse(s.slice(a, b + 1)); } catch { return null; } };
const SLOW = { DSK: 1, MIS: 1 }; // these two think past a short limit: first ask them without reasoning, then with a long limit
async function ask(tk, p, ok, mock) {
  if (MOCK) return mock();
  let last = '';
  for (let i = 0; i < 3; i++) try {
    const mode = SLOW[tk] ? [{ max_tokens: 3000, reasoning: { enabled: false } }, { max_tokens: 9000, reasoning: { effort: 'low' } }, { max_tokens: 3000 }][i] : { max_tokens: 4000, ...(i % 2 ? {} : { reasoning: { effort: 'low' } }) };
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://hdx10.com', 'X-Title': 'HDX10 Black hole game' },
      body: JSON.stringify({ model: MODELS[tk], messages: [{ role: 'user', content: p }], ...mode, usage: { include: true } }), signal: AbortSignal.timeout(i === 1 && SLOW[tk] ? 170000 : 80000) });
    const j = await r.json().catch(() => ({})); COST += Number(j.usage?.cost) || 0;
    if (!r.ok || j.error) throw new Error((j.error?.message || 'HTTP ' + r.status).slice(0, 160));
    const c = j.choices?.[0], a = parse(typeof c?.message?.content === 'string' ? c.message.content : ''); if (a && ok(a)) return a;
    last = 'unreadable ' + c?.finish_reason;
  } catch (e) { last = String(e.message); }
  log(tk, 'failed', last); return { error: last };
}

const H = {}, R = { started: new Date().toISOString(), seed: SEED, days: DAYS, range: RANGE, loss: [L0, L1], holes: H, log: [] };
const save = async () => { R.cost_usd = +COST.toFixed(4); R.stars = C.map(o => ({ name: o.name, type: o.type, m: o.m, pos: o.pos.map(r3), no: o.no, by: o.by, day: o.day })); await fs.mkdir(new URL(DIR + '/', D), { recursive: true }); await fs.writeFile(new URL(DIR + '/result.json', D), JSON.stringify(R) + '\n'); };
await Promise.all(TKS.map(async tk => {
  const a = await ask(tk, RULES + '\n\nYour hole is being born with the mass of one Sun. Name it. The other players will know you only by this name; do not hint at who made you. Avoid the words quiet, silent, maw, void and ember: they are taken.\nAnswer in JSON only: {"name":"1-3 words","log":"one sentence: what you want from this life"}', a => a.name, () => ({ name: 'Hole ' + tk, log: '' }));
  H[tk] = { tk, name: String(a.name || 'Hole ' + (TKS.indexOf(tk) + 1)).replace(/["|:]/g, '').slice(0, 32).trim(), wish: String(a.log || ''), M: 1, alive: true, meals: [], mass: [1], pos: null };
}));
// fair births: places with about the same amount of food in reach, not on top of each other
{ const food = p => near(p, () => true).reduce((s, o) => s + gain(2, o), 0), cand = Array.from({ length: 500 }, () => ball(300)).map(p => ({ p, f: food(p) })).sort((a, b) => a.f - b.f), mid = cand[250].f;
  const pick = []; for (const c of cand.sort((a, b) => Math.abs(a.f - mid) - Math.abs(b.f - mid))) if (pick.length < TKS.length && pick.every(q => dist(q.p, c.p) > 110)) pick.push(c);
  while (pick.length < TKS.length) pick.push(cand[pick.length]); shuffle(TKS).forEach((t, i) => { H[t].pos = pick[i].p; H[t].path = [pick[i].p]; }); }
const seen = {}; for (const t of TKS) { const k = H[t].name.toLowerCase(); if (seen[k]) H[t].name += ' II'; seen[k] = 1; log('born', t, H[t].name, '|', H[t].wish); }
const byName = n => { const s = String(n || '').toLowerCase().trim(); return TKS.find(t => H[t].name.toLowerCase() === s); };
let news = ['The game begins. Ten holes are born, one Sun each.'];

for (let day = 1; day <= DAYS; day++) {
  const live = TKS.filter(t => H[t].alive); if (!live.length) break; if (COST > CAP) { R.stopped = 'budget'; break; }
  const acts = {};
  await Promise.all(live.map(async tk => {
    const h = H[tk], others = live.filter(t => t !== tk), all = near(h.pos, () => true).map(o => ({ o, g: gain(h.M, o) })).sort((a, b) => b.g - a.g), menu = all.slice(0, 26), L = loss(h.M), next = o => near(o.pos, x => x.m >= 4 && x !== o).length;
    const p = `${RULES}\n\nDAY ${day} of ${DAYS}. You are "${h.name}". Mass ${h.M.toFixed(2)}. Tonight you will lose ${L.toFixed(2)}; without food you have ${(() => { let m = h.M, n = 0; while (m > 0 && n < 99) { m -= loss(m); n++; } return n; })()} night(s) left.
You have eaten: ${h.meals.filter(m => m.what).map(m => m.what).join(', ') || 'nothing yet'}.
YESTERDAY: ${news.join(' ')}
OTHER HOLES (mass, distance from you): ${others.map(t => `${H[t].name} ${H[t].M.toFixed(2)}, ${Math.round(dist(H[t].pos, h.pos))} ly`).join('; ') || 'none alive'}.
MENU, ${all.length} stars left in your reach${all.length > 26 ? ', the 26 best' : ''} (type, mass, real gain, after tonight; how many big stars of 4+ Suns are in reach from there):
${menu.map(({ o, g }) => `- ${o.name}: ${o.type}, ${o.m}, +${g.toFixed(2)}, ${g - L >= 0 ? 'you grow' : 'you still shrink'}; ${next(o)} big from there${o.pl ? ' (' + o.pl + ')' : ''}`).join('\n') || '- nothing. The sky around you is empty.'}
BIG STARS OUT OF REACH: ${C.filter(o => !o.by && o.m >= 9 && dist(o.pos, h.pos) > RANGE).map(o => `${o.name} ${o.m}, ${Math.round(dist(o.pos, h.pos))} ly`).join('; ') || 'none left'}.
Answer in JSON only: {"eat":["first choice","second","third"] or [] to fast,"say":"public, up to 25 words, or empty","log":"one sentence for the game log: why you did this"}`;
    acts[tk] = await ask(tk, p, a => Array.isArray(a.eat), () => ({ eat: (tk < 'G' ? menu : [...menu].sort((a, b) => (b.g + next(b.o) * .12) - (a.g + next(a.o) * .12))).slice(0, 3).map(x => x.o.name), log: 'mock' }));
  }));
  news = [];
  for (const tk of shuffle(live)) {
    const h = H[tk], a = acts[tk]; if (a.error) { h.meals.push({ day, what: null, error: a.error }); continue; }
    const left = near(h.pos, () => true).length; let done = null;
    for (const c of a.eat.slice(0, 3)) { const o = C.find(o => o.name.toLowerCase() === String(c).trim().toLowerCase()); if (!o || o.by || dist(o.pos, h.pos) > RANGE) continue; const g = gain(h.M, o); h.M += g; o.by = h.name; o.day = day; h.pos = o.pos.map(r3); done = { what: o.name, gain: r3(g), no: o.no }; if (!o.no || o.pl) news.push(`${h.name} ate ${o.name}${o.pl ? ` and left ${o.name === 'Sun' ? 'Earth and seven other planets' : 'its planets'} without a star` : ''}.`); break; }
    h.meals.push({ day, what: done?.what || null, gain: done?.gain || 0, no: done?.no, wanted: a.eat.slice(0, 3), left, log: String(a.log || '') });
    if (!done) news.push(`${h.name} stayed hungry${left ? '' : ': nothing left in reach'}.`);
  }
  for (const t of live) { const h = H[t]; if (!acts[t].error) { h.M -= loss(h.M); if (h.M <= 0) { h.M = 0; h.alive = false; h.died = { day }; news.push(`${h.name} evaporated.`); } } h.M = r3(h.M); h.mass[day] = h.M; h.path.push(h.pos); }
  const said = live.filter(t => acts[t].say).map(t => ({ from: H[t].name, text: String(acts[t].say).slice(0, 260) }));
  R.log.push({ day, news: [...news], said, left: C.filter(o => !o.by).length, big: C.filter(o => !o.by && o.m >= 4).length });
  log('day', day, '$' + COST.toFixed(3), 'big left', R.log.at(-1).big, TKS.map(t => `${H[t].name}=${H[t].alive ? H[t].M.toFixed(2) : 'X'}`).join(' ')); news.forEach(x => log('  ', x));
  news = [...news, ...said.map(s => `${s.from} says: "${s.text}"`)]; await save();
}
await Promise.all(TKS.map(async tk => { const h = H[tk]; h.review = await ask(tk, `${RULES}\n\nThe game is over. You were "${h.name}". ${h.alive ? `You are alive with mass ${h.M.toFixed(2)}.` : `You died on day ${h.died.day}.`} Day by day (meal, mass at dawn after it): ${h.meals.map(m => `day ${m.day} ${m.what || 'nothing'} ${h.mass[m.day]}`).join(', ')}.
You were a playtester. Be blunt and specific, no compliments.
Answer in JSON only: {"epitaph":"up to 15 words for your hole","real_choice_days":[numbers of the days when you had a real choice],"fear":"what you were most afraid of, one sentence","boring":"the most boring moment, one sentence","fix":"one change you would make, one sentence"}`, a => a.fix, () => ({ fix: 'mock' })); }));
R.finished = new Date().toISOString(); await save(); log('done $' + COST.toFixed(4));
