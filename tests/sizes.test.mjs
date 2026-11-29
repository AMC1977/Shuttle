// Nothing overlaps at any of the six sizes: names, dots, the card, the
// buttons, the header and the credit line. Checked with no card, with every
// card in the tour, and with a card folded away.
import { openPage, toShuttle, state, assert, settle, layoutProblems, SIZES } from './lib/helpers.mjs';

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

export default SIZES.map((size) => ({
  name: `nothing overlaps at ${size.join('x')}`,
  quick: size[0] === 390,
  run: atSize(size),
}));
