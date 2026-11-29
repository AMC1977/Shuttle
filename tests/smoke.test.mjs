// The main path: Start, welcome sign, then the 3D shuttle.
import { createRequire } from 'node:module';
import { openPage, toShuttle, state, waitFor, assert, settle, litFraction, layoutProblems, framingProblems, atRest, SIZES, PHONE, LAPTOP } from './lib/helpers.mjs';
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
    todo: 'judgement call for the builder: taps on the same button are not held to the 800 ms flurry rule (keys are), so a double tap on Next skips a card',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, touch: true });
      await toShuttle(page);
      await page.click('#tourBtn');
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
      await page.click('#tourBtn');
      await settle(page);
      let problems = await framingProblems(page, 'after Next from zoomed in: ');
      await page.click('#backBtn');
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
      await page.click('#tourBtn');
      await settle(page);
      problems = problems.concat(await framingProblems(page, 'after Next from zoomed out: '));
      assert(!problems.length, problems.join('; '));
    },
  },
];
