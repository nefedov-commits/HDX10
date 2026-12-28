// Writes the static shells of the index pages (/agi/, /doom/ ...) and the embed page from idx/indices.js.
// The pages fetch live data in the browser; run this again only when an index is added or renamed.
import fs from 'node:fs';
import path from 'node:path';
import { navHTML, NAV_CSS } from './nav.mjs';
import vm from 'node:vm';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'idx/indices.js'), 'utf8'), ctx);
const I = ctx.window.HDX_INDICES;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans+Condensed:wght@600;700&family=IBM+Plex+Sans:wght@400;500&display=swap" rel="stylesheet">';
for (const ix of I) {
  const title = `${ix.name}: ${ix.title} — HDX10`, desc = `${ix.sub}. Live index from ten AI models on HDX10.`;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="https://hdx10.com/${ix.slug}/">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="https://hdx10.com/og.png">
<meta property="og:url" content="https://hdx10.com/${ix.slug}/">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@hdx10index">
${FONTS}
<link rel="stylesheet" href="/idx/page.css">
${NAV_CSS}
</head>
<body>
${navHTML()}
<main class="band"><div class="wrap" id="app"><div class="kick">HDX10 index</div><h1>${esc(ix.name)}</h1><p class="sub">${esc(ix.sub)}</p></div></main>
<script>window.HDX_SLUG = '${ix.slug}';</script>
<script src="/idx/indices.js"></script>
<script src="/idx/page.js"></script>
<script data-goatcounter="https://hdx10.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>
</body>
</html>
`;
  fs.mkdirSync(path.join(ROOT, ix.slug), { recursive: true });
  fs.writeFileSync(path.join(ROOT, ix.slug, 'index.html'), html);
}
fs.mkdirSync(path.join(ROOT, 'embed'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'embed', 'index.html'), `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HDX10 index</title>
<meta name="robots" content="noindex">
${FONTS}
<link rel="stylesheet" href="/idx/page.css">
<style>body{margin:0;padding:0}</style>
</head>
<body class="embed">
<div id="app"></div>
<script>window.HDX_EMBED = true;</script>
<script src="/idx/indices.js"></script>
<script src="/idx/page.js"></script>
<script data-goatcounter="https://hdx10.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>
</body>
</html>
`);
// sitemap
const sm = path.join(ROOT, 'sitemap.xml'); let s = fs.readFileSync(sm, 'utf8');
for (const ix of I) if (!s.includes(`hdx10.com/${ix.slug}/<`)) s = s.replace('</urlset>', `  <url><loc>https://hdx10.com/${ix.slug}/</loc><changefreq>hourly</changefreq></url>\n</urlset>`);
fs.writeFileSync(sm, s);
console.log('wrote', I.map(x => x.slug).join(' '));
