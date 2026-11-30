// Shared helpers for the tests. Wait on conditions, not fixed sleeps.

import { startServer } from './server.mjs';

export const SIZES = [
  [390, 844], [320, 568], [844, 390], [667, 375], [568, 320], [1280, 800],
];
export const PHONE = [390, 844];
export const LAPTOP = [1280, 800];

export function assert(cond, msg) { if (!cond) throw new Error(msg); }

// Opens the page in a fresh browser context with its own server.
//   rules: files to break (see server.mjs); test: extra window.__TEST__ settings;
//   film: override the page's film; init: script run before the page loads.
//   motion: true to let the page animate (tests normally ask for reduced motion).
//   fastTaps: true for tests that walk the tour to check layout or framing, not
//     taps: the page's flurry rule is set to 0 ms (window.__TEST__.flurryGap) and
//     tap() doesn't pause. Never use it in a test about taps or keys.
export async function openPage(t, { size = PHONE, rules, test = {}, film, init, touch = false, motion = false, fastTaps = false } = {}) {
  const server = await startServer({ rules, film, test: { welcomeMin: 300, instant: !motion, preserve: true, ...(fastTaps ? { flurryGap: 0 } : {}), ...test } });
  t.cleanup(() => server.close());
  const context = await t.browser.newContext({
    viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1, hasTouch: touch, reducedMotion: motion ? 'no-preference' : 'reduce',
  });
  t.cleanup(() => context.close());
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.server = server;
  if (fastTaps) noPause.add(page);
  t.page = page;
  await page.goto(server.url);
  return page;
}

export const state = (page) => page.evaluate(() => window.App.state());

export async function waitFor(page, fn, arg, timeout = 30000) {
  await page.waitForFunction(fn, arg, { timeout, polling: 50 });
}

// Start, then on to the shuttle. Waits until the 3D (or the flat message) is ready.
export async function toShuttle(page, { press = false } = {}) {
  let tapped = 0;
  if ((await state(page)).screen === 'start') {
    if (press) await page.keyboard.press('Space'); else await page.click('#startBtn');
    tapped = Date.now();
  }
  await waitFor(page, () => window.App.state().screen === 'viewer' && window.App.state().mode !== 'loading', null, 45000);
  // Clear of the Start tap's flurry (800 ms after it), so the test's first tap counts.
  const wait = 850 - (Date.now() - tapped);
  if (tapped && wait > 0) await page.waitForTimeout(wait);
  await settle(page);
}

// Two animation frames, so labels and layout have caught up.
export async function settle(page) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => {
    if (window.App.Labels) window.App.Labels.update(true);
    r();
  }))));
}

// Everything on screen that must not overlap, with any problems found.
export function layoutProblems(page) {
  return page.evaluate(() => {
    const W = innerWidth, H = innerHeight, problems = [];
    const shown = (e) => e && !e.hidden && e.getClientRects().length && e.getBoundingClientRect().width > 0;
    const r = (e, id) => { const b = e.getBoundingClientRect(); return { id, x: b.left, y: b.top, w: b.width, h: b.height }; };
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const ui = ['header', 'card', 'tourBtn', 'credit', 'message'].map((id) => document.getElementById(id)).filter(shown).map((e) => r(e, e.id));
    const buttons = [...document.querySelectorAll('#viewer .btn')].filter(shown).map((e) => r(e, e.id));
    const names = [...document.querySelectorAll('#labels .name')].filter(shown).map((e) => r(e, 'name:' + e.dataset.part));
    const dots = [...document.querySelectorAll('#labels .dot')].filter(shown).map((e) => {
      const b = e.getBoundingClientRect(); return { id: 'dot:' + e.dataset.part, cx: b.left + b.width / 2, cy: b.top + b.height / 2, x: b.left, y: b.top, w: b.width, h: b.height };
    });
    const all = ui.concat(names);
    for (const a of all.concat(buttons)) if (a.x < -0.5 || a.y < -0.5 || a.x + a.w > W + 0.5 || a.y + a.h > H + 0.5) problems.push(a.id + ' off screen');
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (hit(all[i], all[j])) problems.push(all[i].id + ' overlaps ' + all[j].id);
    for (const d of dots) {
      for (const u of ui) if (hit(d, u)) problems.push(d.id + ' under ' + u.id);
      for (const n of names) if (d.cx > n.x && d.cx < n.x + n.w && d.cy > n.y && d.cy < n.y + n.h) problems.push(n.id + ' hides ' + d.id);
    }
    for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) if (Math.hypot(dots[i].cx - dots[j].cx, dots[i].cy - dots[j].cy) < (dots[i].w + dots[j].w) / 2 - 0.5) problems.push(dots[i].id + ' overlaps ' + dots[j].id);
    for (const b of buttons) if (b.h < 44 - 0.5 || b.w < 44 - 0.5) problems.push(b.id + ' smaller than 44 px');
    for (const id of ['cardTitle', 'cardText', 'nextBtn', 'readBtn', 'backBtn', 'tourBtn']) {
      const e = document.getElementById(id);
      if (shown(e) && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) problems.push(id + ' text cut off');
    }
    const body = document.querySelector('#card .card-body');
    if (shown(body) && body.scrollHeight > body.clientHeight + 1) problems.push('card text cut off');
    return problems;
  });
}

// Fraction of non-black pixels in the middle of a screenshot of the canvas.
export async function litFraction(page, sharp) {
  const png = await page.screenshot();
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  let lit = 0, n = 0;
  for (let y = 0; y < info.height; y += 4) for (let x = 0; x < info.width; x += 4) {
    const i = (y * info.width + x) * info.channels;
    n++; if (data[i] + data[i + 1] + data[i + 2] > 120) lit++;
  }
  return lit / n;
}

// Where the model is drawn, against the space left over for it (Layout.free).
// Returns { free, model, zoom } in CSS pixels, or null before the 3D is ready.
export function modelFrame(page) {
  return page.evaluate(() => {
    const th = window.App.three;
    if (!th || !th.fitPoints || !th.fitPoints.length) return null;
    const cam = th.camera; cam.updateMatrixWorld();
    const W = innerWidth, H = innerHeight, v = new THREE.Vector3();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of th.fitPoints) {
      v.copy(p).project(cam);
      const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const f = window.App.Layout.free;
    return { free: { x: f.x, y: f.y, w: f.w, h: f.h }, model: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, zoom: th.zoom };
  });
}

// Problems with the framing when the child has not zoomed: the whole shuttle
// should sit inside the space left over, and not be shrunk to a speck.
export async function framingProblems(page, what = '') {
  const f = await modelFrame(page);
  if (!f) return [];
  const { free, model } = f, tol = 4, out = [];
  const r = (n) => Math.round(n);
  const desc = `model ${r(model.x)},${r(model.y)} ${r(model.w)}x${r(model.h)} in free ${r(free.x)},${r(free.y)} ${r(free.w)}x${r(free.h)} (zoom ${f.zoom.toFixed(2)})`;
  if (model.x < free.x - tol || model.y < free.y - tol || model.x + model.w > free.x + free.w + tol || model.y + model.h > free.y + free.h + tol) out.push(`${what}shuttle cut off or under the card: ${desc}`);
  if (model.w < free.w * 0.35 && model.h < free.h * 0.35) out.push(`${what}shuttle too small: ${desc}`);
  return out;
}

// Waits until every animation has finished: no swing running, and the camera
// and the stack have not moved for a few frames.
export async function atRest(page, frames = 6, timeout = 15000) {
  await page.waitForFunction((n) => {
    const th = window.App.three, p = th.camera.position, r = th.model.rotation.z;
    const w = window.__rest || (window.__rest = { p: p.clone(), r, k: 0 });
    w.k = (!th.turning && p.distanceTo(w.p) < 0.005 && Math.abs(r - w.r) < 1e-4) ? w.k + 1 : 0;
    w.p.copy(p); w.r = r;
    if (w.k >= n) { window.__rest = null; return true; }
    return false;
  }, frames, { timeout, polling: 'raf' });
}

// The camera's direction in the shuttle's own frame, and the part's own view
// direction, so a view can be checked whichever way up the stack is.
export function viewCheck(page) {
  return page.evaluate(() => {
    const th = window.App.three, c = window.App.state().card;
    const dir = th.camera.position.clone().sub(th.controls.target).normalize().applyQuaternion(th.model.quaternion.clone().invert());
    const p = window.App.partById(c);
    const want = p ? new THREE.Vector3(...p.view).normalize() : null;
    return { card: c, dir: dir.toArray(), want: want && want.toArray(), angle: want ? dir.angleTo(want) * 180 / Math.PI : null };
  });
}

// A tap on a button (selector) or a point ([x, y]) the way a child taps through
// the tour: taps follow the 800 ms flurry rule (the parent's decision), so a
// tap within 800 ms of the last one on the same button, or within a finger's
// width of it, is ignored by the page. This waits out the rule first.
const lastTapAt = new WeakMap();
const noPause = new WeakSet();
export async function tap(page, target) {
  const wait = noPause.has(page) ? 0 : 850 - (Date.now() - (lastTapAt.get(page) || 0));
  if (wait > 0) await page.waitForTimeout(wait);
  if (typeof target === 'string') await page.click(target);
  else await page.mouse.click(target[0], target[1]);
  lastTapAt.set(page, Date.now());
}

