// The one navigation bar of hdx10.com. navHTML(current) gives the markup; current is the section path, e.g. '/self/'.
export const NAV_CSS = '<link rel="stylesheet" href="/site/nav.css">';
export function navHTML(current = '') {
  const L = [['/', 'Exchange'], ['/papers/', 'Papers'], ['/self/', 'Self'], ['/deep/', 'Deep Time'], ['/notforyou/', 'Not for you'], ['/outcry/', 'Outcry'], ['/lab/', 'Lab'], ['/weekly/', 'Weekly']];
  return `<nav class="sitenav" aria-label="HDX10"><a class="brand" href="/">HDX10</a><span class="links">${L.map(([h, t]) => `<a href="${h}"${h === current ? ' class="on" aria-current="page"' : ''}>${t}</a>`).join('')}</span><a class="fx" href="https://x.com/intent/follow?screen_name=hdx10index" target="_blank" rel="noopener">Follow on X</a></nav>`;
}
