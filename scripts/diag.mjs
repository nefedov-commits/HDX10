// Two rabbits on a bench: the ten write very short absurd dialogues, then vote blind for the funniest. Answers to the log only.
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY, st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const CAP = 1; let total = 0;
const W = `You write for a series of hand-drawn animated shorts, 7 to 12 seconds each. Two odd characters sit side by side on a bench. BROWN: a long furry rabbit in a red T-shirt. WHITE: an egg-shaped rabbit with a flat duck-like beak. They talk nonsense with completely straight faces. The camera never moves. Every episode stands alone.

The tone, from existing episodes:
- BROWN: "What if the Milky Way is just spilled milk?" WHITE: "Then the universe must be a fridge that nobody ever cleans." (A fridge falls from the sky.)
- "Stones never sleep. That's why they are so heavy."
- One of them pets the grass. "Why are you petting the grass?"
- One of them is scaring off sharks, far from any sea. It works. Then there is a shark in the puddle.

What the author has already rejected as "meh": tidy jokes with a neat magical twist, talking objects that answer back, cute or sentimental endings, puns, anything that sounds like a greeting card, anything about AI or phones.
What he likes: one of them is already busy with something stupid and finds it perfectly normal; wrong logic that almost makes sense; a line you want to repeat to a friend. The less happens, the funnier. The last line must not explain the joke.

Write 4 dialogues, each on a different subject and as different from each other as you can. 2 to 5 lines each, every line at most 10 words. Discard your first ideas, they are everyone's first ideas. Lines must be funny in English and also in Russian, so no wordplay that dies in translation.

Respond with one JSON object only:
{"d":[{"title":"<1-3 words, Russian>","scene":"<what we see at the start, Russian, at most 15 words>","ru":["К: ...","Б: ...","(действие)"],"en":["B: ...","W: ...","(action)"]}]}
In Russian К is BROWN and Б is WHITE. Actions go in round brackets.`;
const ask = async (tk, id, content, ok) => { let err; for (let i = 0; i < 3; i++) { if (total > CAP) return { err: 'cap' }; try {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'user', content }], max_tokens: 8000, reasoning: i && tk === 'DSK' ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(180000) });
  const d = await r.json(); total += Number(d.usage?.cost) || 0; const t = d.choices?.[0]?.message?.content || '', a = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); if (!ok(a)) throw new Error('shape'); return a; } catch (e) { err = String(e.message).slice(0, 120); } } return { err }; };
const M = Object.entries(st.models), all = [], errs = {};
await Promise.all(M.map(async ([tk, id]) => { const a = await ask(tk, id, W, a => Array.isArray(a.d) && a.d.length && a.d.every(x => Array.isArray(x.en) && Array.isArray(x.ru))); if (a.err) errs[tk] = a.err; else for (const x of a.d.slice(0, 4)) all.push({ by: tk, ...x }); }));
for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
all.forEach((x, i) => { x.n = i + 1; x.votes = []; });
const list = all.map(x => `${x.n}. [${x.scene}]\n${x.en.join('\n')}`).join('\n\n');
await Promise.all(M.map(async ([tk, id]) => { const own = all.filter(x => x.by === tk).map(x => x.n);
  const a = await ask(tk, id, `Below are ${all.length} very short dialogues for a deadpan animated series: two rabbits on a bench talking nonsense with straight faces. Pick the 5 that are really the funniest: the ones a person would send to a friend. Distrust neat twists and cuteness.${own.length ? ` Do not pick ${own.join(', ')}.` : ''}\n\n${list}\n\nRespond with one JSON object only: {"best":[<number>,<number>,<number>,<number>,<number>]}`, a => Array.isArray(a.best));
  if (a.err) errs[tk + '-vote'] = a.err; else for (const n of new Set(a.best.map(Number))) if (!own.includes(n)) all[n - 1]?.votes.push(tk); }));
all.sort((a, b) => b.votes.length - a.votes.length);
for (const x of all) console.log('DLG ' + JSON.stringify(x));
console.log('RESULT ' + JSON.stringify({ total, errs, n: all.length }));
