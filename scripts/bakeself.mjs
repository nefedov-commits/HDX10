// Writes the current Self Exchange into self/index.html as plain HTML, so search engines and link previews see it.
// The page's script then re-renders the same thing from fresh data. Run after scripts/selfx.mjs.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const rd = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'self/render.js'), 'utf8') + '\nthis.renderSelf = renderSelf;', ctx);
const html = ctx.renderSelf(rd('data/self/latest.json'), rd('data/self/series.json'));
const f = path.join(ROOT, 'self/index.html');
const page = fs.readFileSync(f, 'utf8').replace(/<!--BAKE-->[\s\S]*?<!--\/BAKE-->/, `<!--BAKE-->${html}<!--/BAKE-->`);
fs.writeFileSync(f, page);
console.log('baked Self Exchange,', html.length, 'chars');
