// Nothing overlaps at any of the six sizes: names, dots, the card, the
// buttons, the header and the credit line. Checked with no card, with every
// card in the tour, and with a card folded away.
import { openPage, toShuttle, state, assert, settle, layoutProblems, framingProblems, modelFrame, atRest, viewCheck, SIZES, PHONE, tap} from './lib/helpers.mjs';

function atSize(size) {
  return async (t) => {
    const page = await openPage(t, { size, fastTaps: true });
    await toShuttle(page);
    const problems = [];
    const note = async (what) => { for (const p of await layoutProblems(page)) problems.push(`${what}: ${p}`); };
    await note('no card');
    await t.shot('no-card');
    const ids = await page.evaluate(() => window.App.TOUR.slice());
    for (let i = 0; i < ids.length; i++) {
      await tap(page, i === 0 ? '#tourBtn' : '#nextBtn');
      await settle(page);
      assert((await state(page)).card === ids[i], 'tour step ' + i + ' is ' + ids[i]);
      await note(ids[i]);
      if (ids[i] === 'oms') await t.shot('card-oms');
    }
    await tap(page, '#foldBtn');
    await settle(page);
    assert((await state(page)).folded, 'card folds');
    await note('folded');
    await t.shot('folded');
    await tap(page, '#foldBtn');
    await tap(page, '#backBtn');
    await settle(page);
    await note('after back');
    const layouts = await page.evaluate(() => window.App.Layout.cache);
    assert(!problems.length, problems.slice(0, 8).join('\n') + (problems.length > 8 ? `\n...and ${problems.length - 8} more` : '') + '\nlayouts: ' + JSON.stringify(layouts));
  };
}

// The shuttle stays in the space left over (not cut off, not under the card,
// not shrunk to a speck) through the tour, folding, unfolding and Back.
function framedAtSize(size) {
  return async (t) => {
    const page = await openPage(t, { size, fastTaps: true });
    await toShuttle(page);
    const problems = [];
    const note = async (what) => { await settle(page); problems.push(...await framingProblems(page, what + ': ')); };
    await note('no card');
    const ids = await page.evaluate(() => window.App.TOUR.slice());
    for (let i = 0; i < ids.length; i++) {
      await tap(page, i === 0 ? '#tourBtn' : '#nextBtn');
      await note(ids[i]);
    }
    await tap(page, '#foldBtn');
    await note('folded');
    await tap(page, '#foldBtn');
    await note('unfolded');
    if (problems.length) await t.shot('unfolded');
    await tap(page, '#backBtn');
    await note('after back');
    assert(!problems.length, problems.slice(0, 6).join('\n') + (problems.length > 6 ? `\n...and ${problems.length - 6} more` : ''));
  };
}

// Every part's view (end-on ones too) fills the space left over and sits in
// its middle; the stack stands up when that space is tall and lies down when
// it is wide.
function filledAtSize(size) {
  return async (t) => {
    const page = await openPage(t, { size, fastTaps: true });
    await toShuttle(page);
    const problems = [];
    const ids = await page.evaluate(() => window.App.TOUR.slice());
    for (let i = 0; i < ids.length; i++) {
      await tap(page, i === 0 ? '#tourBtn' : '#nextBtn');
      await settle(page);
      const f = await modelFrame(page);
      const { free, model } = f;
      const fill = Math.max(model.w / free.w, model.h / free.h);
      const offX = Math.abs(model.x + model.w / 2 - (free.x + free.w / 2)) / free.w;
      const offY = Math.abs(model.y + model.h / 2 - (free.y + free.h / 2)) / free.h;
      const r = (n) => Math.round(n);
      const desc = `model ${r(model.x)},${r(model.y)} ${r(model.w)}x${r(model.h)} in free ${r(free.x)},${r(free.y)} ${r(free.w)}x${r(free.h)}`;
      if (fill < 0.8) problems.push(`${ids[i]}: fills only ${(fill * 100).toFixed(0)}% (${desc})`);
      if (offX > 0.06 || offY > 0.06) problems.push(`${ids[i]}: off centre (${desc})`);
      const upright = await page.evaluate(() => window.App.three.upright);
      if (free.w > free.h * 1.1 && upright) problems.push(`${ids[i]}: standing up in a wide space (${desc})`);
      if (free.h > free.w * 1.1 && !upright) problems.push(`${ids[i]}: lying down in a tall space (${desc})`);
      if (ids[i] === 'chute' || ids[i] === 'flightdeck') await t.shot(ids[i]);
    }
    assert(!problems.length, problems.join('\n'));
  };
}

// Stepping through the tour, the stack keeps the same way up: it should not
// turn on its side and back again from one card to the next.
function steadyThroughTour(size) {
  return async (t) => {
    const page = await openPage(t, { size, fastTaps: true });
    await toShuttle(page);
    const ids = await page.evaluate(() => window.App.TOUR.slice());
    const seen = [];
    for (let i = 0; i < ids.length; i++) {
      await tap(page, i === 0 ? '#tourBtn' : '#nextBtn');
      await settle(page);
      const s = await page.evaluate(() => ({ up: window.App.three.upright, layout: window.App.Layout.current }));
      seen.push(`${ids[i]} ${s.up ? 'upright' : 'lying'} (${s.layout})`);
      if (i && (seen[i].includes('upright') !== seen[i - 1].includes('upright'))) await t.shot(`turned-at-${ids[i]}`);
    }
    const turns = seen.filter((x, i) => i && x.includes('upright') !== seen[i - 1].includes('upright')).length;
    assert(!turns, `the stack turned over ${turns} times during the tour: ` + seen.join(', '));
  };
}

// Turning the shuttle by hand may move it a little, but it should not wander
// far from the middle of the space left over, or mostly leave it.
function handTurn(size, card) {
  return async (t) => {
    const page = await openPage(t, { size });
    await toShuttle(page);
    if (card) { await tap(page, '#tourBtn'); await tap(page, '#nextBtn'); }
    const f0 = await modelFrame(page);
    const cx = f0.free.x + f0.free.w / 2, cy = f0.free.y + f0.free.h / 2;
    const problems = [];
    for (const [dx, dy] of [[120, 0], [-200, 40], [150, 150]]) {
      await page.mouse.move(cx, cy); await page.mouse.down();
      await page.mouse.move(cx + dx, cy + dy, { steps: 10 }); await page.mouse.up();
      // Wait until the turn has coasted to a stop (the camera stays put for a few frames).
      await page.waitForFunction(() => {
        const p = window.App.three.camera.position, w = window.__still || (window.__still = { p: p.clone(), n: 0 });
        w.n = p.distanceTo(w.p) < 0.02 ? w.n + 1 : 0; w.p.copy(p);
        return w.n >= 4;
      }, null, { timeout: 10000, polling: 'raf' });
      await page.evaluate(() => { window.__still = null; });
      await settle(page);
      const { free, model } = await modelFrame(page);
      const off = Math.hypot(model.x + model.w / 2 - cx, model.y + model.h / 2 - cy) / Math.min(free.w, free.h);
      const ix = Math.max(0, Math.min(model.x + model.w, free.x + free.w) - Math.max(model.x, free.x));
      const iy = Math.max(0, Math.min(model.y + model.h, free.y + free.h) - Math.max(model.y, free.y));
      const inside = (ix * iy) / (model.w * model.h);
      if (off > 0.3) problems.push(`after a drag of ${dx},${dy} the middle is ${(off * 100).toFixed(0)}% of the space away`);
      if (inside < 0.5) problems.push(`after a drag of ${dx},${dy} only ${(inside * 100).toFixed(0)}% of the shuttle is in the space`);
    }
    if (problems.length) await t.shot('drifted');
    assert(!problems.length, problems.join('\n'));
  };
}


// With motion on (as on a real phone), a card that makes the stack swing
// over must still end on that part's own view, filling the space, with the
// part's dot showing. The tour's camera turn must be worked out for the way
// up the stack ends, not the way it started.
async function viewAfterSwing(page, what) {
  await atRest(page);
  await settle(page);
  const v = await viewCheck(page);
  const { free, model } = await modelFrame(page);
  const fill = Math.max(model.w / free.w, model.h / free.h);
  const offY = (model.y + model.h / 2 - (free.y + free.h / 2)) / free.h;
  const dot = await page.evaluate((c) => [...document.querySelectorAll('#labels .dot')].some((e) => !e.hidden && e.dataset.part === c), v.card);
  const out = [];
  if (v.angle > 8) out.push(`${what} (${v.card}): seen from ${v.angle.toFixed(0)} degrees away from its own view`);
  if (fill < 0.8) out.push(`${what} (${v.card}): fills only ${(fill * 100).toFixed(0)}%`);
  if (Math.abs(offY) > 0.06) out.push(`${what} (${v.card}): ${(offY * 100).toFixed(0)}% off centre`);
  if (!dot) out.push(`${what} (${v.card}): its dot is not shown`);
  out.push(...await framingProblems(page, `${what} (${v.card}): `));
  return out;
}

// Zoomed right in, the slide that centres the view stays sane: the model's
// middle stays inside the space left over and some dots remain.
function zoomedIn(size) {
  return async (t) => {
    const page = await openPage(t, { size, motion: true });
    await toShuttle(page);
    await atRest(page);
    const f0 = await modelFrame(page);
    await page.mouse.move(f0.free.x + f0.free.w / 2, f0.free.y + f0.free.h / 2);
    const atLimit = () => page.evaluate(() => { const c = window.App.three.controls; return c.object.position.distanceTo(c.target) < c.minDistance + 0.5; });
    for (let i = 0; i < 80 && !(await atLimit()); i++) { await page.mouse.wheel(0, -300); await settle(page); }
    await atRest(page, 10);
    await settle(page);
    const r = await page.evaluate(() => {
      const th = window.App.three, W = innerWidth, H = innerHeight, f = window.App.Layout.free;
      const mid = th.controls.target.clone().project(th.camera);
      const x = (mid.x + 1) / 2 * W, y = (1 - mid.y) / 2 * H;
      return { x, y, f, dots: window.App.Labels.visible.length };
    });
    const problems = [];
    if (r.x < r.f.x || r.x > r.f.x + r.f.w || r.y < r.f.y || r.y > r.f.y + r.f.h) problems.push(`the model's middle is at ${Math.round(r.x)},${Math.round(r.y)}, outside the space left over`);
    if (r.dots < 2) problems.push(`only ${r.dots} dots on screen`);
    if (problems.length) await t.shot('zoomed-in');
    assert(!problems.length, problems.join('; '));
  };
}


// Holds the NASA model back, opens a card that swings the stack, and lets the
// model in during the swing. Retries (up to 4 tries) until the model really
// landed while the stack was swinging; the flag is read from the frame before
// the swap, since the swap itself ends the swing. Returns the page.
async function modelDuringSwing(t, size, start) {
  for (let attempt = 0; ; attempt++) {
    const page = await openPage(t, { size, motion: true });
    let release;
    const gate = new Promise((r) => { release = r; });
    await page.route('**/models/**', async (route) => { await gate; await route.continue(); });
    await page.click('#startBtn');
    await page.waitForFunction(() => window.App.state().screen === 'viewer' && window.App.has3d(), null, { timeout: 45000, polling: 50 });
    await atRest(page);
    assert((await state(page)).model === 'simple', 'the simple shuttle shows while the real one is held back');
    await page.evaluate(() => {
      window.__swap = null; let was = false;
      (function watch() {
        if (window.App.state().model === 'nasa') { window.__swap = { turning: was }; return; }
        was = !!window.App.three.turning;
        requestAnimationFrame(watch);
      })();
    });
    await start(page); // whatever starts the swing
    await page.waitForFunction(() => window.App.three.turning, null, { timeout: 5000, polling: 'raf' });
    release();
    await page.waitForFunction(() => window.__swap, null, { timeout: 30000, polling: 50 });
    if (!(await page.evaluate(() => window.__swap.turning))) {
      assert(attempt < 3, 'the model never landed during the swing in 4 tries');
      await page.context().close();
      continue;
    }
    return page;
  }
}

const motionTests = [
  {
    name: 'a card opened during a phone-turn swing blends to its view without a jump',
    run: async (t) => {
      // The swing from turning the phone has no part to go to; opening a card
      // part way gives it one. The camera must glide there from where it is.
      // Measured in the shuttle's own frame (where the swing itself moves the
      // camera by nothing): the first frame after the card opens may move only
      // as far as a glide can in that time.
      const page = await openPage(t, { size: [390, 844], motion: true, test: { turnMs: 1600 } });
      await toShuttle(page);
      await atRest(page);
      const a0 = await page.evaluate(() => window.App.three.model.rotation.z);
      await page.setViewportSize({ width: 844, height: 390 });
      await page.waitForFunction((a) => Math.abs(window.App.three.model.rotation.z - a) > Math.PI / 6, a0, { timeout: 5000, polling: 'raf' });
      const step = await page.evaluate(() => new Promise((res) => {
        const th = window.App.three;
        const rel = () => th.camera.position.clone().sub(th.controls.target).normalize().applyQuaternion(th.model.quaternion.clone().invert());
        const turning = th.turning;
        const d0 = rel(), t0 = performance.now();
        window.App.openPart('engines');
        requestAnimationFrame(() => requestAnimationFrame(() => res({ turning, angle: d0.angleTo(rel()) * 180 / Math.PI, dt: performance.now() - t0 })));
      }));
      assert(step.turning, 'still swinging when the card opens');
      await atRest(page);
      await settle(page);
      const v = await viewCheck(page);
      const problems = await framingProblems(page);
      const allowed = 3 + 0.12 * step.dt; // a glide moves well under 0.12 degrees per ms
      if (step.angle > allowed) problems.push(`the camera jumped ${step.angle.toFixed(0)} degrees relative to the shuttle in ${Math.round(step.dt)} ms`);
      if (v.angle > 8) problems.push(`ended ${v.angle.toFixed(0)} degrees from the engines' own view`);
      if (problems.length) await t.shot('after');
      assert(!problems.length, problems.join('; '));
    },
  },
  {
    name: 'a card open, turned by hand, then the phone turned: the real model landing mid-swing keeps the child\'s view',
    run: async (t) => {
      // The swing from turning the phone has no part to go to. The real model
      // landing during it must not jump the camera to the open card's view.
      const modelDir = (p) => p.evaluate(() => {
        const th = window.App.three;
        return th.camera.position.clone().sub(th.controls.target).normalize().applyQuaternion(th.model.quaternion.clone().invert()).toArray();
      });
      let mine = null, partAngle = 0;
      const page = await modelDuringSwing(t, [390, 844], async (p) => {
        await tap(p, '#tourBtn'); // the orbiter card
        await atRest(p);
        const f = await p.evaluate(() => window.App.Layout.free);
        const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
        await p.mouse.move(cx, cy); await p.mouse.down();
        await p.mouse.move(cx - 150, cy + 30, { steps: 10 }); await p.mouse.up();
        await atRest(p, 10);
        mine = await modelDir(p);
        partAngle = await p.evaluate((d) => new THREE.Vector3(...d).angleTo(new THREE.Vector3(...window.App.partById('orbiter').view).normalize()) * 180 / Math.PI, mine);
        await p.setViewportSize({ width: 844, height: 390 }); // the phone turns: the stack swings to lie down
      });
      assert(partAngle > 15, 'the hand turn moved well away from the card\'s view (' + partAngle.toFixed(0) + ' degrees)');
      await atRest(page);
      const after = await modelDir(page);
      const drift = await page.evaluate(([a, b]) => new THREE.Vector3(...a).angleTo(new THREE.Vector3(...b)) * 180 / Math.PI, [mine, after]);
      if (drift > 6) await t.shot('jumped');
      assert(drift <= 6, `the camera moved ${drift.toFixed(0)} degrees from the child's view of the shuttle when the model landed`);
    },
  },
  ...[[[390, 844], [844, 390]], [[844, 390], [390, 844]]].map(([from, to]) => ({
    name: `turned by hand, then the phone turned from ${from.join('x')}: the real model landing half way through the swing keeps the child's view`,
    run: async (t) => {
      // During a swing with no part to go to, the camera's view of the stack
      // strays by up to about 20 degrees before it settles back. The real
      // model landing half way must keep the view the swing was heading for
      // (the child's), not freeze the stray one. Retries until the model
      // lands with the stack between a third and two thirds of the way round.
      const modelDir = (p) => p.evaluate(() => {
        const th = window.App.three;
        return th.camera.position.clone().sub(th.controls.target).normalize().applyQuaternion(th.model.quaternion.clone().invert()).toArray();
      });
      let delay = 600; // how long into the swing to let the model in; tuned each try
      for (let attempt = 0; ; attempt++) {
        // A slow swing (2.4 s, a test setting) leaves room to land the model in its middle third.
        const page = await openPage(t, { size: from, motion: true, test: { turnMs: 2400 } });
        let release;
        const gate = new Promise((r) => { release = r; });
        await page.route('**/models/**', async (route) => { await gate; await route.continue(); });
        await page.click('#startBtn');
        await page.waitForFunction(() => window.App.state().screen === 'viewer' && window.App.has3d(), null, { timeout: 45000, polling: 50 });
        await atRest(page);
        await tap(page, '#tourBtn');
        await atRest(page);
        const f = await page.evaluate(() => window.App.Layout.free);
        const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
        await page.mouse.move(cx, cy); await page.mouse.down();
        await page.mouse.move(cx - Math.min(150, f.w / 3), cy + 30, { steps: 10 }); await page.mouse.up();
        await atRest(page, 10);
        const mine = await modelDir(page);
        await page.evaluate(() => {
          window.__swap = null; let last = null;
          (function w() {
            const th = window.App.three;
            if (window.App.state().model === 'nasa') { window.__swap = last; return; }
            last = { turning: !!th.turning, at: th.model.rotation.z };
            requestAnimationFrame(w);
          })();
        });
        const a0 = await page.evaluate(() => window.App.three.model.rotation.z);
        await page.setViewportSize({ width: to[0], height: to[1] });
        await page.waitForFunction(() => window.App.three.turning, null, { timeout: 5000, polling: 'raf' });
        await page.waitForTimeout(delay);
        release();
        await page.waitForFunction(() => window.__swap, null, { timeout: 30000, polling: 50 });
        const sw = await page.evaluate(() => window.__swap);
        const part = Math.abs(sw.at - a0) / (Math.PI / 2); // how far round the stack had swung
        if (!sw.turning || part < 1 / 3 || part > 2 / 3) {
          delay = Math.max(0, delay + (!sw.turning || part > 2 / 3 ? -250 : 250));
          assert(attempt < 5, `the model never landed half way through the swing in 6 tries (last at ${Math.round(part * 100)}%)`);
          await page.context().close();
          continue;
        }
        await atRest(page);
        const drift = await page.evaluate(([a, b]) => new THREE.Vector3(...a).angleTo(new THREE.Vector3(...b)) * 180 / Math.PI, [mine, await modelDir(page)]);
        await settle(page);
        const framing = (await framingProblems(page)).concat(await layoutProblems(page));
        if (drift > 6 || framing.length) await t.shot('jumped');
        assert(drift <= 6, `the model landed ${Math.round(part * 100)}% through the swing and the camera moved ${drift.toFixed(0)} degrees from the child's view of the shuttle`);
        assert(!framing.length, `the model landed ${Math.round(part * 100)}% through the swing: ` + framing.join('; '));
        return;
      }
    },
  })),
  // The fourth entry: how far round the stack is (in radians) when the model is let in.
  // 320x568 with a card: the stack stands up beside the card, then the credit
  // line that comes with the real model shrinks the space so it lies down
  // again. Landing half way round, that second swing must not keep the
  // half-way zoom (it did, at 0.5 to 0.9, the stack under the card).
  ...[[[390, 844], [844, 390], true], [[390, 844], [844, 390], false], [[1280, 800], [800, 1280], true], [[800, 1280], [1280, 800], true], [[320, 568], [568, 320], true, Math.PI / 4]].map(([from, to, card, at = Math.PI / 6]) => ({
    name: `the phone turned from ${from.join('x')} ${card ? 'with a card open' : 'with no card'}, the real model landing ${at > Math.PI / 6 ? 'half way through' : 'just after'} the swing${at > Math.PI / 6 ? '' : ' starts'}: the shuttle is still framed`,
    run: async (t) => {
      // The real model can arrive while the stack swings to lie down or stand
      // up (the real swing length, not a test setting). Wherever it lands, once
      // everything is still the whole shuttle must sit in the space left over,
      // not stay zoomed in at a half-way framing, cut off or under the card.
      const page = await openPage(t, { size: from, motion: true });
      let release;
      const gate = new Promise((r) => { release = r; });
      await page.route('**/models/**', async (route) => { await gate; await route.continue(); });
      await page.click('#startBtn');
      await page.waitForFunction(() => window.App.state().screen === 'viewer' && window.App.has3d(), null, { timeout: 45000, polling: 50 });
      await atRest(page);
      if (card) { await tap(page, '#tourBtn'); await atRest(page); }
      assert(!(await framingProblems(page)).length, 'framed before the phone turned');
      const a0 = await page.evaluate(() => window.App.three.model.rotation.z);
      await page.setViewportSize({ width: to[0], height: to[1] });
      // Let the model in once the stack is far enough round (a third, or half).
      await page.waitForFunction(([a, at]) => Math.abs(window.App.three.model.rotation.z - a) > at, [a0, at], { timeout: 5000, polling: 'raf' });
      release();
      await page.waitForFunction(() => window.App.state().model === 'nasa', null, { timeout: 30000, polling: 50 });
      await atRest(page, 10);
      await settle(page);
      const problems = (await framingProblems(page)).concat(await layoutProblems(page));
      if (problems.length) await t.shot('not-framed');
      assert(!problems.length, problems.join('; '));
    },
  })),
  { name: 'at 390x844 zoomed right in, the shuttle\'s middle and some dots stay on screen', run: zoomedIn(PHONE) },
  { name: 'at 768x1024 zoomed right in, the shuttle\'s middle and some dots stay on screen', run: zoomedIn([768, 1024]) },
  {
    name: 'turning the phone during a swing resizes the canvas straight away',
    run: async (t) => {
      const page = await openPage(t, { size: [320, 568], motion: true });
      await toShuttle(page);
      await atRest(page);
      await tap(page, '#tourBtn');
      await page.waitForFunction(() => window.App.three.turning, null, { timeout: 5000, polling: 'raf' });
      await page.setViewportSize({ width: 568, height: 320 });
      await page.waitForFunction(() => innerWidth === 568, null, { timeout: 5000 });
      const r = await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => {
        const c = window.App.three.renderer.domElement;
        res({ w: c.clientWidth, h: c.clientHeight, moving: window.App.three.turning });
      })));
      assert(r.w === 568 && r.h === 320, `canvas ${r.w}x${r.h} a frame after the turn (still moving: ${r.moving})`);
      await atRest(page);
      await settle(page);
      const problems = (await framingProblems(page)).concat(await layoutProblems(page));
      assert(!problems.length, problems.join('; '));
    },
  },
  {
    name: 'at 568x320 with motion on, the real shuttle arriving mid-swing still ends on that part\'s own view, with its name',
    run: async (t) => {
      // Sideways, the first card swings the stack; the model lands during it.
      const page = await modelDuringSwing(t, [568, 320], (p) => p.evaluate(() => window.App.openPart('engines')));
      const problems = await viewAfterSwing(page, 'model arrived during the swing');
      const named = await page.evaluate(() => [...document.querySelectorAll('#labels .name')].some((e) => !e.hidden && e.dataset.part === 'engines'));
      if (!named) problems.push('the Main engines name is not shown');
      problems.push(...await layoutProblems(page));
      if (problems.length) await t.shot('after-swap');
      assert(!problems.length, problems.join('\n'));
    },
  },
  ...[[390, 844], [1280, 800]].map((size) => ({
    name: `at ${size.join('x')} with motion on, the real shuttle arriving mid tour turn still ends on that part's own view`,
    run: async (t) => {
      // A card is open; Next turns the camera to the next part, and the NASA
      // model lands while that turn is running. Released just before Next, so
      // it lands a few hundred ms in; checked that it did land mid-turn.
      for (let attempt = 0; ; attempt++) {
        const page = await openPage(t, { size, motion: true });
        let release;
        const gate = new Promise((r) => { release = r; });
        await page.route('**/models/**', async (route) => { await gate; await route.continue(); });
        await page.click('#startBtn');
        await page.waitForFunction(() => window.App.state().screen === 'viewer' && window.App.has3d(), null, { timeout: 45000, polling: 50 });
        await atRest(page);
        await page.evaluate(() => window.App.openPart('orbiter'));
        await atRest(page);
        await page.evaluate(() => {
          window.__swap = null; let prev = null, moving = false;
          (function w() {
            const cur = window.App.three.camera.position.clone();
            if (window.App.state().model === 'nasa') { window.__swap = { at: performance.now(), moving }; return; }
            moving = !!prev && prev.distanceTo(cur) > 1e-4; prev = cur;
            requestAnimationFrame(w);
          })();
        });
        release();
        const t0 = await page.evaluate(() => { window.App.openPart('tank'); return performance.now(); });
        await page.waitForFunction(() => window.__swap, null, { timeout: 30000, polling: 50 });
        const sw = await page.evaluate(() => window.__swap);
        if (!(sw.at > t0 && sw.moving)) {
          assert(attempt < 3, 'the model never landed during the turn in 4 tries');
          await page.context().close();
          continue;
        }
        const problems = await viewAfterSwing(page, 'model arrived mid tour turn');
        if (problems.length) await t.shot('after-swap');
        assert(!problems.length, problems.join('\n'));
        return;
      }
    },
  })),
  ...[[390, 844], [768, 1024]].map((size) => ({
    name: `at ${size.join('x')} pinched right in, then right out, the shuttle stays findable and Next frames it again`,
    run: async (t) => {
      // A child pinches as far as it goes each way, then lets go.
      const page = await openPage(t, { size, motion: true, touch: true });
      await toShuttle(page);
      await atRest(page);
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
      const f = await page.evaluate(() => window.App.Layout.free);
      const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
      const pinch = async (a, b) => {
        await touch('touchStart', [[cx - a, cy], [cx + a, cy]]);
        for (let i = 1; i <= 10; i++) { const s = a + (b - a) * i / 10; await touch('touchMove', [[cx - s, cy], [cx + s, cy]]); await page.waitForTimeout(16); }
        await touch('touchEnd', [[cx + b, cy]]);
        await touch('touchEnd', []);
      };
      const dist = () => page.evaluate(() => { const c = window.App.three.controls; return { d: c.object.position.distanceTo(c.target), min: c.minDistance, max: c.maxDistance }; });
      const look = () => page.evaluate(() => {
        const th = window.App.three, fr = window.App.Layout.free, mid = th.controls.target.clone().project(th.camera);
        const x = (mid.x + 1) / 2 * innerWidth, y = (1 - mid.y) / 2 * innerHeight;
        return { inside: x >= fr.x && x <= fr.x + fr.w && y >= fr.y && y <= fr.y + fr.h, x: Math.round(x), y: Math.round(y), dots: window.App.Labels.visible.length };
      });
      const problems = [];
      let d;
      for (let i = 0; i < 25 && (d = await dist()).d > d.min + 0.5; i++) await pinch(20, 120);
      await atRest(page, 10); await settle(page);
      let r = await look();
      if (!r.inside || r.dots < 2) { problems.push(`pinched in: middle at ${r.x},${r.y} (in the space: ${r.inside}), ${r.dots} dots`); await t.shot('pinched-in'); }
      for (let i = 0; i < 25 && (d = await dist()).d < d.max - 0.5; i++) await pinch(120, 20);
      await atRest(page, 10); await settle(page);
      r = await look();
      if (!r.inside || r.dots < 2) { problems.push(`pinched out: middle at ${r.x},${r.y} (in the space: ${r.inside}), ${r.dots} dots`); await t.shot('pinched-out'); }
      for (let i = 0; i < 25 && (d = await dist()).d > d.min + 0.5; i++) await pinch(20, 120);
      await atRest(page);
      await tap(page, '#tourBtn');
      await atRest(page); await settle(page);
      problems.push(...await framingProblems(page, 'Next after pinching right in: '));
      assert(!problems.length, problems.join('; '));
    },
  })),
  {
    name: 'at 320x568 with motion on, the real shuttle arriving mid-swing still ends on that part\'s own view',
    run: async (t) => {
      // On a slow line the drawn 3D shuttle shows first. The child opens a
      // card, the stack swings, and the NASA model lands during the swing.
      const page = await modelDuringSwing(t, [320, 568], (p) => p.evaluate(() => window.App.openPart('engines')));
      const problems = await viewAfterSwing(page, 'model arrived mid-swing');
      if (problems.length) await t.shot('after-swap');
      assert(!problems.length, problems.join('\n'));
    },
  },
  {
    name: 'at 1280x800 zoomed right in, letting go keeps the shuttle and its dots on screen',
    run: async (t) => {
      // A child zooms all the way in (wheel or trackpad pinch). The gentle
      // refit after letting go must not slide the view off to a blank wall.
      const page = await openPage(t, { size: [1280, 800], motion: true });
      await toShuttle(page);
      await atRest(page);
      await page.mouse.move(380, 320);
      const atLimit = () => page.evaluate(() => { const c = window.App.three.controls; return c.object.position.distanceTo(c.target) < c.minDistance + 0.5; });
      for (let i = 0; i < 80 && !(await atLimit()); i++) { await page.mouse.wheel(0, -300); await settle(page); }
      await atRest(page, 10);
      await settle(page);
      const s = await page.evaluate(() => ({ dx: window.App.three.shift.dx, dy: window.App.three.shift.dy, dots: window.App.Labels.visible.length }));
      const problems = [];
      if (Math.hypot(s.dx, s.dy) > 1280) problems.push(`the view slid ${Math.round(s.dx)},${Math.round(s.dy)} px off the middle`);
      if (s.dots < 2) problems.push(`only ${s.dots} dots left on screen`);
      if (problems.length) await t.shot('zoomed-in');
      assert(!problems.length, problems.join('; '));
    },
  },
  {
    name: 'with motion on, after a hand turn the shuttle glides back into the middle',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, motion: true });
      await toShuttle(page);
      await atRest(page);
      const f0 = await modelFrame(page);
      const cx = f0.free.x + f0.free.w / 2, cy = f0.free.y + f0.free.h / 2;
      // Record the slide on every frame from the moment the finger lifts.
      await page.evaluate(() => {
        window.__slides = [];
        (function rec() { const s = window.App.three.shift; window.__slides.push([s.dx, s.dy]); if (window.__slides.length < 400) requestAnimationFrame(rec); })();
      });
      await page.mouse.move(cx, cy); await page.mouse.down();
      await page.mouse.move(cx + 170, cy + 90, { steps: 12 }); await page.mouse.up();
      await atRest(page, 10);
      await settle(page);
      const slides = await page.evaluate(() => window.__slides);
      // Distinct in-between slides show it glided rather than jumped.
      let steps = 0;
      for (let i = 1; i < slides.length; i++) if (Math.hypot(slides[i][0] - slides[i - 1][0], slides[i][1] - slides[i - 1][1]) > 0.3) steps++;
      const { free, model } = await modelFrame(page);
      const off = Math.hypot(model.x + model.w / 2 - cx, model.y + model.h / 2 - cy) / Math.min(free.w, free.h);
      const problems = await framingProblems(page, 'after the glide: ');
      if (steps < 4) problems.push('the refit jumped instead of gliding (' + steps + ' moving frames)');
      if (off > 0.06) problems.push('the middle is ' + (off * 100).toFixed(0) + '% of the space away after the glide');
      if (problems.length) await t.shot('after-glide');
      assert(!problems.length, problems.join('; '));
    },
  },
  {
    name: 'at 320x568 with motion on, a card that swings the stack still shows that part\'s own view',
    run: async (t) => {
      const page = await openPage(t, { size: [320, 568], motion: true });
      await toShuttle(page);
      await atRest(page);
      const problems = [];
      await tap(page, '#tourBtn');
      problems.push(...await viewAfterSwing(page, 'first card'));
      if (problems.length) await t.shot('first-card');
      await tap(page, '#nextBtn'); await atRest(page);
      await tap(page, '#nextBtn'); await atRest(page);
      await tap(page, '#backBtn'); await atRest(page);
      await tap(page, '#tourBtn'); // the tour carries on at the engines, with a swing
      const again = await viewAfterSwing(page, 'card after Back');
      if (again.length) await t.shot('card-after-back');
      problems.push(...again);
      assert(!problems.length, problems.join('\n'));
    },
  },
  {
    name: 'at 320x568 with motion on, Back and Next tapped during the swing leave the shuttle framed',
    run: async (t) => {
      const page = await openPage(t, { size: [320, 568], motion: true });
      await toShuttle(page);
      await atRest(page);
      await tap(page, '#tourBtn'); await atRest(page);
      await page.waitForTimeout(850); // clear of the flurry
      // A child taps again while the stack is still swinging. Raw taps, each
      // more than 40 px from the one before so the tap rule lets them through,
      // and each sent while the swing is still running.
      const box = async (sel) => page.locator(sel).boundingBox();
      const turning = () => page.evaluate(() => !!window.App.three.turning);
      const back = await box('#backBtn');
      const backPt = [back.x + 8, back.y + 8];
      await page.mouse.click(...backPt); // closes the card: the stack swings upright
      await page.waitForFunction(() => window.App.three.turning, null, { timeout: 5000, polling: 'raf' });
      const tour = await box('#tourBtn');
      const tourPt = [tour.x + tour.width - 8, tour.y + tour.height - 6];
      assert(Math.hypot(tourPt[0] - backPt[0], tourPt[1] - backPt[1]) > 40, 'the two tap spots are more than 40 px apart');
      assert(await turning(), 'still swinging when Next is tapped');
      await page.mouse.click(...tourPt); // opens a card mid-swing: the swing turns back
      assert((await state(page)).card === 'tank', 'Next mid-swing opened the next card: ' + (await state(page)).card);
      await page.waitForFunction(() => window.App.three.turning, null, { timeout: 5000, polling: 'raf' });
      const back2 = await box('#backBtn');
      const back2Pt = [back2.x + 8, back2.y + 8];
      assert(Math.hypot(back2Pt[0] - tourPt[0], back2Pt[1] - tourPt[1]) > 40, 'Back is more than 40 px from the Next tap');
      assert(await turning(), 'still swinging when Back is tapped');
      await page.mouse.click(...back2Pt);
      assert((await state(page)).card === null, 'Back mid-swing closed the card');
      await atRest(page);
      await settle(page);
      const problems = (await framingProblems(page, 'after Back, Next, Back mid-swing: ')).concat(await layoutProblems(page));
      if (problems.length) await t.shot('after');
      assert(await page.evaluate(() => window.App.three.upright) === true, 'upright again with no card');
      assert(!problems.length, problems.join('; '));
    },
  },
  {
    name: 'a pinch that ends one finger at a time is not refitted while a finger is still down',
    run: async (t) => {
      // Children often lift one finger of a pinch first. The shuttle must not
      // slide or change size by itself while the other finger is still on it.
      const page = await openPage(t, { size: PHONE, motion: true, touch: true });
      await toShuttle(page);
      await atRest(page);
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
      await touch('touchStart', [[195, 380], [195, 460]]);
      for (let i = 1; i <= 10; i++) { await touch('touchMove', [[195, 380 - i * 10], [195, 460 + i * 10]]); await page.waitForTimeout(16); }
      await atRest(page);
      await touch('touchEnd', [[195, 280]]); // one finger up, the other still down
      const before = await page.evaluate(() => ({ s: { ...window.App.three.shift }, d: window.App.three.camera.position.distanceTo(window.App.three.controls.target) }));
      // Nothing should move: wait for a change, and expect none within 2 s.
      const changed = await page.waitForFunction((b) => {
        const th = window.App.three, d = th.camera.position.distanceTo(th.controls.target);
        return Math.abs(th.shift.dx - b.s.dx) > 1 || Math.abs(th.shift.dy - b.s.dy) > 1 || Math.abs(d - b.d) > b.d * 0.01;
      }, before, { timeout: 2000, polling: 'raf' }).then(() => true, () => false);
      if (changed) await t.shot('refit-under-finger');
      await touch('touchEnd', []);
      assert(!changed, 'the shuttle was refitted while one finger was still on the screen');
    },
  },
];

export default [
  ...motionTests,
  {
    name: 'at 320x568 the stack turns smoothly when the card opens and closes',
    run: async (t) => {
      const page = await openPage(t, { size: [320, 568], motion: true });
      await toShuttle(page);
      assert(await page.evaluate(() => window.App.three.upright) === true, 'upright with no card');
      await page.evaluate(() => { window.__turnSeen = false; (function watch() { if (window.App.three.turning) window.__turnSeen = true; requestAnimationFrame(watch); })(); });
      await tap(page, '#tourBtn');
      await page.waitForFunction(() => window.__turnSeen && !window.App.three.turning, null, { timeout: 10000 });
      assert(await page.evaluate(() => window.App.three.upright) === false, 'lying down above the card');
      await settle(page);
      let problems = await framingProblems(page, 'card open: ');
      await tap(page, '#foldBtn'); await settle(page);
      assert(await page.evaluate(() => window.App.three.upright) === false, 'folding keeps the same way up');
      await tap(page, '#foldBtn');
      await page.evaluate(() => { window.__turnSeen = false; });
      await tap(page, '#backBtn');
      await page.waitForFunction(() => window.__turnSeen && !window.App.three.turning, null, { timeout: 10000 });
      await settle(page);
      problems = problems.concat(await framingProblems(page, 'after back: '));
      assert(await page.evaluate(() => window.App.three.upright) === true, 'upright again');
      assert(!problems.length, problems.join('; '));
    },
  },
  ...SIZES.map((size) => ({
    name: `the stack keeps the same way up through the tour at ${size.join('x')}`,
    quick: size[0] === 390,
    run: steadyThroughTour(size),
  })),
  { name: 'turning by hand keeps the shuttle near the middle at 390x844', run: handTurn(PHONE, false) },
  { name: 'turning by hand with a card open keeps the shuttle near the middle at 1280x800', run: handTurn([1280, 800], true) },
  { name: 'turning by hand with a card open keeps the shuttle near the middle at 320x568', run: handTurn([320, 568], true) },
  ...SIZES.map((size) => ({
    name: `every part's view fills and centres the space left over at ${size.join('x')}`,
    quick: size[0] === 390,
    run: filledAtSize(size),
  })),
  ...SIZES.map((size) => ({
    name: `nothing overlaps at ${size.join('x')}`,
    quick: size[0] === 390,
    run: atSize(size),
  })),
  ...SIZES.map((size) => ({
    name: `the shuttle stays framed through the tour and folding at ${size.join('x')}`,
    quick: size[0] === 390,
    run: framedAtSize(size),
  })),
  {
    name: 'turning the phone with a card open keeps the shuttle framed and nothing overlapping',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE });
      await toShuttle(page);
      const problems = [];
      const note = async (what) => {
        const v = page.viewportSize();
        await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h && window.App.Layout.free, [v.width, v.height], { timeout: 10000 });
        await settle(page);
        problems.push(...await framingProblems(page, what + ': '));
        for (const p of await layoutProblems(page)) problems.push(`${what}: ${p}`);
      };
      const turn = (w, h) => page.setViewportSize({ width: w, height: h });
      await tap(page, '#tourBtn'); await tap(page, '#nextBtn');
      await note('portrait, tank card');
      await turn(844, 390); await note('sideways, tank card');
      await turn(390, 844); await note('portrait again');
      await tap(page, '#foldBtn');
      await turn(844, 390); await note('sideways, folded');
      await tap(page, '#foldBtn'); await note('sideways, unfolded');
      if (problems.length) await t.shot('sideways-unfolded');
      await tap(page, '#backBtn'); await note('sideways, after back');
      assert(!problems.length, problems.slice(0, 6).join('\n') + (problems.length > 6 ? `\n...and ${problems.length - 6} more` : ''));
    },
  },
];
