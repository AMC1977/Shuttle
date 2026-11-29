// The main path: Start, welcome sign, then the 3D shuttle.
import { createRequire } from 'node:module';
import { openPage, toShuttle, state, waitFor, assert, litFraction, layoutProblems, SIZES, PHONE, LAPTOP } from './lib/helpers.mjs';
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
  assert(await page.isVisible('#credit a'), 'model credit shown');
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
];
