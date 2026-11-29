// Dots and names on the model. Every dot, and every name, opens the right card.
import { openPage, toShuttle, state, assert, settle, atRest, PHONE, LAPTOP, SIZES, tap, noFlurry } from './lib/helpers.mjs';

async function dotFor(page, id) {
  await page.evaluate((id) => { window.App.openPart(id); window.App.closeCard(); }, id);
  await settle(page);
  return page.evaluate((id) => window.App.Labels.visible.find((v) => v.id === id) || null, id);
}

function everyDot(size) {
  return async (t) => {
    const page = await openPage(t, { size });
    await toShuttle(page);
    const ids = await page.evaluate(() => window.App.TOUR.slice());
    const missing = [];
    for (const id of ids) {
      const d = await dotFor(page, id);
      if (!d) { missing.push(id); continue; }
      // A tap a little off the dot ("near") still counts.
      await tap(page, [d.x + 7, d.y + 5]);
      const card = (await state(page)).card;
      if (card !== id) { await t.shot('wrong-' + id); throw new Error(`tap near the ${id} dot opened ${card}`); }
      await page.evaluate(() => window.App.closeCard());
    }
    assert(!missing.length, 'no dot in the part\'s own view for: ' + missing.join(', '));
  };
}

// With a card open, that part's dot and name always show; any other dot
// shows only with its name (no nameless dots cluttering the view).
function namesWithCard(size) {
  return async (t) => {
    const page = await openPage(t, { size });
    await toShuttle(page);
    await noFlurry(page); // checks layout, not taps
    const ids = await page.evaluate(() => window.App.TOUR.slice());
    const problems = [];
    for (let i = 0; i < ids.length; i++) {
      await tap(page, i === 0 ? '#tourBtn' : '#nextBtn');
      await settle(page);
      const r = await page.evaluate(() => {
        const vis = (sel) => [...document.querySelectorAll(sel)].filter((e) => !e.hidden).map((e) => e.dataset.part);
        return { dots: vis('#labels .dot'), names: vis('#labels .name') };
      });
      if (!r.dots.includes(ids[i])) problems.push(`${ids[i]}: its dot is not shown`);
      if (!r.names.includes(ids[i])) problems.push(`${ids[i]}: its name is not shown`);
      const bare = r.dots.filter((d) => !r.names.includes(d));
      if (bare.length) problems.push(`${ids[i]}: dots with no name: ${bare.join(', ')}`);
      if (ids[i] === 'engines') await t.shot('engines');
    }
    assert(!problems.length, problems.join('\n'));
  };
}

// Each name must clearly belong to its own dot: it covers no part of another
// part's dot, and no other dot is nearer to it than its own. (A name a few
// pixels from someone else's dot reads as that dot's name.)
function nameOwnerProblems(page) {
  return page.evaluate(() => {
    const out = [];
    const dots = [...document.querySelectorAll('#labels .dot')].filter((e) => !e.hidden).map((e) => {
      const b = e.getBoundingClientRect(); return { id: e.dataset.part, x: b.left + b.width / 2, y: b.top + b.height / 2, r: b.width / 2 };
    });
    const names = [...document.querySelectorAll('#labels .name')].filter((e) => !e.hidden).map((e) => {
      const b = e.getBoundingClientRect(); return { id: e.dataset.part, x: b.left, y: b.top, w: b.width, h: b.height };
    });
    const dist = (d, n) => Math.hypot(Math.max(n.x - d.x, 0, d.x - (n.x + n.w)), Math.max(n.y - d.y, 0, d.y - (n.y + n.h)));
    for (const n of names) {
      const own = dots.find((d) => d.id === n.id);
      if (!own) { out.push(`name ${n.id} has no dot`); continue; }
      const dOwn = dist(own, n);
      for (const d of dots) {
        if (d.id === n.id) continue;
        const dd = dist(d, n);
        if (dd < d.r - 1) out.push(`name ${n.id} covers ${Math.round(d.r - dd)} px of the ${d.id} dot`);
        else if (dd < dOwn) out.push(`name ${n.id} is nearer the ${d.id} dot (${Math.round(dd)} px) than its own (${Math.round(dOwn)} px)`);
      }
    }
    return out;
  });
}

function namesOwnTheirDots(size) {
  return async (t) => {
    const page = await openPage(t, { size });
    await toShuttle(page);
    await noFlurry(page); // checks layout, not taps
    const problems = [];
    let shot = false;
    const note = async (what) => {
      await settle(page);
      const p = await nameOwnerProblems(page);
      if (p.length && !shot) { shot = true; await t.shot(what); }
      for (const x of p) problems.push(`${what}: ${x}`);
    };
    await note('no card');
    const ids = await page.evaluate(() => window.App.TOUR.slice());
    for (let i = 0; i < ids.length; i++) {
      await tap(page, i === 0 ? '#tourBtn' : '#nextBtn');
      await note(ids[i]);
    }
    await tap(page, '#foldBtn'); await note('folded');
    await tap(page, '#foldBtn'); await note('unfolded');
    await tap(page, '#backBtn'); await note('after back');
    assert(!problems.length, problems.slice(0, 8).join('\n') + (problems.length > 8 ? `\n...and ${problems.length - 8} more` : ''));
  };
}

// Stricter than "nearer its own dot": a name must be clearly nearer (by at
// least 10 px), so it can't sit level with a neighbour's dot.
function clearMargin(size) {
  return async (t) => {
    const page = await openPage(t, { size });
    await toShuttle(page);
    await noFlurry(page); // checks layout, not taps
    const ids = await page.evaluate(() => window.App.TOUR.slice());
    const problems = [];
    for (let i = 0; i < ids.length; i++) {
      await tap(page, i === 0 ? '#tourBtn' : '#nextBtn');
      await settle(page);
      const p = await page.evaluate(() => {
        const dots = [...document.querySelectorAll('#labels .dot')].filter((e) => !e.hidden).map((e) => { const b = e.getBoundingClientRect(); return { id: e.dataset.part, x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
        const out = [];
        for (const e of [...document.querySelectorAll('#labels .name')].filter((e) => !e.hidden)) {
          const n = e.getBoundingClientRect();
          const dist = (d) => Math.hypot(Math.max(n.left - d.x, 0, d.x - n.right), Math.max(n.top - d.y, 0, d.y - n.bottom));
          const own = dots.find((d) => d.id === e.dataset.part);
          for (const d of dots) if (d !== own && dist(d) < dist(own) + 10) out.push(`name ${e.dataset.part} is ${Math.round(dist(own))} px from its dot and ${Math.round(dist(d))} px from the ${d.id} dot`);
        }
        return out;
      });
      problems.push(...p.map((x) => `${ids[i]}: ${x}`));
      if (ids[i] === 'tiles') await t.shot('tiles');
    }
    // While the layout search fills the card with every card's words, screen
    // readers mustn't hear them: aria-live is off until the next frame.
    const during = await page.evaluate(() => { window.App.Layout.update(true); return document.getElementById('card').getAttribute('aria-live'); });
    assert(during === 'off', 'aria-live during the layout search is ' + during);
    await settle(page);
    const live = await page.getAttribute('#card', 'aria-live');
    assert(live === 'polite', 'the card reads out changes again after the layout search (aria-live ' + live + ')');
    assert(!problems.length, problems.join('\n'));
  };
}


// A child taps a dot twice, quickly. The card opens and the camera turns to
// the part, so another dot (or name) can slide under the finger. The second
// tap must not swap to a different card. Motion on, as on a real phone.
function doubleTapDot(size) {
  return async (t) => {
    const page = await openPage(t, { size, touch: true, motion: true });
    await toShuttle(page);
    await atRest(page);
    const ids = await page.evaluate(() => window.App.Labels.visible.map((v) => v.id));
    const swapped = [];
    for (const id of ids) {
      await page.evaluate(() => window.App.closeCard());
      await atRest(page);
      await page.waitForTimeout(850); // clear of the last tap's flurry
      const d = await page.evaluate((id) => window.App.Labels.visible.find((v) => v.id === id) || null, id);
      if (!d) continue;
      await page.touchscreen.tap(d.x, d.y);
      const first = (await state(page)).card;
      await page.waitForTimeout(250); // a quick second tap is the behaviour under test
      await page.touchscreen.tap(d.x + 2, d.y + 2);
      await settle(page);
      const second = (await state(page)).card;
      if (second !== first) { swapped.push(`${id} dot: ${first} card swapped to ${second}`); await t.shot('swapped-' + id); }
    }
    assert(!swapped.length, 'a quick second tap on the same dot opened a different card: ' + swapped.join('; '));
  };
}

export default [
  { name: 'a quick double tap on a dot keeps that dot\'s card at 390x844', run: doubleTapDot(PHONE) },
  { name: 'a quick double tap on a dot keeps that dot\'s card at 320x568', run: doubleTapDot([320, 568]) },
  { name: 'each name is clearly nearer its own dot at 844x390', run: clearMargin([844, 390]) },
  { name: 'each name is clearly nearer its own dot at 390x844', run: clearMargin(PHONE) },
  {
    name: 'names stay solid and readable when a card is open',
    run: async (t) => {
      const page = await openPage(t, { size: LAPTOP });
      await toShuttle(page);
      await tap(page, '#tourBtn');
      await settle(page);
      const looks = await page.$$eval('#labels .name:not([hidden])', (els) => els.map((e) => {
        const cs = getComputedStyle(e);
        const bg = cs.backgroundColor.match(/[\d.]+/g).map(Number);
        return { id: e.dataset.part, opacity: +cs.opacity, bgAlpha: bg.length > 3 ? bg[3] : 1, bg: bg.slice(0, 3) };
      }));
      assert(looks.length >= 3, 'names shown: ' + looks.length);
      const bad = looks.filter((l) => l.opacity < 1 || (l.bgAlpha < 0.7 && l.id !== 'orbiter'));
      assert(!bad.length, 'see-through names: ' + JSON.stringify(bad));
    },
  },
  ...SIZES.map((size) => ({
    name: `every name clearly belongs to its own dot at ${size.join('x')}`,
    quick: size[0] === 390,
    run: namesOwnTheirDots(size),
  })),
  { name: 'with a card open its name shows, and no dot is left without a name, at 390x844', quick: true, run: namesWithCard(PHONE) },
  { name: 'with a card open its name shows, and no dot is left without a name, at 1280x800', run: namesWithCard(LAPTOP) },
  { name: 'with a card open its name shows, and no dot is left without a name, at 568x320', run: namesWithCard([568, 320]) },
  { name: 'every dot opens the right card at 1280x800', run: everyDot(LAPTOP) },
  { name: 'every dot opens the right card at 390x844', quick: true, run: everyDot(PHONE) },
  {
    name: 'every name opens the right card',
    quick: true,
    run: async (t) => {
      const page = await openPage(t, { size: LAPTOP });
      await toShuttle(page);
      const names = await page.$$eval('#labels .name:not([hidden])', (els) => els.map((e) => e.dataset.part));
      assert(names.length >= 6, 'at least 6 names shown, got ' + names.length);
      for (const id of names) {
        // Names let touches through to the shuttle; a tap on one is decided there.
        const nb = await page.locator(`#labels .name[data-part="${id}"]`).boundingBox();
        if (!nb) continue;
        await tap(page, [nb.x + nb.width / 2, nb.y + nb.height / 2]);
        assert((await state(page)).card === id, 'name ' + id + ' opened ' + (await state(page)).card);
        await page.evaluate(() => { window.App.closeCard(); window.App.three.camera.position.set(0, 0, 0); });
        await page.reload();
        await toShuttle(page);
      }
    },
  },
  {
    name: 'a tap far from any dot opens nothing',
    run: async (t) => {
      const page = await openPage(t, { size: PHONE });
      await toShuttle(page);
      await page.mouse.click(30, 120);
      assert((await state(page)).card === null, 'nothing opened');
    },
  },
  {
    name: 'names keep their side while zooming',
    run: async (t) => {
      const page = await openPage(t, { size: LAPTOP });
      await toShuttle(page);
      const before = await page.evaluate(() => Object.assign({}, window.App.Labels.side));
      await page.mouse.move(640, 400);
      await page.mouse.wheel(0, -120);
      await page.waitForFunction(() => !window.App.three.controls.update(), null, { timeout: 10000 });
      await settle(page);
      const after = await page.evaluate(() => {
        const out = {};
        window.App.Labels.names.forEach((n) => { out[n.id] = window.App.Labels.side[n.id]; });
        return out;
      });
      const moved = Object.keys(after).filter((id) => before[id] && before[id] !== after[id]);
      assert(moved.length <= 1, 'names jumped side: ' + moved.join(', '));
    },
  },
  {
    name: 'scrolling or dragging over a name still turns and zooms the shuttle',
    run: async (t) => {
      // Names sit all over the shuttle. A wheel, pinch or drag that starts on
      // one should still move the shuttle, or the child finds it stuck.
      const page = await openPage(t, { size: PHONE });
      await toShuttle(page);
      const dist = () => page.evaluate(() => window.App.three.camera.position.distanceTo(window.App.three.controls.target));
      const box = await page.locator('#labels .name:not([hidden])').first().boundingBox();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      const d0 = await dist();
      await page.mouse.move(x, y);
      await page.mouse.wheel(0, 400);
      await page.mouse.wheel(0, 400);
      await settle(page); await settle(page);
      const d1 = await dist();
      const pos0 = await page.evaluate(() => window.App.three.camera.position.toArray());
      await page.mouse.move(x, y); await page.mouse.down();
      await page.mouse.move(x + 80, y + 30, { steps: 8 }); await page.mouse.up();
      await settle(page); await settle(page);
      const turned = await page.evaluate((p) => window.App.three.camera.position.distanceTo(new THREE.Vector3(...p)), pos0);
      const problems = [];
      if (Math.abs(d1 - d0) < 0.5) problems.push(`the wheel over a name did not zoom (distance ${d0.toFixed(1)} -> ${d1.toFixed(1)})`);
      if (turned < 0.5) problems.push('a drag starting on a name did not turn the shuttle');
      assert(!problems.length, problems.join('; '));
    },
  },
];
