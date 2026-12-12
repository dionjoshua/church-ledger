/**
 * FLOOR PLAN DRAWING BOARD
 * One floor seen from above: drag rooms, pull their corners, draw rooms, kitchens,
 * halls and balconies, cut pieces off or add them, and drag people from room to room.
 * It keeps no records. building.js tells it what to show, and it reports what the user
 * did. The rules about shapes (no overlaps, smallest size) are in building-core.js.
 */
(function () {
  'use strict';

  var C = window.BuildingCalc, P = C && C.PLAN;
  if (!P) return;
  var WIDE = P.x1 - P.x0, DEEP = P.y1 - P.y0 + 5;          // the whole plot in squares, with 5 rows for the road
  // The sheet is a window on the plot ("cur", in squares). Until somebody zooms or looks
  // around it fits the building, with space to spare on every side.
  var SYMBOLS = {
    room: 'M3 19v-9M3 16h18v3M21 16v-3a3 3 0 0 0-3-3h-7v6M5.5 12.5a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0',
    shop: 'M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0a3 3 0 0 1-6 0a3 3 0 0 1-6 0M10 20v-5h4v5',
    hall: 'M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM6 18v2M18 18v2',
    kitchen: 'M4 4h16v16H4zM6.5 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13.5 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6.5 15.2a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13.5 15.2a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
    bathroom: 'M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM6 12V6a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2',
    corridor: 'M3 12h18M7 8l-4 4l4 4M17 8l4 4l-4 4',
    stairs: 'M3 20h5v-4h4v-4h4V8h5V4',
    balcony: 'M3 11h18M4 20h16M5 11v9M9.7 11v9M14.3 11v9M19 11v9M8 7a4 4 0 0 1 8 0',
    store: 'M4 8l8-4l8 4v8l-8 4l-8-4zM4 8l8 4l8-4M12 12v8'
  };
  window.planSymbol = function (k) { return '<svg class="pl-sym" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (SYMBOLS[k] || '') + '"/></svg>'; };

  window.createFloorPlan = function (host, on) {
    if (!host) return null;
    host.innerHTML = '<div class="pl-tools" role="group" aria-label="Draw on the plan"></div><div class="pl-wrap"><div class="pl-sheet"><div class="pl-world">' +
      '<svg class="pl-ground" viewBox="' + P.x0 + ' ' + P.y0 + ' ' + WIDE + ' ' + DEEP + '" preserveAspectRatio="none" aria-hidden="true"><defs><pattern id="pl-grid" width="2" height="2" patternUnits="userSpaceOnUse"><path d="M2 0H0V2"/></pattern></defs>' +
      '<rect class="pl-squares" x="' + P.x0 + '" y="' + P.y0 + '" width="' + WIDE + '" height="' + (DEEP - 5) + '"/><path class="pl-floor"/><path class="pl-floor-grid"/><path class="pl-floor-line"/>' +
      '<g class="pl-way"><rect class="pl-road" x="' + P.x0 + '" y="0.6" width="' + WIDE + '" height="' + (DEEP + 5) + '"/><path class="pl-dashes" d="M' + P.x0 + ' 2.8H' + P.x1 + '"/></g></svg>' +
      '<div class="pl-rooms"></div><div class="pl-frame">' + ['nw', 'ne', 'sw', 'se'].map(function (g) { return '<i class="pl-grip is-' + g + '" data-grip="' + g + '"></i>'; }).join('') + '</div><div class="pl-ghost"></div></div>' +
      '<span class="pl-street">Road</span><div class="pl-zoom"><button type="button" data-zoom="1.35" aria-label="Zoom out">−</button><button type="button" data-zoom="0">Fit</button><button type="button" data-zoom="0.74" aria-label="Zoom in">+</button></div></div></div>';
    var sheet = host.querySelector('.pl-sheet'), layer = host.querySelector('.pl-rooms'), ghost = host.querySelector('.pl-ghost'), world = host.querySelector('.pl-world'), frame = host.querySelector('.pl-frame'), way = host.querySelector('.pl-way'), street = host.querySelector('.pl-street');
    var base = ['.pl-floor', '.pl-floor-grid', '.pl-floor-line'].map(function (q) { return host.querySelector(q); });
    var now = null, nodes = {}, drag = null, cur = null, free = false, floorId = '', touches = {}, pinch = null, last = null, nudging = 0;

    // ── The window on the plot ──
    function ratio() { return sheet.clientWidth / Math.max(1, sheet.clientHeight) || 44 / 37; }
    function front() { return Math.min(P.y1, now.road); }        // nothing is built on the road
    function look(v, still) {                                  // v: { x, y, w }
      var a = ratio(), w = clamp(v.w, 14, WIDE), h = w / a;
      cur = { w: w, h: h, x: clamp(v.x, P.x0, P.x1 - w), y: Math.min(now.road + 5 - h, Math.max(P.y0, v.y)) };      // the road is the end of the plot
      sheet.classList.toggle('is-still', !!still);
      world.style.width = WIDE / w * 100 + '%'; world.style.height = DEEP / h * 100 + '%';
      world.style.left = (P.x0 - cur.x) / w * 100 + '%'; world.style.top = (P.y0 - cur.y) / h * 100 + '%';
      street.style.top = (now.road + 2.8 - cur.y) / h * 100 + '%';
      Object.keys(nodes).forEach(function (id) { crowd(nodes[id]); });
    }
    function fit(still) {
      var all = [].concat(now.floor, Object.keys(now.boxes).map(function (k) { return now.boxes[k]; }).filter(Boolean)), a = ratio();
      var x0 = 1e9, x1 = -1e9, y0 = 1e9;
      all.forEach(function (r) { x0 = Math.min(x0, r.x); x1 = Math.max(x1, r.x + r.w); y0 = Math.min(y0, r.y); });
      var h = now.road + 5 - (y0 - 5), w = Math.max(x1 - x0 + 10, h * a);
      look({ w: w, x: (x0 + x1 - w) / 2, y: now.road + 5 - w / a }, still);
    }
    function zoom(k, p) {                                     // p stays where it is on the sheet
      free = true; p = p || { x: cur.x + cur.w / 2, y: cur.y + cur.h / 2 };
      var w = clamp(cur.w * k, 14, WIDE); k = w / cur.w;
      look({ w: w, x: p.x - (p.x - cur.x) * k, y: p.y - (p.y - cur.y) * k });
    }

    // ── Drawing ──
    function place(el, b) {
      el.style.left = (b.x - P.x0) / WIDE * 100 + '%'; el.style.top = (b.y - P.y0) / DEEP * 100 + '%';
      el.style.width = b.w / WIDE * 100 + '%'; el.style.height = b.h / DEEP * 100 + '%';
    }
    function fillPath(rects) { return rects.map(function (r) { return 'M' + r.x + ' ' + r.y + 'h' + r.w + 'v' + r.h + 'h' + -r.w + 'z'; }).join(''); }
    function linePath(grid) { return C.edges(grid).map(function (e) { return 'M' + e.x + ' ' + e.y + (e.side % 2 ? 'v' : 'h') + e.len; }).join(''); }
    function form(el, g) {                                 // the outline of one room, and where its name goes
      var key = JSON.stringify([g.w, g.h, (g.shape || []).map(function (r) { return [r.x - g.x, r.y - g.y, r.w, r.h]; })]);
      if (el._form === key) return;
      el._form = key;
      var rects = C.parts(g), m = C.mainRect(g), svg = el.firstChild, inner = svg.nextSibling;
      svg.setAttribute('viewBox', g.x + ' ' + g.y + ' ' + g.w + ' ' + g.h);
      svg.firstChild.setAttribute('d', fillPath(rects)); svg.lastChild.setAttribute('d', linePath(C.squares(rects)));
      inner.style.left = (m.x - g.x) / g.w * 100 + '%'; inner.style.top = (m.y - g.y) / g.h * 100 + '%'; inner.style.width = m.w / g.w * 100 + '%'; inner.style.height = m.h / g.h * 100 + '%';
      el._main = m; crowd(el);
    }
    function crowd(el) {                                      // how much writing fits
      var m = el._main, k = cur ? 44 / cur.w : 1;
      if (!m) return;
      el.classList.toggle('is-small', m.w * k < 8 || m.h * k < 7); el.classList.toggle('is-tiny', m.w * k < 4.2 || m.h * k < 3.4);
    }
    function put(id, g) { if (nodes[id] && g) { form(nodes[id], g); place(nodes[id], g); } }
    function show(boxes) { Object.keys(nodes).forEach(function (id) { put(id, boxes && boxes[id] || now.boxes[id]); }); }
    function drawFloor(shape, boxes) {
      var g = C.ground(shape, Object.assign({}, now.boxes, boxes), function (id) { return now.balconies[id]; }).floor, fill = fillPath(C.rectsOf(g));
      base[0].setAttribute('d', fill); base[1].setAttribute('d', fill); base[2].setAttribute('d', linePath(g));
    }
    function text(tag, cls, value) { var n = document.createElement(tag); n.className = cls; n.textContent = value; return n; }
    function fill(el, r) {
      el.innerHTML = '<svg class="pl-form" preserveAspectRatio="none" aria-hidden="true"><path class="pl-fill"/><path class="pl-line"/></svg><div class="pl-in"></div>';
      el._form = '';
      var inner = el.lastChild, people = text('div', 'pl-people', '');
      if (r.area) inner.innerHTML = window.planSymbol(r.area);
      inner.appendChild(text('b', 'pl-name', r.name));
      if (r.kind) inner.appendChild(text('small', 'pl-kind', r.kind));
      r.people.forEach(function (p) {
        var t = text('button', 'pl-person', ''), face = text('i', 'bx-face', p.name.charAt(0).toUpperCase());
        t.type = 'button'; t.dataset.person = p.id; t.setAttribute('aria-label', p.name); face.style.background = '#' + p.colour;
        t.appendChild(face); t.appendChild(text('span', '', p.name));
        people.appendChild(t);
      });
      if (r.people.length) inner.appendChild(people);
      ['nw', 'ne', 'sw', 'se'].forEach(function (g) { var n = text('i', 'pl-grip is-' + g, ''); n.dataset.grip = g; el.appendChild(n); });
    }
    function render(next) {
      now = next;
      if (drag) return;                                      // not while something is held: end() draws it
      host.classList.toggle('is-on', !!now);
      if (!now) { layer.textContent = ''; nodes = {}; cur = null; floorId = ''; touches = {}; pinch = null; return; }
      var fresh = floorId !== now.id;                        // another floor: look at all of it
      if (fresh) { floorId = now.id; free = false; }
      var seen = {};
      now.balconies = {};
      now.rooms.forEach(function (r) {
        var b = now.boxes[r.id], el = nodes[r.id], key = JSON.stringify([r.name, r.kind, r.area, r.people.map(function (p) { return [p.id, p.name]; })]);
        if (!b) return;
        seen[r.id] = 1; if (r.area === 'balcony') now.balconies[r.id] = 1;
        if (!el) { el = nodes[r.id] = document.createElement('div'); el.dataset.room = r.id; layer.appendChild(el); }
        if (el._key !== key) { el._key = key; fill(el, r); }
        el.className = 'pl-room is-' + r.state + (r.area ? ' is-' + r.area : '') + (r.id === now.selected ? ' is-picked' : '');
        el._form = ''; put(r.id, b);
      });
      Object.keys(nodes).forEach(function (id) { if (!seen[id]) { nodes[id].remove(); delete nodes[id]; } });
      sheet.classList.toggle('has-tool', !!now.tool); sheet.classList.toggle('is-shaping', now.tool === 'shape');
      drawFloor(now.floor);
      way.style.transform = 'translate(0px,' + now.road + 'px)';
      var b = !now.tool && !now.boxes[now.selected] && C.floorBox(now.floor);
      frame.classList.toggle('is-on', !!b); if (b) place(frame, b);
      if (free && cur) look(cur); else fit(fresh);
    }
    if (window.ResizeObserver) new ResizeObserver(function () { if (now && cur && !drag) { if (free) look(cur, true); else fit(true); } }).observe(sheet);

    // ── Pointer ──
    function cell(e) { var r = world.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * WIDE + P.x0, y: (e.clientY - r.top) / r.height * DEEP + P.y0 }; }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function covers(rects, p) { return rects.some(function (r) { return p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h; }); }
    function roomAt(p) { return Object.keys(nodes).filter(function (id) { return covers(C.parts(now.boxes[id]), p); })[0] || ''; }
    function drawn(p, q) {                                   // whole squares between two points
      var x0 = clamp(Math.floor(Math.min(p.x, q.x)), P.x0, P.x1), y0 = clamp(Math.floor(Math.min(p.y, q.y)), P.y0, front()), x1 = clamp(Math.ceil(Math.max(p.x, q.x)), P.x0, P.x1), y1 = clamp(Math.ceil(Math.max(p.y, q.y)), P.y0, front());
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    function mark(box, cls) { ghost.className = 'pl-ghost is-on ' + cls; place(ghost, box); }
    function spotFor(p) {                                     // a tap with something chosen: the largest usual size that fits there
      var balcony = now.tool === 'balcony', ground = C.squares(now.floor), x = Math.floor(p.x), y = Math.floor(p.y), out = null;
      (balcony ? [[10, 4], [4, 10], [8, 3], [3, 8], [5, 2], [2, 5]] : [[12, 10], [10, 8], [8, 6], [6, 5], [4, 4], [3, 3], [2, 2]]).some(function (s) {
        var best = 1e9;
        for (var i = 0; i < s[0]; i++) for (var j = 0; j < s[1]; j++) {
          var b = { x: x - i, y: y - j, w: s[0], h: s[1] }, far = Math.hypot(i - s[0] / 2, j - s[1] / 2), n = 0;
          if (far >= best || !C.onPlan(b) || b.y + b.h > front() || !C.isFree(now.boxes, b)) continue;
          if (!balcony) { C.squares([b], ground.slice(), 0).forEach(function (v, k) { if (ground[k] && !v) n++; }); if (n < s[0] * s[1]) continue; }
          best = far; out = b;
        }
        return !!out;
      });
      // a thin gap left to a wall or a neighbour is filled
      if (out) [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) {
        for (var n = 1; n <= 2; n++) {
          var strip = { x: d[0] > 0 ? out.x + out.w : d[0] ? out.x - n : out.x, y: d[1] > 0 ? out.y + out.h : d[1] ? out.y - n : out.y, w: d[0] ? n : out.w, h: d[1] ? n : out.h };
          var open = function (b) { return C.isFree(now.boxes, b) && C.squares([b]).every(function (v, k) { return !v || balcony || ground[k]; }) && b.x >= P.x0 && b.y >= P.y0 && b.x + b.w <= P.x1 && b.y + b.h <= front(); };
          if (!open(strip)) break;
          var past = { x: d[0] > 0 ? out.x + out.w + n : d[0] ? out.x - n - 1 : out.x, y: d[1] > 0 ? out.y + out.h + n : d[1] ? out.y - n - 1 : out.y, w: d[0] ? 1 : out.w, h: d[1] ? 1 : out.h };
          if (!open(past)) { out = { x: Math.min(out.x, strip.x), y: Math.min(out.y, strip.y), w: out.w + (d[0] ? n : 0), h: out.h + (d[1] ? n : 0) }; break; }
        }
      });
      return out;
    }

    function two() { var k = Object.keys(touches), a = touches[k[0]], b = touches[k[1]]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; }
    sheet.addEventListener('pointerdown', function (e) {
      if (!now || e.target.closest('.pl-zoom')) return;
      if (e.pointerType === 'touch') {
        if (e.isPrimary) touches = {};
        touches[e.pointerId] = { x: e.clientX, y: e.clientY };
        if (Object.keys(touches).length === 2) {               // two fingers: zoom and look around
          if (drag) end({ pointerId: drag.pointer }, true);
          var t = two(), c = cell({ clientX: t.x, clientY: t.y });
          pinch = { far: t.far, w: cur.w, at: c }; free = true;
          return;
        }
      }
      if (pinch || drag || (e.pointerType === 'mouse' && e.button)) return;
      var tool = now.tool, p = cell(e), person = !tool && e.target.closest('.pl-person'), grip = !tool && e.target.closest('.pl-grip'), id = grip ? grip.parentNode.dataset.room : roomAt(p);
      if (tool && p.y > front()) return;                       // the road
      drag = { id: id, pointer: e.pointerId, at: p, x: e.clientX, y: e.clientY, far: false, out: null, tool: tool };
      if (person) { drag.kind = 'person'; drag.person = person.dataset.person; drag.el = person; }
      else if (grip) { drag.kind = id ? 'size' : 'floor'; drag.grip = grip.dataset.grip; if (!id) drag.box = C.floorBox(now.floor); }
      else if (tool === 'shape') {
        drag.kind = 'shape'; drag.id = now.boxes[now.selected] ? now.selected : '';
        drag.add = drag.id ? !covers(C.parts(now.boxes[drag.id]), p) : !covers(now.floor, p);
      } else if (id && !tool) drag.kind = 'room';
      else if (tool) drag.kind = 'draw';
      else { drag.kind = 'look'; drag.view = cur; }
      if (drag.id) drag.box = now.boxes[drag.id];
    });
    // Holding something at the edge of the sheet moves the sheet along
    function nudge() {
      nudging = 0;
      if (!drag || !drag.far || !/room|size|floor|shape|draw/.test(drag.kind)) return;
      var r = sheet.getBoundingClientRect(), side = function (v, a, b) { return v < a + 26 ? -1 : v > b - 26 ? 1 : 0; }, dx = side(last.clientX, r.left, r.right), dy = side(last.clientY, r.top, r.bottom), was = cur;
      if (dx || dy) {
        look({ w: cur.w, x: cur.x + dx * cur.w * 0.009, y: cur.y + dy * cur.w * 0.009 }, true);
        if (cur.x !== was.x || cur.y !== was.y) moved(last);
      }
      nudging = requestAnimationFrame(nudge);
    }
    window.addEventListener('pointermove', function (e) {
      if (touches[e.pointerId]) touches[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (pinch) {
        if (Object.keys(touches).length < 2) return;
        var t = two(), r = sheet.getBoundingClientRect(), w = pinch.w * pinch.far / t.far;
        w = clamp(w, 14, WIDE);
        look({ w: w, x: pinch.at.x - (t.x - r.left) / r.width * w, y: pinch.at.y - (t.y - r.top) / r.width * w }, true);
        return;
      }
      last = { clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId };
      moved(last);
      if (drag && drag.far && !nudging) nudging = requestAnimationFrame(nudge);
    });
    function moved(e) {
      if (!drag || e.pointerId !== drag.pointer) return;
      if (!drag.far) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
        drag.far = true;
        try { sheet.setPointerCapture(e.pointerId); } catch (x) {}
        if (drag.kind === 'room' || drag.kind === 'size') nodes[drag.id].classList.add('is-held');
        if (drag.kind === 'person') { drag.el.classList.add('is-held'); nodes[drag.id].classList.add('is-lending'); }
      }
      if (drag.kind === 'look') {
        var s = sheet.getBoundingClientRect(), v = drag.view; free = true;
        look({ w: v.w, x: v.x - (e.clientX - drag.x) / s.width * v.w, y: v.y - (e.clientY - drag.y) / s.height * v.h }, true);
        return;
      }
      var p = cell(e), b = drag.box, o = null, to;
      if (drag.kind === 'person') {
        drag.el.style.transform = 'translate(' + (e.clientX - drag.x) + 'px,' + (e.clientY - drag.y) + 'px) scale(1.15)';
        to = roomAt(p);
        Object.keys(nodes).forEach(function (k) { nodes[k].classList.toggle('is-target', k === to && to !== drag.id && !nodes[k].classList.contains('is-area')); });
        drag.to = to;
      } else if (drag.kind === 'room') {
        var raw = { x: clamp(b.x + p.x - drag.at.x, P.x0, P.x1 - b.w), y: clamp(b.y + p.y - drag.at.y, P.y0, front() - b.h), w: b.w, h: b.h };
        o = C.moveBox(now.boxes, drag.id, { x: Math.round(raw.x), y: Math.round(raw.y), w: b.w, h: b.h });
        if (o) drag.out = o;
        place(nodes[drag.id], raw);
        mark((drag.out || now.boxes)[drag.id], '');
        var swap = drag.out && Object.keys(drag.out).filter(function (k) { return k !== drag.id; })[0];
        Object.keys(nodes).forEach(function (k) { nodes[k].classList.toggle('is-target', k === swap); });
      } else if (drag.kind === 'size' || drag.kind === 'floor') {
        var l = b.x, t = b.y, r = b.x + b.w, d = b.y + b.h, dx = Math.round(p.x - drag.at.x), dy = Math.round(p.y - drag.at.y);
        if (/w/.test(drag.grip)) l = clamp(l + dx, P.x0, r - P.min); else r = clamp(r + dx, l + P.min, P.x1);
        if (/n/.test(drag.grip)) t = clamp(t + dy, P.y0, d - P.min); else d = clamp(d + dy, t + P.min, front());
        if (drag.kind === 'floor') {
          to = { x: l, y: t, w: r - l, h: d - t }; o = C.resizeFloor(now.floor, to);
          if (o) { drag.out = o; drawFloor(o); place(frame, to); }
          return;
        }
        o = C.resizeBox(now.boxes, drag.id, { x: l, y: t, w: r - l, h: d - t });
        if (o) { drag.out = o; show(o); drawFloor(now.floor, o); }
      } else if (drag.kind === 'shape') {
        to = drawn(p, drag.at);
        if (drag.id) { o = C.shapeBox(now.boxes, drag.id, to, drag.add); drag.out = o; show(o); drawFloor(now.floor, o); }
        else { drag.out = o = C.shapeFloor(now.floor, to, drag.add); drawFloor(o || now.floor); }
        mark(to, !o ? 'is-tiny' : drag.add ? 'is-new' : 'is-cut');
      } else {
        to = drawn(p, drag.at);
        o = C.putBox(now.boxes, '+', to); drag.out = o; show(o); mark(to, o ? 'is-new' : 'is-tiny');      // may take a corner of a room
      }
    }
    function end(e, cancelled) {
      if (!drag || e.pointerId !== drag.pointer) return;
      var d = drag; drag = null;
      ghost.className = 'pl-ghost';
      Object.keys(nodes).forEach(function (k) { nodes[k].classList.remove('is-held', 'is-target', 'is-lending'); });
      if (d.el) { d.el.classList.remove('is-held'); d.el.style.transform = ''; }
      if (now && !cancelled) {
        if (!d.far) {                                        // a tap
          if (d.kind === 'person') on.person(d.person);
          else if (d.kind === 'draw') { var s = spotFor(d.at); if (s) on.draw(s, {}); else on.full(); }
          else if (d.kind !== 'shape') on.select(d.id || '');
        } else if (d.kind === 'person') { if (d.to && d.to !== d.id) on.move(d.person, d.to); }
        else if (d.kind === 'draw') { if (d.out) { var box = d.out['+']; delete d.out['+']; on.draw(box, d.out); } }
        else if (d.kind === 'look') { /* only looking around */ }
        else if (d.kind === 'floor' || (d.kind === 'shape' && !d.id)) { if (d.out && !C.same(d.out, now.floor)) on.floor(d.out); }
        else {
          if (d.out && !C.same(d.out[d.id], d.box)) on.change(d.id, d.out, { room: 'Moved', size: 'Resized', shape: 'Changed the shape of' }[d.kind]);
          if (d.kind !== 'shape') on.select(d.id);
        }
      }
      render(now);
    }
    function lift(e) { if (!touches[e.pointerId]) return; delete touches[e.pointerId]; if (Object.keys(touches).length < 2) pinch = null; }
    window.addEventListener('pointerup', function (e) { lift(e); end(e, false); });
    window.addEventListener('pointercancel', function (e) { lift(e); end(e, true); });
    sheet.addEventListener('click', function (e) {
      var b = e.target.closest('[data-zoom]');
      if (!b || !now) return;
      if (+b.dataset.zoom) zoom(+b.dataset.zoom); else { free = false; fit(); }
    });
    sheet.addEventListener('wheel', function (e) {             // pinching on a laptop's touchpad, or Ctrl and the wheel
      if (!now || drag || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -60, 60) * 0.008), cell(e)); sheet.classList.add('is-still');
    }, { passive: false });
    // The keyboard reaches people as buttons; the pointer is handled above
    sheet.addEventListener('keydown', function (e) { var p = e.target.closest('.pl-person'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); on.person(p.dataset.person); } });

    return { render: render };
  };
})();
