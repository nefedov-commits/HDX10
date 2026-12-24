// Compact log of every answer each model has given (trading quotes and one-off auctions),
// so the page can rebuild the composite without one or more models. Rebuilt from the day files on every run.
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const DATA = new URL('../data/', import.meta.url);
export const F = ['h', 'd', 'asi', 'pasi', 'py', 'agi', 'pagi', 'pgy', 'r0', 'r1', 'r2', 'pause', 'labor', 'trust', 'sim', 'built', 'contact', 'qday', 'peace'];
const AUCTIONS = { asi: ['asi', 'pasi', 'py'], agi: ['agi', 'pagi', 'pgy', 'r0', 'r1', 'r2'], more: ['pause', 'labor'], trust: ['trust'], sim: ['sim'], built: ['built'], contact: ['contact'], qday: ['qday'], peace: ['peace'] };
const row = (t, q, keep, py) => {   // the last column is 1 for an auction answer (it moves the values, not the chart)
  const v = { ...q, py: q.py ?? py, r0: q.race?.[0], r1: q.race?.[1], r2: q.race?.[2] };
  return [t, q.tk, ...F.map(k => (!keep || keep.includes(k)) && v[k] != null ? v[k] : null), keep ? 1 : 0];
};
export async function buildQuoteLog() {
  const rows = [];
  const files = (await fs.readdir(new URL('days/', DATA))).filter(f => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort();
  for (const f of files) {
    const day = JSON.parse(await fs.readFile(new URL('days/' + f, DATA), 'utf8'));
    for (const q of day.quotes || []) if (q.status === 'ok' && q.h != null) rows.push(row(q.t, q, null));
  }
  for (const [name, keep] of Object.entries(AUCTIONS)) {
    let a; try { a = JSON.parse(await fs.readFile(new URL(name + '_auction.json', DATA), 'utf8')); } catch { continue; }
    for (const q of a.quotes || []) if (q.status === 'ok') rows.push(row(a.t, q, keep, a.py));
  }
  rows.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  await fs.writeFile(new URL('quotes.json', DATA), JSON.stringify({ f: F, q: rows }));
  return rows.length;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log('quotes.json', await buildQuoteLog(), 'rows');
