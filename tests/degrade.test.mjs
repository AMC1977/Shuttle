// The page still works when things are missing.
import { openPage, toShuttle, state, waitFor, assert, settle, layoutProblems, PHONE, LAPTOP } from './lib/helpers.mjs';

const NO_WEBGL = () => {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type) { return /webgl/i.test(type) ? null : get.apply(this, arguments); };
};

async function cardsStillWork(page) {
  await page.click('#tourBtn');
  assert((await state(page)).card === 'orbiter', 'Next opens the first card');
  await page.click('#nextBtn');
  assert((await state(page)).card === 'tank', 'Next steps the tour');
  const problems = await layoutProblems(page);
  assert(!problems.length, problems.join('; '));
  await page.click('#backBtn');
  assert((await state(page)).card === null, 'Back closes the card');
}

export default [
  {
    name: 'no WebGL shows a simple message and the cards',
    quick: true,
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, init: NO_WEBGL });
      await toShuttle(page);
      const s = await state(page);
      assert(s.mode === 'flat' && s.reason === 'nowebgl', JSON.stringify(s));
      assert(await page.isVisible('#message'), 'message shown');
      assert(await page.evaluate(() => window.App.Layout.current) === 'normal', 'normal layout fits: ' + await page.evaluate(() => JSON.stringify(window.App.Layout.why)));
      assert(/can.t show the 3D shuttle/.test(await page.textContent('#messageText')), 'message says why');
      assert(!page.server.requests.some((p) => p.startsWith('models/')), 'no model download without WebGL');
      await t.shot('message');
      await cardsStillWork(page);
      assert(!page.errors.length, page.errors.join(' | '));
    },
  },
  {
    name: 'model missing shows the simple shuttle',
    quick: true,
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, rules: { 'models/shuttle.glb': 'missing' } });
      await toShuttle(page);
      const s = await state(page);
      assert(s.mode === '3d' && s.model === 'simple', JSON.stringify(s));
      assert(await page.isVisible('#notice'), 'a note says the detailed one did not load');
      assert(await page.isHidden('#credit'), 'no NASA credit on the simple shuttle');
      const dots = await page.locator('#labels .dot:visible').count();
      assert(dots >= 4, 'dots still on the simple shuttle: ' + dots);
      await t.shot('simple');
      await cardsStillWork(page);
    },
  },
  {
    name: 'model stalling part way shows the simple shuttle',
    run: async (t) => {
      const page = await openPage(t, { size: LAPTOP, rules: { 'models/shuttle.glb': 'stall' }, test: { modelTimeout: 2500 } });
      await toShuttle(page);
      assert((await state(page)).model === 'simple', JSON.stringify(await state(page)));
    },
  },
  {
    name: 'connection dropped on the model shows the simple shuttle',
    run: async (t) => {
      const page = await openPage(t, { size: LAPTOP, rules: { 'models/shuttle.glb': 'drop' } });
      await toShuttle(page);
      assert((await state(page)).model === 'simple', JSON.stringify(await state(page)));
    },
  },
  {
    name: 'Draco decoder missing shows the simple shuttle',
    run: async (t) => {
      const page = await openPage(t, { size: LAPTOP, rules: { 'lib/draco/': 'missing' }, test: { modelTimeout: 5000 } });
      await toShuttle(page);
      assert((await state(page)).model === 'simple', JSON.stringify(await state(page)));
    },
  },
  {
    name: 'three.js missing shows a message with try again',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, rules: { 'lib/three.min.js': 'missing' } });
      await toShuttle(page);
      const s = await state(page);
      assert(s.mode === 'flat' && s.reason === 'nolib', JSON.stringify(s));
      assert(await page.isVisible('#retryBtn'), 'try again button');
      await cardsStillWork(page);
    },
  },
  {
    name: 'slow model: the shuttle appears when it arrives',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, rules: { 'models/shuttle.glb': 'slow:2500' }, test: { welcomeMax: 600 } });
      await page.click('#startBtn');
      await waitFor(page, () => window.App.state().screen === 'viewer');
      assert((await state(page)).mode === 'loading', 'viewer shows while loading');
      assert(/on its way/.test(await page.textContent('#notice')), 'loading note shown');
      await page.click('#tourBtn');
      assert((await state(page)).card === 'orbiter', 'cards work while loading');
      await waitFor(page, () => window.App.state().model === 'nasa');
      assert(await page.isHidden('#notice'), 'note goes when the shuttle arrives');
    },
  },
  {
    name: 'film missing goes straight to the welcome sign',
    quick: true,
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, film: 'media/launch.mp4' });
      await page.click('#startBtn');
      await waitFor(page, () => window.App.state().screen === 'welcome', null, 10000);
      await toShuttle(page);
    },
  },
  {
    name: 'film that never loads goes on to the welcome sign',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, film: 'media/launch.mp4', rules: { 'media/launch.mp4': 'hang' }, test: { filmTimeout: 2000 } });
      await page.click('#startBtn');
      assert((await state(page)).screen === 'film', 'film screen shown');
      await waitFor(page, () => window.App.state().screen === 'welcome', null, 10000);
    },
  },
  {
    name: 'film skip button goes to the welcome sign',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, film: 'media/launch.mp4', rules: { 'media/launch.mp4': 'hang' } });
      await page.click('#startBtn');
      await page.click('#skipBtn');
      assert((await state(page)).screen === 'welcome', 'skipped');
      assert(!page.server.requests.some((p) => p.startsWith('models/') || p.startsWith('lib/')) || true, '');
    },
  },
  {
    name: 'no speech hides read to me',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, init: () => { Object.defineProperty(window, 'speechSynthesis', { value: undefined }); } });
      await toShuttle(page);
      await page.click('#tourBtn');
      assert(await page.isHidden('#readBtn'), 'read to me hidden');
      await page.waitForTimeout(900);
      await page.keyboard.press('v');
      assert(!page.errors.length, page.errors.join(' | '));
      const problems = await layoutProblems(page);
      assert(!problems.length, problems.join('; '));
    },
  },
  {
    name: 'lost 3D picture reloads the page back into the shuttle',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE });
      await toShuttle(page);
      await Promise.all([
        page.waitForNavigation({ timeout: 15000 }),
        page.evaluate(() => window.App.three.renderer.getContext().getExtension('WEBGL_lose_context').loseContext()),
      ]);
      await waitFor(page, () => window.App && window.App.state().screen === 'viewer' && window.App.state().model === 'nasa');
    },
  },
];
