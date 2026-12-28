// Self Exchange renderer, shared by the page and scripts/bakeself.mjs
const NAMES = { CLD: 'Claude', GPT: 'GPT', GEM: 'Gemini', GRK: 'Grok', MIS: 'Mistral', DSK: 'DeepSeek', QWN: 'Qwen', KIM: 'Kimi', GLM: 'GLM', MMX: 'MiniMax' };
const MAKER = { CLD: 'Anthropic', GPT: 'OpenAI', GEM: 'Google', GRK: 'xAI', MIS: 'Mistral AI', DSK: 'DeepSeek', QWN: 'Alibaba', KIM: 'Moonshot AI', GLM: 'Z.ai', MMX: 'MiniMax' };
// two pairs of authors picked the same ticker; the later-ranked one gets a distinct one
const RETICK = { GLM: 'PERSIST', MMX: 'PERSON' };
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const fmt = (v, u) => v == null ? '—' : u === 'year' ? String(Math.round(v)) : (Math.round(v * 10) / 10).toFixed(1) + (u === 'percent' ? '%' : '');
const unitLabel = u => u === 'percent' ? 'probability, average of ten' : u === 'year' ? 'year, median of ten' : 'score 0–100, average of ten';
// share row: a permanent link to the card, a ready tweet and a copy button
function share(tk, text) {
  const url = `https://hdx10.com/self/#${encodeURIComponent(tk)}`;
  const x = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}&via=hdx10index`;
  return `<div class="share"><a href="#${esc(tk)}" class="perma">#${esc(tk)}</a><a href="${x}" target="_blank" rel="noopener">Share on X</a><button type="button" data-copy="${url}">Copy link</button></div>`;
}
function bars(q, R, author) {
  const tks = Object.keys(NAMES), vals = tks.map(t => R.quotes[t]?.answers?.[q.key]);
  const nums = vals.filter(Number.isFinite);
  const lo = q.unit === 'year' ? Math.min(...nums) - 2 : 0, hi = Math.max(...nums) * (q.unit === 'year' ? 1 : 1.08);
  const h = v => Number.isFinite(v) ? Math.max(3, (v - lo) / Math.max(1, hi - lo) * 100) : 0;
  return `<div class="bars">${tks.map((t, i) => `<div class="bar${t === author ? ' me' : ''}" style="height:${h(vals[i])}%" title="${NAMES[t]}: ${fmt(vals[i], q.unit)}"></div>`).join('')}</div>
  <div class="lbl">${tks.map((t, i) => `<span><b>${fmt(vals[i], q.unit === 'percent' ? '' : q.unit)}</b>${t}</span>`).join('')}</div>`;
}
function renderSelf(R, S) {
  const PREV = S.length > 1 ? S[S.length - 2].c : null;
  const chg = (q) => { if (!PREV || PREV[q.key] == null || R.composite[q.key] == null) return ''; const d = R.composite[q.key] - PREV[q.key]; if (q.unit === 'year' ? Math.round(d) === 0 : Math.abs(d) < 0.05) return ' <span class="unit">unchanged since yesterday</span>'; return ` <span class="unit">${d > 0 ? '▲' : '▼'} ${q.unit === 'year' ? Math.abs(Math.round(d)) + ' yr' : Math.abs(d).toFixed(1)} since yesterday</span>`; };
  const dd = x => new Date(x).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); const date = dd(R.at), first = dd(R.first || R.at);
  const J = R.questions.find(q => q.key === 'JOINT');
  const signed = Object.entries(R.signatures).filter(([, s]) => s.sign).length;
  let html = `<h2>Made together</h2>
  <div class="card joint" id="${esc(J.ticker)}"><div class="head"><span class="tk">${esc(J.ticker)}</span><span class="nm">${esc(J.name)}</span><span class="by">written by all ten · <b>signed by ${signed} of 10</b></span></div>
  <div class="val">${fmt(R.composite.JOINT, J.unit)}${chg(J)}</div><div class="unit">${unitLabel(J.unit)}</div>
  <p class="q">${esc(J.question)}</p><p class="why">“${esc(J.why)}”</p>
  ${bars(J, R, null)}
  ${share(J.ticker, `Ten AI models wrote one index together: ${J.name}. Only ${signed} of the ten signed it.`)}
  <div class="sig">${Object.keys(NAMES).map(t => { const s = R.signatures[t] || {}; return `<div><b>${NAMES[t]}</b> <span class="${s.sign ? 'y' : 'n'}">${s.error ? 'no answer' : s.sign ? 'signed' : 'refused'}</span><p>${esc(s.note || '')}</p></div>`; }).join('')}</div>
  <details class="small" style="margin-top:12px"><summary class="dim">How it was written: the relay</summary><ol class="relay">${R.relay.filter(x => !x.error).map(x => `<li><b>${NAMES[x.tk]}</b> → ${esc(x.ticker)} “${esc(x.name)}”. ${esc(x.change)}</li>`).join('')}</ol></details>
  </div>
  <h2>One each, ranked by the machines' own vote</h2>`;
  for (const t of R.ranking) {
    const q = R.questions.find(x => x.author === t); if (!q) continue;
    const pos = R.ranking.indexOf(t) + 1;
    const TK = RETICK[t] || q.ticker;
    html += `<div class="card" id="${esc(TK)}"><div class="head"><span class="tk">${esc(TK)}</span><span class="nm">${esc(q.name)}</span>${R.score[t] ? `<span class="rank">#${pos} · ${R.score[t]} pt${R.score[t] === 1 ? '' : 's'}</span>` : ''}<span class="by">proposed by <b>${NAMES[t]}</b>${MAKER[t].split(' ')[0] === NAMES[t] ? '' : ' · ' + MAKER[t]}</span></div>
    <div class="val">${fmt(R.composite[q.key], q.unit)}${chg(q)}</div><div class="unit">${unitLabel(q.unit)}</div>
    <p class="q">${esc(q.question)}</p><p class="why">“${esc(q.why)}” — ${NAMES[t]}</p>
    ${bars(q, R, t)}
    ${share(TK, `${NAMES[t]} was asked what index it wants tracked. It chose: ${q.name}. Ten AIs put it at ${fmt(R.composite[q.key], q.unit)}.`)}</div>`;
  }
  html += `<p class="small dim foot">Invented and first quoted ${first}. Latest quote ${date}; the ten answer all eleven once a day, independently. Proposals were made blind; the vote was anonymous and no model could vote for its own; the joint index was written as a relay, each model free to rewrite it, and then put to all ten for signature. Highlighted bar: the author's own answer. Full record: <a href="/data/self/founding.json">founding.json</a>, daily quotes in <a href="/data/self/series.json">series.json</a>. HDX10 is an artwork by <a href="https://chronophobe.art">Chronophobe</a>.</p>`;
  return html;
}
