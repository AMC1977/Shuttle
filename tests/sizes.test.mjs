// Nothing overlaps at any of the six sizes: names, dots, the card, the
// buttons, the header and the credit line. Checked with no card, with every
// card in the tour, and with a card folded away.
import { openPage, toShuttle, state, assert, settle, layoutProblems, framingProblems, modelFrame, SIZES, PHONE } from './lib/helpers.mjs';

function atSize(size) {
  return async (t) => {
    const page = await openPage(t, { size });
    await toShuttle(page);
    const problems = [];
    const note = async (what) => { for (const p of await layoutProblems(page)) problems.push(`${what}: ${p}`); };
    await note('no card');
    await t.shot('no-card');
    const ids = await page.evaluate(() => window.App.TOUR.slice());
    for (let i = 0; i < ids.length; i++) {
      await page.click(i === 0 ? '#tourBtn' : '#nextBtn');
      await settle(page);
      assert((await state(page)).card === ids[i], 'tour step ' + i + ' is ' + ids[i]);
      await note(ids[i]);
      if (ids[i] === 'oms') await t.shot('card-oms');
    }
    await page.click('#foldBtn');
    await settle(page);
    assert((await state(page)).folded, 'card folds');
    await note('folded');
    await t.shot('folded');
    await page.click('#foldBtn');
    await page.click('#backBtn');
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
    const page = await openPage(t, { size });
    await toShuttle(page);
    const problems = [];
    const note = async (what) => { await settle(page); problems.push(...await framingProblems(page, what + ': ')); };
    await note('no card');
    const ids = await page.evaluate(() => window.App.TOUR.slice());
    for (let i = 0; i < ids.length; i++) {
      await page.click(i === 0 ? '#tourBtn' : '#nextBtn');
      await note(ids[i]);
    }
    await page.click('#foldBtn');
    await note('folded');
    await page.click('#foldBtn');
    await note('unfolded');
    if (problems.length) await t.shot('unfolded');
    await page.click('#backBtn');
    await note('after back');
    assert(!problems.length, problems.slice(0, 6).join('\n') + (problems.length > 6 ? `\n...and ${problems.length - 6} more` : ''));
  };
}

// Every part's view (end-on ones too) fills the space left over and sits in
// its middle; the stack stands up when that space is tall and lies down when
// it is wide.
function filledAtSize(size) {
  return async (t) => {
    const page = await openPage(t, { size });
    await toShuttle(page);
    const problems = [];
    const ids = await page.evaluate(() => window.App.TOUR.slice());
    for (let i = 0; i < ids.length; i++) {
      await page.click(i === 0 ? '#tourBtn' : '#nextBtn');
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

export default [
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
      await page.click('#tourBtn'); await page.click('#nextBtn');
      await note('portrait, tank card');
      await turn(844, 390); await note('sideways, tank card');
      await turn(390, 844); await note('portrait again');
      await page.click('#foldBtn');
      await turn(844, 390); await note('sideways, folded');
      await page.click('#foldBtn'); await note('sideways, unfolded');
      if (problems.length) await t.shot('sideways-unfolded');
      await page.click('#backBtn'); await note('sideways, after back');
      assert(!problems.length, problems.slice(0, 6).join('\n') + (problems.length > 6 ? `\n...and ${problems.length - 6} more` : ''));
    },
  },
];
