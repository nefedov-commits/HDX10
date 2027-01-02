// Compact public file for the page: headlines only. Withheld lines are listed here by hand, with the reason on the page.
import fs from 'node:fs';
const D = new URL('../data/everyday/', import.meta.url), Y = JSON.parse(fs.readFileSync(new URL('2027.json', D))), W = JSON.parse(fs.readFileSync(new URL('withheld.json', D)));
const days = {}; for (const [d, x] of Object.entries(Y.days)) { days[d] = {}; for (const tk of Object.keys(Y.models)) days[d][tk] = W.includes(d + '|' + tk) ? '' : x[tk] ?? null; }
fs.writeFileSync(new URL('papers.json', D), JSON.stringify({ written: Y.written, models: Y.models, withheld: W, days }) + '\n'); console.log(Object.keys(days).length, 'days', W.length, 'withheld', fs.statSync(new URL('papers.json', D)).size, 'bytes');
