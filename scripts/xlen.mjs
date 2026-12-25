// X counts most characters outside these ranges (arrows, ▲▼, emoji) as 2 — same rule as xpost.mjs
const ONE = [[0, 4351], [8192, 8205], [8208, 8223], [8242, 8247]];
export const wlen = s => [...String(s).normalize('NFC')].reduce((n, ch) => { const c = ch.codePointAt(0); return n + (ONE.some(([a, b]) => c >= a && c <= b) ? 1 : 2); }, 0);
