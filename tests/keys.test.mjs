// Keys: Space is green, Return is back, V or the Windows key reads the card.
// Only the first press of a flurry counts (under 800 ms apart is ignored).
// Ten seconds of mashing shows the red warning.
import { openPage, toShuttle, state, waitFor, assert, settle, PHONE, LAPTOP, tap } from './lib/helpers.mjs';

const SPEECH_SPY = () => {
  window.__spoken = [];
  const s = window.speechSynthesis;
  // The silent word spoken on Start (to unlock speech on iPhones) is not counted.
  if (s) { s.speak = (u) => { if (u.text.trim()) window.__spoken.push({ text: u.text, lang: u.lang }); }; s.cancel = () => {}; }
};
const pause = (page, ms) => page.waitForTimeout(ms); // timing is the behaviour under test here

async function viewer(t, size = LAPTOP) {
  const page = await openPage(t, { size, init: SPEECH_SPY });
  await toShuttle(page, { press: true });
  await pause(page, 900);
  return page;
}

export default [
  {
    name: 'Space goes Start, welcome, shuttle, then steps the tour',
    quick: true,
    run: async (t) => {
      const page = await openPage(t, { size: LAPTOP, init: SPEECH_SPY, test: { welcomeMax: 60000, welcomeMin: 60000 } });
      await page.keyboard.press('Space');
      await waitFor(page, () => window.App.state().screen === 'welcome');
      await pause(page, 900);
      await page.keyboard.press('Space');
      await waitFor(page, () => window.App.state().screen === 'viewer');
      await waitFor(page, () => window.App.state().mode === '3d');
      await pause(page, 900);
      await page.keyboard.press('Space');
      assert((await state(page)).card === 'orbiter', 'first part is the orbiter');
      await pause(page, 900);
      await page.keyboard.press('Space');
      assert((await state(page)).card === 'tank', 'second part is the tank');
      await pause(page, 900);
      await page.keyboard.press('Enter');
      assert((await state(page)).card === null, 'Return closes the card');
    },
  },
  {
    name: 'a flurry of presses counts once',
    quick: true,
    run: async (t) => {
      const page = await viewer(t);
      await page.evaluate(() => { window.__keyT = []; addEventListener('keydown', (e) => window.__keyT.push(e.timeStamp), true); });
      await page.keyboard.press('Space');
      assert((await state(page)).card === 'orbiter', 'first press opens the orbiter');
      // Two more presses well inside 800 ms of the one before. The page times
      // presses with the key event's own timestamp, so the test checks those
      // too: if the machine is so busy that the presses arrive 800 ms apart,
      // the test says so rather than blaming the page.
      await pause(page, 150); await page.keyboard.press('Space');
      await pause(page, 150); await page.keyboard.press('Space');
      const gaps = await page.evaluate(() => window.__keyT.map((t, i, a) => i ? t - a[i - 1] : 0).slice(1));
      assert(gaps.length === 2 && gaps.every((g) => g < 800), 'the machine was too busy to press keys inside 800 ms (gaps ' + gaps.map(Math.round).join(', ') + ' ms); not a fault in the page');
      assert((await state(page)).card === 'orbiter', 'presses in the flurry ignored, card is ' + (await state(page)).card + ' (gaps ' + gaps.map(Math.round).join(', ') + ' ms)');
      await pause(page, 1000); await page.keyboard.press('Space');
      assert((await state(page)).card === 'tank', 'a press after a pause counts');
      // Holding the key down repeats it; still one press.
      await pause(page, 1000);
      await page.keyboard.down('Space'); await pause(page, 1200); await page.keyboard.up('Space');
      assert((await state(page)).card === 'boosters', 'holding Space moves one step, card is ' + (await state(page)).card);
    },
  },
  {
    name: 'V and the Windows key read the card',
    quick: true,
    run: async (t) => {
      const page = await viewer(t);
      await page.keyboard.press('v');
      assert((await page.evaluate(() => window.__spoken.length)) === 0, 'nothing read with no card open');
      await pause(page, 900); await page.keyboard.press('Space');
      await pause(page, 900); await page.keyboard.press('v');
      let spoken = await page.evaluate(() => window.__spoken);
      assert(spoken.length === 1 && spoken[0].text.startsWith('The orbiter.'), 'V reads the card: ' + JSON.stringify(spoken));
      assert(spoken[0].lang === 'en-GB', 'read in British English');
      await pause(page, 900); await page.keyboard.press('Meta');
      spoken = await page.evaluate(() => window.__spoken);
      assert(spoken.length === 2, 'the Windows key reads the card');
      await pause(page, 900); await tap(page, '#readBtn');
      spoken = await page.evaluate(() => window.__spoken);
      assert(spoken.length === 3, 'the blue button reads the card');
      assert(await page.evaluate(() => getComputedStyle(document.getElementById('readBtn')).backgroundColor) === 'rgb(26, 98, 196)', 'read to me is blue');
      assert(await page.evaluate(() => getComputedStyle(document.getElementById('nextBtn')).backgroundColor) === 'rgb(23, 138, 50)', 'next is green');
      assert(await page.evaluate(() => getComputedStyle(document.getElementById('backBtn')).backgroundColor) === 'rgb(198, 40, 40)', 'back is red');
    },
  },
  {
    name: 'ten seconds of mashing shows the red warning',
    timeout: 60000,
    run: async (t) => {
      const page = await viewer(t, PHONE);
      const keys = ['a', 's', 'Space', 'd', 'f', 'Enter', 'j', 'k', 'v'];
      const t0 = Date.now();
      let seenEarly = false, i = 0;
      while (Date.now() - t0 < 10800) {
        await page.keyboard.press(keys[i++ % keys.length]);
        if (Date.now() - t0 < 9000 && await page.isVisible('#mash')) seenEarly = true;
        await pause(page, 150);
      }
      assert(!seenEarly, 'no warning before ten seconds');
      assert(await page.isVisible('#mash'), 'red warning shown after ten seconds of mashing');
      assert(await page.evaluate(() => getComputedStyle(document.getElementById('mash')).backgroundColor) === 'rgb(198, 40, 40)', 'the warning is red');
      await t.shot('warning');
      assert((await state(page)).card === null, 'mashing did nothing but the first key (a)');
      await waitFor(page, () => document.getElementById('mash').hidden, null, 6000);
      await pause(page, 900);
      await page.keyboard.press('Space');
      assert((await state(page)).card === 'orbiter', 'keys work again after mashing stops');
    },
  },
  {
    name: 'a Return flurry counts once, and Space on a focused button steps once',
    run: async (t) => {
      const page = await viewer(t);
      await tap(page, '#tourBtn');
      await tap(page, '#nextBtn'); // focus is now on the green button
      assert((await state(page)).card === 'tank', 'tour at the tank');
      await pause(page, 900);
      await page.keyboard.press('Space');
      assert((await state(page)).card === 'boosters', 'Space with Next focused moved one step, card is ' + (await state(page)).card);
      await pause(page, 900);
      for (let i = 0; i < 6; i++) { await page.keyboard.press('Enter'); await pause(page, 100); }
      assert((await state(page)).card === null, 'Return closed the card');
      await pause(page, 900);
      await page.keyboard.press('Space');
      assert((await state(page)).card === 'engines', 'the tour carries on after Back, card is ' + (await state(page)).card);
      await page.focus('#readBtn');
      await pause(page, 900);
      await page.keyboard.press('Enter');
      assert((await state(page)).card === null, 'Return on the focused blue button is still back');
      assert(!page.errors.length, page.errors.join(' | '));
    },
  },
  {
    name: 'three quick taps on Read to me read the card once',
    run: async (t) => {
      // Taps follow the 800 ms flurry rule (the parent's decision), so a
      // flurry of taps on the blue button starts the reading once.
      const page = await openPage(t, { size: PHONE, init: SPEECH_SPY, touch: true });
      await toShuttle(page);
      await tap(page, '#tourBtn');
      await pause(page, 900);
      const b = await page.locator('#readBtn').boundingBox();
      for (let i = 0; i < 3; i++) { await page.touchscreen.tap(b.x + b.width / 2 + i * 3, b.y + b.height / 2); await pause(page, 200); }
      const spoken = await page.evaluate(() => window.__spoken.length);
      assert(spoken === 1, 'three quick taps read the card ' + spoken + ' times');
      await pause(page, 900);
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      assert(await page.evaluate(() => window.__spoken.length) === 2, 'a tap after a pause reads it again');
    },
  },
  {
    name: 'four quick taps on the fold button fold the card once',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE, init: SPEECH_SPY, touch: true });
      await toShuttle(page);
      await tap(page, '#tourBtn');
      await pause(page, 900);
      const b = await page.locator('#foldBtn').boundingBox();
      for (let i = 0; i < 4; i++) { await page.touchscreen.tap(b.x + b.width / 2 + i * 2, b.y + b.height / 2); await pause(page, 150); }
      await settle(page);
      assert(await page.evaluate(() => window.App.state().folded) === true, 'four quick taps on fold left the card unfolded (an even number counted)');
      await pause(page, 900);
      const b2 = await page.locator('#foldBtn').boundingBox();
      await page.touchscreen.tap(b2.x + b2.width / 2, b2.y + b2.height / 2);
      await settle(page);
      assert(await page.evaluate(() => window.App.state().folded) === false, 'a tap after a pause did not open the card again');
    },
  },
];
