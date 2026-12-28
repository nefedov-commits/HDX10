// One-off check of public data sources for a possible HUMAN/GPU rate. Prints to the log only, nothing is published.
const get = async (u, n = 60000) => { try { const r = await fetch(u, { headers: { 'User-Agent': 'HDX10 (hdx10.com)' }, signal: AbortSignal.timeout(n) }); return { s: r.status, t: await r.text() }; } catch (e) { return { s: 0, t: String(e) }; } };
for (const g of ['h100', 'nvidia-h100-sxm', 'h100-sxm', 'nvidia-h100', '']) { const r = await get('https://priceofcompute.com/api/v1/prices' + (g ? '/' + g : '')); console.log('RESULT GPU', g || '(all)', r.s, r.t.replace(/\s+/g, ' ').slice(0, r.s === 200 ? 700 : 160)); }
{ const r = await get('https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,CNY,INR,PLN,ZAR'); console.log('RESULT FX', r.s, r.t.slice(0, 300)); }
const WANT = ['USA', 'CHN', 'IND', 'DEU', 'POL', 'FRA', 'ESP', 'ITA', 'ROU', 'BGR', 'DNK', 'NGA', 'KEN', 'ETH', 'ZAF', 'EGY', 'GHA', 'TZA', 'UGA', 'COD', 'VNM', 'IDN', 'BGD', 'BRA'];
const AFR = 'DZA AGO BEN BWA BFA BDI CPV CMR CAF TCD COM COG COD CIV DJI EGY GNQ ERI SWZ ETH GAB GMB GHA GIN GNB KEN LSO LBR LBY MDG MWI MLI MRT MUS MAR MOZ NAM NER NGA RWA STP SEN SYC SLE SOM ZAF SSD SDN TZA TGO TUN UGA ZMB ZWE'.split(' ');
const EU = 'AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE'.split(' ');
for (const id of ['EAR_EHRM_SEX_CUR_NB_A', 'EAR_EHRA_SEX_CUR_NB_A']) {
  const r = await get(`https://rplumber.ilo.org/data/indicator/?id=${id}&sex=SEX_T&timefrom=2015&format=.csv`, 170000);
  console.log('RESULT ILO', id, r.s, r.t.length, r.t.slice(0, 260).replace(/\n/g, ' // '));
  if (r.s !== 200) continue;
  const L = r.t.trim().split('\n').map(l => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).map(c => c.replace(/,$/, '').replace(/^"|"$/g, '')));
  const H = L[0], c = n => H.indexOf(n), last = {};
  const cur = H.find(h => /^classif1$/.test(h)); console.log('RESULT TYPES', [...new Set(L.slice(1, 4000).map(x => x[c('classif1')]))].join(' | '));
  for (const x of L.slice(1)) { if (!/USD/.test(x[c('classif1')] || '')) continue; const a = x[c('ref_area')], y = +x[c('time')], v = +x[c('obs_value')]; if (v && (!last[a] || last[a].y < y)) last[a] = { y, v }; }
  console.log('RESULT WAGES', JSON.stringify(Object.fromEntries(WANT.map(a => [a, last[a] ? [last[a].y, +last[a].v.toFixed(2)] : null]))));
  for (const [n, G] of [['AFRICA', AFR], ['EU', EU]]) { const v = G.filter(a => last[a]).map(a => [a, last[a].y, +last[a].v.toFixed(2)]).sort((p, q) => p[2] - q[2]); console.log('RESULT', n, v.length, 'middle country', JSON.stringify(v[Math.floor(v.length / 2)]), JSON.stringify(v)); }
}
