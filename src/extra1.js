/* Space Shuttle explorer: extra script 1.
   Inserted into the page by patch.mjs, after the core script.
   Sections:
     1. Parts: names, card words, where the dots go, tour order.
     2. Layout search: so nothing overlaps at any screen size.
     3. Labels: dots and names on the model, taking turns. */
(function () {
  'use strict';
  var App = window.App = window.App || {};

  /* ======================================================================
     Section 1: Parts
     Formal name first, then the nickname. Past tense: the shuttle is retired.
     "at" is a list of places for the dot (metres, model frame); the first one
     the camera can see is used. "view" is the direction the camera turns to.
     ====================================================================== */

  App.PARTS = [
    { id: 'orbiter', label: 'Orbiter', title: 'The orbiter',
      nick: 'Our orbiter is called Discovery.',
      text: ['The astronauts rode inside the orbiter.',
             'Discovery flew into space more times than any other shuttle.',
             'Now it is in a museum in Virginia, in America.'],
      at: [[3, -0.8, -3.05], [3, -0.8, 3.05]], view: [0.25, 0.35, -1] },
    { id: 'tank', label: 'External tank', title: 'The External Tank',
      text: ['It held the fuel for the three main engines.',
             'Orange foam kept the fuel very cold.',
             'It was the only big part that was not used again.'],
      at: [[27, -5.4, 0], [12, -12.2, -3.3], [12, -12.2, 3.3]], view: [0.5, -0.5, -1] },
    { id: 'boosters', label: 'Boosters', title: 'The Solid Rocket Boosters',
      text: ['They gave the biggest push at launch.',
             'Then they fell into the sea on parachutes.',
             'Ships brought them back to use again.'],
      at: [[8, -8.5, -9.0], [8, -8.5, 9.0], [22.1, -6.75, -6.8], [22.1, -6.75, 6.8]], view: [0.3, -0.15, -1] },
    { id: 'engines', label: 'Main engines', title: 'The Space Shuttle Main Engines',
      text: ['There were three main engines at the back.',
             'They burned fuel from the big orange tank.',
             'They were used again on many flights.'],
      at: [[-13.5, -0.4, -1.3], [-13.5, -0.4, 1.3]], view: [-1, 0.25, -0.45] },
    { id: 'oms', label: 'OMS pods', title: 'The Orbital Manoeuvring System pods',
      nick: 'Everyone calls them the OMS pods.',
      text: ['There were two pods, one each side of the tail.',
             'Each pod had an engine for moving in space.',
             'These engines slowed the shuttle down to come home.'],
      at: [[-11, 3.85, -2.05], [-11, 3.85, 2.05]], view: [-0.7, 0.7, -0.6] },
    { id: 'bay', label: 'Payload bay', title: 'The payload bay',
      text: ['This was a big space for carrying things.',
             'Its doors opened wide in space.',
             'Discovery carried the Hubble Space Telescope in here.'],
      at: [[-1, -2.0, 0.8]], view: [0.15, 1, -0.35] },
    { id: 'arm', label: 'Canadarm', title: 'The Shuttle Remote Manipulator System',
      nick: 'Everyone calls it the Canadarm.',
      text: ['It was a long robot arm.',
             'It lifted things in and out of the payload bay.',
             'It was built in Canada.'],
      at: [[4, 1.25, -2.3]], view: [0.2, 0.8, -0.8] },
    { id: 'flightdeck', label: 'Flight deck', title: 'The flight deck',
      text: ['This was the top floor at the front.',
             'The commander and the pilot sat here to fly.',
             'It had lots of windows.'],
      at: [[14.2, 1.9, 0]], view: [1, 0.6, -0.45] },
    { id: 'tiles', label: 'Heat-shield tiles', title: 'The Thermal Protection System',
      nick: 'Everyone calls it the heat shield.',
      text: ['Black tiles covered the bottom of the shuttle.',
             'Coming home made the outside very hot.',
             'The tiles kept the heat out.'],
      at: [[-11, -2.95, -10], [-11, -2.95, 10]], view: [0.1, -0.7, -1] },
    { id: 'wings', label: 'Wings', title: 'The wings',
      text: ['The shuttle had two wings, like a plane.',
             'It came home with its engines off.',
             'The wings let it glide all the way down to the runway.'],
      at: [[-8, -1.8, -8.5], [-8, -1.8, 8.5]], view: [0.2, 0.9, -0.6] },
    { id: 'tail', label: 'Tail', title: 'The vertical stabiliser',
      nick: 'Everyone calls it the tail.',
      text: ['The tail stood up at the back.',
             'It helped the shuttle fly straight.',
             'Part of it split open to slow the shuttle down.'],
      at: [[-15, 7, -0.5], [-15, 7, 0.5]], view: [-0.2, 0.25, -1] },
    { id: 'chute', label: 'Drag chute', title: 'The drag chute',
      text: ['A big parachute was packed at the bottom of the tail.',
             'It opened after the wheels touched the runway.',
             'It helped the shuttle stop.'],
      at: [[-13.4, 3.2, 0]], view: [-1, 0.45, -0.35] }
  ];

  // The green button steps through the parts in this order.
  App.TOUR = ['orbiter', 'tank', 'boosters', 'engines', 'oms', 'bay', 'arm', 'flightdeck', 'tiles', 'wings', 'tail', 'chute'];

  /* ======================================================================
     Section 2: Layout search
     For each screen size and card, try layouts from cheapest to most costly
     and keep the first where nothing overlaps. Remember the answer, and only
     search again when the size, card or view changes.
     ====================================================================== */

  var Layout = App.Layout = { cache: {}, upCache: {}, current: null, free: null, rects: [] };
  var ALL = ['lay-btn-s', 'lay-side', 'lay-text-s', 'lay-head-s', 'lay-head-hide', 'lay-fold'];

  function steps(W, H, cardOpen) {
    var list = [{ name: 'normal', cls: [] }];
    var cur = [];
    function add(name, c) { cur = cur.concat([c]); list.push({ name: name, cls: cur.slice() }); }
    add('small-buttons', 'lay-btn-s');
    if (cardOpen && W > H) add('side-card', 'lay-side');
    add('small-text', 'lay-text-s');
    add('short-header', 'lay-head-s');
    if (cardOpen) add('no-header', 'lay-head-hide');
    if (cardOpen) add('folded', 'lay-fold');
    return list;
  }

  function el(id) { return document.getElementById(id); }
  function shown(e) {
    if (!e || e.hidden) return false;
    var r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function box(e) { var r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, id: e.id }; }
  function overlap(a, b, gap) {
    gap = gap || 0;
    return a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
  }
  Layout.overlap = overlap;

  function uiRects() {
    return ['header', 'card', 'tourBtn', 'credit', 'message'].map(el).filter(shown).map(box);
  }

  // kind: 'above' the card, 'left' of it, or (by default) whichever is bigger.
  function freeRect(W, H, kind) {
    var top = 0, bottom = H;
    var header = el('header');
    if (shown(header)) top = box(header).y + box(header).h + 4;
    ['tourBtn', 'credit'].forEach(function (id) { var e = el(id); if (shown(e)) bottom = Math.min(bottom, box(e).y - 4); });
    var card = el('card');
    if (!shown(card)) return { x: 0, y: top, w: W, h: Math.max(0, bottom - top) };
    var c = box(card);
    var a = { x: 0, y: top, w: W, h: Math.max(0, Math.min(bottom, c.y - 4) - top) };
    var b = { x: 0, y: top, w: Math.max(0, c.x - 4), h: Math.max(0, bottom - top) };
    if (kind === 'above') return a;
    if (kind === 'left') return b;
    return a.w * a.h >= b.w * b.h ? a : b;
  }

  function overflows(e) {
    return e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1;
  }

  function check(W, H) {
    if (shown(el('message'))) placeMessage(freeRect(W, H));
    var rects = uiRects();
    for (var i = 0; i < rects.length; i++) {
      var r = rects[i];
      if (r.x < -0.5 || r.y < -0.5 || r.x + r.w > W + 0.5 || r.y + r.h > H + 0.5) return 'off-screen ' + r.id;
      for (var j = i + 1; j < rects.length; j++) if (overlap(r, rects[j])) return 'overlap ' + r.id + '/' + rects[j].id;
    }
    var fit = ['cardTitle', 'cardText', 'cardNick', 'nextBtn', 'readBtn', 'backBtn', 'tourBtn', 'notice'];
    var h1 = document.querySelector('#header h1');
    if (shown(h1) && overflows(h1)) return 'overflow header';
    for (var k = 0; k < fit.length; k++) {
      var e = el(fit[k]);
      if (shown(e) && overflows(e)) return 'overflow ' + fit[k];
    }
    var cb = document.querySelector('#card .card-body');
    if (shown(cb) && overflows(cb)) return 'overflow card-body';
    var free = freeRect(W, H);
    var needs3d = App.st && App.st.mode !== 'flat';
    var minFree = needs3d ? 110 : 0;
    if (Math.min(free.w, free.h) < minFree) return 'no room for the model';
    // On a sideways screen a thin strip is no place for the shuttle.
    if (needs3d && W > H && free.h < H * 0.4) return 'too flat for the model';
    var msg = el('message');
    if (shown(msg) && (overflows(msg) || box(msg).h > free.h + 0.5)) return 'message too big';
    return '';
  }

  function placeMessage(free) {
    var msg = el('message');
    msg.classList.toggle('wide', free.w > free.h * 1.3);
    msg.style.left = free.x + 'px';
    msg.style.top = free.y + 'px';
    msg.style.width = free.w + 'px';
    msg.style.height = free.h + 'px';
  }

  function apply(viewer, cls) {
    ALL.forEach(function (c) { viewer.classList.toggle(c, cls.indexOf(c) >= 0); });
    var header = el('header');
    var hb = shown(header) ? box(header).y + box(header).h : 0;
    viewer.style.setProperty('--head-b', hb + 'px');
  }

  /* While a card is open, one layout must suit every card (the longest one
     decides), so stepping through the tour doesn't change the card's shape
     or turn the stack over from one card to the next. The way up is decided
     once per size from the unfolded card with the least room, and kept for
     folding too. */
  // Screen readers shouldn't hear every card while the search tries them.
  // Screen readers announce after the task ends, so stay "off" until the next frame.
  var quietUntilFrame = false;
  function quiet(fn) {
    var card = el('card');
    card.setAttribute('aria-live', 'off');
    if (!quietUntilFrame) {
      quietUntilFrame = true;
      requestAnimationFrame(function () { quietUntilFrame = false; card.setAttribute('aria-live', 'polite'); });
    }
    return fn();
  }

  function checkAllCards(W, H) { return quiet(function () { return checkAllCardsLoud(W, H); }); }
  function checkAllCardsLoud(W, H) {
    var parts = App.PARTS, cur = App.partById(App.st.card), bad = '';
    for (var i = 0; i < parts.length && !bad; i++) {
      App.fillCard(parts[i]);
      bad = check(W, H);
      if (bad) bad = parts[i].id + ': ' + bad;
    }
    App.fillCard(cur);
    return bad;
  }

  // For an open card: which side of it the shuttle goes, and which way up.
  // Both are chosen once, from every card unfolded, so they stay put
  // through the tour and when the card folds.
  function cardPlan(W, H, viewer, cls) { return quiet(function () { return cardPlanLoud(W, H, viewer, cls); }); }
  function cardPlanLoud(W, H, viewer, cls) {
    var card = el('card'), folded = card.classList.contains('folded');
    var parts = App.PARTS, cur = App.partById(App.st.card);
    var least = { above: null, left: null };
    card.classList.remove('folded');
    apply(viewer, cls.filter(function (c) { return c !== 'lay-fold'; }));
    for (var i = 0; i < parts.length; i++) {
      App.fillCard(parts[i]);
      ['above', 'left'].forEach(function (k) {
        var f = freeRect(W, H, k);
        if (!least[k] || f.w * f.h < least[k].w * least[k].h) least[k] = f;
      });
    }
    App.fillCard(cur);
    card.classList.toggle('folded', folded);
    apply(viewer, cls);
    var kind = least.above.w * least.above.h >= least.left.w * least.left.h ? 'above' : 'left';
    var f = least[kind];
    return { kind: kind, up: f.h > f.w * 1.1 };
  }

  Layout.update = function (force) {
    var viewer = el('viewer');
    if (!viewer || viewer.hidden) return;
    var W = window.innerWidth, H = window.innerHeight;
    var st = App.st || {};
    var open = !!st.card;
    var key = [W, H, open ? 'card' : '-', st.folded ? 1 : 0, st.mode, st.model, el('notice').textContent, el('readBtn').hidden ? 0 : 1].join('|');
    var list = steps(W, H, open);
    var pick = Layout.cache[key];
    if (pick == null || force) {
      pick = list.length - 1;
      Layout.why = [];
      for (var i = 0; i < list.length; i++) {
        apply(viewer, list[i].cls);
        var bad = open ? checkAllCards(W, H) : check(W, H);
        Layout.why.push(list[i].name + (bad ? ': ' + bad : ': ok'));
        if (!bad) { pick = i; break; }
      }
      Layout.cache[key] = pick;
    }
    apply(viewer, list[pick].cls);
    var up, kind;
    if (open) {
      var upKey = [W, H, st.mode, st.model, el('notice').textContent, el('readBtn').hidden ? 0 : 1].join('|');
      if (Layout.upCache[upKey] == null || force) Layout.upCache[upKey] = cardPlan(W, H, viewer, list[pick].cls);
      up = Layout.upCache[upKey].up;
      kind = Layout.upCache[upKey].kind;
    }
    Layout.current = list[pick].name;
    var free = freeRect(W, H, kind);
    if (shown(el('message'))) placeMessage(free);
    var ld = el('loading');
    if (!ld.hidden) {
      ld.style.left = free.x + 'px'; ld.style.top = free.y + 'px';
      ld.style.width = free.w + 'px'; ld.style.height = free.h + 'px';
    }
    Layout.free = free;
    Layout.rects = uiRects();
    if (App.setFreeRect) App.setFreeRect(free, up);
    if (App.Labels) App.Labels.update(true);
  };

  /* ======================================================================
     Section 3: Labels
     A dot on each part the camera can see, and its name beside it.
     Names take turns: the most important ones that fit are shown, a name
     keeps its side while it still fits, and a name may partly cover a dot
     but never sits on a dot's middle. A tap on or near a dot opens the
     nearest part.
     ====================================================================== */

  var Labels = App.Labels = { els: {}, side: {}, visible: [], names: [], occ: {}, lastOcc: 0 };
  var SIDES = ['r', 'l', 't', 'b', 'tr', 'tl', 'br', 'bl'];
  var GAP = 14;
  var DOT_SPACE = 27; // a dot is 24 px across, the open one 30 px

  Labels.init = function (container) {
    Labels.container = container;
    App.PARTS.forEach(function (p) {
      var dot = document.createElement('div');
      dot.className = 'dot';
      dot.setAttribute('data-part', p.id);
      dot.hidden = true;
      // Names let every touch through to the shuttle, so a drag, pinch or
      // wheel that starts on one still turns or zooms it. Taps are decided in
      // Labels.tapAt.
      var name = document.createElement('div');
      name.className = 'name';
      name.textContent = p.label;
      name.setAttribute('data-part', p.id);
      name.hidden = true;
      container.appendChild(dot);
      container.appendChild(name);
      Labels.els[p.id] = { dot: dot, name: name, w: 0, h: 0 };
    });
  };

  Labels.reset = function () { Labels.side = {}; Labels.occ = {}; Labels.lastOcc = 0; Labels.update(true); };

  function hideAll() {
    Object.keys(Labels.els).forEach(function (id) { Labels.els[id].dot.hidden = true; Labels.els[id].name.hidden = true; });
    Labels.visible = [];
    Labels.names = [];
  }

  var ray = null, v3 = null, v3b = null;
  function occluded(three, p) {
    ray = ray || new THREE.Raycaster();
    v3b = v3b || new THREE.Vector3();
    var cam = three.camera.position;
    v3b.copy(p).sub(cam);
    var dist = v3b.length();
    ray.set(cam, v3b.normalize());
    ray.far = dist;
    var hits = ray.intersectObjects(three.meshes, false);
    return hits.length > 0 && hits[0].distance < dist - 0.45;
  }

  function nameRect(side, x, y, w, h) {
    var far = side.length === 2 && /\d/.test(side[1]) ? +side[1] : 1;
    if (far > 1) {
      var g = GAP * (far === 2 ? 2.5 : 4);
      side = side[0];
      if (side === 'r') return { x: x + g, y: y - h / 2, w: w, h: h };
      if (side === 'l') return { x: x - g - w, y: y - h / 2, w: w, h: h };
      if (side === 't') return { x: x - w / 2, y: y - g - h, w: w, h: h };
      return { x: x - w / 2, y: y + g, w: w, h: h };
    }
    switch (side) {
      case 'r': return { x: x + GAP, y: y - h / 2, w: w, h: h };
      case 'l': return { x: x - GAP - w, y: y - h / 2, w: w, h: h };
      case 't': return { x: x - w / 2, y: y - GAP - h, w: w, h: h };
      case 'b': return { x: x - w / 2, y: y + GAP, w: w, h: h };
      case 'tr': return { x: x + 6, y: y - GAP - h, w: w, h: h };
      case 'tl': return { x: x - 6 - w, y: y - GAP - h, w: w, h: h };
      case 'br': return { x: x + 6, y: y + GAP, w: w, h: h };
      default: return { x: x - 6 - w, y: y + GAP, w: w, h: h };
    }
  }

  // How far a point is from a rectangle (0 inside it).
  function rectDist(x, y, r) {
    var dx = Math.max(r.x - x, 0, x - (r.x + r.w)), dy = Math.max(r.y - y, 0, y - (r.y + r.h));
    return Math.sqrt(dx * dx + dy * dy);
  }
  // Other dots that would make a name at r unclear: it covers part of them, or
  // it isn't clearly (NAME_MARGIN px) nearer its own dot than theirs.
  var NAME_MARGIN = 12;
  function crowding(r, own, visible, st) {
    var mine = rectDist(own.x, own.y, r), out = [];
    for (var i = 0; i < visible.length; i++) {
      var o = visible[i];
      if (o === own || o.gone) continue;
      var d = rectDist(o.x, o.y, r), rad = st.card === o.id ? 15 : 12;
      if (d < rad + 3 || d < mine + NAME_MARGIN) out.push(o);
    }
    return out;
  }

  Labels.update = function (force) {
    var three = App.three, st = App.st || {};
    if (!Labels.container) return;
    if (!App.has3d() || st.screen !== 'viewer' || three.turning) { hideAll(); return; }
    var W = window.innerWidth, H = window.innerHeight;
    var ui = Layout.rects || [];
    var now = performance.now();
    var doOcc = force || now - Labels.lastOcc > 160;
    if (doOcc) Labels.lastOcc = now;
    v3 = v3 || new THREE.Vector3();
    three.camera.updateMatrixWorld();

    // Most important first: the open part, or the one just closed, then the tour order.
    var order = App.TOUR.slice();
    var first = st.card || st.lastCard;
    if (first) { order.splice(order.indexOf(first), 1); order.unshift(first); }

    var visible = [];
    order.forEach(function (id) {
      var p = App.partById(id), e = Labels.els[id];
      var found = null;
      for (var i = 0; i < p.at.length && !found; i++) {
        var key = id + i;
        var pt = new THREE.Vector3(p.at[i][0], p.at[i][1], p.at[i][2]).applyMatrix4(three.inner.matrixWorld);
        if (doOcc) Labels.occ[key] = occluded(three, pt);
        if (Labels.occ[key]) continue;
        v3.copy(pt).project(three.camera);
        if (v3.z > 1 || v3.z < -1) continue;
        var x = (v3.x + 1) / 2 * W, y = (1 - v3.y) / 2 * H;
        if (x < 12 || y < 12 || x > W - 12 || y > H - 12) continue;
        var d = { x: x - 16, y: y - 16, w: 32, h: 32 }; // the selected dot is 30 px
        var under = false;
        for (var u = 0; u < ui.length; u++) if (overlap(d, ui[u])) { under = true; break; }
        if (under) continue;
        // Dots take turns too: none sits on a more important one.
        var crowded = false;
        for (var c = 0; c < visible.length; c++) {
          var o = visible[c];
          if ((o.x - x) * (o.x - x) + (o.y - y) * (o.y - y) < DOT_SPACE * DOT_SPACE) { crowded = true; break; }
        }
        if (crowded) continue;
        found = { id: id, x: x, y: y };
      }
      if (found) {
        visible.push(found);
        e.dot.hidden = false;
        e.dot.style.transform = 'translate(' + found.x.toFixed(1) + 'px,' + found.y.toFixed(1) + 'px)';
        e.dot.classList.toggle('on', st.card === id);
        e.dot.classList.toggle('dim', !!st.card && st.card !== id);
      } else {
        e.dot.hidden = true;
        e.name.hidden = true;
      }
    });

    // Names take turns, most important first.
    var placed = [];
    visible.forEach(function (v) {
      var e = Labels.els[v.id];
      if (v.gone) return;
      if (!e.w) { e.name.hidden = false; e.w = e.name.offsetWidth; e.h = e.name.offsetHeight; }
      var prev = Labels.side[v.id];
      var sides = prev ? [prev].concat(SIDES.filter(function (s) { return s !== prev; })) : SIDES;
      // The open card's part (or the one just closed) always gets its name:
      // it may sit further out, and crowding dots step aside for it.
      var current = (st.card || st.lastCard) === v.id;
      if (current) sides = sides.concat(['r2', 'l2', 't2', 'b2', 'r3', 'l3', 't3', 'b3']);
      var chosen = null, rect = null, fallback = null;
      for (var i = 0; i < sides.length && !chosen; i++) {
        var r = nameRect(sides[i], v.x, v.y, e.w, e.h);
        if (r.x < 4 || r.y < 4 || r.x + r.w > W - 4 || r.y + r.h > H - 4) continue;
        var ok = true;
        for (var u = 0; u < ui.length && ok; u++) if (overlap(r, ui[u], 2)) ok = false;
        for (var k = 0; k < placed.length && ok; k++) if (overlap(r, placed[k], 3)) ok = false;
        if (!ok) continue;
        var crowd = crowding(r, v, visible, st);
        if (!crowd.length) { chosen = sides[i]; rect = r; }
        else if (current && (!fallback || crowd.length < fallback.crowd.length)) fallback = { side: sides[i], r: r, crowd: crowd };
      }
      // The open card's name must show: if every place is crowded, the
      // dots crowding the best place step aside (they are hidden).
      if (!chosen && fallback) {
        chosen = fallback.side; rect = fallback.r;
        fallback.crowd.forEach(function (o) { o.gone = true; Labels.els[o.id].dot.hidden = true; Labels.els[o.id].name.hidden = true; });
      }
      if (chosen) {
        Labels.side[v.id] = chosen;
        rect.id = v.id;
        placed.push(rect);
        e.name.hidden = false;
        e.name.style.transform = 'translate(' + rect.x.toFixed(1) + 'px,' + rect.y.toFixed(1) + 'px)';
        e.name.classList.toggle('on', st.card === v.id);
        e.name.classList.toggle('dim', !!st.card && st.card !== v.id);
      } else if (!v.gone) {
        e.name.hidden = true;
        // A dot with no name is just clutter: hide it, unless it is the open card's part.
        if (!current) { e.dot.hidden = true; v.gone = true; }
      }
    });
    visible = visible.filter(function (v) { return !v.gone; });
    Labels.visible = visible;
    Labels.names = placed;
  };

  Labels.tapAt = function (x, y) {
    // A tap on a name opens its part.
    for (var i = 0; i < Labels.names.length; i++) {
      var n = Labels.names[i];
      if (x >= n.x - 4 && x <= n.x + n.w + 4 && y >= n.y - 4 && y <= n.y + n.h + 4) { App.openPart(n.id); return; }
    }
    // Otherwise the nearest dot, if the tap is on or near one.
    var best = null, bestD = 48 * 48;
    Labels.visible.forEach(function (v) {
      var d = (v.x - x) * (v.x - x) + (v.y - y) * (v.y - y);
      if (d < bestD) { bestD = d; best = v; }
    });
    if (best) App.openPart(best.id);
  };
})();
