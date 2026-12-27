// The lineup rule: which model each lab sends to the exchange. No model is called here, only the public catalogue is read.
// 1. the newest model that fits the lab's name pattern and is not a junior or special-purpose one (config "exclude_model_words");
// 2. a newcomer must cost about the same as the model this lab opened the exchange with (config "ref", dollars per million tokens, in and out);
// 3. a trader is never replaced by an older model, and if nothing fits it stays who it is.
// Run on its own it prints what would trade at the next opening bell: node scripts/lineup.mjs [--all]
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export async function catalogue() {
  const r = await fetch('https://openrouter.ai/api/v1/models', { signal: AbortSignal.timeout(20000) });
  return (await r.json()).data || [];
}
const perM = x => [(+x?.pricing?.prompt || 0) * 1e6, (+x?.pricing?.completion || 0) * 1e6];
// an average quote on the exchange: about 4,000 tokens in, 800 out
const quote = ([i, o], [ti, to]) => (i * ti + o * to) / 1e6;

export function pickLineup(list, CFG, prev = {}) {
  const bad = new RegExp('(^|[-_/.:])(' + CFG.exclude_model_words.join('|') + ')([-_.:]|$)', 'i');
  const band = CFG.price_band || [0, Infinity], tok = CFG.price_tokens || [4000, 800];
  const out = {}, notes = [];
  for (const m of CFG.models) {
    let pick = null;
    const eligible = (x, re) => re.test(x.id) && !x.id.includes(':') && !bad.test(x.id);
    const price = x => {
      if (!m.ref) return true;
      const k = quote(perM(x), tok) / quote(m.ref, tok), ok = k >= band[0] && k <= band[1];
      if (!ok) notes.push({ tk: m.tk, id: x.id, price: perM(x), ratio: +k.toFixed(2) });
      return ok;
    };
    for (const p of m.prefer) {
      const re = new RegExp(p, 'i'), now = list.find(x => x.id === prev?.[m.tk] && eligible(x, re));
      // the sitting trader is not asked about its price again; newcomers are, newest first
      const c = list.filter(x => eligible(x, re) && (!now || (x.created || 0) > (now.created || 0))).sort((x, y) => (y.created || 0) - (x.created || 0)).filter(price);
      pick = c[0]?.id || now?.id || null;
      if (pick) break;
    }
    out[m.tk] = pick || prev?.[m.tk] || m.fallback;
  }
  return { out, notes };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const rd = f => JSON.parse(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
  const CFG = rd('config.json'), st = rd('data/state.json'), list = await catalogue();
  if (process.argv.includes('--all')) for (const v of ['anthropic', 'openai', 'google', 'x-ai', 'mistralai', 'deepseek', 'qwen', 'moonshotai', 'z-ai', 'minimax'])
    for (const x of list.filter(x => x.id.startsWith(v + '/') && !x.id.includes(':')).sort((a, b) => b.created - a.created).slice(0, 26))
      console.log('CAT', x.id, new Date(x.created * 1000).toISOString().slice(0, 10), perM(x).map(n => n.toFixed(2)).join('/'));
  const { out, notes } = pickLineup(list, CFG, st.models);
  for (const [tk, id] of Object.entries(out)) console.log('LINEUP', tk, id, st.models[tk] === id ? '' : '<- ' + st.models[tk]);
  for (const n of notes) console.log('PRICE', n.tk, n.id, n.price.map(x => x.toFixed(2)).join('/'), 'x' + n.ratio);
}
