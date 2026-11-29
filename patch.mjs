// Turns src/index.html into the shipped page: inserts the extra scripts and
// makes a few small string edits. Each edit must match exactly once, or the
// build fails, so a change to the page can't silently skip an edit.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// Extra scripts, in the order they run. New features go in a new section of
// one of these (or a new file listed here), not in the original page.
export const EXTRA_SCRIPTS = ['src/extra1.js'];

function count(haystack, needle) {
  let n = 0, i = 0;
  while ((i = haystack.indexOf(needle, i)) !== -1) { n++; i += needle.length; }
  return n;
}

export function edit(html, find, replace, why) {
  const n = count(html, find);
  if (n !== 1) throw new Error(`patch: "${why}" expected 1 match for ${JSON.stringify(find)}, found ${n}`);
  return html.replace(find, () => replace);
}

export function patch({ build = 'dev', film = null } = {}) {
  let html = fs.readFileSync(path.join(here, 'src/index.html'), 'utf8');
  html = edit(html, "var BUILD = 'dev';", `var BUILD = ${JSON.stringify(build)};`, 'build id');
  html = edit(html, 'var FILM = null;', `var FILM = ${JSON.stringify(film)};`, 'launch film');
  const scripts = EXTRA_SCRIPTS.map((f) => {
    const js = fs.readFileSync(path.join(here, f), 'utf8');
    if (js.includes('</script')) throw new Error(`patch: ${f} contains </script`);
    return `<script>\n/* ${f} */\n${js}</script>`;
  }).join('\n');
  html = edit(html, '<!-- extra scripts -->', scripts, 'extra scripts');
  return html;
}

// `node patch.mjs` checks every edit still matches, without building.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  patch();
  console.log('patch.mjs: every edit matches exactly once');
}
