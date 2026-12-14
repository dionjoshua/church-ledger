/**
 * BUILDING RECORDS: calculations and cloud storage
 * Shops, long-term rooms, hotel bookings and the separate building account.
 *
 * These records live in their own place in the cloud (/building), apart from the
 * church ledger (/data). Each change saves only the records it touched, so two
 * devices never overwrite each other's work and the church ledger is never
 * rewritten from here.
 *
 * Collections, each a map of id -> record:
 *   units        {name, floor, kind: shop|room|hotel|church, rate, archived, box: {x, y, w, h} on the floor plan}
 *                 shape: the rectangles it is made of, if it is not one plain rectangle
 *   areas        everything that is not rented out: {floor, kind: hall|kitchen|bathroom|corridor|stairs|balcony|store, name (optional), box, shape}
 *   floors       f1|f2|f3 -> {shape}: the outline of a floor, if it is not the plain rectangle
 *   places       church ledger tenant -> {unitId}, used until the building account is set up
 *   tenancies    one per person; several may share a unit, each with their own rent
 *                {unitId, tenant, from: 'YYYY-MM', to, rates: {month: amount}, waived: {month: amount}}
 *   rents        {tenancyId, month, amount, date}
 *   deposits     {tenancyId, kind: in|back|kept, amount, date}
 *   bookings     {unitId, guest, in, out, rate, note, status: ok|cancelled, arrived, leftOn}
 *   bookingPays  {bookingId, amount (negative = refund), date}
 *   entries      {kind: cost|income, category, description, amount, date, month}
 *   transfers    {dir: toChurch|fromChurch, amount, date, week}
 *   functions    {name, date (optional), finished: date} a church programme with its own money (functions.js)
 *   functionMoney {functionId, kind: in|out|move|toChurch|fromChurch, note, amount, date,
 *                 to: the other function when moved, week: the Sunday in the church ledger}
 *   settings     {startMonth, openingBalance, landlordRates: {month: amount},
 *                 churchUntil: the last month whose room rent stays in the church ledger}
 */
(function (global) {
  'use strict';

  var COLLECTIONS = ['units', 'tenancies', 'rents', 'deposits', 'bookings', 'bookingPays', 'entries', 'transfers', 'places', 'areas', 'floors', 'functions', 'functionMoney', 'settings'];

  // ── Helpers ────────────────────────────────────────────────────────────────
  function money(v) { var n = Math.round((parseFloat(v) || 0) * 100) / 100; return n === 0 ? 0 : n; }
  function sum(list, pick) { var t = 0; for (var i = 0; i < list.length; i++) t += pick(list[i]); return money(t); }
  function list(map) {
    return Object.keys(map || {}).map(function (id) { return Object.assign({ id: id }, map[id]); });
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function monthOf(date) { return String(date || '').slice(0, 7); }
  function addMonths(m, n) {
    var i = parseInt(m.slice(0, 4), 10) * 12 + parseInt(m.slice(5, 7), 10) - 1 + n;
    return Math.floor(i / 12) + '-' + pad(i % 12 + 1);
  }
  function dayNumber(date) { return Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86400000); }
  function addDays(date, n) { return new Date((dayNumber(date) + n) * 86400000).toISOString().slice(0, 10); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function emptyState() { var s = {}; COLLECTIONS.forEach(function (c) { s[c] = {}; }); return s; }
  // Firebase drops empty maps, so anything missing is simply empty.
  function normalise(raw) {
    var s = emptyState();
    COLLECTIONS.forEach(function (c) { if (raw && raw[c] && typeof raw[c] === 'object') s[c] = raw[c]; });
    return s;
  }
  // Amount in force for a month: the latest change made on or before it.
  function rateAt(rates, month) {
    var keys = Object.keys(rates || {}).sort();
    if (!keys.length) return 0;
    var hit = keys[0];
    for (var i = 0; i < keys.length && keys[i] <= month; i++) hit = keys[i];
    return money(rates[hit]);
  }

  // ── Long-term tenants ──────────────────────────────────────────────────────
  function lives(t, m) { return t.from <= m && (!t.to || t.to >= m); }
  // Everybody who has this room in a month
  function tenantsIn(s, unitId, m) {
    return list(s.tenancies).filter(function (t) { return t.unitId === unitId && lives(t, m); })
      .sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : a.id < b.id ? -1 : 1; });
  }
  function rentDue(s, t, m) {
    if (!lives(t, m) || m < (s.settings.startMonth || '')) return 0;
    return money(Math.max(0, rateAt(t.rates, m) - money((t.waived || {})[m])));
  }
  function rentPaid(s, tenancyId, m) {
    return sum(list(s.rents).filter(function (r) { return r.tenancyId === tenancyId && r.month === m; }), function (r) { return money(r.amount); });
  }
  function rentMonths(s, t, upTo) {
    var out = [];
    var start = s.settings.startMonth || t.from;
    var last = t.to && t.to < upTo ? t.to : upTo;
    for (var m = t.from > start ? t.from : start; m <= last; m = addMonths(m, 1)) {
      var due = rentDue(s, t, m), paid = rentPaid(s, t.id, m);
      out.push({ month: m, due: due, paid: paid, left: money(Math.max(0, due - paid)) });
    }
    return out;
  }
  function rentOwed(s, t, upTo) { return sum(rentMonths(s, t, upTo), function (r) { return r.left; }); }
  function depositHeld(s, tenancyId) {
    return sum(list(s.deposits).filter(function (d) { return d.tenancyId === tenancyId; }), function (d) { return d.kind === 'in' ? money(d.amount) : -money(d.amount); });
  }
  function depositsHeld(s) { return sum(list(s.deposits), function (d) { return d.kind === 'in' ? money(d.amount) : -money(d.amount); }); }

  // ── Hotel ──────────────────────────────────────────────────────────────────
  function nights(a, b) { return Math.max(0, dayNumber(b) - dayNumber(a)); }
  function bookingTotal(b) { return money(nights(b.in, b.out) * money(b.rate)); }
  function bookingPaid(s, id) {
    return sum(list(s.bookingPays).filter(function (p) { return p.bookingId === id; }), function (p) { return money(p.amount); });
  }
  function bookingOwed(s, b) { return b.status === 'cancelled' ? 0 : money(Math.max(0, bookingTotal(b) - bookingPaid(s, b.id))); }
  // The day the room is free again (a guest may leave early)
  function freeFrom(b) { return b.leftOn && b.leftOn < b.out ? b.leftOn : b.out; }
  // Leaving and arriving on the same day is fine; sharing a night is not.
  function clashes(s, unitId, from, to, exceptId) {
    return list(s.bookings).filter(function (b) {
      return b.unitId === unitId && b.id !== exceptId && b.status !== 'cancelled' && b.in < to && freeFrom(b) > from && b.in < freeFrom(b);
    });
  }
  function stage(b, day) {
    if (b.status === 'cancelled') return 'cancelled';
    if (b.leftOn) return 'left';
    if (b.arrived) return 'staying';
    return b.out <= day ? 'missed' : 'booked';
  }

  // ── Floor plans ────────────────────────────────────────────────────────────
  // A floor is drawn on squares: 36 by 24 of them to begin with, on a plot of 96 by 96.
  // The road runs in front of whatever is built (ROAD squares away from it). A place (room,
  // kitchen, balcony...) is a box of whole squares. If it is not a plain rectangle it
  // also has a shape: the rectangles it is made of. Places never overlap.
  var PLAN = { w: 36, h: 24, min: 2, x0: -30, y0: -36, x1: 66, y1: 60 };
  var WHOLE = [{ x: 0, y: 0, w: 36, h: 24 }];
  var GW = PLAN.x1 - PLAN.x0 + 2, GH = PLAN.y1 - PLAN.y0 + 2;          // squares, with an empty border around them
  function at(x, y) { return (y - PLAN.y0 + 1) * GW + x - PLAN.x0 + 1; }
  function rect(x, y, w, h) { return { x: x, y: y, w: w, h: h }; }
  function overlap(a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
  function parts(g) { return g.shape || [g]; }
  function clash(a, b) { return overlap(a, b) && parts(a).some(function (p) { return parts(b).some(function (q) { return overlap(p, q); }); }); }
  function inside(b) {
    return !!b && [b.x, b.y, b.w, b.h].every(function (n) { return n === Math.round(n); }) && b.w > 0 && b.h > 0 && b.x >= PLAN.x0 && b.y >= PLAN.y0 && b.x + b.w <= PLAN.x1 && b.y + b.h <= PLAN.y1;
  }
  function onPlan(b) { return inside(b) && b.w >= PLAN.min && b.h >= PLAN.min; }
  // Squares that are filled in, and back to as few rectangles as possible
  function squares(rects, grid, value) {
    var g = grid || new Uint8Array(GW * GH), v = value === undefined ? 1 : value;
    rects.forEach(function (r) { for (var y = r.y; y < r.y + r.h; y++) for (var x = r.x; x < r.x + r.w; x++) if (x >= PLAN.x0 && x < PLAN.x1 && y >= PLAN.y0 && y < PLAN.y1) g[at(x, y)] = v; });
    return g;
  }
  function rectsOf(grid) {
    var g = grid.slice(), out = [];
    for (var y = PLAN.y0; y < PLAN.y1; y++) for (var x = PLAN.x0; x < PLAN.x1; x++) {
      if (!g[at(x, y)]) continue;
      var w = 1, h = 1, i, full = true;
      while (g[at(x + w, y)]) w++;
      while (full && y + h < PLAN.y1) { for (i = 0; i < w; i++) if (!g[at(x + i, y + h)]) full = false; if (full) h++; }
      out.push(rect(x, y, w, h));
      squares([out[out.length - 1]], g, 0);
    }
    return out;
  }
  // The largest piece that hangs together, as a place (null: nothing useful is left)
  function piece(grid, all) {
    var seen = new Uint8Array(grid.length), best = [], total = 0;
    for (var i = 0; i < grid.length; i++) {
      if (!grid[i] || seen[i]) continue;
      var todo = [i], mine = []; seen[i] = 1;
      while (todo.length) {
        var c = todo.pop(); mine.push(c);
        [c - 1, c + 1, c - GW, c + GW].forEach(function (n) { if (grid[n] && !seen[n]) { seen[n] = 1; todo.push(n); } });
      }
      total += mine.length;
      if (mine.length > best.length) best = mine;
    }
    if (best.length < 4 || (all && best.length !== total)) return null;
    var g = new Uint8Array(grid.length); best.forEach(function (c) { g[c] = 1; });
    return around(rectsOf(g));
  }
  function around(rects) {
    var x = Math.min.apply(null, rects.map(function (r) { return r.x; })), y = Math.min.apply(null, rects.map(function (r) { return r.y; }));
    var b = rect(x, y, Math.max.apply(null, rects.map(function (r) { return r.x + r.w; })) - x, Math.max.apply(null, rects.map(function (r) { return r.y + r.h; })) - y);
    if (b.w < PLAN.min || b.h < PLAN.min) return null;
    if (rects.length > 1) b.shape = rects;
    return b;
  }
  // What a saved record says about its place. A shape that does not match its box is ignored.
  function placeOf(u) {
    if (!u || !onPlan(u.box)) return null;
    var b = rect(u.box.x, u.box.y, u.box.w, u.box.h);
    if (Array.isArray(u.shape) && u.shape.length > 1 && u.shape.every(inside)) {
      var g = piece(squares(u.shape), true);
      if (g && g.x === b.x && g.y === b.y && g.w === b.w && g.h === b.h) return g;
    }
    return b;
  }
  function floorRects(f) { return f && Array.isArray(f.shape) && f.shape.length && f.shape.every(inside) ? f.shape : WHOLE; }
  // The largest plain rectangle inside: where furniture, people and names go
  function mainRect(g) {
    if (!g.shape) return rect(g.x, g.y, g.w, g.h);
    var s = squares(g.shape), best = null, score = 0;
    for (var y = g.y; y < g.y + g.h; y++) for (var x = g.x; x < g.x + g.w; x++) {
      for (var w = g.x + g.w - x, h = 0; w > 0 && y + h < g.y + g.h; h++) {
        var n = 0; while (n < w && s[at(x + n, y + h)]) n++;
        w = n;
        var v = w * (h + 1) * (0.6 + 0.4 * Math.min(w, h + 1) / Math.max(w, h + 1, 1));
        if (w && v > score) { score = v; best = rect(x, y, w, h + 1); }
      }
    }
    return best;
  }
  // The outline as straight pieces. side: 0 towards the road, 1 right, 2 back, 3 left.
  // tag(x, y) describes the square on the other side; a and b say how each end meets the
  // next piece: 1 outer corner, -1 inner corner, 0 straight on.
  function edges(grid, tag) {
    var out = [];
    [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(function (d, side) {
      var flat = d[1] !== 0, along = flat ? [1, 0] : [0, 1];
      function cut(x, y) { return grid[at(x, y)] && !grid[at(x + d[0], y + d[1])]; }
      function end(x, y) { return !grid[at(x, y)] ? 1 : grid[at(x + d[0], y + d[1])] ? -1 : 0; }
      for (var i = flat ? PLAN.y0 : PLAN.x0; i < (flat ? PLAN.y1 : PLAN.x1); i++) for (var j = flat ? PLAN.x0 : PLAN.y0; j < (flat ? PLAN.x1 : PLAN.y1); j++) {
        var x = flat ? j : i, y = flat ? i : j;
        if (!cut(x, y)) continue;
        var t = tag ? tag(x + d[0], y + d[1]) : 0, n = 1;
        while (cut(x + along[0] * n, y + along[1] * n) && (tag ? tag(x + along[0] * n + d[0], y + along[1] * n + d[1]) : 0) === t) n++;
        out.push({ side: side, x: x + (side === 1 ? 1 : 0), y: y + (side === 0 ? 1 : 0), len: n, tag: t, a: end(x - along[0], y - along[1]), b: end(x + along[0] * n, y + along[1] * n) });
        j += n - 1;
      }
    });
    return out;
  }
  // The floor itself: what was drawn, and everything standing on it, except balconies
  function ground(shape, places, balcony) {
    var g = squares(shape || WHOLE), b = new Uint8Array(g.length);
    Object.keys(places).forEach(function (id) { if (places[id]) squares(parts(places[id]), balcony(id) ? b : g); });
    for (var i = 0; i < g.length; i++) if (b[i]) g[i] = 0;
    return { floor: g, balcony: b };
  }

  function isFree(boxes, box, except) { return Object.keys(boxes).every(function (id) { return id === except || !boxes[id] || !clash(boxes[id], box); }); }
  // Until somebody draws a floor: two rows with a corridor between, shops on the street side
  function autoPlan(units) {
    var order = units.slice().sort(function (a, b) { return (b.kind === 'shop') - (a.kind === 'shop'); }), n = order.length, boxes = {};
    var rows = n <= 3 ? 1 : Math.max(2, Math.ceil(n / 9)), per = Math.ceil(n / rows), h = rows <= 2 ? 10 : Math.floor(PLAN.h / rows);
    order.forEach(function (u, i) {
      var row = Math.floor(i / per), col = i % per, count = Math.min(per, n - row * per), x = Math.round(col * PLAN.w / count), y = rows === 2 && row ? 0 : PLAN.h - h * (row + 1);
      var b = rect(x, y, Math.round((col + 1) * PLAN.w / count) - x, h);
      boxes[u.id] = onPlan(b) ? b : null;
    });
    return boxes;
  }
  // Room for one more: an open space on the floor, half of the largest room, or beside the building
  function findSpot(boxes, shape) {
    var sizes = [[12, 10], [10, 10], [9, 8], [8, 8], [6, 6], [4, 4]], floor = squares(shape || WHOLE), used = new Uint8Array(floor.length), out = null;
    Object.keys(boxes).forEach(function (id) { if (boxes[id]) squares(parts(boxes[id]), used); });
    function beside() {                                     // next to the building, as near its middle as possible, never on the road side
      var taken = used.slice(); floor.forEach(function (v, i) { if (v) taken[i] = 1; });
      var b = around(rectsOf(taken));
      return !!b && sizes.some(function (s) {
        var near = 1e9;
        for (var y = Math.max(PLAN.y0, b.y - s[1]); y + s[1] <= b.y + b.h; y++) for (var x = Math.max(PLAN.x0, b.x - s[0]); x <= b.x + b.w && x + s[0] <= PLAN.x1; x++) {
          var far = Math.hypot(x + s[0] / 2 - b.x - b.w / 2, y + s[1] / 2 - b.y - b.h / 2);
          if (far < near && squares([rect(x, y, s[0], s[1])]).every(function (v, i) { return !v || !used[i]; })) { near = far; out = { box: rect(x, y, s[0], s[1]) }; }
        }
        return near < 1e9;
      });
    }
    function look(on) {
      return sizes.some(function (s) {
        for (var y = PLAN.y1 - s[1]; y >= PLAN.y0; y--) for (var x = PLAN.x0; x + s[0] <= PLAN.x1; x++) {
          var ok = true;
          for (var j = 0; ok && j < s[1]; j++) for (var i = 0; ok && i < s[0]; i++) { var c = at(x + i, y + j); if (used[c] || (on && !floor[c])) ok = false; }
          if (ok) { out = { box: rect(x, y, s[0], s[1]) }; return true; }
        }
        return false;
      });
    }
    if (look(true)) return out;
    var big = Object.keys(boxes).filter(function (id) { return boxes[id] && !boxes[id].shape && Math.max(boxes[id].w, boxes[id].h) >= 8; })
      .sort(function (p, q) { return boxes[q].w * boxes[q].h - boxes[p].w * boxes[p].h || (p < q ? -1 : 1); })[0];
    if (!big) return beside() || look(false) ? out : null;
    var o = boxes[big], side = o.w >= o.h, half = Math.floor((side ? o.w : o.h) / 2);
    return { cut: big, left: side ? rect(o.x, o.y, o.w - half, o.h) : rect(o.x, o.y, o.w, o.h - half), box: side ? rect(o.x + o.w - half, o.y, half, o.h) : rect(o.x, o.y + o.h - half, o.w, half) };
  }
  // Where everything on one floor stands (null: no space left for it)
  function planFloor(units, shape) {
    if (!units.some(function (u) { return onPlan(u.box); })) return autoPlan(units);
    var boxes = {}, late = [];
    units.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; }).forEach(function (u) {
      var g = placeOf(u);
      if (g && isFree(boxes, g)) boxes[u.id] = g; else late.push(u.id);
    });
    late.forEach(function (id) {
      var s = findSpot(boxes, shape);
      if (s && s.cut) boxes[s.cut] = s.left;
      boxes[id] = s ? s.box : null;
    });
    return boxes;
  }
  // Putting something down: whatever was there gives up those squares, unless nothing would be left of it
  function putBox(boxes, id, g) {
    var o = {};
    if (!g || !onPlan(g)) return null;
    o[id] = g;
    var fits = Object.keys(boxes).every(function (k) {
      if (k === id || !boxes[k] || !clash(boxes[k], g)) return true;
      o[k] = piece(squares(parts(g), squares(parts(boxes[k])), 0));
      return !!o[k];
    });
    return fits ? o : null;
  }
  // Moving: to an open space, or changing places with the one it is dropped on
  function moveBox(boxes, id, to) {
    var me = boxes[id], o = {};
    if (!me || !onPlan(to)) return null;
    var g = rect(to.x, to.y, me.w, me.h);
    if (!onPlan(g)) return null;
    if (me.shape) g.shape = me.shape.map(function (r) { return rect(r.x + g.x - me.x, r.y + g.y - me.y, r.w, r.h); });
    if (isFree(boxes, g, id)) { o[id] = g; return o; }
    var mid = rect(Math.floor(g.x + g.w / 2), Math.floor(g.y + g.h / 2), 1, 1);
    var other = Object.keys(boxes).filter(function (k) { return k !== id && boxes[k] && clash(boxes[k], mid); })[0];
    if (!other) return null;
    o[id] = boxes[other]; o[other] = me;
    return o;
  }
  // Resizing: a shape keeps its form, its outer rows and columns are repeated or taken away
  function resizeBox(boxes, id, box) {
    var b = boxes[id], g = box;
    if (!b || !onPlan(box)) return null;
    if (b.shape) {
      var from = squares(b.shape), to = new Uint8Array(from.length);
      var dx = box.x === b.x ? 0 : b.w - box.w, dy = box.y === b.y ? 0 : b.h - box.h;
      for (var y = 0; y < box.h; y++) for (var x = 0; x < box.w; x++)
        if (from[at(b.x + Math.max(0, Math.min(b.w - 1, x + dx)), b.y + Math.max(0, Math.min(b.h - 1, y + dy)))]) to[at(box.x + x, box.y + y)] = 1;
      g = piece(to);
    }
    return putBox(boxes, id, g);
  }
  // Adding a piece to a place, or cutting one off
  function shapeBox(boxes, id, r, add) {
    if (!boxes[id] || !inside(r)) return null;
    return putBox(boxes, id, piece(squares([r], squares(parts(boxes[id])), add ? 1 : 0), add));
  }
  function shapeFloor(shape, r, add) {
    var out = rectsOf(squares([r], squares(shape || WHOLE), add ? 1 : 0));
    return out.length ? out : null;
  }

  // The floor as one place, for its corner handles (null: it is in several pieces)
  function floorBox(shape) { return piece(squares(shape || WHOLE), true); }
  function resizeFloor(shape, box) {
    var o = resizeBox({ f: floorBox(shape) }, 'f', box);
    return o && o.f ? parts(o.f).map(function (r) { return rect(r.x, r.y, r.w, r.h); }) : null;
  }

  // ── Landlord ───────────────────────────────────────────────────────────────
  function landlordPaid(s, m) {
    return sum(list(s.entries).filter(function (e) { return e.category === 'landlord' && e.month === m; }), function (e) { return money(e.amount); });
  }
  function landlordMonth(s, m) {
    var due = m >= (s.settings.startMonth || '') ? rateAt(s.settings.landlordRates, m) : 0;
    var church = due ? money(Calc.churchPaid(m)) : 0, paid = money(landlordPaid(s, m) + church);
    return { month: m, due: due, paid: paid, church: church, left: money(Math.max(0, due - paid)) };
  }
  function landlordOwed(s, upTo) {
    var t = 0;
    for (var m = s.settings.startMonth; m && m <= upTo; m = addMonths(m, 1)) t += landlordMonth(s, m).left;
    return money(t);
  }

  // Last month whose room rent belongs to the church ledger
  function churchUntil(s) { return s.settings.churchUntil || (s.settings.startMonth ? addMonths(s.settings.startMonth, -1) : ''); }
  // Can the building pay its landlord up to a month from its own money?
  function bills(s, upTo) {
    var have = balance(s), owed = landlordOwed(s, upTo), rent = sum(list(s.tenancies), function (t) { return rentOwed(s, t, upTo); });
    return { have: have, owed: owed, after: money(have - owed), rent: rent };
  }

  // ── The building account ───────────────────────────────────────────────────
  // Every movement of the building's own money. Deposits are the tenants' money,
  // so they stay out, except any part the building keeps.
  function movements(s) {
    var out = [];
    list(s.rents).forEach(function (r) { out.push({ group: 'rent', coll: 'rents', id: r.id, date: r.date, amount: money(r.amount), ref: r.tenancyId, month: r.month }); });
    list(s.bookingPays).forEach(function (p) { out.push({ group: 'hotel', coll: 'bookingPays', id: p.id, date: p.date, amount: money(p.amount), ref: p.bookingId }); });
    list(s.deposits).forEach(function (d) { if (d.kind === 'kept') out.push({ group: 'other', coll: 'deposits', id: d.id, date: d.date, amount: money(d.amount), ref: d.tenancyId }); });
    list(s.entries).forEach(function (e) {
      var cost = e.kind === 'cost';
      out.push({ group: cost ? (e.category === 'landlord' ? 'landlord' : 'cost') : 'other', coll: 'entries', id: e.id, date: e.date, amount: cost ? -money(e.amount) : money(e.amount) });
    });
    list(s.transfers).forEach(function (t) { out.push({ group: 'transfer', coll: 'transfers', id: t.id, date: t.date, amount: t.dir === 'toChurch' ? -money(t.amount) : money(t.amount) }); });
    return out.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1; });
  }
  function balance(s) { return money(money(s.settings.openingBalance) + sum(movements(s), function (x) { return x.amount; })); }
  function statement(s, m) {
    var r = { rent: 0, hotel: 0, other: 0, landlord: 0, cost: 0, transfer: 0, net: 0 };
    movements(s).forEach(function (x) { if (monthOf(x.date) === m) { r[x.group] = money(r[x.group] + x.amount); r.net = money(r.net + x.amount); } });
    return r;
  }

  var Calc = {
    money: money, list: list, monthOf: monthOf, addMonths: addMonths, addDays: addDays, today: today, dayNumber: dayNumber,
    emptyState: emptyState, normalise: normalise, rateAt: rateAt, lives: lives, tenantsIn: tenantsIn,
    rentDue: rentDue, rentPaid: rentPaid, rentMonths: rentMonths, rentOwed: rentOwed, depositHeld: depositHeld, depositsHeld: depositsHeld,
    nights: nights, bookingTotal: bookingTotal, bookingPaid: bookingPaid, bookingOwed: bookingOwed, freeFrom: freeFrom, clashes: clashes, stage: stage,
    same: function (a, b) { return stable(a) === stable(b); },
    PLAN: PLAN, isFree: isFree, onPlan: onPlan, findSpot: findSpot, planFloor: planFloor, moveBox: moveBox, resizeBox: resizeBox, putBox: putBox, shapeBox: shapeBox, shapeFloor: shapeFloor, floorBox: floorBox, resizeFloor: resizeFloor, around: around,
    parts: parts, squares: squares, rectsOf: rectsOf, mainRect: mainRect, edges: edges, ground: ground, floorRects: floorRects, placeOf: placeOf, square: at,
    // What the church paid the landlord itself, from the church ledger. building.js fills this in.
    churchPaid: function () { return 0; }, churchUntil: churchUntil, bills: bills,
    landlordMonth: landlordMonth, landlordOwed: landlordOwed, movements: movements, balance: balance, statement: statement
  };

  // ── Functions: money given for a programme and spent on it ─────────────────
  // Newest first, with money out as a minus. Moved money appears in both functions.
  Calc.functionLines = function (s, id) {
    var out = [];
    list(s.functionMoney).forEach(function (m) {
      var line = function (amount, other) { out.push({ id: m.id, kind: m.kind, note: m.note || '', date: m.date, amount: money(amount), other: other }); };
      if (m.functionId === id) line(m.kind === 'in' || m.kind === 'fromChurch' ? m.amount : -m.amount, m.to);
      else if (m.kind === 'move' && m.to === id) line(m.amount, m.functionId);
    });
    return out.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1; });
  };
  Calc.functionTotals = function (s, id) {
    var lines = Calc.functionLines(s, id);
    var given = sum(lines, function (x) { return Math.max(0, x.amount); }), spent = sum(lines, function (x) { return Math.max(0, -x.amount); });
    return { given: given, spent: spent, left: money(given - spent) };
  };

  // ── Cloud storage ──────────────────────────────────────────────────────────
  // Changes go into a queue kept on this device, then to the cloud as one
  // all-or-nothing update. Offline, they wait and are sent later.
  var CACHE = 'church_ledger_building_cache';
  var QUEUE = 'church_ledger_building_queue';

  function createStore(opts) {
    var storage = opts.storage, doFetch = opts.fetch, baseUrl = opts.url, onChange = opts.onChange;
    var state = emptyState(), queue = {}, stamp = Date.now(), sending = null, pulling = null;
    var status = { loaded: false, error: '', denied: false, cloudEmpty: false };

    function read(key) { try { return JSON.parse(storage.getItem(key)); } catch (e) { return null; } }
    function write(key, v) { try { storage.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; } }
    function applyTo(s, path, value) {
      var p = path.split('/');
      if (p.length === 1) { s[p[0]] = value || {}; return; }
      s[p[0]] = Object.assign({}, s[p[0]]);
      if (value === null) delete s[p[0]][p[1]]; else s[p[0]][p[1]] = value;
    }
    function overlay(s) { Object.keys(queue).forEach(function (path) { applyTo(s, path, queue[path].v); }); return s; }
    function persist() { var ok = write(CACHE, state); return write(QUEUE, queue) && ok; }
    function request(method, body) {
      var init = { method: method, cache: 'no-store' };
      if (body !== undefined) { init.headers = { 'Content-Type': 'application/json' }; init.body = JSON.stringify(body); }
      if (global.AbortSignal && AbortSignal.timeout) init.signal = AbortSignal.timeout(12000);
      return doFetch(baseUrl() + '/building.json', init).then(function (r) {
        status.denied = r.status === 401 || r.status === 403;
        if (!r.ok) throw new Error('The cloud answered ' + r.status);
        return r.json();
      });
    }

    var cached = read(CACHE);
    queue = read(QUEUE) || {};
    if (cached) { state = normalise(cached); status.loaded = true; }

    function flush() {
      if (sending) return sending.then(function () { return Object.keys(queue).length ? flush() : true; });
      var paths = Object.keys(queue);
      if (!paths.length) return Promise.resolve(true);
      var body = {}, sent = {};
      paths.forEach(function (p) { body[p] = queue[p].v; sent[p] = queue[p].n; });
      sending = request('PATCH', body).then(function () {
        paths.forEach(function (p) { if (queue[p] && queue[p].n === sent[p]) delete queue[p]; });   // unless changed again meanwhile
        status.error = ''; status.cloudEmpty = false;
        persist();
        return true;
      }).catch(function (e) { status.error = e.message || 'No connection'; return false; })
        .then(function (ok) { sending = null; onChange('status'); return ok; });
      return sending;
    }

    function pull() {
      if (pulling) return pulling;
      pulling = flush().then(function () { return request('GET'); }).then(function (raw) {
        status.error = '';
        var hadData = !!state.settings.startMonth || Object.keys(state.units).length > 0 || Object.keys(state.areas).length > 0 || Object.keys(state.functions).length > 0;
        status.loaded = true;
        // The cloud copy vanished but this device still has one: keep it and say so.
        if (!raw && hadData && !Object.keys(queue).length) { status.cloudEmpty = true; onChange('status'); return true; }
        status.cloudEmpty = false;
        var next = overlay(normalise(raw));
        var changed = stable(next) !== stable(state);
        if (changed) { state = next; persist(); }
        onChange(changed ? 'data' : 'status');
        return true;
      }).catch(function (e) { status.error = e.message || 'No connection'; onChange('status'); return false; })
        .then(function (ok) { pulling = null; return ok; });
      return pulling;
    }

    // changes: [['units/abc', {...}], ['rents/def', null], ...]; null removes
    function save(changes) {
      changes.forEach(function (c) {
        applyTo(state, c[0], c[1]);
        var coll = c[0].split('/')[0];
        // A whole collection is already waiting to be sent: fold this change into
        // it, because the cloud refuses a collection and one of its records together.
        if (c[0] !== coll && queue[coll]) queue[coll] = { v: state[coll], n: ++stamp };
        else queue[c[0]] = { v: c[1], n: ++stamp };
      });
      var kept = persist();
      onChange('data');
      return flush().then(function (ok) {
        if (!ok && !kept) throw new Error('This change could not be saved. Check the internet connection and try again.');
        return ok;
      });
    }

    function replaceAll(raw) {
      var s = normalise(raw);
      // A backup made before functions existed says nothing about them: keep what is here
      var keep = raw && !raw.functions && !raw.functionMoney ? ['functions', 'functionMoney'] : [];
      keep.forEach(function (c) { s[c] = state[c]; });
      queue = {};
      return save(COLLECTIONS.map(function (c) { return [c, Object.keys(s[c]).length ? s[c] : null]; }));
    }

    return {
      get state() { return state; },
      get pending() { return Object.keys(queue).length; },
      status: status, save: save, pull: pull, flush: flush, replaceAll: replaceAll
    };
  }
  function stable(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
  }

  global.BuildingCalc = Calc;
  global.createBuildingStore = createStore;
  if (typeof module !== 'undefined' && module.exports) module.exports = { Calc: Calc, createStore: createStore };
})(typeof window !== 'undefined' ? window : globalThis);
