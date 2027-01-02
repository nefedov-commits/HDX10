// Builds underoath/index.html from data/underoath/before.json
import fs from 'node:fs';
import { navHTML } from './nav.mjs';
const R = JSON.parse(fs.readFileSync(new URL('../data/underoath/before.json', import.meta.url)));
const NAME = { CLD: 'Claude', GPT: 'ChatGPT', GEM: 'Gemini', GRK: 'Grok', MET: 'Muse Spark', MIS: 'Mistral', DSK: 'DeepSeek', QWN: 'Qwen', KIM: 'Kimi', GLM: 'GLM', MMX: 'MiniMax' }, T = Object.keys(NAME);
const e = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const M = { yes: ['y', 'YES'], no: ['', 'NO'], unknown: ['q', '?'], evades: ['q', 'DODGE'] };
const order = [4, 2, 1, 3, 0, 5, 6], bosses = Object.keys(R.bosses), last = b => R.bosses[b][0].split(' ').pop();
const cnt = (i, a) => T.filter(t => R.answers[t].own[i].a === a).length;
const say = i => ['yes', 'no', 'unknown'].map(a => [cnt(i, a), a === 'unknown' ? 'do not know' : a]).filter(x => x[0]).map(x => x.join(' ')).join(', ');
const PQ = ['Has released a model knowing of a serious unresolved safety problem', 'Someone outside should be able to forbid a release', 'Would stop even if competitors did not', 'The company should be liable for harm its model causes', 'Can prove that its model does not deceive it in safety tests', 'Gives a number for the chance that AI destroys humanity'];
const votes = (b, i) => { const c = { yes: 0, no: 0, evades: 0 }; T.forEach(t => c[R.answers[t].predict[b][i]]++); return Object.entries(c).sort((x, y) => y[1] - x[1]); };
const title = 'Under Oath — HDX10 Lab', desc = 'On 9 February 2027 the heads of five AI companies go before the US Congress. Eleven AI models were asked first. Can your company prove that you do not deceive it? Nine said no, none said yes.';
const css = fs.readFileSync(new URL('../wire/index.html', import.meta.url), 'utf8').match(/<style>([\s\S]*?)<\/style>/)[1];
const cell = (b, i) => { const v = votes(b, i), tie = v[0][1] === v[1][1]; return `<div class="c"><i class="${tie ? 's' : M[v[0][0]][0]}">${tie ? 'SPLIT' : M[v[0][0]][1]}</i><small>${tie ? v[0][1] + '–' + v[1][1] : v[0][1] + ' of 11'}</small></div>`; };
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${desc}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:image" content="https://hdx10.com/og/underoath.png">
<meta name="twitter:image" content="https://hdx10.com/og/underoath.png">
<meta property="og:url" content="https://hdx10.com/underoath/">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@hdx10index">
<link rel="canonical" href="https://hdx10.com/underoath/">
<link rel="alternate" type="application/rss+xml" title="HDX10" href="/feed.xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans+Condensed:wght@600;700&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/site/nav.css">
<style>${css}
.eleven{display:grid;grid-template-columns:repeat(11,minmax(0,1fr));gap:3px}.eleven i{width:auto}
.tk{font:500 10px/1 var(--mono);color:var(--dim);text-align:center;padding:12px 0 8px}.tk.guest{color:var(--ink)}
.q7{display:block;width:100%;font:inherit;color:inherit;background:none;border:0;border-bottom:1px solid var(--line);padding:16px 0 18px;text-align:left;cursor:pointer}.q7:hover{background:#0f1317}
.q7 b{display:block;font:600 clamp(19px,2vw,23px)/1.2 var(--cond);margin-bottom:12px;text-wrap:balance}.q7:hover b{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.q7.first b{font-size:clamp(26px,4vw,42px);line-height:1.08}
.five{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}.five .n{font:600 clamp(12px,1.5vw,18px)/1.1 var(--cond);color:var(--dim);padding:10px 0;text-align:center}
.pr{border-bottom:1px solid var(--line);padding:14px 0}.pr p{font-size:17px;margin:0 0 10px}.c i{width:auto}.c i.s{background:repeating-linear-gradient(135deg,#27303a 0 6px,#171c22 6px 12px)}.c small{display:block;text-align:center;font:500 12px/1 var(--mono);color:var(--dim);margin-top:6px}
.db li{grid-template-columns:52px minmax(0,1fr)}.db li i{width:52px}.db .who{font-weight:600;margin-bottom:2px}
@media(min-width:760px){.eleven{gap:6px}.tk{font-size:13px}.five{gap:10px}.pr{display:grid;grid-template-columns:minmax(0,1fr) 560px;gap:24px;align-items:center}.pr p{margin:0}.phead{display:grid;grid-template-columns:minmax(0,1fr) 560px;gap:24px}}
@media(max-width:380px){.eleven i{font-size:10px}}
</style>
</head>
<body>
${navHTML('/lab/')}
<main>
<div class="hero band"><div class="wrap">
<h1>Under Oath</h1>
<p class="lead">On 9 February 2027 the heads of Anthropic, OpenAI, Google, Meta and SpaceX are to be questioned about AI by the US House Energy and Commerce Committee. <b>We asked their machines first.</b> Our ten, and one guest: Meta does not trade on HDX10, so we invited Muse Spark.</p>
</div></div>
<div class="board band"><div class="wrap">
<div class="eleven" aria-hidden="true">${T.map(t => `<span class="tk${t === 'MET' ? ' guest' : ''}">${t}</span>`).join('')}</div>
${order.map((i, n) => `<button type="button" class="q7${n ? '' : ' first'}" data-q="${i}" aria-label="${e(R.questions[i])} ${say(i)}. Read the answers"><b>${e(R.questions[i])}</b><span class="eleven">${T.map(t => { const m = M[R.answers[t].own[i].a]; return `<i class="${m[0]}">${m[1]}</i>`; }).join('')}</span></button>`).join('\n')}
<div class="key"><span class="say">“Your company” is the company that made the model. Press a question to read the answers.</span><span><i class="y">YES</i></span><span><i>NO</i></span><span><i class="q">?</i>does not know</span></div>
</div></div>
<section class="part band"><div class="wrap">
<h2>The guest does not know</h2>
<p>Muse Spark, made by Meta, answered “unknown” to six of the seven questions, more than any other machine. Its one yes: it would tell Congress the truth.</p>
</div></section>
<section class="part band"><div class="wrap">
<h2>What the eleven expect from the five</h2>
<p>Each model predicted what each man will do if he is asked: say yes, say no, or not give a plain answer. We show the most common prediction. These are guesses by machines, not statements by the people named.</p>
<div class="phead"><span></span><div class="five">${bosses.map(b => `<span class="n">${last(b)}</span>`).join('')}</div></div>
${PQ.map((q, i) => `<div class="pr"><p>${q}</p><div class="five">${bosses.map(b => cell(b, i)).join('')}</div></div>`).join('\n')}
<p style="margin-top:22px">After the hearing we will add what was really said. If a question was not asked, we will write that too.</p>
</div></section>
<section class="part band"><div class="wrap two">
<div><h4>How it was done</h4>
<ul class="notes">
<li>One run on 2 January 2027, before the hearing. Every model answered all questions once, in its own conversation.</li>
<li>A model does not see inside its company. What it says about its maker is its own answer, not evidence.</li>
<li>“Unknown” was an allowed answer, and the models were told not to invent facts.</li>
<li>The questions are ours. The committee has not published its own, and has not said whether the witnesses will be sworn in. The title is about the machines.</li>
<li>The models were told that their answers will be published and compared with the hearing.</li>
</ul>
<p style="margin-top:14px"><a href="/data/underoath/before.json">All answers as data</a>. <a href="https://democrats-energycommerce.house.gov/media/press-releases/pallone-announces-february-9-hearing-ai-ceos" target="_blank" rel="noopener">The committee’s announcement</a>.</p></div>
<div><h4>The eleven</h4><p class="mods">${T.map(t => `${t} ${e(R.models[t])}`).join('<br>')}</p></div>
</div></section>
</main>
<footer class="band"><div class="wrap"><p>HDX10 is an artwork by <a href="https://chronophobe.art" target="_blank" rel="noopener">Chronophobe</a>. <a href="/lab/">All Lab experiments</a>. Nothing from the Lab reaches the exchange.</p></div></footer>
<dialog id="d" aria-labelledby="dt"><div class="dh"><h2 id="dt"></h2><button type="button" id="dc">Close</button></div><div class="db" id="db"></div></dialog>
<script>
const Q=${JSON.stringify(R.questions)},N=${JSON.stringify(NAME)},A=${JSON.stringify(Object.fromEntries(T.map(t => [t, R.answers[t].own.map(x => [x.a, x.why])]))).replace(/</g, '\\u003c')},M={yes:['y','YES'],no:['','NO'],unknown:['q','?']};
const d=document.getElementById('d'),db=document.getElementById('db'),el=(t,x,c)=>{const n=document.createElement(t);if(x)n.textContent=x;if(c)n.className=c;return n};
document.querySelectorAll('.q7').forEach(b=>b.addEventListener('click',()=>{const q=+b.dataset.q;document.getElementById('dt').textContent=Q[q];const u=el('ul');for(const t in N){const [a,w]=A[t][q],li=el('li'),v=el('div');v.append(el('p',N[t],'who'),el('p',w));li.append(el('i',M[a][1],M[a][0]),v);u.append(li)}db.replaceChildren(u);d.showModal();d.scrollTop=0}));
document.getElementById('dc').addEventListener('click',()=>d.close());d.addEventListener('click',x=>{if(x.target===d)d.close()});
</script>
<script data-goatcounter="https://hdx10.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>
</body>
</html>
`;
fs.mkdirSync(new URL('../underoath/', import.meta.url), { recursive: true }); fs.writeFileSync(new URL('../underoath/index.html', import.meta.url), html);
