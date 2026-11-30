// The main path: Start, welcome sign, then the 3D shuttle.
import { createRequire } from 'node:module';
import { openPage, toShuttle, state, waitFor, assert, settle, litFraction, layoutProblems, framingProblems, atRest, viewCheck, SIZES, PHONE, LAPTOP, tap } from './lib/helpers.mjs';
const sharp = createRequire(import.meta.url)('sharp');

async function main(t, size) {
  const page = await openPage(t, { size, test: { welcomeMin: 1200 } });
  assert(await page.title() === 'Space Shuttle', 'title is "' + (await page.title()) + '"');
  assert((await state(page)).screen === 'start', 'starts on the start screen');
  // Nothing heavy before Start.
  const early = page.server.requests.filter((p) => /lib\/|models\//.test(p));
  assert(early.length === 0, 'loaded before Start: ' + early.join(', '));
  await t.shot('start');
  await page.click('#startBtn');
  await waitFor(page, () => window.App.state().screen === 'welcome');
  assert(await page.isVisible('text=Welcome Luca'), 'welcome sign shows "Welcome Luca"');
  await t.shot('welcome');
  await toShuttle(page);
  const s = await state(page);
  assert(s.mode === '3d' && s.model === 'nasa', 'NASA model shown, got ' + JSON.stringify(s));
  const lit = await litFraction(page, sharp);
  assert(lit > 0.03, 'the shuttle is drawn (lit ' + lit.toFixed(3) + ')');
  const dots = await page.locator('#labels .dot:visible').count();
  assert(dots >= 4, 'at least 4 dots visible, got ' + dots);
  assert(await page.isVisible('#credit') && (await page.textContent('#credit')).trim() === '3D model: NASA', 'model credit shown');
  assert(await page.locator('#credit a').count() === 0, 'the credit is not a link a child could follow');
  const problems = await layoutProblems(page);
  assert(!problems.length, problems.join('; '));
  await t.shot('shuttle');
  assert(!page.errors.length, 'page errors: ' + page.errors.join(' | '));
}

// A child's finger drifts between two quick taps on the green button. Any
// second tap within 39 px of the first, in any direction, 250 ms later, is
// part of the same flurry: the card stays open (Back has appeared next to
// where the finger was). The page measures where the finger landed
// (pointerdown), so the browser nudging the click doesn't matter.
function driftEveryWay(size) {
  return async (t) => {
    const page = await openPage(t, { size, touch: true, motion: true });
    await toShuttle(page);
    await atRest(page);
    const problems = [];
    for (const [way, ux, uy] of [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]]) {
      for (const d of [12, 39]) {
        await page.evaluate(() => window.App.closeCard());
        await page.waitForTimeout(850); // clear of the last tap's flurry
        const b = await page.locator('#tourBtn').boundingBox();
        const x = b.x + b.width / 2, y = b.y + b.height / 2;
        await page.touchscreen.tap(x, y);
        await waitFor(page, () => window.App.state().card !== null, null, 5000);
        const first = (await state(page)).card;
        await page.waitForTimeout(250); // a quick second tap is the behaviour under test
        await page.touchscreen.tap(x + ux * d, y + uy * d);
        await settle(page);
        const second = (await state(page)).card;
        if (second !== first) { problems.push(`${way} ${d} px: ${first} card became ${second}`); await t.shot(`drift-${way}-${d}`); }
      }
    }
    assert(!problems.length, 'a drifting second tap changed the card: ' + problems.join('; '));
  };
}

export default [
  { name: 'start, welcome, shuttle at 390x844', quick: true, run: (t) => main(t, PHONE) },
  { name: 'start, welcome, shuttle at 1280x800', run: (t) => main(t, LAPTOP) },
  ...SIZES.filter((s) => !['390,844', '1280,800'].includes(s.join())).map((size) => ({
    name: `shuttle shows at ${size.join('x')}`,
    run: async (t) => {
      const page = await openPage(t, { size });
      await toShuttle(page);
      const s = await state(page);
      assert(s.mode === '3d' && s.model === 'nasa', JSON.stringify(s));
      await t.shot('shuttle');
    },
  })),
  {
    name: 'turn with a drag and zoom with the wheel',
    quick: true,
    run: async (t) => {
      const page = await openPage(t, { size: PHONE });
      await toShuttle(page);
      const before = await page.evaluate(() => window.App.three.camera.position.toArray());
      await page.mouse.move(200, 300); await page.mouse.down();
      await page.mouse.move(260, 320, { steps: 8 }); await page.mouse.up();
      await waitFor(page, (b) => window.App.three.camera.position.distanceTo(new THREE.Vector3(...b)) > 1, before);
      const d0 = await page.evaluate(() => window.App.three.camera.position.distanceTo(window.App.three.controls.target));
      await page.mouse.move(200, 300);
      await page.mouse.wheel(0, -400);
      await waitFor(page, (d) => window.App.three.camera.position.distanceTo(window.App.three.controls.target) < d - 0.5, d0);
      assert((await state(page)).card === null, 'a drag does not open a card');
    },
  },
  {
    name: 'two quick taps on Start still show the welcome sign',
    quick: true,
    run: async (t) => {
      // A child taps Start twice. The second tap must not skip "Welcome Luca".
      const page = await openPage(t, { size: PHONE, touch: true, test: { welcomeMin: 2500 } });
      const b = await page.locator('#startBtn').boundingBox();
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await waitFor(page, () => window.App.state().screen !== 'start');
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await settle(page).catch(() => {});
      const s = await state(page);
      if (s.screen !== 'welcome') await t.shot('after-second-tap');
      assert(s.screen === 'welcome', 'a second tap on Start skipped the welcome sign: screen is ' + s.screen);
      await toShuttle(page);
      const problems = await framingProblems(page);
      if (problems.length) await t.shot('framing');
      assert(!problems.length, problems.join('; '));
    },
  },
  ...SIZES.map((size) => ({
    name: `two quick taps on the green Next keep the card open at ${size.join('x')}`,
    quick: size[0] === 390,
    run: async (t) => {
      // A child taps the big green button twice. The red Back button must not
      // appear under the finger, or the second tap closes the card at once.
      const page = await openPage(t, { size, touch: true });
      await toShuttle(page);
      const b = await page.locator('#tourBtn').boundingBox();
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      await page.touchscreen.tap(x, y);
      await waitFor(page, () => window.App.state().card === 'orbiter');
      const back = await page.locator('#backBtn').boundingBox();
      await page.waitForTimeout(250); // a quick second tap is the behaviour under test
      await page.touchscreen.tap(x, y);
      await settle(page);
      const s = await state(page);
      if (!s.card) await t.shot('card-closed');
      assert(s.card, `the second tap closed the card (green Next was ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)}; red Back is ${Math.round(back.x)},${Math.round(back.y)} ${Math.round(back.width)}x${Math.round(back.height)})`);
    },
  })),
  ...SIZES.map((size) => ({
    name: `a second tap a little above the green Next, on the red Back, keeps the card open at ${size.join('x')}`,
    run: async (t) => {
      // A child's finger drifts a few px between two quick taps. The first
      // lands near the top of green Next; Back appears there, reaching higher.
      // The second tap, 6 px higher, is on Back but outside where Next was.
      const page = await openPage(t, { size, touch: true, motion: true });
      await toShuttle(page);
      await atRest(page);
      const b = await page.locator('#tourBtn').boundingBox();
      const x = b.x + b.width / 2, y = b.y + 3;
      await page.touchscreen.tap(x, y);
      await waitFor(page, () => window.App.state().card === 'orbiter');
      const onBack = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!(e && e.closest('#backBtn')); }, [x, y - 6]);
      assert(onBack, 'the test expects red Back under the second tap; the buttons have moved, so recheck this test');
      await page.waitForTimeout(250); // a quick second tap is the behaviour under test
      await page.touchscreen.tap(x, y - 6);
      await settle(page);
      const s = await state(page);
      if (!s.card) await t.shot('card-closed');
      assert(s.card, `a second tap 6 px above the first, 250 ms later, closed the card (green Next was ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)}; the tap at ${Math.round(x)},${Math.round(y - 6)} landed on red Back)`);
    },
  })),
  {
    name: 'a deliberate tap on Back 900 ms after Next, at the same spot, closes the card',
    quick: true,
    run: async (t) => {
      // The guard against a double tap must not swallow a tap the child meant.
      const page = await openPage(t, { size: PHONE, touch: true, motion: true });
      await toShuttle(page);
      const b = await page.locator('#tourBtn').boundingBox();
      await page.touchscreen.tap(b.x + b.width / 2, b.y + 4);
      await waitFor(page, () => window.App.state().card === 'orbiter');
      const onBack = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!(e && e.closest('#backBtn')); }, [b.x + b.width / 2, b.y + 4]);
      assert(onBack, 'the test expects red Back where green Next was; the buttons have moved, so recheck this test');
      await page.waitForTimeout(900); // longer than the flurry gap, on purpose
      await page.touchscreen.tap(b.x + b.width / 2, b.y + 4);
      await settle(page);
      assert((await state(page)).card === null, 'a tap on Back 900 ms later was swallowed: card ' + (await state(page)).card);
    },
  },
  {
    name: 'two quick taps on Next inside a card step the tour once',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, touch: true });
      await toShuttle(page);
      await tap(page, '#tourBtn');
      await page.waitForTimeout(900); // clear of the first tap's flurry
      const b = await page.locator('#nextBtn').boundingBox();
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await page.waitForTimeout(250); // a quick second tap is the behaviour under test
      await page.touchscreen.tap(b.x + b.width / 2 + 3, b.y + b.height / 2);
      await settle(page);
      const c = (await state(page)).card;
      assert(c === 'tank', 'a double tap on Next went from the orbiter to ' + c);
    },
  },
  {
    name: 'zoomed right in or right out, Next shows the whole shuttle again',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE });
      await toShuttle(page);
      const dist = () => page.evaluate(() => {
        const c = window.App.three.controls;
        return { d: c.object.position.distanceTo(c.target), min: c.minDistance, max: c.maxDistance };
      });
      await page.mouse.move(20, 700);
      let d = await dist();
      for (let i = 0; i < 120 && (d = await dist()).d > d.min + 0.5; i++) { await page.mouse.wheel(0, -500); await settle(page); }
      await page.mouse.move(100, 400); await page.mouse.down(); await page.mouse.move(300, 200, { steps: 10 }); await page.mouse.up();
      d = await dist();
      assert(d.d >= d.min - 0.01, 'zoomed in past the limit: ' + JSON.stringify(d));
      await t.shot('zoomed-in');
      await tap(page, '#tourBtn');
      await settle(page);
      let problems = await framingProblems(page, 'after Next from zoomed in: ');
      await tap(page, '#backBtn');
      // Scroll over empty sky at the edge: a name under the pointer swallows the wheel (see labels).
      await page.mouse.move(20, 700);
      // Keep scrolling out until the limit stops it.
      for (let i = 0; i < 120 && (d = await dist()).d < d.max - 0.5; i++) { await page.mouse.wheel(0, 500); await settle(page); }
      d = await dist();
      assert(d.d > d.max - 0.5, 'could not reach the zoom-out limit: ' + JSON.stringify(d));
      assert(d.d <= d.max + 0.01, 'zoomed out past the limit: ' + JSON.stringify(d));
      const sharp = createRequire(import.meta.url)('sharp');
      const lit = await litFraction(page, sharp);
      assert(lit > 0.01, 'zoomed right out, the shuttle is still there to see (lit ' + lit.toFixed(3) + ')');
      await tap(page, '#tourBtn');
      await settle(page);
      problems = problems.concat(await framingProblems(page, 'after Next from zoomed out: '));
      assert(!problems.length, problems.join('; '));
    },
  },
  { name: 'a second tap up to 39 px away in any direction keeps the card at 844x390', run: driftEveryWay([844, 390]) },
  { name: 'a second tap up to 39 px away in any direction keeps the card at 360x640', run: driftEveryWay([360, 640]) },
  ...[PHONE, [568, 320], [360, 640], [768, 1024]].map((size) => ({
    name: `tapping Start over and over at one spot ends on the shuttle with no card open at ${size.join('x')}`,
    run: async (t) => {
      // Only the first tap of a flurry counts (the parent's decision), timed
      // from each lift. A child keeps tapping where Start was: the first tap
      // shows the welcome sign, the sign moves on to the shuttle by itself,
      // and the taps after that, still in the same flurry, must not open
      // whichever dot is under the finger. The lifts' own timestamps
      // (pointerup) are logged in the page. On a loaded machine
      // the test can fall behind (a tap waits on the busy page) and leave a gap
      // over 800 ms, which the rule rightly counts as a new tap: such a run
      // says nothing, so it is tried again.
      for (let attempt = 0; ; attempt++) {
        const page = await openPage(t, { size, touch: true, motion: true, test: { welcomeMin: 2500 }, init: () => {
          window.__taps = [];
          document.addEventListener('pointerup', (e) => { const st = window.App && window.App.st; window.__taps.push({ t: e.timeStamp, screen: st ? st.screen + (st.card ? ':' + st.card : '') : '?' }); }, true);
        } });
        const b = await page.locator('#startBtn').boundingBox();
        const x = b.x + b.width / 2, y = b.y + b.height / 2;
        for (let i = 0; i < 14; i++) {
          await page.touchscreen.tap(x + (i % 2) * 4, y);
          await page.waitForTimeout(300); // a flurry: taps 300 ms apart
        }
        await waitFor(page, () => window.App.state().screen === 'viewer');
        await settle(page);
        const taps = await page.evaluate(() => window.__taps);
        const gap = Math.max(...taps.slice(1).map((p, i) => p.t - taps[i].t));
        if (gap >= 750) {
          assert(attempt < 3, `the test could not keep its taps under 800 ms apart (largest gap ${Math.round(gap)} ms) in 4 tries`);
          await page.context().close();
          continue;
        }
        const s = await state(page);
        if (s.card) await t.shot('card-opened');
        assert(!s.card, `the mashing opened the ${s.card} card (screens seen: ${[...new Set(taps.map((p) => p.screen))].join(' > ')}; largest gap ${Math.round(gap)} ms)`);
        return;
      }
    },
  })),
  ...[PHONE, [568, 320]].map((size) => ({
    name: `a finger down on the welcome sign as it moves on to the shuttle still counts in the flurry at ${size.join('x')}`,
    run: async (t) => {
      // A child mashing Start holds each tap for a moment. If the welcome sign
      // moves on to the shuttle while the finger is down, that tap lands on
      // neither screen's handler. It is still a tap in the flurry: the next
      // one, under 800 ms later at the same spot, must not open a card.
      // The spot is over a dot, found first on a page of its own.
      let spot;
      {
        const p0 = await openPage(t, { size, touch: true });
        await toShuttle(p0);
        spot = await p0.evaluate(() => { const v = window.App.Labels.visible[0]; return [v.x, v.y, v.id]; });
        await p0.context().close();
      }
      for (let attempt = 0; ; attempt++) {
        const page = await openPage(t, { size, touch: true, test: { welcomeMin: 60000, welcomeMax: 60000 }, init: () => {
          window.__downs = [];
          document.addEventListener('pointerdown', (e) => window.__downs.push(e.timeStamp), true);
        } });
        const cdp = await page.context().newCDPSession(page);
        const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
        await tap(page, '#startBtn');
        await waitFor(page, () => window.App.state().screen === 'welcome' && window.App.has3d(), null, 45000);
        await page.waitForTimeout(850); // clear of the Start tap
        await touch('touchStart', [[spot[0], spot[1]]]);
        // The sign moves on under the finger, as its timer does (synchronous).
        assert(await page.evaluate(() => { window.App.green(); return window.App.state().screen; }) === 'viewer', 'the sign moved on to the shuttle');
        await touch('touchEnd', []);
        await page.waitForTimeout(100);
        await page.touchscreen.tap(spot[0] + 2, spot[1]);
        await settle(page);
        const downs = await page.evaluate(() => window.__downs);
        const gap = downs[downs.length - 1] - downs[downs.length - 2];
        if (gap >= 750) {
          assert(attempt < 3, `the test could not keep the two taps under 800 ms apart (gap ${Math.round(gap)} ms) in 4 tries`);
          await page.context().close();
          continue;
        }
        const s = await state(page);
        if (s.card) await t.shot('card-opened');
        assert(!s.card, `a tap ${Math.round(gap)} ms after the one held across the change to the shuttle opened the ${s.card} card`);
        return;
      }
    },
  })),
  {
    name: 'a long press on Next counts once, and a two-finger tap or a press dragged off Next swallows nothing',
    run: async (t) => {
      // Taps are timed from the lift (the parent's decision). A long press
      // counts once, at its lift, and a tap 300 ms after that lift is part of
      // the same flurry. A two-finger tap or a press dragged off the button is
      // not a tap: it counts for nothing and swallows nothing.
      // The page logs each one-finger lift (the taps the rule times), so the
      // "swallows nothing" checks can assert the gap from the last real tap.
      const page = await openPage(t, { size: PHONE, touch: true, init: () => {
        window.__single = []; let down = 0, most = 0;
        document.addEventListener('pointerdown', () => { down++; most = Math.max(most, down); }, true);
        document.addEventListener('pointerup', (e) => { down = Math.max(0, down - 1); if (!down) { if (most === 1) window.__single.push(e.timeStamp); most = 0; } }, true);
        document.addEventListener('pointercancel', () => { down = Math.max(0, down - 1); if (!down) most = 0; }, true);
      } });
      await toShuttle(page);
      await tap(page, '#tourBtn');
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
      const b = await page.locator('#nextBtn').boundingBox();
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      const card = async () => { await settle(page); return (await state(page)).card; };
      // Gap from the one-finger lift before the last one to the last one.
      const lastGap = async () => { const s = await page.evaluate(() => window.__single); return s[s.length - 1] - s[s.length - 2]; };
      await page.waitForTimeout(850);
      await touch('touchStart', [[x, y]]); await page.waitForTimeout(1300); await touch('touchEnd', []);
      assert(await card() === 'tank', 'a 1.3 s press on Next stepped once: ' + await card());
      await page.waitForTimeout(300);
      await page.touchscreen.tap(x, y);
      assert(await card() === 'tank', 'a tap 300 ms after a long press on Next counted: ' + await card());
      await page.waitForTimeout(850);
      await touch('touchStart', [[x - 20, y], [x + 20, y]]); await page.waitForTimeout(80); await touch('touchEnd', []);
      assert(await card() === 'tank', 'a two-finger tap on Next stepped the tour: ' + await card());
      await page.waitForTimeout(300);
      await page.touchscreen.tap(x, y);
      const g1 = await lastGap();
      assert(g1 >= 800, `the tap after the two-finger tap was only ${Math.round(g1)} ms after the last real tap, so this check tests nothing`);
      assert(await card() === 'boosters', `a two-finger tap swallowed the next tap on Next (${Math.round(g1)} ms after the last real tap): ` + await card());
      await page.waitForTimeout(850);
      const f = await page.evaluate(() => window.App.Layout.free);
      await touch('touchStart', [[x, y]]);
      for (let i = 1; i <= 8; i++) { await touch('touchMove', [[x + (f.x + f.w / 2 - x) * i / 8, y + (f.y + f.h / 2 - y) * i / 8]]); await page.waitForTimeout(16); }
      await touch('touchEnd', []);
      const dragEnd = await page.evaluate(() => performance.now()); // the page's clock just after the lift
      assert(await card() === 'boosters', 'a press dragged off Next stepped the tour: ' + await card());
      await page.waitForTimeout(200);
      await page.touchscreen.tap(x, y);
      // The drag ends without a tap (the browser cancels it as a pan), so time
      // the next tap from the drag's end, and from the last real tap.
      const s2 = await page.evaluate(() => window.__single);
      const afterDrag = s2[s2.length - 1] - dragEnd, fromTap = s2[s2.length - 1] - s2[s2.length - 2];
      assert(afterDrag < 800 && fromTap >= 800, `the tap after the drag came ${Math.round(afterDrag)} ms after the drag and ${Math.round(fromTap)} ms after the last real tap; this check needs under and over 800 ms`);
      assert(await card() === 'engines', `a press dragged off Next swallowed the next tap on Next (${Math.round(afterDrag)} ms after the drag): ` + await card());
    },
  },
  {
    name: 'after a long flurry of taps on Next, the next tap still counts',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, touch: true });
      await toShuttle(page);
      await tap(page, '#tourBtn');
      await page.waitForTimeout(850); // clear of the first tap's flurry
      const b = await page.locator('#nextBtn').boundingBox();
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      for (let i = 0; i < 20; i++) { await page.touchscreen.tap(x + ((i * 7) % 30) - 15, y + ((i * 5) % 20) - 10); await page.waitForTimeout(200); }
      assert((await state(page)).card === 'tank', 'a 4 s flurry on Next stepped more than once: ' + (await state(page)).card);
      await page.waitForTimeout(850); // the child stops, then taps once
      await page.touchscreen.tap(x, y);
      await settle(page);
      assert((await state(page)).card === 'boosters', 'after the flurry a single tap on Next was swallowed: ' + (await state(page)).card);
    },
  },
  {
    name: 'after a pinch, Next and a tap on a dot still work',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, touch: true, motion: true });
      await toShuttle(page);
      await atRest(page);
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
      const pinch = async (a, b) => {
        await touch('touchStart', [[195, 400 - a], [195, 400 + a]]);
        for (let i = 1; i <= 8; i++) { const s = a + (b - a) * i / 8; await touch('touchMove', [[195, 400 - s], [195, 400 + s]]); await page.waitForTimeout(16); }
        await touch('touchEnd', [[195, 400 + b]]); // one finger lifts first
        await touch('touchEnd', []);
      };
      await pinch(30, 90);
      await atRest(page);
      await tap(page, '#tourBtn');
      await waitFor(page, () => window.App.state().card === 'orbiter', null, 5000);
      await atRest(page);
      await pinch(90, 40);
      await atRest(page);
      await page.waitForTimeout(850); // clear of the last tap's flurry
      const d = await page.evaluate(() => window.App.Labels.visible.find((v) => v.id !== window.App.state().card) || null);
      assert(d, 'a dot other than the open card shows after the pinch');
      await page.touchscreen.tap(d.x, d.y);
      await settle(page);
      const c = (await state(page)).card;
      if (c !== d.id) await t.shot('after-pinch');
      assert(c === d.id, `after a pinch a tap on the ${d.id} dot gave ${c}`);
    },
  },
  {
    name: 'Next then a quick tap on Read to me reads the new card',
    run: async (t) => {
      // The guard must not swallow a different button the child clearly meant.
      const page = await openPage(t, { size: PHONE, touch: true, motion: true, init: () => {
        window.__spoken = [];
        try { speechSynthesis.speak = function (u) { if (u.text.trim()) window.__spoken.push(u.text); }; } catch (e) {}
      } });
      await toShuttle(page);
      await tap(page, '#tourBtn');
      await page.waitForTimeout(850);
      const n = await page.locator('#nextBtn').boundingBox();
      await page.touchscreen.tap(n.x + n.width / 2, n.y + n.height / 2);
      await waitFor(page, () => window.App.state().card === 'tank', null, 5000);
      await page.waitForTimeout(400);
      const r = await page.locator('#readBtn').boundingBox();
      assert(Math.hypot(r.x + r.width / 2 - (n.x + n.width / 2), r.y + r.height / 2 - (n.y + n.height / 2)) > 40, 'the Read tap is more than 40 px from the Next tap');
      await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
      const spoken = await page.evaluate(() => window.__spoken);
      assert(spoken.length === 1 && /External Tank/.test(spoken[0]), 'Read to me 400 ms after Next read: ' + JSON.stringify(spoken));
    },
  },
  {
    name: 'two quick taps far apart on the same button count once',
    run: async (t) => {
      // Same button within 800 ms is ignored wherever on it the finger lands
      // (the parent's decision), even more than 40 px from the first tap.
      const page = await openPage(t, { size: PHONE, touch: true });
      await toShuttle(page);
      await tap(page, '#tourBtn');
      await page.waitForTimeout(900);
      const b = await page.locator('#nextBtn').boundingBox();
      const a = [b.x + 6, b.y + b.height / 2], c = [b.x + b.width - 6, b.y + b.height / 2];
      assert(c[0] - a[0] > 40, 'the two spots are more than 40 px apart: ' + (c[0] - a[0]));
      await page.touchscreen.tap(...a);
      await page.waitForTimeout(250);
      await page.touchscreen.tap(...c);
      await settle(page);
      assert((await state(page)).card === 'tank', 'two quick taps on Next went to ' + (await state(page)).card);
    },
  },
  {
    name: 'a quick tap on a different button far away still counts',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, touch: true });
      await toShuttle(page);
      await tap(page, '#tourBtn');
      await page.waitForTimeout(900);
      const n = await page.locator('#nextBtn').boundingBox();
      const f = await page.locator('#foldBtn').boundingBox();
      const a = [n.x + n.width / 2, n.y + n.height / 2], c = [f.x + f.width / 2, f.y + f.height / 2];
      await page.touchscreen.tap(...a);
      await page.waitForTimeout(250);
      // The card is now the tank; the fold button is far from the Next tap.
      const f2 = await page.locator('#foldBtn').boundingBox();
      const c2 = [f2.x + f2.width / 2, f2.y + f2.height / 2];
      assert(Math.hypot(c2[0] - a[0], c2[1] - a[1]) > 40, 'fold is far from Next');
      await page.touchscreen.tap(...c2);
      await settle(page);
      const s = await state(page);
      assert(s.card === 'tank' && s.folded, 'the fold tap 250 ms after Next counted: ' + JSON.stringify(s));
      void c;
    },
  },
  {
    name: 'after turning the shuttle by hand, the real model arriving leaves the view alone',
    run: async (t) => {
      // On a slow line the real model can arrive long after the child has
      // turned the shuttle by hand with a card open. The camera stays theirs.
      const page = await openPage(t, { size: PHONE, motion: true });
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
      await page.mouse.move(cx + 120, cy + 20, { steps: 8 }); await page.mouse.up();
      await atRest(page, 10);
      const dirBefore = await page.evaluate(() => { const th = window.App.three; return th.camera.position.clone().sub(th.controls.target).normalize().toArray(); });
      release();
      await page.waitForFunction(() => window.App.state().model === 'nasa', null, { timeout: 30000, polling: 50 });
      await atRest(page);
      const angle = await page.evaluate((b) => { const th = window.App.three; return th.camera.position.clone().sub(th.controls.target).normalize().angleTo(new THREE.Vector3(...b)) * 180 / Math.PI; }, dirBefore);
      assert(angle < 3, `the real model arriving turned the camera ${angle.toFixed(0)} degrees away from where the child left it`);
    },
  },

  {
    name: 'the first tap on a dot a second after the shuttle appears opens its card',
    run: async (t) => {
      // A deliberate first tap on a dot opens its card.
      const page = await openPage(t, { size: PHONE, touch: true, motion: true, test: { welcomeMin: 2500 } });
      await page.click('#startBtn');
      await waitFor(page, () => window.App.state().screen === 'viewer' && window.App.st.viewerShownAt && window.App.Labels.visible.length > 0);
      await page.waitForFunction(() => performance.now() - window.App.st.viewerShownAt >= 1000, null, { polling: 'raf' });
      const d = await page.evaluate(() => window.App.Labels.visible[0]);
      await page.touchscreen.tap(d.x, d.y);
      await settle(page);
      const c = (await state(page)).card;
      if (c !== d.id) await t.shot('first-tap');
      assert(c === d.id, `a tap on the ${d.id} dot 1 s after the shuttle appeared gave ${c}`);
    },
  },
  {
    name: 'two taps on Next during a busy moment, over 800 ms apart, both count',
    run: async (t) => {
      // Taps are timed by their own lift timestamps (the parent's decision):
      // two taps lifted 1000 ms apart are two taps, even if the page handles
      // the second late. The page logs its own lift times, and the test checks
      // the gap really was over 800 ms.
      const page = await openPage(t, { size: PHONE, touch: true, init: () => {
        window.__ups = [];
        document.addEventListener('pointerup', (e) => window.__ups.push(e.timeStamp), true);
      } });
      await toShuttle(page);
      await tap(page, '#tourBtn');
      await waitFor(page, () => window.App.state().card === 'orbiter');
      await page.waitForTimeout(850); // clear of the flurry
      const b = await page.locator('#nextBtn').boundingBox();
      const p = [b.x + b.width / 2, b.y + b.height / 2];
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
      await page.touchscreen.tap(...p); // the first tap, lifted now
      const t1 = Date.now();
      // Then the page is busy for 1.5 s (as when the real model is unpacked),
      // and the second tap lands and lifts 1000 ms after the first, during it.
      await page.evaluate(() => { setTimeout(() => { const e = performance.now() + 1500; while (performance.now() < e); }, 0); });
      await new Promise((r) => setTimeout(r, Math.max(0, 1000 - (Date.now() - t1))));
      await Promise.all([touch('touchStart', [[p[0] + 3, p[1]]]), touch('touchEnd', [])]);
      await settle(page);
      const ups = await page.evaluate(() => window.__ups);
      const gap = ups[ups.length - 1] - ups[ups.length - 2];
      assert(gap >= 800, `the two lifts were only ${Math.round(gap)} ms apart by the page's clock, so this run tests nothing`);
      assert((await state(page)).card === 'boosters', `two taps lifted ${Math.round(gap)} ms apart during a busy moment stepped to ` + (await state(page)).card);
      await page.waitForTimeout(850); // the child waits, then taps once
      await page.touchscreen.tap(...p);
      await settle(page);
      assert((await state(page)).card === 'engines', 'a tap after the busy moment was swallowed: ' + (await state(page)).card);
    },
  },
  {
    name: 'a tap on a dot whose finger went down just before a busy moment still opens it',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, touch: true, motion: true });
      await toShuttle(page);
      await atRest(page);
      await page.waitForTimeout(850);
      const d = await page.evaluate(() => window.App.Labels.visible[0]);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: d.x, y: d.y, id: 0 }] });
      const busy = page.evaluate(() => new Promise((res) => setTimeout(() => { const e = performance.now() + 800; while (performance.now() < e); res(); }, 0)));
      await new Promise((r) => setTimeout(r, 80)); // the finger lifts 80 ms later, while the page is busy
      const up = cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await busy; await up;
      await settle(page);
      assert((await state(page)).card === d.id, `a tap on the ${d.id} dot across a busy moment gave ${(await state(page)).card}`);
    },
  },
  ...[[390, 844], [568, 320]].map((size) => ({
    name: `with a finger on the shuttle when the real model arrives, the view of the shuttle stays the child's at ${size.join('x')}`,
    run: async (t) => {
      // Card open, the child is turning it by hand, the NASA model lands. The
      // camera keeps the child's view of the shuttle (in the shuttle's own
      // frame: the stack may stand up or lie down for the new model).
      const page = await openPage(t, { size, motion: true });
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
      const local = () => page.evaluate(() => { const th = window.App.three; return th.camera.position.clone().sub(th.controls.target).normalize().applyQuaternion(th.model.quaternion.clone().invert()).toArray(); });
      await page.mouse.move(cx, cy); await page.mouse.down();
      await page.mouse.move(cx + 150, cy + 30, { steps: 10 });
      await page.waitForFunction(() => window.App.three.dragging, null, { polling: 50 });
      // The drag coasts a moment even with the finger still down: wait until it is still.
      await page.waitForFunction(() => {
        const p = window.App.three.camera.position, w = window.__held || (window.__held = { p: p.clone(), k: 0 });
        w.k = p.distanceTo(w.p) < 1e-4 ? w.k + 1 : 0; w.p.copy(p);
        return w.k >= 10;
      }, null, { polling: 'raf', timeout: 10000 });
      const before = await local();
      release();
      await page.waitForFunction(() => window.App.state().model === 'nasa', null, { timeout: 30000, polling: 50 });
      // The new model may stand the stack up or lay it down (a short swing that
      // keeps the view of the shuttle); wait for it to end, finger still down.
      await page.waitForFunction(() => {
        const th = window.App.three, p = th.camera.position, w = window.__held2 || (window.__held2 = { p: p.clone(), k: 0 });
        w.k = !th.turning && p.distanceTo(w.p) < 1e-4 ? w.k + 1 : 0; w.p.copy(p);
        return w.k >= 10;
      }, null, { polling: 'raf', timeout: 10000 });
      assert(await page.evaluate(() => window.App.three.dragging), 'the finger is still down');
      const held = await local();
      await page.mouse.up();
      await atRest(page, 10);
      const after = await local();
      const ang = (a, b) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180 / Math.PI;
      const v = await viewCheck(page);
      if (ang(before, after) > 5) await t.shot('taken-over');
      assert(ang(before, held) < 5, `with the finger down the view moved ${ang(before, held).toFixed(0)} degrees`);
      assert(ang(before, after) < 5, `after letting go the view moved ${ang(before, after).toFixed(0)} degrees (card view now ${v.angle.toFixed(0)} degrees away)`);
      assert(v.angle > 20, 'the hand turn was big enough to tell apart from the card view: ' + v.angle.toFixed(0));
    },
  })),
  {
    name: 'taps are timed from the lift: a held press gets the full 800 ms after it',
    run: async (t) => {
      // The parent's decision: a child who holds the green button for 0.6 s
      // gets 800 ms after the card opens (on the lift), not after the press.
      const page = await openPage(t, { size: PHONE, touch: true });
      await toShuttle(page);
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
      const card = async () => { await settle(page); return (await state(page)).card; };
      const g = await page.locator('#tourBtn').boundingBox();
      const gx = g.x + g.width / 2, gy = g.y + 6;
      // Hold green for 600 ms; the card opens on the lift.
      await touch('touchStart', [[gx, gy]]); await page.waitForTimeout(600); await touch('touchEnd', []);
      assert(await card() === 'orbiter', 'the held press opened the first card');
      // 250 ms after the lift (850 ms after the press), at the same spot: now red Back.
      await page.waitForTimeout(250);
      const onBack = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest('#backBtn'), [gx, gy]);
      assert(onBack, 'red Back is under the finger now; the buttons have moved, so recheck this test');
      await page.touchscreen.tap(gx, gy);
      assert(await card() === 'orbiter', 'a tap 250 ms after the lift closed the card');
      // Hold Next for 600 ms, then tap Next again far along it, 250 ms after the lift.
      await page.waitForTimeout(850);
      const n = await page.locator('#nextBtn').boundingBox();
      await touch('touchStart', [[n.x + 8, n.y + n.height / 2]]); await page.waitForTimeout(600); await touch('touchEnd', []);
      assert(await card() === 'tank', 'the held press on Next stepped once');
      await page.waitForTimeout(250);
      await page.touchscreen.tap(n.x + n.width - 8, n.y + n.height / 2);
      assert(await card() === 'tank', 'a tap on the same button 250 ms after the lift counted');
      // 850 ms after the lift, a tap counts.
      await page.waitForTimeout(850);
      await page.touchscreen.tap(n.x + n.width / 2, n.y + n.height / 2);
      assert(await card() === 'boosters', 'a tap 850 ms after the last lift was swallowed');
    },
  },
  {
    name: 'a click with no finger behind it is timed by the click itself',
    run: async (t) => {
      // A click with no matching pointerup (from a script or assistive tech)
      // falls back to its own timestamp under the same rule.
      const page = await openPage(t, { size: PHONE });
      await toShuttle(page);
      await tap(page, '#tourBtn');
      await page.waitForTimeout(850);
      const after2 = await page.evaluate(() => { const b = document.getElementById('nextBtn'); b.click(); b.click(); return window.App.state().card; });
      assert(after2 === 'tank', 'two script clicks at once on Next stepped to ' + after2);
      await page.waitForTimeout(850);
      const after3 = await page.evaluate(() => { document.getElementById('nextBtn').click(); return window.App.state().card; });
      assert(after3 === 'boosters', 'a script click 850 ms later was swallowed: ' + after3);
    },
  },
  {
    name: 'a long hold on a dot opens nothing but still starts a flurry',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, touch: true });
      await toShuttle(page);
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
      const d = await page.evaluate(() => window.App.Labels.visible[0]);
      await touch('touchStart', [[d.x, d.y]]); await page.waitForTimeout(900); await touch('touchEnd', []);
      await settle(page);
      assert((await state(page)).card === null, 'a 900 ms hold on a dot opened its card');
      await page.waitForTimeout(250);
      await page.touchscreen.tap(d.x + 2, d.y);
      await settle(page);
      assert((await state(page)).card === null, 'a tap 250 ms after the hold, at the same spot, opened a card');
      await page.waitForTimeout(850);
      const d2 = await page.evaluate((id) => window.App.Labels.visible.find((v) => v.id === id), d.id);
      await page.touchscreen.tap(d2.x, d2.y);
      await settle(page);
      assert((await state(page)).card === d.id, 'a tap after the flurry opened ' + (await state(page)).card);
    },
  },
  ...[[320, 568], [568, 320]].map((size) => ({
    name: `mashing Start with held presses sent on a finger's own schedule opens no card at ${size.join('x')}`,
    run: async (t) => {
      // A finger doesn't wait for the page. Each press is held 250 to 500 ms
      // and the touches are sent on a timer without waiting for the page to
      // answer, every lift under 800 ms after the one before, so presses are
      // held across the change from the welcome sign to the shuttle. The
      // whole flurry is one flurry: no card may open. A run the machine
      // couldn't keep under 800 ms says nothing, so it is tried again.
      for (let attempt = 0; ; attempt++) {
        const page = await openPage(t, { size, touch: true, motion: true, test: { welcomeMin: 2500 }, init: () => {
          window.__ups = []; window.__opened = 0;
          document.addEventListener('pointerup', (e) => window.__ups.push(e.timeStamp), true);
        } });
        await page.evaluate(() => { const o = window.App.openPart; window.App.openPart = function () { window.__opened++; return o.apply(this, arguments); }; });
        const cdp = await page.context().newCDPSession(page);
        const b = await page.locator('#startBtn').boundingBox();
        const x = b.x + b.width / 2, y = b.y + b.height / 2;
        const sends = [];
        const at = (ms, type, pts) => new Promise((r) => setTimeout(() => { sends.push(cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts }).catch(() => {})); r(); }, ms));
        const timers = [];
        let tm = 0, prev = 0;
        for (let i = 0; i < 20; i++) {
          const hold = 250 + ((i * 97) % 250);
          if (i) tm += prev + 60 + ((i * 53) % Math.max(1, 760 - hold - 60)); // the next press after the lift, lifts under 760 ms apart
          prev = hold;
          timers.push(at(tm, 'touchStart', [{ x: x + (i % 3) - 1, y: y + (i % 2) * 2, id: 1 }]), at(tm + hold, 'touchEnd', []));
        }
        await Promise.all(timers); await Promise.all(sends);
        await waitFor(page, () => window.App.state().screen === 'viewer');
        await settle(page);
        const ups = await page.evaluate(() => window.__ups);
        const gap = Math.max(...ups.slice(1).map((u, i) => u - ups[i]));
        if (gap >= 790) {
          assert(attempt < 3, `the test could not keep its lifts under 800 ms apart (largest gap ${Math.round(gap)} ms) in 4 tries`);
          await page.context().close();
          continue;
        }
        const s = await state(page), opened = await page.evaluate(() => window.__opened);
        if (s.card || opened) await t.shot('card-opened');
        assert(!s.card && !opened, `held-press mashing opened ${opened} card(s), now ${s.card} (largest lift gap ${Math.round(gap)} ms)`);
        return;
      }
    },
  })),
  {
    name: 'a quick tap on Next straight after a pinch, a drag or a cancelled touch still counts',
    run: async (t) => {
      // A pinch, a drag or a touch the phone takes back (pointercancel, as an
      // OS gesture does) is not a tap. None of them may swallow the next real
      // tap, even one 50 ms later.
      const page = await openPage(t, { size: PHONE, touch: true, motion: true });
      await toShuttle(page);
      await atRest(page);
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id], i) => ({ x, y, id: id ?? i })) });
      await tap(page, '#tourBtn');
      await atRest(page);
      const order = await page.evaluate(() => window.App.TOUR.slice());
      const b = await page.locator('#nextBtn').boundingBox();
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      const f = await page.evaluate(() => window.App.Layout.free);
      const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
      const gestures = {
        pinch: async () => {
          await touch('touchStart', [[cx, cy - 30], [cx, cy + 30]]);
          for (let i = 1; i <= 6; i++) { await touch('touchMove', [[cx, cy - 30 - 6 * i], [cx, cy + 30 + 6 * i]]); await page.waitForTimeout(16); }
          await touch('touchEnd', [[cx, cy + 66, 1]]); await touch('touchEnd', []);
        },
        drag: async () => {
          await touch('touchStart', [[cx, cy]]);
          for (let i = 1; i <= 6; i++) { await touch('touchMove', [[cx - 12 * i, cy]]); await page.waitForTimeout(16); }
          await touch('touchEnd', []);
        },
        cancel: async () => { await touch('touchStart', [[x, y]]); await page.waitForTimeout(80); await touch('touchCancel', []); },
      };
      let want = order.indexOf('orbiter');
      for (const [what, g] of Object.entries(gestures)) {
        await page.waitForTimeout(850); // clear of the last tap's flurry
        await g();
        await page.waitForTimeout(50);
        await touch('touchStart', [[x, y]]); await page.waitForTimeout(50); await touch('touchEnd', []);
        await settle(page);
        want = (want + 1) % order.length;
        const c = (await state(page)).card;
        if (c !== order[want]) await t.shot('swallowed-after-' + what);
        assert(c === order[want], `a tap on Next 50 ms after a ${what} was swallowed (card ${c}, wanted ${order[want]})`);
        await atRest(page);
      }
    },
  },
  {
    name: 'a tap on Next whose finger wobbles under 12 px (diagonally too) still counts',
    run: async (t) => {
      // A four-year-old's finger rolls a little as it taps. On a button, a
      // finger that rolls and lifts on the button still taps it (the 12 px drag
      // rule is for the shuttle only). A wobble of 6 px across and 6 px down,
      // which the browser itself calls a click, must count.
      const page = await openPage(t, { size: PHONE, touch: true });
      await toShuttle(page);
      await tap(page, '#tourBtn');
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
      const b = await page.locator('#nextBtn').boundingBox();
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      await page.waitForTimeout(850);
      await page.evaluate(() => { window.__clicks = 0; document.getElementById('nextBtn').addEventListener('click', () => window.__clicks++); });
      await touch('touchStart', [[x, y]]); await page.waitForTimeout(40);
      await touch('touchMove', [[x + 3, y + 3]]); await page.waitForTimeout(20);
      await touch('touchMove', [[x + 6, y + 6]]); await page.waitForTimeout(40);
      await touch('touchEnd', []);
      await settle(page);
      const clicks = await page.evaluate(() => window.__clicks);
      assert(clicks === 1, 'the browser sent ' + clicks + ' clicks for the wobbly tap; recheck this test');
      const c = (await state(page)).card;
      assert(c === 'tank', `a tap on Next that wobbled 6 px across and 6 px down did nothing (card ${c})`);
    },
  },
  {
    name: 'a tap on Next whose finger rolls 10 px along the button still counts',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, touch: true });
      await toShuttle(page);
      await tap(page, '#tourBtn');
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
      const b = await page.locator('#nextBtn').boundingBox();
      const x = b.x + b.width / 2 - 5, y = b.y + b.height / 2;
      await page.waitForTimeout(850);
      await page.evaluate(() => { window.__clicks = 0; document.getElementById('nextBtn').addEventListener('click', () => window.__clicks++); });
      await touch('touchStart', [[x, y]]); await page.waitForTimeout(40);
      for (let i = 1; i <= 5; i++) { await touch('touchMove', [[x + i * 2, y]]); await page.waitForTimeout(15); }
      await touch('touchEnd', []);
      await settle(page);
      const clicks = await page.evaluate(() => window.__clicks);
      assert(clicks === 1, 'the browser sent ' + clicks + ' clicks for a 10 px roll; recheck this test');
      assert((await state(page)).card === 'tank', 'a tap on Next that rolled 10 px did nothing: ' + (await state(page)).card);
    },
  },
  {
    name: 'a tap on Next whose finger rolls 14 px inside the button still counts',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, touch: true });
      await toShuttle(page);
      await tap(page, '#tourBtn');
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
      const b = await page.locator('#nextBtn').boundingBox();
      const x = b.x + b.width / 2 - 7, y = b.y + b.height / 2;
      assert(x + 14 < b.x + b.width - 2, 'the roll stays inside Next');
      await page.waitForTimeout(850);
      await page.evaluate(() => { window.__clicks = 0; document.getElementById('nextBtn').addEventListener('click', () => window.__clicks++); });
      await touch('touchStart', [[x, y]]); await page.waitForTimeout(40);
      for (let i = 1; i <= 7; i++) { await touch('touchMove', [[x + i * 2, y]]); await page.waitForTimeout(15); }
      await touch('touchEnd', []);
      await settle(page);
      const clicks = await page.evaluate(() => window.__clicks);
      if (clicks === 0) { console.log('      note: the browser sent no click for a 14 px roll, so there is nothing to count (skipped)'); return; }
      assert(clicks === 1, 'the browser sent ' + clicks + ' clicks for a 14 px roll; recheck this test');
      assert((await state(page)).card === 'tank', 'a tap on Next that rolled 14 px inside it did nothing: ' + (await state(page)).card);
    },
  },
];
