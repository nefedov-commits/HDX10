// Renders one index page (/agi/, /doom/ ...) or, with window.HDX_EMBED, the compact embed (/embed/?i=agi).
(() => {
  const I = window.HDX_INDICES, M = window.HDX_MODELS, MK = window.HDX_MAKERS, H = window.HDX;
  const slug = window.HDX_SLUG || new URLSearchParams(location.search).get('i') || 'doom';
  const ix = I.find(x => x.slug === slug) || I[1];
  const EMBED = !!window.HDX_EMBED;
  // asked once a day by scripts/deeptime.mjs and carried into the hourly series
  const DAILY = !!ix.deep || ['labor', 'simulation', 'built', 'contact', 'qday', 'peace', 'merge', 'cult'].includes(ix.slug);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const $ = id => document.getElementById(id);
  const dayKey = (k) => k === 'asi' ? 'eta' : k === 'pasi' ? 'p' : k;
  const dayVal = (day, sec) => {
    if (!day) return null;
    if (ix.kind === 'hope') return day.h != null && day.d != null ? day.h - day.d : null;
    if (ix.kind === 'spread') return H.spreadOfDay(day);
    const k = dayKey(sec ? ix.second.l : ix.l), v = day[k];
    return Array.isArray(v) ? v[ix.li || 0] : v ?? null;
  };
  const perVal = (arr, sec) => {
    if (!arr) return null;
    if (ix.kind === 'hope') return arr[0] != null && arr[1] != null ? arr[0] - arr[1] : null;
    return arr[sec ? ix.second.p : ix.p] ?? null;
  };
  const modelVal = (L, sec) => ix.kind === 'hope' ? (L?.h != null && L?.d != null ? L.h - L.d : null) : H.lastVal(L, ix, sec);

  function chart(points, w, h) {
    const P = points.filter(p => p[1] != null);
    if (P.length < 2) return `<div class="nochart">The chart starts with the next quotes.</div>`;
    const xs = P.map(p => +new Date(p[0])), ys = P.map(p => p[1]);
    let lo = Math.min(...ys), hi = Math.max(...ys); if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
    const X = t => 8 + (t - xs[0]) / (xs.at(-1) - xs[0] || 1) * (w - 16), Y = v => 10 + (1 - (v - lo) / (hi - lo)) * (h - 34);
    const d = P.map((p, i) => `${i ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
    const zero = ix.kind === 'hope' && lo < 0 && hi > 0 ? `<line x1="8" x2="${w - 8}" y1="${Y(0)}" y2="${Y(0)}" class="zero"/><text x="${w - 8}" y="${Y(0) - 4}" text-anchor="end" class="ax">0</text>` : '';
    const f = v => ix.kind === 'year' ? Math.round(v) : v.toFixed(ix.kind === 'pct' ? 1 : 1);
    const dd = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" class="ch" role="img" aria-label="${esc(ix.name)} history">
      ${zero}<path d="${d}" class="ln"/>
      <circle cx="${X(xs.at(-1))}" cy="${Y(ys.at(-1))}" r="3.5" class="dot"/>
      <text x="8" y="${h - 6}" class="ax">${dd(xs[0])}</text><text x="${w - 8}" y="${h - 6}" text-anchor="end" class="ax">${dd(xs.at(-1))}</text>
      <text x="8" y="22" class="ax">${f(Math.max(...ys))}</text><text x="8" y="${h - 22}" class="ax">${f(Math.min(...ys))}</text></svg>`;
  }

  const get = u => fetch(u, { cache: 'no-store' }).then(r => r.json());
  // Deep Time indices keep their own files; bring them to the same shape: rows, last quotes, earlier days
  const load = ix.deep
    ? Promise.all(['/data/deep/series.json', '/data/deep/latest.json'].map(get)).then(([S, D]) => [S.map((r, i) => [i === S.length - 1 && r.date === D.date ? D.at : r.date + 'T06:00:00Z', r.c?.[ix.l] ?? null, ix.second ? r.c?.[ix.second.l] ?? null : null]), { last: D.quotes }, S.slice(0, -1).map(r => ({ date: r.date, ...r.c }))])
    : Promise.all(['/data/series.json', '/data/state.json', '/data/days.json'].map(get).concat(DAILY ? get('/data/deep/latest.json').catch(() => null) : null));
  load.then(([ser, st, days, slow]) => {
    const rows = ser.rows || ser, L = st.last || {}, D = Array.isArray(days) ? days : days.days || [];
    const last = rows.at(-1), prevDay = D.at(-1);
    const cur = ix.kind === 'spread' ? H.now(ix, L) : H.rowVal(last, ix);
    const prev = dayVal(prevDay);
    const chg = cur != null && prev != null ? (ix.kind === 'year' ? Math.round(cur) - Math.round(prev) : cur - prev) : null;
    const chgTxt = chg == null || Math.abs(chg) < 0.005 || (ix.kind === 'year' && Math.round(Math.abs(chg)) < 1) ? '' : `${chg > 0 ? '▲' : '▼'} ${ix.kind === 'year' ? Math.abs(Math.round(chg)) + ' yr' : Math.abs(chg).toFixed(2)}`;
    const good = ix.slug === 'doom' || ix.slug === 'disagreement' ? chg < 0 : chg > 0;
    const cls = ix.kind === 'year' || ix.deep ? 'dim' : good ? 'up' : 'down';
    const pts = ix.kind === 'spread' ? D.map(d => [d.date + 'T22:00:00Z', H.spreadOfDay(d)]).concat([[last[0], cur]]) : rows.map(r => [r[0], H.rowVal(r, ix)]);
    const py = L[Object.keys(L)[0]]?.py || L[Object.keys(L)[0]]?.pgy || new Date().getUTCFullYear() + 1;
    const secNow = ix.second ? last[ix.second.s] : null;
    const url = `https://hdx10.com/${ix.slug}/`;
    const when = new Date(slow?.at || last[0]).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC';

    if (EMBED) {
      document.getElementById('app').innerHTML = `<a class="em" href="${url}" target="_blank" rel="noopener">
        <div class="emtop"><b>${esc(ix.name)}</b><span>${esc(ix.title)}</span></div>
        <div class="emval"><span class="num">${H.fmt(ix, cur)}</span>${chgTxt ? `<i class="${cls}">${chgTxt}</i>` : ''}</div>
        ${ix.second ? `<div class="emsec">${esc(ix.second.label(py))}: <b class="num">${H.fmt(ix, secNow, true)}</b></div>` : ''}
        ${chart(pts, Math.max(240, Math.min(608, document.body.clientWidth - 34)), 130)}
        <div class="emfoot"><span>Ten AI models · ${esc(when)}</span><b>HDX10 · hdx10.com/${ix.slug}</b></div></a>`;
      return;
    }

    // ten models
    const tks = Object.keys(L);
    let rowsM = tks.map(tk => ({ tk, v: ix.kind === 'spread' ? null : modelVal(L[tk]), v2: ix.second ? modelVal(L[tk], true) : null, h: L[tk].h, d: L[tk].d, t: L[tk].t }));
    if (ix.kind !== 'spread') rowsM.sort((a, b) => (a.v == null) - (b.v == null) || (ix.kind === 'year' ? a.v - b.v : b.v - a.v));
    const vals = rowsM.map(r => r.v).filter(v => v != null), vmax = Math.max(...vals, 0), vmin = Math.min(...vals, 0);
    const bar = v => ix.kind === 'year' || v == null ? '' : `<span class="bar"><span style="width:${Math.max(2, (Math.abs(v) / Math.max(Math.abs(vmax), Math.abs(vmin), 1e-9)) * 100)}%" class="${v < 0 ? 'neg' : ''}"></span></span>`;
    const table = ix.kind === 'spread'
      ? `<table class="mt hide2"><thead><tr><th>Model</th><th>Maker</th><th class="n">HEAVEN</th><th class="n">DOOM</th></tr></thead><tbody>${tks.map(tk => `<tr><td><b>${tk}</b> ${esc(M[tk] || '')}</td><td class="dim">${esc(MK[tk] || '')}</td><td class="n">${L[tk].h?.toFixed(1) ?? '—'}%</td><td class="n">${L[tk].d?.toFixed(1) ?? '—'}%</td></tr>`).join('')}</tbody></table>`
      : `<table class="mt hide2"><thead><tr><th>Model</th><th>Maker</th><th class="n">${esc(ix.first || ix.name)}</th>${ix.second ? `<th class="n">${esc(ix.second.head || 'Probability')}</th>` : ''}</tr></thead><tbody>${rowsM.map(r => `<tr><td><b>${r.tk}</b> ${esc(M[r.tk] || '')}</td><td class="dim">${esc(MK[r.tk] || '')}</td><td class="n">${bar(r.v)}${H.fmt(ix, r.v)}</td>${ix.second ? `<td class="n">${H.fmt(ix, r.v2, true)}</td>` : ''}</tr>`).join('')}</tbody></table>`;

    const others = I.filter(x => x.slug !== ix.slug).map(x => `<a href="/${x.slug}/">${esc(x.name)}</a>`).join('');
    const embed = `<iframe src="https://hdx10.com/embed/?i=${ix.slug}" width="100%" height="300" style="border:0;max-width:640px" title="HDX10 ${ix.name}" loading="lazy"></iframe>`;
    $('app').innerHTML = `
      <div class="kick">HDX10 index · updated ${esc(when)}</div>
      <h1>${esc(ix.name)}</h1>
      <p class="sub">${esc(ix.sub)}</p>
      <div class="big"><span class="num">${H.fmt(ix, cur)}</span>${chgTxt ? `<i class="${cls}">${chgTxt} since ${ix.deep ? 'the day before' : 'the last close'}</i>` : ''}</div>
      ${ix.second ? `<p class="sec">${esc(ix.second.label(py))}: <b class="num">${H.fmt(ix, secNow, true)}</b></p>` : ''}
      <div class="chwrap">${chart(pts, Math.max(260, Math.min(882, $('app').clientWidth - 18)), 240)}</div>
      <h2>The ten machines</h2>${table}
      <h2>The question</h2><p class="q">${esc(ix.q)}</p>
      <p class="dim small">Every model answers alone, without seeing the others. ${ix.kind === 'year' ? 'The index is the median of the ten latest answers.' : ix.kind === 'pct' ? 'The index is the average of the ten latest answers.' : ''} Each model is asked ${ix.weekly ? 'once a week' : DAILY ? 'once a day' : 'about twice a day'}. Full prompts and method on <a href="/#how">the exchange</a>.</p>
      <h2>Use this index</h2>
      <p class="small">Free to quote and reproduce with credit, under <a href="https://creativecommons.org/licenses/by/4.0/" rel="license">CC BY 4.0</a>. Please cite as:</p>
      <pre class="cite" id="cite">HDX10 ${esc(ix.name)}, ${esc(when)}. hdx10.com/${ix.slug}</pre>
      <p class="small">Embed the live index on your site:</p>
      <pre class="cite" id="emb">${esc(embed)}</pre>
      <div class="cp"><button data-c="cite">Copy citation</button><button data-c="emb">Copy embed code</button><a href="/press/">Press kit →</a></div>
      <h2>Other indices</h2><nav class="others">${others}</nav>
      <p class="dim small foot">HDX10 is an art project by Chronophobe. The numbers record what ten AI models say; how far to trust them is itself one of the indices.</p>`;
    document.querySelectorAll('.cp button').forEach(b => b.onclick = () => { navigator.clipboard?.writeText($(b.dataset.c).textContent).then(() => { b.textContent = 'Copied'; setTimeout(() => b.textContent = b.dataset.c === 'cite' ? 'Copy citation' : 'Copy embed code', 1500); }).catch(() => {}); });
  }).catch(() => { $('app').innerHTML = '<p>Could not load the data.</p>'; });
})();
