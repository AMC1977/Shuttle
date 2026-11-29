// Runs the Playwright suite against public/ (run `npm run build` first).
//   npm test                   everything
//   npm test -- --quick        main paths at phone size
//   npm test -- --only <word>  tests whose name contains <word>
//   npm test -- --shots        keep every screenshot in tests/output
// Playwright is not in package.json; the preinstalled copy is used.

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, 'output');

let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.error('Playwright is not installed here. The suite uses a preinstalled copy (require("playwright")).');
  process.exit(2);
}

const args = process.argv.slice(2);
const quick = args.includes('--quick');
const keepShots = args.includes('--shots');
const onlyAt = args.indexOf('--only');
const only = onlyAt >= 0 ? (args[onlyAt + 1] || '').toLowerCase() : '';

if (!fs.existsSync(path.join(here, '../public/index.html'))) {
  console.error('public/ is missing. Run `npm run build` first.');
  process.exit(2);
}
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const files = fs.readdirSync(here).filter((f) => f.endsWith('.test.mjs')).sort();
let tests = [];
for (const f of files) {
  const mod = await import(pathToFileURL(path.join(here, f)));
  for (const t of mod.default) tests.push({ ...t, file: f.replace('.test.mjs', ''), full: `${f.replace('.test.mjs', '')}: ${t.name}` });
}
if (quick) tests = tests.filter((t) => t.quick);
if (only) tests = tests.filter((t) => t.full.toLowerCase().includes(only));
if (!tests.length) { console.error('No tests match.'); process.exit(2); }

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

async function attempt(test, n) {
  const cleanups = [];
  const shots = [];
  const t = {
    browser, page: null,
    cleanup: (fn) => cleanups.push(fn),
    shot: async (name, page = t.page) => {
      // A retry keeps the first attempt's pictures: its own are marked "retry".
      const file = path.join(outDir, `${slug(test.full)}-${slug(name)}${n > 1 ? '-retry' : ''}.png`);
      await page.screenshot({ path: file });
      shots.push(file);
      return file;
    },
  };
  const timeout = test.timeout || 90000;
  let error = null;
  try {
    await Promise.race([
      test.run(t),
      new Promise((_, rej) => setTimeout(() => rej(new Error(`timed out after ${timeout / 1000} s`)), timeout)),
    ]);
  } catch (e) {
    error = e;
    if (t.page) { try { await t.shot('fail'); } catch {} }
  }
  for (const fn of cleanups.reverse()) { try { await fn(); } catch {} }
  return { error, shots };
}

const results = [];
const t0 = Date.now();
const workers = Math.max(1, Math.min(3, Math.floor(os.cpus().length / 2) || 1));
let next = 0;
async function worker() {
  while (next < tests.length) {
    const test = tests[next++];
    const s0 = Date.now();
    let r = await attempt(test, 1);
    let status;
    if (!r.error) status = test.todo ? 'XPASS' : 'PASS';
    else if (test.todo) status = 'XFAIL';
    else {
      const first = r;
      r = await attempt(test, 2);
      status = r.error ? 'FAIL' : 'FLAKY';
      if (!r.error) r.error = first.error;
      r.shots = first.shots.concat(r.shots);
    }
    if (!keepShots && (status === 'PASS' || status === 'XFAIL')) for (const f of r.shots) fs.rmSync(f, { force: true });
    const secs = ((Date.now() - s0) / 1000).toFixed(1);
    results.push({ test, status, error: r.error, shots: r.shots, secs });
    console.log(`${status.padEnd(5)} ${test.full} (${secs} s)` + (status === 'FAIL' ? `\n      ${r.error.message.split('\n')[0]}` : ''));
  }
}
await Promise.all(Array.from({ length: workers }, worker));
await browser.close();

// The table
results.sort((a, b) => a.test.full.localeCompare(b.test.full));
const w = Math.max(...results.map((r) => r.test.full.length), 4);
console.log('\n' + 'TEST'.padEnd(w) + '  RESULT  TIME');
console.log('-'.repeat(w + 16));
for (const r of results) console.log(r.test.full.padEnd(w) + '  ' + r.status.padEnd(6) + '  ' + r.secs + ' s');
console.log('-'.repeat(w + 16));
const counts = {};
for (const r of results) counts[r.status] = (counts[r.status] || 0) + 1;
console.log(['PASS', 'FAIL', 'FLAKY', 'XFAIL', 'XPASS'].map((s) => `${s} ${counts[s] || 0}`).join('   ') + `   in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
for (const r of results.filter((r) => r.status === 'FAIL' || r.status === 'FLAKY')) {
  console.log(`\n${r.status}: ${r.test.full}\n  ${String(r.error && r.error.stack || r.error).split('\n').slice(0, 4).join('\n  ')}`);
  for (const s of r.shots) console.log('  screenshot: ' + path.relative(process.cwd(), s));
}
for (const r of results.filter((r) => r.status === 'XFAIL' || r.status === 'XPASS')) console.log(`${r.status}: ${r.test.full} (todo: ${r.test.todo})`);
process.exit(counts.FAIL ? 1 : 0);
