/**
 * BUILDING AND HOTEL PAGES
 * Screens for the records in building-core.js. The only place this file touches
 * the church ledger is "Move money", which adds (or removes) a matching line in
 * the church ledger so both accounts agree.
 */
(function () {
  'use strict';

  var C = window.BuildingCalc;
  var DEFAULT_URL = 'https://church-ledger-e11f1-default-rtdb.asia-southeast1.firebasedatabase.app';
  // Money moved between an account here and the church ledger: where it shows in the church ledger
  var LINKS = {
    building: { column: 'buildingTransfer', label: 'From Building', map: 'buildingTransfers', pre: 'bt_' },
    functions: { column: 'functionTransfer', label: 'From Functions', map: 'functionTransfers', pre: 'ft_' }
  };
  var KINDS = { shop: 'Shop', room: 'Long-term room', hotel: 'Hotel room', church: 'Used by the church' };
  // Places that are not rented out. They need no name, and they never appear in rent or bookings.
  var AREAS = { hall: 'Hall', kitchen: 'Kitchen', bathroom: 'Bathroom', corridor: 'Corridor', stairs: 'Stairs', balcony: 'Balcony', store: 'Storeroom' };
  var FLOORS = { '1': 'Ground floor', '2': '1st floor', '3': '2nd floor' };   // saved as 1, 2, 3 from the bottom
  var COSTS = { landlord: 'Landlord rent', electricity: 'Electricity', water: 'Water', cleaning: 'Cleaning & laundry', repairs: 'Repairs', staff: 'Staff', supplies: 'Hotel supplies', other: 'Other' };

  var bldRoot = document.getElementById('bld-root');
  var hotelRoot = document.getElementById('hotel-root');
  var accRoot = document.getElementById('account-root');
  var legacy = document.getElementById('bld-legacy');
  var modal = document.getElementById('modal-building');
  if (!C || !bldRoot || !hotelRoot || !accRoot || !modal) return;
  C.churchPaid = function (m) { return C.money(db && db.landlordLease && db.landlordLease.months && db.landlordLease.months[m]); };

  var store = null;
  var fbUrl = DEFAULT_URL;
  var tab = 'units';
  var month = C.monthOf(C.today());
  var calStart = C.today();
  var bookingFilter = 'current';
  var lastStart = '';

  // ── Small helpers ──────────────────────────────────────────────────────────
  function S() { return store.state; }
  function ready() { return !!(store && S().settings.startMonth); }
  function esc(v) { return String(v === undefined || v === null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function cash(v) { return formatCurrency(C.money(v)); }
  function newId(p) { return p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function get(coll, id) { var r = S()[coll][id]; return r ? Object.assign({ id: id }, r) : null; }
  function bare(r) { var o = Object.assign({}, r); delete o.id; return o; }
  function monthName(m, short) { return new Date(m + '-01T00:00:00').toLocaleDateString('en-US', { month: short ? 'short' : 'long', year: 'numeric' }); }
  function dayName(d) { return new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }
  function shortDay(d) { return new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function units(kind) {
    return C.list(S().units).filter(function (u) { return !u.archived && (!kind || u.kind === kind); })
      .sort(function (a, b) { return String(a.floor).localeCompare(String(b.floor)) || String(a.name).localeCompare(String(b.name), 'en', { numeric: true }); });
  }
  // Until the building account is set up, the people are the church ledger's tenants.
  // Each starts in a room of their own; nothing about a room is saved until it is changed.
  function churchIds() { return Object.keys((db && db.settings && db.settings.tenantRates) || {}); }
  function churchName(id) { return ((db.settings && db.settings.tenantNames) || {})[id] || 'No name yet'; }
  function rooms() {
    var list = store ? units() : [];
    if (ready()) return list;
    var names = list.map(function (u) { return u.name; }), n = 0;
    churchIds().forEach(function (id) {
      n++;
      if (stands(placeOf(id))) return;
      while (names.indexOf('Room ' + n) >= 0) n++;
      names.push('Room ' + n);
      list.push({ id: 'old_' + id, name: 'Room ' + n, floor: '3', kind: 'room', rate: C.money(db.settings.tenantRates[id]), draft: true });
    });
    return list;
  }
  function areas(f) { return (store ? C.list(S().areas) : []).filter(function (a) { return AREAS[a.kind] && (!f || String(a.floor) === String(f)); }); }
  function area(id) { return areas().filter(function (a) { return a.id === id; })[0] || null; }
  function areaName(a) { return a.name || AREAS[a.kind]; }
  function room(id) { return rooms().filter(function (u) { return u.id === id; })[0] || null; }
  function stands(unitId) { var u = store && S().units[unitId]; return !!u && !u.archived; }
  function placeOf(id) { var p = store && S().places[id]; return p && stands(p.unitId) ? p.unitId : 'old_' + id; }
  var COLOURS = ['2f54ff', 'ff7fb2', '1f8a4c', 'ff6b3a', 'ffc400', '8a1f3d'];
  function colourOf(id) { var n = 0; for (var i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) >>> 0; return COLOURS[n % COLOURS.length]; }
  // Everybody in a room this month, each with their own rent
  function peopleIn(unitId) {
    if (!ready()) return churchIds().filter(function (id) { return placeOf(id) === unitId; }).map(function (id) {
      var r = ((db.months && db.months[month] && db.months[month].tenants) || {})[id] || {}, due = C.money(Math.max(0, C.money(db.settings.tenantRates[id]) - C.money(r.waived)));
      return person(id, churchName(id), due, r.paid ? C.money(r.amount) : 0, !C.money(db.settings.tenantRates[id]));
    });
    var s = S(), old = month <= C.churchUntil(s);
    var waiting = old ? C.list(s.tenancies).filter(function (t) { return t.church && t.unitId === unitId && t.from > month; }).map(function (t) {
      var p = person(t.id, t.tenant, 0, 0, false);              // here already, but this month's rent is in the church ledger
      p.church = true; p.word = 'In church ledger'; p.total = C.rentOwed(s, t, C.monthOf(C.today())); p.to = t.to;
      return p;
    }) : [];
    return C.tenantsIn(s, unitId, month).map(function (t) {
      var p = person(t.id, t.tenant, C.rentDue(s, t, month), C.rentPaid(s, t.id, month), !C.rateAt(t.rates, month));
      if (month < s.settings.startMonth) { p.state = 'ok'; p.word = 'In church ledger'; }
      p.total = C.rentOwed(s, t, C.monthOf(C.today())); p.to = t.to;
      return p;
    }).concat(waiting);
  }
  function person(id, name, due, paid, free) {            // free: stays without paying rent
    var left = C.money(Math.max(0, due - paid)), st = left === 0 ? 'ok' : paid > 0 ? 'part' : 'owe';
    var p = { id: id, name: name, colour: colourOf(id), due: due, paid: paid, left: left, total: left, state: st, word: { ok: 'Paid', part: 'Part paid', owe: 'Not paid' }[st] };
    if (free && !paid) { p.free = true; p.word = 'No rent'; }
    return p;
  }
  function unitName(id) { var u = S().units[id]; return u ? u.name : 'Removed unit'; }
  function options(map, selected) {
    return Object.keys(map).map(function (k) { return '<option value="' + esc(k) + '"' + (String(k) === String(selected) ? ' selected' : '') + '>' + esc(map[k]) + '</option>'; }).join('');
  }
  function monthChoices(from, count) { var o = {}; for (var i = 0; i < count; i++) { var m = C.addMonths(from, i); o[m] = monthName(m); } return o; }
  function badge(text, cls) { return '<span class="status-badge ' + cls + '">' + esc(text) + '</span>'; }
  function btn(act, label, attrs, cls) { return '<button type="button" class="btn btn-sm ' + (cls || 'btn-quiet') + '" data-act="' + act + '" ' + (attrs || '') + '>' + esc(label) + '</button>'; }
  function fig(label, value, note, cls) {
    return '<div class="bld-fig ' + (cls || '') + '"><span class="bld-fig-label">' + esc(label) + '</span><span class="bld-fig-value">' + esc(value) + '</span>' + (note ? '<span class="bld-fig-note">' + esc(note) + '</span>' : '') + '</div>';
  }
  function stepper(act, label) {
    return '<div class="bld-stepper"><button type="button" class="icon-pill" data-act="' + act + '" data-n="-1" aria-label="Earlier">‹</button><span>' + esc(label) + '</span><button type="button" class="icon-pill" data-act="' + act + '" data-n="1" aria-label="Later">›</button></div>';
  }
  function saveLine() {
    var st = store.status, n = store.pending;
    if (st.cloudEmpty) return '<div class="bld-notice"><span>The cloud copy of these records is missing. This device still has them.</span>' + btn('resend', 'Send to the cloud') + '</div>';
    if (n && st.denied) return '<div class="bld-notice"><span>The cloud refused to save this. Your changes are only on this device.</span>' + btn('retry', 'Try again') + '</div>';
    if (n && st.error) return '<div class="bld-notice"><span>' + n + (n === 1 ? ' change is' : ' changes are') + ' saved on this device only, waiting for the internet.</span>' + btn('retry', 'Try again') + '</div>';
    return '';
  }
  // Redraw only when something really changed, so background checks never
  // interrupt an animation, a tap or the keyboard.
  function paint(root, html) {
    if (root._html === html) return;
    root._html = html;
    root.innerHTML = html;
  }
  function save(changes) {
    window.dispatchEvent(new CustomEvent('cl:building-save', { detail: changes }));   // display only
    return store.save(changes).catch(function (e) { alert(e.message); });
  }

  // Changes to rooms and who is in them can be taken back
  var undos = [], notice = null, noticeTimer = 0;
  function commit(changes, label, newcomer) {             // newcomer: goes straight into a room, so needs none of their own
    if (!store || !store.status.loaded) { alert('Connect to the internet once so the building records can load, then try again.'); return Promise.resolve(false); }
    var all = {}, was = {};
    if (!ready()) rooms().forEach(function (u) { if (u.draft && u.id !== 'old_' + newcomer) { var r = bare(u); delete r.draft; all['units/' + u.id] = r; was['units/' + u.id] = r; } });
    changes.forEach(function (c) { all[c[0]] = c[1]; });
    if (label) {
      undos.push({ label: label, items: changes.map(function (c) { var p = c[0].split('/'); return { path: c[0], before: was[c[0]] || S()[p[0]][p[1]] || null, after: c[1] }; }) });
      if (undos.length > 30) undos.shift();
      say(label, true);
    }
    return save(Object.keys(all).map(function (p) { return [p, all[p]]; }));
  }
  function undo() {
    var u = undos.pop();
    if (!u) return;
    var stuck = u.items.some(function (i) {
      var p = i.path.split('/');
      return !C.same(S()[p[0]][p[1]] || null, i.after) || (p[0] === 'units' && !i.before && peopleIn(p[1]).length > 0);
    });
    if (stuck) { say('Can’t undo that: it was changed or used since.'); renderExplorer(); return; }
    say('Undone');
    save(u.items.map(function (i) { return [i.path, i.before]; }));
  }
  function say(text, canUndo) {
    notice = { text: text, undo: !!canUndo };
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { notice = null; renderExplorer(); }, 9000);
  }

  // ── Popup ──────────────────────────────────────────────────────────────────
  var modalTitle = modal.querySelector('.modal-title');
  var modalBody = modal.querySelector('.modal-body');
  var submitHandler = null;
  var reopen = null;            // redraws the open details popup after a change

  function openModal(title, html, onSubmit, wide) {
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    modal.classList.toggle('is-wide', !!wide);
    submitHandler = onSubmit || null;
    modal.classList.add('active');
    modal.querySelector('.modal-card').scrollTop = 0;
  }
  function closeModal() {
    modal.classList.remove('active');
    if (modal.contains(document.activeElement)) document.activeElement.blur();
    submitHandler = null;
    reopen = null;
  }
  function field(label, input, cls) { return '<div class="form-group ' + (cls || '') + '"><label>' + esc(label) + input + '</label></div>'; }
  function moneyInput(name, value, extra) { return '<input type="number" inputmode="decimal" name="' + name + '" step="0.01" min="0" value="' + (value === undefined ? '' : esc(value)) + '" placeholder="0.00" ' + (extra || '') + '>'; }
  function dateInput(name, value, extra) { return '<input type="date" name="' + name + '" value="' + esc(value) + '" required ' + (extra || '') + '>'; }
  function form(inner, submit, back) {
    return '<form class="modal-form bld-form">' + inner + '<p class="bld-error" role="alert"></p><div class="modal-actions"><button type="button" class="btn btn-secondary" data-act="' + (back ? 'back' : 'close') + '">' + (back ? 'Back' : 'Cancel') + '</button><button type="submit" class="btn btn-primary">' + esc(submit) + '</button></div></form>';
  }
  function fail(msg) { throw { friendly: msg }; }
  function needMoney(v, what) { var n = C.money(v); if (!(n > 0)) fail('Enter ' + what + '.'); return n; }
  function needRent(v, what) { if (v === '' || v === undefined || !(+v >= 0)) fail('Enter ' + what + ', or 0 if they stay without paying.'); return C.money(v); }
  var FREE_HINT = '<p class="bld-hint">Enter 0 for somebody who stays without paying rent.</p>';
  function needDate(v) { if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) fail('Choose a date.'); return v; }

  modal.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!submitHandler) return;
    var f = e.target, data = {};
    new FormData(f).forEach(function (v, k) { data[k] = typeof v === 'string' ? v.trim() : v; });
    var button = f.querySelector('[type="submit"]'), line = f.querySelector('.bld-error');
    line.textContent = '';
    button.disabled = true;
    Promise.resolve().then(function () { return submitHandler(data, f); }).catch(function (err) {
      if (!err || !err.friendly) console.error(err);
      line.textContent = err && err.friendly ? err.friendly : 'Something went wrong. Nothing was saved.';
    }).then(function () { button.disabled = false; });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal.classList.contains('active')) closeModal(); });

  // After saving from a form that was opened inside a details popup, go back to it
  function done() { if (reopen) reopen(); else closeModal(); }

  // ── First-time setup ───────────────────────────────────────────────────────
  // Months in which the church ledger already has room rent or landlord rent stay
  // there. The building account may start sooner, for shops and other new tenants,
  // and the rooms the church ledger knows follow in this month.
  function churchFree() {
    var last = '';
    Object.keys(db.months || {}).forEach(function (m) { if (churchHasRent(m) && m > last) last = m; });
    Object.keys((db.landlordLease && db.landlordLease.months) || {}).forEach(function (m) { if (parseFloat(db.landlordLease.months[m]) > 0 && m > last) last = m; });
    return last ? C.addMonths(last, 1) : C.monthOf(C.today());
  }
  function churchHasRent(m) {
    var t = (db.months && db.months[m] && db.months[m].tenants) || {};
    return Object.keys(t).some(function (id) { return t[id] && t[id].paid && parseFloat(t[id].amount) > 0; });
  }
  function setupCard() {
    return '<div class="tile bld-setup"><div class="tile-title">Run the whole building here</div>' +
      '<p class="tile-sub">Shops, long-term rooms and the hotel get their own account, separate from the church offerings. Your church ledger keeps everything recorded so far.</p>' +
      '<ul class="bld-steps"><li>Choose the month the building account starts</li><li>Bring your current rooms and tenants over</li><li>Add the shops, with their rent and advance, and the hotel rooms</li></ul>' +
      btn('setup', 'Set up the building', '', 'btn-primary') + '</div>';
  }
  function openSetup() {
    var first = churchFree(), now = C.monthOf(C.today()), choices = monthChoices(C.addMonths(now, -2), 8);
    var rates = (db.settings && db.settings.tenantRates) || {}, names = (db.settings && db.settings.tenantNames) || {};
    var places = { '': 'Don’t bring over' };
    rooms().forEach(function (u) { places[u.id] = u.name; });
    var list = Object.keys(rates).map(function (id, i) {
      return '<div class="bld-copy" data-room><input name="tenant_' + i + '" value="' + esc(names[id] || '') + '" aria-label="Person" placeholder="Name">' +
        '<input type="number" inputmode="decimal" min="0" step="0.01" name="rate_' + i + '" value="' + esc(rates[id] || 0) + '" aria-label="Rent"><select name="room_' + i + '" aria-label="Room">' + options(places, placeOf(id)) + '</select></div>';
    }).join('');
    openModal('Set up the building', form(
      field('Building account starts in', '<select name="start">' + options(choices, now) + '</select>') +
      '<p class="bld-hint">Choose the first month a shop or room pays into this account.' + (first > now ? ' The rooms below stay in the church ledger until the end of ' + monthName(C.addMonths(first, -1)) + ' and move here in ' + monthName(first) + '.' : '') + '</p>' +
      '<div class="bld-two">' + field('Rent for the whole building, per month', moneyInput('landlord', '', 'required')) + field('Cash already in the building account', moneyInput('opening', '')) + '</div><p class="bld-hint">Enter the full rent, with the church’s floor. What the church paid the landlord itself is taken off for you. Leave tenants’ advances out of the cash: add them with each tenant.</p>' +
      (list ? '<div class="form-group"><label>Your tenants: name, monthly rent and room</label>' + list + '</div>' : ''), 'Start the building account'),
      function (d) {
        if (ready()) fail('The building is already set up on another device. Close this box.');
        if (!store.status.loaded || store.status.error) fail('Connect to the internet to set up the building.');
        var moves = d.start > first ? d.start : first;            // when the church ledger's rooms come over
        var changes = [
          ['settings/startMonth', d.start], ['settings/churchUntil', C.addMonths(moves, -1)], ['settings/openingBalance', C.money(d.opening)]
        ];
        var lr = {}; lr[d.start] = needMoney(d.landlord, 'the rent you pay for the building');
        changes.push(['settings/landlordRates', lr]);
        Object.keys(rates).forEach(function (id, i) {
          var uid = d['room_' + i], u = uid && room(uid);
          if (!u) return;
          if (!d['tenant_' + i]) fail('Enter a name for everybody you bring over.');
          if (u.kind === 'hotel' || u.kind === 'church') fail(u.name + ' is set as “' + KINDS[u.kind] + '”. Choose another room for ' + d['tenant_' + i] + '.');
          var r = {}; r[moves] = needRent(d['rate_' + i], 'the rent for ' + d['tenant_' + i]);
          changes.push(['tenancies/' + newId('t') + i, { unitId: uid, tenant: d['tenant_' + i], from: moves, rates: r, church: true }]);
        });
        month = d.start > now ? d.start : now;
        return store.pull().then(function () {
          if (ready()) fail('The building is already set up on another device. Close this box.');
          if (store.status.error) fail('Connect to the internet to set up the building.');
          undos = [];
          return commit(changes).then(closeModal);
        });
      }, true);
  }

  // ── Building page ──────────────────────────────────────────────────────────
  function renderBuilding() {
    var addBtn = document.getElementById('bld-add-unit');
    renderExplorer();
    if (!store || !ready()) {
      addBtn.style.display = 'none';
      legacy.style.display = '';
      if (!store || (!store.status.loaded && !store.status.error)) paint(bldRoot, '<div class="tile bld-setup"><p class="tile-sub">Loading the building records…</p></div>');
      else if (!store.status.loaded) paint(bldRoot, '<div class="tile bld-setup"><div class="tile-title">Can’t reach the building records</div><p class="tile-sub">Check the internet connection.</p>' + btn('retry', 'Try again', '', 'btn-primary') + '</div>');
      else paint(bldRoot, saveLine() + setupCard());
      return;
    }
    addBtn.style.display = '';
    legacy.style.display = tab === 'before' ? '' : 'none';
    var tabs = [['units', 'Shops & rooms'], ['before', 'Church ledger rooms']];
    paint(bldRoot, saveLine() + '<div class="bld-bar"><div class="flow-switch-container bld-tabs">' + tabs.map(function (t) {
      return '<button type="button" class="flow-tab' + (tab === t[0] ? ' active' : '') + '" data-act="tab" data-tab="' + t[0] + '">' + esc(t[1]) + '</button>';
    }).join('') + '</div>' + (tab === 'before' ? '' : stepper('month', monthName(month))) + '</div>' +
      (tab === 'units' ? unitsHtml() : '<p class="bld-hint bld-before">The rent of these rooms belongs to the church ledger, up to ' + esc(monthName(C.churchUntil(S()))) + '. Changing a rent here also changes past months already marked paid.</p>'));
  }

  // ── The building you can walk through ──────────────────────────────────────
  // This part decides what is selected and what each room says. ui-3d.js draws it and
  // reports taps and people dragged from room to room; building-plan.js is the drawing
  // board for the rooms. Without 3D the floor buttons, the card and the plan still work.
  var explorer = document.getElementById('bld-explorer'), spot = { floor: '', unit: '' }, planning = false, tool = '';      // tool: a kind to draw next, 'shape' to change an outline, or nothing
  var board = window.createFloorPlan && window.createFloorPlan(explorer.querySelector('.bx-plan'), {
    select: function (id) { if (spot.unit !== id) { spot.unit = id; renderExplorer(); } },
    change: function (id, boxes, what) { setBoxes(boxes, what + ' ' + nameOf(id)); },
    draw: function (box, boxes) { addPlace(box, boxes); },
    floor: function (rects) { setFloor(rects, 'Changed the shape of the ' + FLOORS[spot.floor].toLowerCase()); },
    full: function () { say('There is no space for it there. Draw it with a drag instead.'); renderExplorer(); },
    move: movePerson,
    person: function (id) { openPerson(id); }
  });
  function nameOf(id) { var a = area(id); return a ? areaName(a) : room(id).name; }
  function floorRooms(f) { return rooms().filter(function (u) { return String(u.floor) === String(f); }); }
  function floorShape(f) { return store ? C.floorRects(S().floors['f' + f]) : undefined; }
  function plan(f) { return C.planFloor(floorRooms(f).concat(areas(f)), floorShape(f)); }
  // Puts everything on a floor down where it stands now, so a later change moves only what was changed
  function pinned(f, boxes) {
    var now = Object.assign(plan(f), boxes), list = [];
    [['units/', floorRooms(f)], ['areas/', areas(f)]].forEach(function (k) {
      k[1].forEach(function (u) {
        var g = now[u.id];
        if (!g || C.same(g, C.placeOf(u))) return;
        var r = bare(u); delete r.draft; delete r.shape;
        r.box = { x: g.x, y: g.y, w: g.w, h: g.h }; if (g.shape) r.shape = g.shape;
        list.push([k[0] + u.id, r]);
      });
    });
    return list;
  }
  function setBoxes(boxes, label) { commit(pinned(spot.floor, boxes), label); }
  function setFloor(rects, label) {
    var whole = !rects || (rects.length === 1 && C.same(rects, C.floorRects(null)));
    commit(pinned(spot.floor).concat([['floors/f' + spot.floor, whole ? null : { shape: rects }]]), label);
  }
  // The outline of a floor as it stands: what was drawn and the rooms built beyond it
  function outline(f) {
    var deck = {}; areas(f).forEach(function (a) { if (a.kind === 'balcony') deck[a.id] = 1; });
    return C.rectsOf(C.ground(floorShape(f), plan(f), function (id) { return deck[id]; }).floor);
  }
  function floorsDiffer(f) { var o = outline(f); return Object.keys(FLOORS).some(function (k) { return k !== f && !C.same(outline(k), o); }); }
  function copyFloor() {
    var o = outline(spot.floor), list = [];
    Object.keys(FLOORS).forEach(function (f) { list = list.concat(pinned(f), [['floors/f' + f, { shape: o }]]); });
    commit(list, 'Every floor now has the shape of the ' + FLOORS[spot.floor].toLowerCase());
  }
  function patchPlace(coll, u, change, label) {
    var list = pinned(u.floor), path = coll + '/' + u.id, hit = list.filter(function (c) { return c[0] === path; })[0];
    if (!hit) { hit = [path, bare(u)]; delete hit[1].draft; list.push(hit); }
    if (!change) hit[1] = null;
    else {
      hit[1] = Object.assign({}, hit[1], change);
      if (String(hit[1].floor) !== String(u.floor)) { delete hit[1].box; delete hit[1].shape; }      // finds its own place on the other floor
    }
    return commit(list, label);
  }
  function patchRoom(u, change, label) { return patchPlace('units', u, change, label); }
  function freshName(kind) {
    var base = kind === 'shop' ? 'Shop ' : 'Room ', names = rooms().map(function (u) { return u.name.toLowerCase(); }), n = 1;
    while (names.indexOf((base + n).toLowerCase()) >= 0) n++;
    return base + n;
  }
  // box: where it was drawn, and boxes: what has to give way. Without them it finds its own space
  function addPlace(box, boxes) {
    var f = spot.floor, kind = tool && tool !== 'shape' ? tool : f === '1' ? 'shop' : 'room', id = newId(AREAS[kind] ? 'a' : 'u'), cut = Object.assign({}, boxes);
    if (!box) {
      var s = C.findSpot(plan(f), floorShape(f));
      if (!s) { say('This floor is full. Make a room smaller first.'); renderExplorer(); return; }
      if (s.cut) cut[s.cut] = s.left;
      box = s.box;
    }
    delete cut[id]; tool = ''; spot.unit = id;
    if (AREAS[kind]) { commit(pinned(f, cut).concat([['areas/' + id, { floor: f, kind: kind, box: box }]]), AREAS[kind] + ' added'); return; }
    var name = freshName(kind);
    commit(pinned(f, cut).concat([['units/' + id, { name: name, floor: f, kind: kind, rate: 0, box: box }]]), name + ' added');
    var input = explorer.querySelector('.bx-card [name="room-name"]');
    if (input && window.matchMedia('(pointer: fine)').matches) { input.focus(); input.select(); }
  }
  function movePerson(id, unitId) {
    var u = room(unitId), t = ready() && get('tenancies', id), from = ready() ? t && t.unitId : placeOf(id);
    if (!u || !from || from === unitId) return;
    if (u.kind === 'hotel' || u.kind === 'church') { say(u.kind === 'hotel' ? u.name + ' is a hotel room. Guests go there with a booking.' : u.name + ' is used by the church.'); renderExplorer(); return; }
    commit([ready() ? ['tenancies/' + id, bare(Object.assign({}, t, { unitId: unitId }))] : ['places/' + id, { unitId: unitId }]], (ready() ? t.tenant : churchName(id)) + ' moved to ' + u.name);
  }
  function roomInfo(u) {
    var s = S(), day = C.today(), id = 'data-id="' + esc(u.id) + '"', edit = btn('edit-unit', 'Edit', id);
    if (u.kind === 'church') return { state: 'church', word: 'Church', who: 'Used by the church', acts: edit };
    if (u.kind === 'hotel') {
      var mine = C.list(s.bookings).filter(function (b) { return b.unitId === u.id && b.status !== 'cancelled' && !b.leftOn && (b.arrived || b.out > day); }).sort(function (a, b) { return a.in < b.in ? -1 : 1; });
      var b = mine.filter(function (x) { return x.arrived || x.in <= day; })[0], next = mine.filter(function (x) { return x !== b; })[0];
      var after = next ? 'Next: ' + next.guest + ', ' + dayName(next.in) : '';
      if (!b) return { state: 'free', word: 'Free', who: 'Free tonight', money: cash(u.rate) + ' a night', note: after, acts: btn('new-booking', 'Book this room', 'data-unit="' + esc(u.id) + '" data-date="' + day + '"', 'btn-primary') + edit };
      var owes = C.bookingOwed(s, b);
      return { state: !b.arrived ? 'part' : owes > 0 ? 'owe' : 'ok', word: b.arrived ? 'Staying' : 'Arriving', who: b.guest, money: owes > 0 ? 'Owes ' + cash(owes) : 'Fully paid', owes: owes > 0, note: 'Until ' + dayName(b.out) + (after ? '. ' + after : ''), acts: quickAction(b, day) + btn('booking', 'Open booking', 'data-id="' + esc(b.id) + '"') };
    }
    return homeInfo(u);
  }
  // A shop or long-term room: everybody in it, each with their own rent
  function homeInfo(u) {
    var id = 'data-id="' + esc(u.id) + '"', ps = peopleIn(u.id), sum = function (k) { return C.money(ps.reduce(function (a, p) { return a + p[k]; }, 0)); };
    var add = btn('add-tenant', 'Add person', id, ps.length ? '' : 'btn-primary'), edit = btn('edit-unit', 'Edit room', id);
    if (!ps.length) return { state: 'empty', word: 'Empty', who: ready() ? 'Nobody here in ' + monthName(month, true) : 'Nobody here', money: u.rate ? 'Asking ' + cash(u.rate) + ' a month' : '', acts: add + edit, people: [] };
    var left = sum('left'), paid = sum('paid'), total = sum('total'), state = left === 0 ? 'ok' : paid > 0 ? 'part' : 'owe', one = ps.length === 1, free = ps.every(function (p) { return p.free; }), church = ready() && ps.every(function (p) { return p.church; });
    return { state: state, word: one || church ? ps[0].word : free ? 'No rent' : left === 0 ? 'All paid' : paid > 0 ? 'Part paid' : 'Not paid', who: one ? ps[0].name : ps.length + ' people', people: ps,
      money: church ? 'Rent is in the church ledger' : free ? 'No rent to pay' : left > 0 ? cash(left) + ' left for ' + monthName(month, true) : cash(sum('due')) + ' for ' + monthName(month, true), owes: left > 0,
      note: (one || free || church ? '' : 'Together ' + cash(sum('due')) + ' a month. ') + (total > left ? 'Owes ' + cash(total) + ' in total up to now. ' : '') + (ready() ? '' : 'Rent is in the church ledger.'), acts: add + edit };
  }
  function peopleHtml(ps) {
    return ps && ps.length ? '<div class="bx-chips">' + ps.map(function (p) {
      return '<button type="button" class="bx-chip bx-who-chip" data-act="person" data-id="' + esc(p.id) + '"><i class="bx-face" style="background:#' + p.colour + '">' + esc(p.name.charAt(0).toUpperCase()) + '</i><b>' + esc(p.name) + '<small>' + (p.church ? 'Moves here from ' + esc(monthName(C.addMonths(C.churchUntil(S()), 1), true)) : p.free ? 'Stays for free' : cash(p.due) + ' a month') + '</small></b><span><i class="bx-dot is-' + p.state + '"></i>' + esc(p.word) + '</span></button>';
    }).join('') + '</div>' : '';
  }
  function renderExplorer() {
    var up = ready(), on = !up || tab === 'units', all = rooms(), info = {}, can = !!(store && store.status.loaded);
    if (planning && (!on || !can || !spot.floor)) planning = false;
    if (!planning) tool = '';
    var setup = !up && store && store.status.loaded ? btn('setup', 'Set up the building', '', 'btn-primary') : '';
    explorer.parentNode.classList.toggle('is-explorer', on);
    var unit = all.filter(function (u) { return u.id === spot.unit; })[0];
    var spare = planning && !unit ? area(spot.unit) : null;                    // a kitchen, hall or balcony, chosen on the plan
    if (unit || spare) spot.floor = String((unit || spare).floor); else spot.unit = '';
    all.forEach(function (u) { info[u.id] = up ? roomInfo(u) : u.kind === 'hotel' ? { state: 'free', word: 'Free', who: 'Hotel room', note: 'Set up the building to take bookings.', acts: setup + btn('edit-unit', 'Edit room', 'data-id="' + esc(u.id) + '"') } : u.kind === 'church' ? roomInfo(u) : homeInfo(u); });
    var onFloor = function (f) { return all.filter(function (u) { return String(u.floor) === f; }); };

    paint(explorer.querySelector('.bx-floors'), [['', 'Whole building']].concat(Object.keys(FLOORS).reverse().map(function (f) { return [f, FLOORS[f]]; })).map(function (f) {
      return '<button type="button" class="bx-floor' + (spot.floor === f[0] ? ' is-on' : '') + '" data-act="floor" data-floor="' + f[0] + '" aria-pressed="' + (spot.floor === f[0]) + '">' + esc(f[1]) + '</button>';
    }).join(''));

    var layoutBtn = can ? btn('plan', 'Change layout') : '';
    var card, dot = function (i) { return '<i class="bx-dot is-' + i.state + '"></i>'; }, acts = function (h) { return h ? '<div class="bld-acts">' + h + '</div>' : ''; };
    if (planning) card = spare ? areaCard(spare) : planCard(unit, info);
    else if (unit) {
      var r = info[unit.id];
      card = '<button type="button" class="bx-back" data-act="floor" data-floor="' + esc(unit.floor) + '">‹ ' + esc(FLOORS[unit.floor] || 'Back') + '</button><div class="bx-name">' + esc(unit.name) + '</div><p class="bx-kind">' + dot(r) + esc(KINDS[unit.kind]) + (r.state === 'church' ? '' : ' · ' + esc(r.word)) + '</p>' +
        (r.people && r.people.length ? '' : '<p class="bx-who">' + esc(r.who) + '</p>') + (r.money ? '<p class="bx-money' + (r.owes ? ' is-owed' : '') + '">' + esc(r.money) + '</p>' : '') + (r.note ? '<p class="bx-note">' + esc(r.note) + '</p>' : '') + peopleHtml(r.people) + acts(r.acts);
    } else if (spot.floor) {
      var here = onFloor(spot.floor);
      card = '<div class="bx-name">' + esc(FLOORS[spot.floor]) + '</div>' + (here.length
        ? '<div class="bx-chips">' + here.map(function (u) { return '<button type="button" class="bx-chip" data-act="room" data-id="' + esc(u.id) + '">' + dot(info[u.id]) + '<b>' + esc(u.name) + (/^(empty|free|church)$/.test(info[u.id].state) ? '' : '<small>' + esc(info[u.id].who) + '</small>') + '</b><span>' + esc(info[u.id].word) + '</span></button>'; }).join('') + '</div>'
        : '<p class="bx-note">' + 'Nothing on this floor yet.' + '</p>') + (here.some(function (u) { return info[u.id].people && info[u.id].people.length; }) && document.documentElement.classList.contains('has-3d') ? '<p class="bx-note">Drag a person to another room to move them.</p>' : '') + alsoHere(spot.floor) + acts(layoutBtn + (can ? btn('add-unit', 'Add room', '', here.length ? '' : 'btn-primary') : '') + (up ? '' : setup));
    } else if (up && all.length) {
      var s = S(), now = C.monthOf(C.today()), used = all.filter(function (u) { return ['empty', 'free'].indexOf(info[u.id].state) < 0; }).length;
      var rent = C.money(C.list(s.tenancies).reduce(function (a, t) { return a + C.rentOwed(s, t, now); }, 0));
      card = '<div class="bx-name">Whole building</div><p class="bx-who">' + used + ' of ' + all.length + ' in use</p><p class="bx-money' + (rent > 0 ? ' is-owed' : '') + '">' + (rent > 0 ? cash(rent) + ' rent still owed' : 'All rent is paid') + '</p><p class="bx-note">Tap a floor to look inside.' + carHint() + '</p>';
    } else {
      card = '<div class="bx-name">Your building</div><p class="bx-note">' + (up ? 'Add your shops and rooms and they appear in the building.' : !store || (!store.status.loaded && !store.status.error) ? 'Loading your rooms…' : !store.status.loaded ? 'Can’t reach the building records. Check the internet connection.' : 'Your current rooms are on the top floor. Tap a floor to look inside, move people or change the rooms.' + carHint()) + '</p>' +
        acts(up ? btn('add-unit', 'Add shop or room', '', 'btn-primary') : setup);
    }
    var cardEl = explorer.querySelector('.bx-card'), busy = document.activeElement;
    if (!(busy && (busy.name === 'room-name' || busy.name === 'area-name') && cardEl.contains(busy) && busy.dataset.id === spot.unit && planning)) paint(cardEl, card);      // never while a name is being typed
    var bar = explorer.querySelector('.bx-undo');
    paint(bar, notice ? '<span>' + esc(notice.text) + '</span>' + (notice.undo && undos.length ? btn('undo', 'Undo') : '') : '');
    bar.classList.toggle('is-on', !!notice);
    explorer.parentNode.classList.toggle('is-planning', planning);
    var plans = {};
    Object.keys(FLOORS).forEach(function (f) { plans[f] = plan(f); });
    paint(explorer.querySelector('.pl-tools'), planning ? toolsHtml() : '');
    // the road keeps its distance from whatever is built furthest out, on any floor
    var front = 0;
    if (planning) Object.keys(FLOORS).forEach(function (f) { floorShape(f).concat(Object.keys(plans[f]).map(function (k) { return plans[f][k]; })).forEach(function (r) { if (r) front = Math.max(front, r.y + r.h); }); });
    if (board) board.render(planning ? { id: spot.floor, road: front + 6, floor: floorShape(spot.floor), selected: spot.unit, tool: tool, boxes: plans[spot.floor], rooms: onFloor(spot.floor).map(function (u) { return { id: u.id, name: u.name, kind: KINDS[u.kind], state: info[u.id].state, people: info[u.id].people || [] }; })
      .concat(areas(spot.floor).map(function (a) { return { id: a.id, name: areaName(a), kind: a.name ? AREAS[a.kind] : '', area: a.kind, state: 'area', people: [] }; })) } : null);

    window.clRooms = { on: on, planning: planning, floor: spot.floor, room: spot.unit, floors: Object.keys(FLOORS).map(function (f) {
      return { id: f, name: FLOORS[f], shape: floorShape(f), areas: areas(f).map(function (a) { return { id: a.id, kind: a.kind, name: areaName(a), box: plans[f][a.id] }; }),
        rooms: onFloor(f).map(function (u) { return { id: u.id, name: u.name, kind: u.kind, state: info[u.id].state, word: info[u.id].word, box: plans[f][u.id], people: (info[u.id].people || []).map(function (p) { return { id: p.id, name: p.name, colour: p.colour, state: p.state }; }) }; }) };
    }) };
    window.dispatchEvent(new Event('cl:rooms'));
  }
  window.addEventListener('cl:pick', function (e) {       // a tap on the 3D building
    spot = { floor: e.detail.floor || '', unit: e.detail.room || '' };
    renderExplorer();
  });
  window.addEventListener('cl:move', function (e) { movePerson(e.detail.person, e.detail.room); });
  window.addEventListener('cl:person', function (e) { openPerson(e.detail.person); });

  function carHint() { return document.documentElement.classList.contains('has-3d') ? ' Everything around it is alive: tap, pull, throw or cuddle anybody you see.' : ''; }
  function alsoHere(f) {
    var n = {}, list = areas(f);
    list.forEach(function (a) { var k = areaName(a); n[k] = (n[k] || 0) + 1; });
    return list.length ? '<p class="bx-note">Also here: ' + esc(Object.keys(n).map(function (k) { return k.toLowerCase() + (n[k] > 1 ? ' ×' + n[k] : ''); }).join(', ')) + '</p>' : '';
  }
  function toolsHtml() {
    var kinds = spot.floor === '1' ? ['shop', 'room'] : ['room'], names = { shop: 'Shop', room: 'Room' };
    return kinds.concat(Object.keys(AREAS)).map(function (k) {
      return '<button type="button" class="pl-tool' + (tool === k ? ' is-on' : '') + '" data-act="tool" data-kind="' + k + '" aria-pressed="' + (tool === k) + '">' + (window.planSymbol ? window.planSymbol(k) : '') + '<span>' + esc(names[k] || AREAS[k]) + '</span></button>';
    }).join('');
  }
  // The card beside the drawing board
  function planFoot(inner) {
    return '<div class="bld-acts">' + inner + (undos.length ? btn('undo', 'Undo') : '') + btn('plan', 'Done', '', 'btn-primary') + '</div>';
  }
  function backTo(f) { return '<button type="button" class="bx-back" data-act="floor" data-floor="' + esc(f) + '">‹ ' + esc(FLOORS[f]) + '</button>'; }
  function shapeHelp(what) {
    return '<div class="bx-name">Shape of ' + esc(what) + '</div><p class="bx-note"><b>Cut a piece off:</b> start inside and drag over the part to remove.</p><p class="bx-note"><b>Add a piece:</b> start outside and drag over the squares to add.</p><div class="bld-acts">' + btn('tool', 'Finish shape', 'data-kind=""', 'btn-primary') + (undos.length ? btn('undo', 'Undo') : '') + '</div>';
  }
  function areaCard(a) {
    var id = 'data-id="' + esc(a.id) + '"';
    if (tool === 'shape') return shapeHelp(areaName(a));
    return backTo(a.floor) + '<div class="bx-fields"><label>What is it?<select name="area-kind" ' + id + '>' + options(AREAS, a.kind) + '</select></label><label>Name, if you want one<input name="area-name" ' + id + ' value="' + esc(a.name || '') + '" placeholder="' + esc(AREAS[a.kind]) + '" maxlength="40" autocomplete="off" enterkeyhint="done"></label></div>' +
      '<div class="bld-acts">' + btn('tool', 'Change shape', 'data-kind="shape"') + btn('remove-area', 'Remove', id, 'btn-ghost') + '</div>' + planFoot('');
  }
  function planCard(u, info) {
    var id = u ? 'data-id="' + esc(u.id) + '"' : '', name = FLOORS[spot.floor];
    if (tool === 'shape') return shapeHelp(u ? u.name : 'the ' + name.toLowerCase());
    if (!u) return '<div class="bx-name">' + esc(name) + '</div><p class="bx-note">' + (tool ? 'Now drag on the plan to draw it, or tap an open space. You can draw over a room to take a corner of it.' : 'Choose what to add above the plan, then draw it. Drag anything to move it. Tap it to change its size or shape.') + '</p>' + (tool ? '' : '<p class="bx-note"><b>Bigger building:</b> pull a corner of the floor. Drag an empty space to look around, and use + and − to zoom.</p>') +
      '<div class="bld-acts">' + btn('tool', 'Change floor shape', 'data-kind="shape"') + (store && S().floors['f' + spot.floor] ? btn('floor-plain', 'Back to the first shape', '', 'btn-ghost') : '') + (!tool && floorsDiffer(spot.floor) ? btn('floor-all', 'Use on every floor') : '') + '</div>' + planFoot('');
    return backTo(u.floor) +
      '<div class="bx-fields"><label>Name<input name="room-name" ' + id + ' value="' + esc(u.name) + '" maxlength="40" autocomplete="off" enterkeyhint="done"></label><label>Used as<select name="room-kind" ' + id + '>' + options(KINDS, u.kind) + '</select></label></div><p class="bld-error" role="alert"></p>' +
      peopleHtml(info[u.id].people) + '<div class="bld-acts">' + (u.kind === 'room' || u.kind === 'shop' ? btn('add-tenant', 'Add person', id) : '') + btn('tool', 'Change shape', 'data-kind="shape"') + btn('remove-room', 'Remove room', id, 'btn-ghost') + '</div>' + planFoot('');
  }
  function nameTaken(name, id) { return rooms().some(function (x) { return x.id !== id && x.name.toLowerCase() === name.toLowerCase(); }); }
  explorer.addEventListener('change', function (e) {
    var el = e.target, u = el.dataset.id && room(el.dataset.id), err = explorer.querySelector('.bld-error'), a = el.dataset.id && area(el.dataset.id);
    if (a && el.name === 'area-name') { if (el.value.trim() !== (a.name || '')) patchPlace('areas', a, { name: el.value.trim() }, el.value.trim() ? 'Now called ' + el.value.trim() : 'Name removed'); return; }
    if (a && el.name === 'area-kind') { el.blur(); patchPlace('areas', a, { kind: el.value }, areaName(a) + ' is now a ' + AREAS[el.value].toLowerCase()); return; }
    if (!u) return;
    if (el.name === 'room-name') {
      var name = el.value.trim();
      if (name === u.name) return;
      if (!name || nameTaken(name, u.id)) { if (err) err.textContent = name ? 'Another room already has this name.' : 'Enter a name.'; return; }
      patchRoom(u, { name: name }, u.name + ' is now ' + name);
    } else if (el.name === 'room-kind') {
      try { checkFree(u); } catch (x) { if (err) err.textContent = x.friendly; el.value = u.kind; return; }
      el.blur();
      patchRoom(u, { kind: el.value }, u.name + ' changed');
    }
  });
  explorer.addEventListener('focusout', function (e) { if (/^(room|area)-name$/.test(e.target.name)) setTimeout(renderExplorer, 350); });      // after the tap that may have ended the typing
  explorer.addEventListener('keydown', function (e) { if (e.key === 'Enter' && /^(room|area)-name$/.test(e.target.name)) e.target.blur(); });

  function unitsHtml() {
    var s = S(), all = units(), now = C.monthOf(C.today()), due = 0, paid = 0;
    C.list(s.tenancies).forEach(function (t) { due += C.rentDue(s, t, month); paid += C.rentPaid(s, t.id, month); });
    var owed = 0;
    C.list(s.tenancies).forEach(function (t) { owed += C.rentOwed(s, t, now); });
    var html = '<div class="tile bld-figs">' + fig('Rent for ' + monthName(month, true), cash(due)) + fig('Received', cash(paid), '', paid > 0 ? 'is-pos' : '') +
      fig('Owed up to now', cash(owed), '', owed > 0 ? 'is-neg' : '') + fig('Deposits held', cash(C.depositsHeld(s)), 'Not counted as income') + '</div>';

    if (!all.length) html += '<div class="tile bld-setup"><div class="tile-title">Add your shops and rooms</div><p class="tile-sub">You can add several at once, for example 6 hotel rooms.</p>' + btn('add-unit', 'Add shop or room', '', 'btn-primary') + '</div>';

    Object.keys(FLOORS).forEach(function (f) {
      var here = all.filter(function (u) { return String(u.floor) === f; });
      if (!here.length) return;
      html += '<div class="tile gov-card bld-floor"><div class="gov-head"><div class="card-meta">' + FLOORS[f] + '</div></div><table class="roster-table"><thead><tr><th>Shop / room</th><th>Tenant</th><th>Rent</th><th>Paid</th><th>Status</th><th></th></tr></thead><tbody>' +
        here.map(unitRow).join('') + '</tbody></table></div>';
    });

    var old = C.list(s.tenancies).filter(function (t) { return t.to && t.to < month && (C.rentOwed(s, t, now) > 0 || C.depositHeld(s, t.id) > 0); });
    if (old.length) html += '<div class="tile gov-card bld-floor"><div class="gov-head"><div><div class="card-meta">Past tenants to settle</div><span class="sub-label">They left with rent unpaid or a deposit to give back</span></div></div><table class="roster-table"><thead><tr><th>Tenant</th><th>Shop / room</th><th>Owes</th><th>Deposit held</th><th></th></tr></thead><tbody>' +
      old.map(function (t) { return '<tr><td>' + esc(t.tenant) + '</td><td>' + esc(unitName(t.unitId)) + '</td><td>' + cash(C.rentOwed(s, t, now)) + '</td><td>' + cash(C.depositHeld(s, t.id)) + '</td><td class="bld-acts">' + btn('tenancy', 'Open', 'data-id="' + esc(t.id) + '"') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    return html;
  }
  function unitRow(u) {
    var s = S(), id = 'data-id="' + esc(u.id) + '"';
    var name = '<td><strong>' + esc(u.name) + '</strong><div class="bld-kind">' + KINDS[u.kind] + '</div></td>';
    if (u.kind === 'church') return '<tr data-key="' + esc(u.id) + '">' + name + '<td>The church</td><td>–</td><td>–</td><td></td><td class="bld-acts">' + btn('edit-unit', 'Edit', id) + '</td></tr>';
    if (u.kind === 'hotel') return '<tr data-key="' + esc(u.id) + '">' + name + '<td>See the Hotel page</td><td>' + cash(u.rate) + ' a night</td><td>–</td><td></td><td class="bld-acts">' + btn('edit-unit', 'Edit', id) + '</td></tr>';
    var ps = peopleIn(u.id);
    if (!ps.length) return '<tr data-key="' + esc(u.id) + '">' + name + '<td>Empty</td><td>' + (u.rate ? 'Asking ' + cash(u.rate) : '–') + '</td><td>–</td><td>' + badge('Empty', '') + '</td><td class="bld-acts">' + btn('add-tenant', 'Add person', id, 'btn-primary') + btn('edit-unit', 'Edit', id) + '</td></tr>';
    return ps.map(function (p, i) {
      var state = badge(p.word, p.free || p.church || month < s.settings.startMonth ? '' : { ok: 'badge-settled', part: 'badge-partial', owe: 'badge-unpaid' }[p.state]);
      return '<tr data-key="' + esc(u.id + (i ? p.id : '')) + '">' + (i ? '<td><div class="bld-kind">Also in ' + esc(u.name) + '</div></td>' : name.replace('</td>', '<button type="button" class="link-btn" data-act="add-tenant" ' + id + '>Add another person</button></td>')) + '<td>' + esc(p.name) + (p.to ? '<div class="bld-kind">Leaves after ' + esc(monthName(p.to, true)) + '</div>' : '') + '</td><td>' + (p.free || p.church ? '–' : cash(p.due)) + '</td><td>' + (p.free || p.church ? '–' : cash(p.paid)) + '</td><td>' + state + '</td><td class="bld-acts">' +
        (p.left > 0 ? btn('pay-rent', 'Record rent', 'data-id="' + esc(p.id) + '" data-month="' + month + '"', 'btn-primary') : '') + btn('tenancy', 'Open', 'data-id="' + esc(p.id) + '"') + '</td></tr>';
    }).join('');
  }

  function openUnit(id, presetKind) {
    var at = (currentView === 'tenants' && spot.floor) || (presetKind === 'hotel' ? '2' : '1');
    var u = id ? room(id) : { kind: presetKind || (at === '1' ? 'shop' : 'room'), floor: at, name: '', rate: '' };
    openModal(id ? 'Edit ' + u.name : 'Add shop or room', form(
      field('What is it?', '<select name="kind">' + options(KINDS, u.kind) + '</select>') +
      '<div class="bld-two">' + field('Name or number', '<input name="name" value="' + esc(u.name) + '" placeholder="e.g. Shop 1" required maxlength="40">') + field('Floor', '<select name="floor">' + options(FLOORS, u.floor) + '</select>') + '</div>' +
      '<div class="bld-two">' + field('', moneyInput('rate', u.rate || ''), 'bld-rate') + (id ? '' : field('How many to add', '<input type="number" name="count" min="1" max="40" step="1" value="1">')) + '</div>' +
      (id ? '<button type="button" class="link-btn bld-remove" data-act="remove-unit" data-id="' + esc(id) + '">Remove this from the list</button>' : '<p class="bld-hint">Adding more than one numbers them for you: Room 1, Room 2, Room 3…</p>'), id ? 'Save' : 'Add'),
      function (d) {
        if (!d.name) fail('Enter a name.');
        var taken = rooms().filter(function (x) { return x.id !== id; }).map(function (x) { return x.name.toLowerCase(); });
        if (id) {
          if (taken.indexOf(d.name.toLowerCase()) >= 0) fail('Another shop or room already has this name.');
          if (d.kind !== u.kind) checkFree(u);
          return patchRoom(room(id), { name: d.name, floor: d.floor, kind: d.kind, rate: C.money(d.rate) }, d.name + ' saved').then(closeModal);
        }
        var n = Math.min(40, Math.max(1, parseInt(d.count, 10) || 1)), changes = [];
        var m = d.name.match(/^(.*?)(\d+)$/), base = m ? m[1] : d.name + ' ', from = m ? parseInt(m[2], 10) : 1;
        for (var i = 0; i < n; i++) {
          var name = n === 1 ? d.name : base + (from + i);
          if (taken.indexOf(name.toLowerCase()) >= 0) fail('“' + name + '” already exists. Choose another name or starting number.');
          changes.push(['units/' + newId('u') + i, { name: name, floor: d.floor, kind: d.kind, rate: C.money(d.rate) }]);
        }
        return commit(changes, n === 1 ? d.name + ' added' : n + ' rooms added').then(closeModal);
      });
    var kindSelect = modalBody.querySelector('[name="kind"]'), rateGroup = modalBody.querySelector('.bld-rate');
    var label = rateGroup.querySelector('label');
    var sync = function () {
      label.firstChild.nodeType === 3 ? label.firstChild.textContent = words() : label.insertBefore(document.createTextNode(words()), label.firstChild);
      rateGroup.style.display = kindSelect.value === 'church' ? 'none' : '';
    };
    var words = function () { return kindSelect.value === 'hotel' ? 'Price per night' : 'Monthly rent'; };
    kindSelect.addEventListener('change', sync);
    sync();
  }
  // A shop or room with a tenant or coming guests can't be removed or change use
  function checkFree(u) {
    var now = C.monthOf(C.today()), day = C.today(), here = ready() ? [] : peopleIn(u.id);
    if (here.length) fail(here.map(function (p) { return p.name; }).join(' and ') + (here.length === 1 ? ' is' : ' are') + ' still in ' + u.name + '. Move them to another room first.');
    var t = C.list(S().tenancies).filter(function (x) { return x.unitId === u.id && (!x.to || x.to >= now); })[0];
    if (t) fail(t.tenant + ' still has ' + u.name + '. Move them to another room, or open the tenant and choose “Tenant leaves”.');
    var b = C.list(S().bookings).filter(function (x) { return x.unitId === u.id && x.status !== 'cancelled' && C.freeFrom(x) > day; })[0];
    if (b) fail(u.name + ' has a booking for ' + b.guest + ' (' + dayName(b.in) + '). Move or cancel it first.');
  }

  // ── Tenants ────────────────────────────────────────────────────────────────
  function openAddTenant(unitId) {
    var u = room(unitId);
    if (!ready()) return openAddChurch(u);
    var others = C.tenantsIn(S(), unitId, month).map(function (t) { return t.tenant; }), from = month < S().settings.startMonth ? S().settings.startMonth : month;
    openModal('New person in ' + u.name, form(
      (others.length ? '<p class="bld-hint">Sharing with ' + esc(others.join(', ')) + '. Everybody has their own rent and payments.</p>' : '') +
      field('Name', '<input name="tenant" required maxlength="60">') +
      '<div class="bld-two">' + field('Pays rent from', '<select name="from">' + options(monthChoices(C.addMonths(from, -2) < S().settings.startMonth ? S().settings.startMonth : C.addMonths(from, -2), 12), from) + '</select>') + field('Their monthly rent', moneyInput('rate', others.length ? '' : u.rate || '', 'required')) + '</div>' +
      '<div class="bld-two">' + field('Advance / deposit received', moneyInput('deposit', '')) + field('Received on', '<input type="date" name="date" value="' + C.today() + '">') + '</div>' +
      FREE_HINT + '<p class="bld-hint">The deposit is money you may have to give back, so it is kept apart from income.</p>', 'Add person'),
      function (d) {
        if (!d.tenant) fail('Enter the tenant’s name.');
        var rate = needRent(d.rate, 'the monthly rent');
        var id = newId('t'), rates = {}; rates[d.from] = rate;
        var changes = [['tenancies/' + id, { unitId: unitId, tenant: d.tenant, from: d.from, rates: rates }]];
        if (C.money(d.deposit) > 0) changes.push(['deposits/' + newId('d'), { tenancyId: id, kind: 'in', amount: C.money(d.deposit), date: needDate(d.date) }]);
        return save(changes).then(closeModal);
      });
  }

  // Before the building account: people are tenants in the church ledger
  function openAddChurch(u) {
    var others = peopleIn(u.id).map(function (p) { return p.name; });
    openModal('New person in ' + u.name, form(
      (others.length ? '<p class="bld-hint">Sharing with ' + esc(others.join(', ')) + '. Everybody has their own rent and payments.</p>' : '') +
      '<div class="bld-two">' + field('Name', '<input name="tenant" required maxlength="60">') + field('Their monthly rent', moneyInput('rate', others.length ? '' : u.rate || '', 'required')) + '</div>' +
      FREE_HINT + '<p class="bld-hint">They are added to the church ledger and to the Rents page.</p>', 'Add person'),
      function (d) {
        if (!d.tenant) fail('Enter a name.');
        if (!store.status.loaded) fail('Connect to the internet first.');
        var rate = needRent(d.rate, 'the monthly rent'), id = addChurchTenant(d.tenant, rate);
        return commit([['places/' + id, { unitId: u.id }]], '', id).then(function () { say(d.tenant + ' added to ' + u.name); closeModal(); render(); });
      });
  }
  function openPerson(id) { if (ready()) openTenancy(id); else openChurchPerson(id); }
  function roomChoices(now) {
    var o = {};
    rooms().forEach(function (u) { if (u.kind === 'room' || u.kind === 'shop' || u.id === now) o[u.id] = u.name + ', ' + (FLOORS[u.floor] || ''); });
    return o;
  }
  function openChurchPerson(id) {
    if (!db.settings.tenantRates || db.settings.tenantRates[id] === undefined) return closeModal();
    var here = placeOf(id), move = !ready() && store && store.status.loaded;
    openModal(churchName(id), form(
      field('Name', '<input name="tenant" required maxlength="60" value="' + esc(churchName(id)) + '">') +
      (move ? field('Room', '<select name="room">' + options(roomChoices(here), here) + '</select>') : '') +
      '<p class="bld-hint">' + (C.money(db.settings.tenantRates[id]) ? 'Pays ' + cash(db.settings.tenantRates[id]) + ' a month' : 'Stays without paying rent') + '. Change the rent in “Rooms in the church ledger” on the Building page.</p>' +
      '<div class="bld-acts">' + btn('go-rents', 'See their rent') + '</div>', 'Save'),
      function (d) {
        if (!d.tenant) fail('Enter a name.');
        if (d.tenant !== churchName(id)) { if (!db.settings.tenantNames) db.settings.tenantNames = {}; db.settings.tenantNames[id] = d.tenant; recalculateLedger(); renderTenants(); if (window.Rents) window.Rents.render(); }
        closeModal();
        if (d.room && d.room !== here) movePerson(id, d.room); else render();
      });
  }
  function openMove(id) {
    var t = get('tenancies', id), keep = reopen;
    openModal('Move ' + t.tenant, form(field('Room', '<select name="room">' + options(roomChoices(t.unitId), t.unitId) + '</select>') + '<p class="bld-hint">Their rent, payments and deposit move with them.</p>', 'Move', true), function (d) { movePerson(id, d.room); done(); });
    reopen = keep;
  }
  function openTenancy(id) {
    var s = S(), t = get('tenancies', id);
    if (!t) return closeModal();
    var now = C.monthOf(C.today()), upTo = month > now ? month : now;
    var rows = C.rentMonths(s, t, upTo).reverse(), held = C.depositHeld(s, id), key = 'data-id="' + esc(id) + '"';
    var pays = C.list(s.rents).filter(function (r) { return r.tenancyId === id; }).map(function (r) { return { date: r.date, text: 'Rent for ' + monthName(r.month, true), amount: r.amount, path: 'rents/' + r.id }; });
    C.list(s.deposits).forEach(function (d) { if (d.tenancyId === id) pays.push({ date: d.date, text: { in: 'Deposit received', back: 'Deposit given back', kept: 'Deposit kept as income' }[d.kind], amount: d.kind === 'in' ? d.amount : -d.amount, path: 'deposits/' + d.id }); });
    pays.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    openModal(t.tenant, '<p class="bld-hint">' + esc(unitName(t.unitId)) + ', since ' + esc(monthName(t.from)) + (t.to ? ', leaves after ' + esc(monthName(t.to)) : '') + '</p>' +
      '<div class="payments-summary">' + sumItem('Monthly rent', C.rateAt(t.rates, t.to && t.to < now ? t.to : now) ? cash(C.rateAt(t.rates, t.to && t.to < now ? t.to : now)) : 'No rent') + sumItem('Owes now', cash(C.rentOwed(s, t, now)), C.rentOwed(s, t, now) > 0 ? 'remaining' : 'settled') + sumItem('Deposit held', cash(held)) + '</div>' +
      '<div class="bld-acts bld-acts-row">' + btn('deposit', 'Deposit', key) + btn('change-rent', 'Change rent', key) + btn('rename-tenant', 'Edit name', key) + btn('move-person', 'Change room', key) + (t.to ? btn('stay', 'Tenant stays', key) : btn('leave', 'Tenant leaves', key)) + '</div>' +
      '<h4 class="bld-sub">Rent by month</h4><div class="bld-lines">' + (rows.length ? rows.map(function (r) {
        return '<div class="bld-line"><span>' + esc(monthName(r.month)) + '<small>' + (r.left ? cash(r.left) + ' left of ' + cash(r.due) : r.due || r.paid ? cash(r.due) + ' paid' : 'Nothing to pay') + '</small></span><span class="bld-acts">' + (r.left ? btn('waive', 'Let off', key + ' data-month="' + esc(r.month) + '"', 'btn-ghost') + btn('pay-rent', 'Record rent', key + ' data-month="' + esc(r.month) + '"', 'btn-primary') : r.due || r.paid ? badge('Paid', 'badge-settled') : badge('No rent', '')) + '</span></div>';
      }).join('') : '<p class="bld-hint">Rent starts in ' + esc(monthName(t.from)) + '.</p>') + '</div>' +
      '<h4 class="bld-sub">Money received and returned</h4><div class="bld-lines">' + linesHtml(pays, 'Nothing recorded yet.') + '</div>', null, true);
    reopen = function () { openTenancy(id); };
  }
  function sumItem(label, value, cls) { return '<div class="sum-item"><label>' + esc(label) + '</label><span class="val ' + (cls || '') + '">' + esc(value) + '</span></div>'; }
  function linesHtml(items, empty) {
    return items.length ? items.map(function (p) {
      return '<div class="bld-line"><span>' + esc(p.text) + '<small>' + esc(shortDay(p.date)) + '</small></span><span class="bld-amount ' + (p.amount < 0 ? 'is-neg' : '') + '">' + cash(p.amount) + '</span><button type="button" class="btn-delete-payment" data-act="remove-line" data-path="' + esc(p.path) + '">Remove</button></div>';
    }).join('') : '<p class="bld-hint">' + esc(empty) + '</p>';
  }
  function openPayRent(id, m) {
    var t = get('tenancies', id), keep = reopen;
    var left = function (mo) { return C.money(Math.max(0, C.rentDue(S(), t, mo) - C.rentPaid(S(), id, mo))); };
    var from = t.from > S().settings.startMonth ? t.from : S().settings.startMonth;
    var months = {}, max = C.addMonths(C.monthOf(C.today()) > m ? C.monthOf(C.today()) : m, 6);
    for (var x = from; x <= max; x = C.addMonths(x, 1)) if (left(x) > 0 || x === m) months[x] = monthName(x);
    openModal('Rent from ' + t.tenant, form(
      field('For', '<select name="month">' + options(months, m) + '</select>') +
      '<div class="bld-two">' + field('Amount received', moneyInput('amount', left(m), 'required')) + field('Received on', dateInput('date', C.today())) + '</div><p class="bld-hint bld-left"></p>', 'Record rent', !!keep),
      function (d) {
        var amount = needMoney(d.amount, 'the amount received'), open = left(d.month);
        if (amount > open) fail('Only ' + cash(open) + ' is left for ' + monthName(d.month) + '. Record the rest for another month.');
        return save([['rents/' + newId('r'), { tenancyId: id, month: d.month, amount: amount, date: needDate(d.date) }]]).then(done);
      });
    reopen = keep;
    var sel = modalBody.querySelector('[name="month"]'), hint = modalBody.querySelector('.bld-left');
    var sync = function (e) { hint.textContent = cash(left(sel.value)) + ' is left for ' + monthName(sel.value) + '.'; if (e) modalBody.querySelector('[name="amount"]').value = left(sel.value); };
    sel.addEventListener('change', sync); sync();
  }
  function openDeposit(id) {
    var t = get('tenancies', id), keep = reopen, held = C.depositHeld(S(), id);
    openModal('Deposit: ' + t.tenant, form(
      '<p class="bld-hint">You are holding ' + cash(held) + '.</p>' +
      field('What happened?', '<select name="kind">' + options({ in: 'Tenant paid a deposit', back: 'Gave money back to the tenant', kept: 'Kept it (for unpaid rent or damage)' }, t.to && held > 0 ? 'back' : 'in') + '</select>') +
      '<div class="bld-two">' + field('Amount', moneyInput('amount', t.to && held > 0 ? held : '', 'required')) + field('Date', dateInput('date', C.today())) + '</div>', 'Save', true),
      function (d) {
        var amount = needMoney(d.amount, 'an amount');
        if (d.kind !== 'in' && amount > C.depositHeld(S(), id)) fail('You are only holding ' + cash(C.depositHeld(S(), id)) + '.');
        return save([['deposits/' + newId('d'), { tenancyId: id, kind: d.kind, amount: amount, date: needDate(d.date) }]]).then(done);
      });
    reopen = keep;
  }
  function openChangeRent(id) {
    var t = get('tenancies', id), keep = reopen, now = C.monthOf(C.today()), first = t.from > S().settings.startMonth ? t.from : S().settings.startMonth;
    openModal('Change rent: ' + t.tenant, form(
      '<div class="bld-two">' + field('New monthly rent', moneyInput('rate', C.rateAt(t.rates, now), 'required')) + field('Starting from', '<select name="from">' + options(monthChoices(first, Math.max(12, (parseInt(now.slice(0, 4), 10) - parseInt(first.slice(0, 4), 10)) * 12 + 18)), C.addMonths(now, 1) > first ? C.addMonths(now, 1) : first) + '</select>') + '</div>' +
      '<p class="bld-hint">Months before this keep the old rent. Enter 0 if they stop paying rent.</p>', 'Save', true),
      function (d) {
        var rates = {}, old = t.rates || {};
        Object.keys(old).forEach(function (m) { if (m < d.from) rates[m] = old[m]; });
        rates[d.from] = needRent(d.rate, 'the new rent');
        return save([['tenancies/' + id, bare(Object.assign({}, get('tenancies', id), { rates: rates }))]]).then(done);
      });
    reopen = keep;
  }
  function openLeave(id) {
    var t = get('tenancies', id), keep = reopen, now = C.monthOf(C.today()), base = t.from > now ? t.from : now, held = C.depositHeld(S(), id);
    var first = C.addMonths(base, -2) < t.from ? t.from : C.addMonths(base, -2);
    openModal(t.tenant + ' leaves', form(
      field('Last month of rent', '<select name="to">' + options(monthChoices(first, 15), base) + '</select>') +
      (held > 0 ? '<p class="bld-hint">You are holding a deposit of ' + cash(held) + '. After saving, use “Deposit” to give it back or keep it.</p>' : ''), 'Save', true),
      function (d) {
        var later = C.list(S().rents).filter(function (r) { return r.tenancyId === id && r.month > d.to; })[0];
        if (later) fail('Rent is already recorded for ' + monthName(later.month) + '. Choose that month or remove the payment first.');
        return save([['tenancies/' + id, bare(Object.assign({}, get('tenancies', id), { to: d.to }))]]).then(done);
      });
    reopen = keep;
  }
  function openRename(id) {
    var t = get('tenancies', id), keep = reopen;
    openModal('Edit name', form(field('Tenant’s name', '<input name="tenant" required maxlength="60" value="' + esc(t.tenant) + '">'), 'Save', true), function (d) {
      if (!d.tenant) fail('Enter a name.');
      return save([['tenancies/' + id, bare(Object.assign({}, get('tenancies', id), { tenant: d.tenant }))]]).then(done);
    });
    reopen = keep;
  }

  // ── The building account ───────────────────────────────────────────────────
  function accountHtml() {
    var s = S(), st = C.statement(s, month), bal = C.balance(s), dep = C.depositsHeld(s), now = C.monthOf(C.today());
    var l = C.landlordMonth(s, month), lOwed = C.landlordOwed(s, now), b = C.bills(s, now);
    var line = function (label, v) { return '<div class="bld-line"><span>' + esc(label) + '</span><span class="bld-amount ' + (v < 0 ? 'is-neg' : v > 0 ? 'is-pos' : '') + '">' + cash(v) + '</span></div>'; };
    var list = C.movements(s).filter(function (x) { return C.monthOf(x.date) === month; });
    return '<div class="tile bld-account"><div><span class="bld-fig-label">Building account</span><div class="bld-balance' + (bal < 0 ? ' is-neg' : '') + '">' + cash(bal) + '</div><p class="tile-sub">' + (dep > 0 ? 'Plus ' + cash(dep) + ' in tenants’ deposits, which you may have to give back.' : 'Separate from the church offerings.') + '</p></div>' +
      '<div class="bld-acts">' + btn('add-cost', 'Add cost', '', 'btn-primary') + btn('add-income', 'Add income') + btn('transfer', 'Move money') + btn('settings', 'Settings') + '</div></div>' +
      '<div class="tile bld-figs">' + fig('Rent owed up to now', cash(b.rent), '', b.rent > 0 ? 'is-neg' : '') + fig('Landlord rent left', cash(lOwed), '', lOwed > 0 ? 'is-neg' : '') + fig('Advances held', cash(dep), 'To give back one day') + fig('Hotel rooms taken tonight', tonight(s)) + '</div>' + billsHtml(b, now) +
      '<div class="bld-cols"><div class="tile gov-card"><div class="gov-head"><div class="card-meta">' + esc(monthName(month)) + '</div></div><div class="bld-lines bld-pad">' +
      line('Shop and room rent', st.rent) + line('Hotel', st.hotel) + line('Other income', st.other) + line('Landlord rent', st.landlord) + line('Other costs', st.cost) + line('Moved to or from the church', st.transfer) +
      '<div class="bld-line is-total"><span>Change this month</span><span class="bld-amount ' + (st.net < 0 ? 'is-neg' : '') + '">' + cash(st.net) + '</span></div></div></div>' +
      '<div class="tile gov-card"><div class="gov-head"><div><div class="card-meta">Landlord rent</div><span class="sub-label">For the whole building</span></div>' + (month < s.settings.startMonth ? badge('In church ledger', '') : l.left === 0 ? badge('Paid', 'badge-settled') : l.paid > 0 ? badge('Part paid', 'badge-partial') : badge('Not paid', 'badge-unpaid')) + '</div><div class="bld-lines bld-pad">' +
      '<div class="bld-line"><span>Due for ' + esc(monthName(month, true)) + '</span><span class="bld-amount">' + cash(l.due) + '</span></div>' + (l.church ? '<div class="bld-line"><span>Paid by the church<small>From the church ledger</small></span><span class="bld-amount">' + cash(l.church) + '</span></div>' : '') + '<div class="bld-line"><span>Paid from this account</span><span class="bld-amount">' + cash(C.money(l.paid - l.church)) + '</span></div><div class="bld-line"><span>Left to pay</span><span class="bld-amount ' + (l.left > 0 ? 'is-neg' : '') + '">' + cash(l.left) + '</span></div>' +
      (lOwed > l.left ? '<p class="bld-hint">Total owed to the landlord up to now: ' + cash(lOwed) + '</p>' : '') + '<div class="bld-acts bld-acts-row">' + (l.left > 0 ? btn('pay-landlord', 'Record payment', '', 'btn-primary') : '') + btn('landlord-rate', 'Change amount') + '</div></div></div></div>' +
      '<div class="tile gov-card"><div class="gov-head"><div class="card-meta">Money in and out</div></div><div class="bld-lines bld-pad">' + (list.length ? list.map(movementRow).join('') : '<p class="bld-hint">Nothing recorded in ' + esc(monthName(month)) + ' yet.</p>') + '</div></div>';
  }
  // The building side's first page: what it has, whether it can pay its bills, and the month
  function renderAccount() {
    if (!ready()) {
      paint(accRoot, !store || (!store.status.loaded && !store.status.error) ? '<div class="tile bld-setup"><p class="tile-sub">Loading the building records…</p></div>'
        : !store.status.loaded ? '<div class="tile bld-setup"><div class="tile-title">Can’t reach the building records</div><p class="tile-sub">Check the internet connection.</p>' + btn('retry', 'Try again', '', 'btn-primary') + '</div>' : saveLine() + setupCard());
      return;
    }
    paint(accRoot, saveLine() + '<div class="bld-bar">' + stepper('month', monthName(month)) + '</div>' + accountHtml());
  }
  function billsHtml(b, now) {
    var short = C.money(Math.max(0, -b.after));
    var row = function (label, v, cls) { return '<div class="bld-line ' + (cls || '') + '"><span>' + esc(label) + '</span><span class="bld-amount ' + (v < 0 ? 'is-neg' : '') + '">' + cash(v) + '</span></div>'; };
    return '<div class="tile gov-card"><div class="gov-head"><div><div class="card-meta">Can the building pay?</div><span class="sub-label">Up to the end of ' + esc(monthName(now)) + '</span></div>' + badge(short ? 'Short' : 'Yes', short ? 'badge-unpaid' : 'badge-settled') + '</div><div class="bld-lines bld-pad">' +
      row('In the account now', b.have) + row('Landlord rent still to pay', -b.owed) + row(short ? 'Short by' : 'Left over', short || b.after, 'is-total') +
      '<p class="bld-hint">' + (b.rent > 0 ? cash(b.rent) + ' of rent from tenants is still to come in. ' : '') + 'Add the electricity bill as a cost so it is counted.</p>' +
      (short ? '<div class="bld-acts bld-acts-row">' + btn('church-share', 'Church pays the rest', 'data-amount="' + short + '"', 'btn-primary') + '</div>' : '') + '</div></div>';
  }
  function tonight(s) {
    var day = C.today(), all = units('hotel').length;
    return all ? C.list(s.bookings).filter(function (b) { return b.status !== 'cancelled' && b.in <= day && C.freeFrom(b) > day; }).length + ' of ' + all : 'No rooms yet';
  }
  function describe(x) {
    var s = S(), t, b, e;
    if (x.coll === 'rents') { t = s.tenancies[x.ref]; return [t ? t.tenant + ', ' + unitName(t.unitId) : 'Rent', 'Rent for ' + monthName(x.month, true)]; }
    if (x.coll === 'deposits') { t = s.tenancies[x.ref]; return [t ? t.tenant : 'Tenant', 'Deposit kept']; }
    if (x.coll === 'bookingPays') { b = s.bookings[x.ref]; return [b ? b.guest + ', ' + unitName(b.unitId) : 'Guest', x.amount < 0 ? 'Hotel refund' : 'Hotel']; }
    if (x.coll === 'transfers') return [x.amount < 0 ? 'Moved to the church' : (s.transfers[x.id] || {}).share ? 'Church’s share of the rent' : 'Moved from the church', 'Transfer'];
    e = s.entries[x.id] || {};
    if (e.category === 'landlord') return ['Landlord rent for ' + monthName(e.month, true), 'Cost'];
    return [e.description || COSTS[e.category] || 'Other', e.kind === 'cost' ? COSTS[e.category] || 'Cost' : 'Other income'];
  }
  function movementRow(x) {
    var d = describe(x), warn = '';
    if (x.coll === 'transfers' && !churchHas('building', x.id, S().transfers[x.id])) warn = btn('fix-transfer', 'Missing in church ledger: add it', 'data-id="' + esc(x.id) + '"');
    return '<div class="bld-line"><span>' + esc(d[0]) + '<small>' + esc(shortDay(x.date)) + ', ' + esc(d[1]) + '</small></span>' + warn + '<span class="bld-amount ' + (x.amount < 0 ? 'is-neg' : 'is-pos') + '">' + cash(x.amount) + '</span><button type="button" class="btn-delete-payment" data-act="remove-line" data-path="' + esc(x.coll + '/' + x.id) + '">Remove</button></div>';
  }
  function defaultDate() {
    var d = C.today();
    return C.monthOf(d) === month ? d : month > C.monthOf(d) ? d : C.addDays(C.addMonths(month, 1) + '-01', -1);
  }
  function openEntry(kind) {
    var cats = Object.assign({}, COSTS); delete cats.landlord;
    openModal(kind === 'cost' ? 'Add a building cost' : 'Add other income', form(
      (kind === 'cost' ? field('Type', '<select name="category">' + options(cats, 'electricity') + '</select>') : '') +
      field(kind === 'cost' ? 'Details (optional)' : 'What was it for?', '<input name="description" maxlength="80"' + (kind === 'cost' ? '' : ' required') + '>') +
      '<div class="bld-two">' + field('Amount', moneyInput('amount', '', 'required')) + field('Date', dateInput('date', defaultDate())) + '</div>', kind === 'cost' ? 'Add cost' : 'Add income'),
      function (d) {
        return save([['entries/' + newId('e'), { kind: kind, category: d.category || 'other', description: d.description || '', amount: needMoney(d.amount, 'an amount'), date: needDate(d.date) }]]).then(closeModal);
      });
  }
  function openPayLandlord() {
    var l = C.landlordMonth(S(), month), m = month;
    openModal('Landlord rent for ' + monthName(m), form('<div class="bld-two">' + field('Amount paid', moneyInput('amount', l.left, 'required')) + field('Paid on', dateInput('date', C.today())) + '</div>', 'Record payment'),
      function (d) {
        var amount = needMoney(d.amount, 'the amount paid'), left = C.landlordMonth(S(), m).left;
        if (amount > left) fail('Only ' + cash(left) + ' is left for ' + monthName(m) + '.');
        return save([['entries/' + newId('e'), { kind: 'cost', category: 'landlord', description: '', month: m, amount: amount, date: needDate(d.date) }]]).then(closeModal);
      });
  }
  function openLandlordRate() {
    var start = S().settings.startMonth, at = month < start ? start : month;
    openModal('Rent you pay for the building', form('<div class="bld-two">' + field('Amount per month', moneyInput('rate', C.rateAt(S().settings.landlordRates, at), 'required')) + field('Starting from', '<select name="from">' + options(monthChoices(start, 36), at) + '</select>') + '</div><p class="bld-hint">Months before this keep the old amount.</p>', 'Save'),
      function (d) {
        var rates = {}, old = S().settings.landlordRates || {};
        Object.keys(old).forEach(function (m) { if (m < d.from) rates[m] = old[m]; });
        rates[d.from] = needMoney(d.rate, 'the rent');
        return save([['settings/landlordRates', rates]]).then(closeModal);
      });
  }
  function openSettings() {
    var s = S().settings, choices = monthChoices(C.addMonths(s.startMonth, -3), 12);
    openModal('Building settings', form(
      field('Building account starts in', '<select name="start">' + options(choices, s.startMonth) + '</select>') + '<p class="bld-hint">Only change this if you picked the wrong month.</p>' +
      field('Cash in the building account at the start', moneyInput('opening', s.openingBalance || '')), 'Save'),
      function (d) {
        var used = C.list(S().rents).concat(C.list(S().entries).filter(function (e) { return e.month; })).filter(function (r) { return r.month < d.start; })[0];
        if (used) fail('Rent is already recorded here for ' + monthName(used.month) + '. Remove it first.');
        var changes = [['settings/startMonth', d.start], ['settings/openingBalance', C.money(d.opening)]];
        if (d.start !== s.startMonth) { var first = churchFree(); changes.push(['settings/churchUntil', C.addMonths(d.start > first ? d.start : first, -1)]); }
        return save(changes).then(closeModal);
      });
  }

  // ── Moving money between the church and the building or a function ──────────
  // To the church: an amount in the "From Building" or "From Functions" column of that Sunday.
  // From the church: an expense on that Sunday.
  function weekFor(date) {
    return Object.keys(db.weeks || {}).sort().filter(function (k) { return k >= date; })[0] || '';
  }
  // t: {dir, amount, week}; what: the words on the church's expense line
  function churchHas(link, id, t) {
    var w = t && db.weeks && db.weeks[t.week], l = LINKS[link];
    if (!w) return false;
    if (t.dir === 'fromChurch') return (w.outgoings || []).some(function (o) { return o.id === l.pre + id; });
    return !!(w[l.map] && w[l.map][id]);
  }
  function putInChurch(link, id, t, what) {
    var w = db.weeks[t.week], l = LINKS[link];
    if (t.dir === 'fromChurch') {
      w.outgoings = (w.outgoings || []).filter(function (o) { return o.id !== l.pre + id; });
      w.outgoings.push({ id: l.pre + id, description: what, amount: t.amount, receipt: '' });
    } else {
      if (!db.settings.columns.some(function (c) { return c.id === l.column; })) db.settings.columns.push({ id: l.column, label: l.label, type: 'inflow', editable: false });
      w[l.map] = Object.assign({}, w[l.map]); w[l.map][id] = t.amount;
      sumTransferCell(w, l);
    }
    recalculateLedger();
  }
  function takeFromChurch(link, id, t) {
    var w = db.weeks && db.weeks[t.week], l = LINKS[link];
    if (!w || !churchHas(link, id, t)) return;
    if (t.dir === 'fromChurch') w.outgoings = w.outgoings.filter(function (o) { return o.id !== l.pre + id; });
    else {
      delete w[l.map][id]; sumTransferCell(w, l);
      // the column goes away with its last line
      if (!Object.keys(db.weeks).some(function (k) { return Object.keys(db.weeks[k][l.map] || {}).length; })) {
        db.settings.columns = db.settings.columns.filter(function (c) { return c.id !== l.column; });
        Object.keys(db.weeks).forEach(function (k) { if (db.weeks[k].customCells) delete db.weeks[k].customCells[l.column]; });
      }
    }
    recalculateLedger();
  }
  function sumTransferCell(w, l) {
    w.customCells = w.customCells || {};
    w.customCells[l.column] = C.money(Object.keys(w[l.map] || {}).reduce(function (a, k) { return a + C.money(w[l.map][k]); }, 0));
  }
  // The Sunday a date belongs to in the church ledger
  function needWeek(date) { return weekFor(date) || fail('The church ledger has no Sunday on or after ' + shortDay(date) + '. Add that Sunday in the Ledger first.'); }
  function shareText(t) { return t.share ? 'Church’s share of the building rent' : 'Moved to the building account'; }
  var CHURCH_HINT = '<p class="bld-hint">This also adds a matching line to that Sunday in the church ledger.</p>';
  function openTransfer() {
    openModal('Move money', form(
      field('Direction', '<select name="dir">' + options({ toChurch: 'From the building to the church', fromChurch: 'From the church to the building' }, 'toChurch') + '</select>') +
      '<div class="bld-two">' + field('Amount', moneyInput('amount', '', 'required')) + field('Date', dateInput('date', C.today())) + '</div>' + CHURCH_HINT, 'Move money'),
      function (d) { return moveMoney({ dir: d.dir, amount: needMoney(d.amount, 'an amount'), date: needDate(d.date) }); });
  }
  // When the shops, rooms and hotel cannot cover the bills, the church pays the difference
  function openShare(amount) {
    openModal('Church pays its share', form(
      '<div class="bld-two">' + field('Amount', moneyInput('amount', amount, 'required')) + field('Date', dateInput('date', C.today())) + '</div><p class="bld-hint">Saved as rent from the church, and as an expense on that Sunday in the church ledger. Don’t enter it under Governance too.</p>', 'Record payment'),
      function (d) { return moveMoney({ dir: 'fromChurch', share: true, amount: needMoney(d.amount, 'an amount'), date: needDate(d.date) }); });
  }
  function moveMoney(t) {
    t.week = needWeek(t.date);
    var id = newId('x');
    return save([['transfers/' + id, t]]).then(function () { putInChurch('building', id, t, shareText(t)); render(); closeModal(); });
  }

  // ── Hotel page ─────────────────────────────────────────────────────────────
  function renderHotel() {
    var add = document.getElementById('hotel-add-booking');
    if (!ready()) {
      add.style.display = 'none';
      paint(hotelRoot, '<div class="tile bld-setup"><div class="tile-title">Set up the building first</div><p class="tile-sub">Then add your hotel rooms and start taking bookings.</p>' + btn('go-building', 'Go to Building', '', 'btn-primary') + '</div>');
      return;
    }
    var rooms = units('hotel');
    add.style.display = rooms.length ? '' : 'none';
    if (!rooms.length && !Object.keys(S().bookings).length) {
      paint(hotelRoot, saveLine() + '<div class="tile bld-setup"><div class="tile-title">Add your hotel rooms</div><p class="tile-sub">Give each room a name and a price per night. You can add several at once.</p>' + btn('add-unit', 'Add hotel rooms', 'data-kind="hotel"', 'btn-primary') + '</div>');
      return;
    }
    var s = S(), day = C.today(), all = C.list(s.bookings);
    var live = all.filter(function (b) { return b.status !== 'cancelled'; });
    var tonight = live.filter(function (b) { return b.in <= day && C.freeFrom(b) > day; });
    var busy = {}; tonight.forEach(function (b) { busy[b.unitId] = 1; });
    var free = rooms.filter(function (r) { return !busy[r.id]; }).length;
    var arriving = live.filter(function (b) { return b.in === day && !b.arrived; }).length, leaving = live.filter(function (b) { return b.out === day && !b.leftOn; }).length;
    var owed = live.reduce(function (a, b) { return a + C.bookingOwed(s, b); }, 0);
    paint(hotelRoot, saveLine() +
      '<div class="tile bld-figs">' + fig('Rooms free tonight', free + ' of ' + rooms.length) + fig('Arriving today', String(arriving)) + fig('Leaving today', String(leaving)) + fig('Owed by guests', cash(owed), '', owed > 0 ? 'is-neg' : '') + '</div>' +
      calendarHtml(rooms, live) + bookingsHtml(all, day));
  }
  function calendarDays() { return hotelRoot.clientWidth && hotelRoot.clientWidth < 760 ? 7 : 14; }
  function calendarHtml(rooms, live) {
    var n = calendarDays(), day = C.today(), days = [];
    for (var i = 0; i < n; i++) days.push(C.addDays(calStart, i));
    var end = C.addDays(calStart, n);
    var head = '<div class="cal-row cal-head"><span></span><div class="cal-days">' + days.map(function (d) {
      var x = new Date(d + 'T00:00:00');
      return '<span class="' + (d === day ? 'is-today' : '') + '"><small>' + x.toLocaleDateString('en-GB', { weekday: 'short' }) + '</small>' + x.getDate() + '</span>';
    }).join('') + '</div></div>';
    var body = rooms.map(function (r) {
      var mine = live.filter(function (b) { return b.unitId === r.id && b.in < end && C.freeFrom(b) >= calStart && b.in < C.freeFrom(b); });
      var bars = mine.map(function (b) {
        // A stay runs from the middle of the arrival day to the middle of the leaving day
        var a = Math.max(0, C.dayNumber(b.in) - C.dayNumber(calStart) + 0.5), z = Math.min(n, C.dayNumber(C.freeFrom(b)) - C.dayNumber(calStart) + 0.5);
        var st = C.stage(b, day), bad = C.clashes(S(), r.id, b.in, C.freeFrom(b), b.id).length, due = C.bookingOwed(S(), b) > 0;
        return '<button type="button" class="cal-bar is-' + st + (bad ? ' is-clash' : '') + '" style="left:' + (a / n * 100) + '%;width:' + ((z - a) / n * 100) + '%" data-act="booking" data-id="' + esc(b.id) + '" title="' + esc(b.guest + ', ' + dayName(b.in) + ' to ' + dayName(b.out) + (due ? ', still owes' : '') + (bad ? ', DOUBLE BOOKED' : '')) + '">' + (due ? '<i></i>' : '') + '<span>' + esc(b.guest) + '</span></button>';
      }).join('');
      return '<div class="cal-row"><button type="button" class="cal-room" data-act="edit-unit" data-id="' + esc(r.id) + '"><strong>' + esc(r.name) + '</strong><small>' + esc(formatAmount(C.money(r.rate)).replace(/\.00$/, '')) + '</small></button><div class="cal-days">' +
        days.map(function (d) { return '<button type="button" class="cal-cell' + (d === day ? ' is-today' : '') + '" data-act="new-booking" data-unit="' + esc(r.id) + '" data-date="' + d + '" aria-label="Book ' + esc(r.name) + ' from ' + dayName(d) + '"></button>'; }).join('') + bars + '</div></div>';
    }).join('');
    return '<div class="tile gov-card"><div class="gov-head"><div><div class="card-meta">Room calendar</div><span class="sub-label">Tap an empty day to book it</span></div><div class="bld-acts">' + (calStart !== day ? btn('cal-today', 'Today') : '') + stepper('cal', shortDay(days[0]).replace(/ \d{4}$/, '') + ' – ' + shortDay(days[n - 1])) + '</div></div>' +
      '<div class="cal">' + head + (body || '<p class="bld-hint">No hotel rooms.</p>') + '</div><div class="cal-legend"><span><b class="is-booked"></b>Booked</span><span><b class="is-staying"></b>Staying</span><span><b class="is-left"></b>Left</span><span><i></i>Still owes</span>' + btn('add-unit', 'Add hotel room', 'data-kind="hotel"') + '</div></div>';
  }
  var FILTERS = { current: 'Now and coming', owing: 'Still owing', past: 'Past', cancelled: 'Cancelled' };
  function bookingsHtml(all, day) {
    var s = S();
    var pick = all.filter(function (b) {
      if (bookingFilter === 'cancelled') return b.status === 'cancelled';
      if (b.status === 'cancelled') return false;
      if (bookingFilter === 'owing') return C.bookingOwed(s, b) > 0;
      var over = !!b.leftOn || (b.out <= day && !b.arrived);
      return bookingFilter === 'past' ? over : !over;
    }).sort(function (a, b) { return (a.in < b.in ? -1 : 1) * (bookingFilter === 'past' || bookingFilter === 'cancelled' ? -1 : 1); });
    var extra = pick.length > 60 ? pick.length - 60 : 0;
    return '<div class="tile gov-card"><div class="gov-head"><div class="card-meta">Bookings</div><select class="field" data-filter aria-label="Which bookings">' + options(FILTERS, bookingFilter) + '</select></div>' +
      '<table class="roster-table"><thead><tr><th>Guest</th><th>Room</th><th>Stay</th><th>Total</th><th>Owes</th><th>Status</th><th></th></tr></thead><tbody>' +
      (pick.length ? pick.slice(0, 60).map(function (b) {
        var n = C.nights(b.in, b.out), owes = C.bookingOwed(s, b);
        return '<tr data-key="' + esc(b.id) + '"><td><strong>' + esc(b.guest) + '</strong></td><td>' + esc(unitName(b.unitId)) + '</td><td>' + esc(dayName(b.in)) + ' – ' + esc(dayName(b.out)) + '<div class="bld-kind">' + n + (n === 1 ? ' night' : ' nights') + '</div></td><td>' + cash(C.bookingTotal(b)) + '</td><td class="' + (owes > 0 ? 'is-neg' : '') + '">' + cash(owes) + '</td><td>' + stageBadge(b) + '</td><td class="bld-acts">' + quickAction(b, day) + btn('booking', 'Open', 'data-id="' + esc(b.id) + '"') + '</td></tr>';
      }).join('') : '<tr><td colspan="7">No bookings here.</td></tr>') + '</tbody></table>' + (extra ? '<p class="bld-hint bld-pad">' + extra + ' older bookings are not shown. They are all in the Excel export.</p>' : '') + '</div>';
  }
  function stageBadge(b) {
    var st = C.stage(b, C.today());
    return { booked: badge('Booked', 'badge-partial'), staying: badge('Staying', 'badge-settled'), left: badge('Left', ''), missed: badge('Did not arrive', 'badge-unpaid'), cancelled: badge('Cancelled', '') }[st];
  }
  function quickAction(b, day) {
    if (b.status === 'cancelled' || b.leftOn) return '';
    if (!b.arrived) return b.in <= day ? btn('arrive', 'Check in', 'data-id="' + esc(b.id) + '"', 'btn-primary') : '';
    return b.out <= day ? btn('depart', 'Check out', 'data-id="' + esc(b.id) + '"', 'btn-primary') : '';
  }

  function openBookingForm(id, preset) {
    var keep = id ? reopen : null, rooms = units('hotel'), b = id ? get('bookings', id) : null;
    preset = preset || {};
    var inDay = b ? b.in : preset.date || C.today();
    var freeRoom = rooms.filter(function (r) { return !C.clashes(S(), r.id, inDay, C.addDays(inDay, 1)).length; })[0];
    var unitId = b ? b.unitId : preset.unit || (freeRoom || rooms[0]).id;
    var choices = {}; rooms.forEach(function (r) { choices[r.id] = r.name + ' (' + cash(r.rate) + ')'; });
    if (b && !choices[b.unitId]) choices[b.unitId] = unitName(b.unitId);
    openModal(id ? 'Edit booking' : 'New booking', form(
      field('Guest’s name', '<input name="guest" required maxlength="60" value="' + esc(b ? b.guest : '') + '">') +
      field('Room', '<select name="unitId">' + options(choices, unitId) + '</select>') +
      '<div class="bld-two">' + field('Arrives', dateInput('in', inDay)) + field('Leaves', dateInput('out', b ? b.out : C.addDays(inDay, 1))) + '</div>' +
      '<div class="bld-two">' + field('Price per night', moneyInput('rate', b ? b.rate : (S().units[unitId] || {}).rate || '', 'required')) + (id ? '' : field('Paid now (optional)', moneyInput('paid', ''))) + '</div>' +
      field('Note (optional)', '<input name="note" maxlength="120" value="' + esc(b ? b.note : '') + '" placeholder="e.g. Late arrival, extra bed">') +
      '<div class="bld-total" aria-live="polite"></div>', id ? 'Save' : 'Book room', !!keep),
      function (d) {
        if (!d.guest) fail('Enter the guest’s name.');
        needDate(d.in); needDate(d.out);
        if (d.out <= d.in) fail('The leaving day must be after the arrival day.');
        if (C.nights(d.in, d.out) > 365) fail('That is more than a year. Check the dates.');
        var rate = needMoney(d.rate, 'the price per night'), paid = C.money(d.paid), total = C.money(C.nights(d.in, d.out) * rate);
        if (paid > total) fail('The stay costs ' + cash(total) + ', less than the amount paid.');
        if (id && total < C.bookingPaid(S(), id)) fail('The guest has already paid ' + cash(C.bookingPaid(S(), id)) + ', more than the new total of ' + cash(total) + '. Record a refund first.');
        // Get the latest bookings from other devices before checking the room is free
        return store.pull().then(function () {
          var hit = C.clashes(S(), d.unitId, d.in, d.out, id)[0];
          if (hit) fail(unitName(d.unitId) + ' is already booked for ' + hit.guest + ', ' + dayName(hit.in) + ' to ' + dayName(C.freeFrom(hit)) + '.');
          var bid = id || newId('b');
          var rec = Object.assign(id ? bare(get('bookings', id)) : { status: 'ok' }, { guest: d.guest, unitId: d.unitId, in: d.in, out: d.out, rate: rate, note: d.note || '' });
          var changes = [['bookings/' + bid, rec]];
          if (paid > 0) changes.push(['bookingPays/' + newId('p'), { bookingId: bid, amount: paid, date: C.today() }]);
          return save(changes).then(done);
        });
      });
    reopen = keep;
    var f = modalBody.querySelector('form'), totalEl = f.querySelector('.bld-total');
    var sync = function () {
      var a = f.elements['in'].value, z = f.elements['out'].value, r = C.money(f.elements.rate.value), n = a && z ? C.nights(a, z) : 0;
      var hit = n ? C.clashes(S(), f.elements.unitId.value, a, z, id)[0] : null;
      totalEl.classList.toggle('is-neg', !!hit);
      totalEl.textContent = hit ? 'Already booked for ' + hit.guest + ', ' + dayName(hit.in) + ' to ' + dayName(C.freeFrom(hit)) : n ? n + (n === 1 ? ' night' : ' nights') + ' × ' + cash(r) + ' = ' + cash(n * r) : 'Choose the dates';
    };
    f.addEventListener('input', sync);
    f.elements['in'].addEventListener('change', function () { if (this.value && f.elements['out'].value <= this.value) f.elements['out'].value = C.addDays(this.value, 1); sync(); });
    f.elements.unitId.addEventListener('change', function () { var u = S().units[this.value]; if (u && u.rate) f.elements.rate.value = u.rate; sync(); });
    sync();
  }

  function openBooking(id) {
    var s = S(), b = get('bookings', id);
    if (!b) return closeModal();
    var day = C.today(), total = C.bookingTotal(b), paid = C.bookingPaid(s, id), owes = C.bookingOwed(s, b), n = C.nights(b.in, b.out), key = 'data-id="' + esc(id) + '"', st = C.stage(b, day);
    var pays = C.list(s.bookingPays).filter(function (p) { return p.bookingId === id; }).sort(function (x, y) { return x.date < y.date ? 1 : -1; })
      .map(function (p) { return { date: p.date, text: p.amount < 0 ? 'Refund' : 'Payment', amount: p.amount, path: 'bookingPays/' + p.id }; });
    var acts = '';
    if (st === 'booked' || st === 'missed') acts += btn('arrive', 'Check in', key, 'btn-primary');
    if (st === 'staying') acts += btn('depart', 'Check out', key, 'btn-primary');
    if (owes > 0) acts += btn('guest-pay', 'Record payment', key, acts ? '' : 'btn-primary');
    if (paid > 0) acts += btn('guest-refund', 'Refund', key);
    if (st !== 'cancelled') acts += btn('edit-booking', 'Edit', key);
    if (st === 'booked' || st === 'missed') acts += btn('cancel-booking', 'Cancel booking', key, 'btn-danger');
    if (st === 'staying') acts += btn('undo-arrive', 'Undo check-in', key, 'btn-ghost');
    if (st === 'left') acts += btn('undo-depart', 'Undo check-out', key, 'btn-ghost');
    openModal(b.guest, '<p class="bld-hint">' + esc(unitName(b.unitId)) + ', ' + esc(dayName(b.in)) + ' to ' + esc(dayName(b.out)) + ' (' + n + (n === 1 ? ' night' : ' nights') + ' at ' + cash(b.rate) + ')' + (b.leftOn && b.leftOn < b.out ? '. Left early, ' + esc(dayName(b.leftOn)) : '') + '</p>' +
      '<div>' + stageBadge(b) + '</div>' + (b.note ? '<p class="bld-note">' + esc(b.note) + '</p>' : '') +
      '<div class="payments-summary">' + sumItem('Total', cash(total)) + sumItem('Paid', cash(paid)) + sumItem(st === 'cancelled' ? 'To give back' : 'Owes', cash(st === 'cancelled' ? paid : owes), (st === 'cancelled' ? paid : owes) > 0 ? 'remaining' : 'settled') + '</div>' +
      '<div class="bld-acts bld-acts-row">' + acts + '</div><h4 class="bld-sub">Payments</h4><div class="bld-lines">' + linesHtml(pays, 'No payments yet.') + '</div>', null, true);
    reopen = function () { openBooking(id); };
  }
  function openGuestMoney(id, refund) {
    var keep = reopen, b = get('bookings', id), limit = refund ? C.bookingPaid(S(), id) : C.bookingOwed(S(), b);
    openModal((refund ? 'Refund to ' : 'Payment from ') + b.guest, form('<div class="bld-two">' + field('Amount', moneyInput('amount', refund && b.status !== 'cancelled' ? '' : limit, 'required')) + field('Date', dateInput('date', C.today())) + '</div>', refund ? 'Record refund' : 'Record payment', true),
      function (d) {
        var amount = needMoney(d.amount, 'an amount'), max = refund ? C.bookingPaid(S(), id) : C.bookingOwed(S(), get('bookings', id));
        if (amount > max) fail(refund ? 'The guest has only paid ' + cash(max) + '.' : 'The guest only owes ' + cash(max) + '.');
        return save([['bookingPays/' + newId('p'), { bookingId: id, amount: refund ? -amount : amount, date: needDate(d.date) }]]).then(done);
      });
    reopen = keep;
  }
  function patchBooking(id, change) {
    var rec = bare(Object.assign({}, get('bookings', id), change));
    Object.keys(rec).forEach(function (k) { if (rec[k] === null) delete rec[k]; });
    return save([['bookings/' + id, rec]]).then(function () { if (modal.classList.contains('active')) done(); });
  }

  // ── Clicks ─────────────────────────────────────────────────────────────────
  var ACTIONS = {
    'close': closeModal,
    'back': function () { done(); },
    'setup': openSetup,
    'retry': function () { store.pull(); },
    'resend': function () { store.replaceAll(S()); },
    'go-building': function () { switchView('tenants'); },
    'tab': function (e) { tab = e.dataset.tab; render(); },
    'month': function (e) { month = C.addMonths(month, +e.dataset.n); render(); },
    'cal': function (e) { calStart = C.addDays(calStart, +e.dataset.n * 7); render(); },
    'cal-today': function () { calStart = C.today(); render(); },
    'floor': function (e) { spot = { floor: e.dataset.floor, unit: '' }; tool = ''; renderExplorer(); },
    'plan': function () {
      planning = !planning;
      if (!planning) { notice = null; spot.unit = ''; }
      else if (!spot.floor) spot.floor = '3';
      renderExplorer();
    },
    'undo': function () { if (document.activeElement) document.activeElement.blur(); undo(); },
    // Choosing what to draw. From the keyboard it is added straight away, in an open space
    'tool': function (e, ev) {
      var k = e.dataset.kind || '', again = k === tool;
      if (document.activeElement) document.activeElement.blur();
      tool = again ? '' : k;
      if (tool && tool !== 'shape') { spot.unit = ''; if (ev && ev.detail === 0 && ev.isTrusted) { addPlace(); return; } }
      renderExplorer();
    },
    'floor-all': function () { copyFloor(); },
    'floor-plain': function () { setFloor(null, FLOORS[spot.floor] + ' is a rectangle again'); },
    'remove-area': function (e) { var a = area(e.dataset.id); if (!a) return; spot.unit = ''; patchPlace('areas', a, null, areaName(a) + ' removed'); },
    'remove-room': function (e) {
      var u = room(e.dataset.id), err = explorer.querySelector('.bld-error');
      try { checkFree(u); } catch (x) { if (err) err.textContent = x.friendly; return; }
      spot.unit = '';
      patchRoom(u, { archived: true }, u.name + ' removed');
    },
    'person': function (e) { openPerson(e.dataset.id); },
    'church-person': function (e) { openChurchPerson(e.dataset.id); },
    'move-person': function (e) { openMove(e.dataset.id); },
    'go-rents': function () { closeModal(); if (window.Rents) window.Rents.show(month); },
    'room': function (e) { spot.unit = e.dataset.id; renderExplorer(); },
    'add-unit': function (e) { openUnit(null, e.dataset.kind); },
    'edit-unit': function (e) { openUnit(e.dataset.id); },
    'remove-unit': function (e) {
      var u = room(e.dataset.id);
      try { checkFree(u); } catch (x) { modalBody.querySelector('.bld-error').textContent = x.friendly; return; }
      if (confirm('Remove ' + u.name + ' from the list? Its past rent and bookings are kept.')) patchRoom(u, { archived: true }, u.name + ' removed').then(closeModal);
    },
    'add-tenant': function (e) { openAddTenant(e.dataset.id); },
    'tenancy': function (e) { openTenancy(e.dataset.id); },
    'pay-rent': function (e) { openPayRent(e.dataset.id, e.dataset.month); },
    'deposit': function (e) { openDeposit(e.dataset.id); },
    'change-rent': function (e) { openChangeRent(e.dataset.id); },
    'rename-tenant': function (e) { openRename(e.dataset.id); },
    'leave': function (e) { openLeave(e.dataset.id); },
    'stay': function (e) {
      var t = get('tenancies', e.dataset.id);
      delete t.to; save([['tenancies/' + t.id, bare(t)]]).then(done);
    },
    'waive': function (e) {
      var t = get('tenancies', e.dataset.id), m = e.dataset.month, left = C.money(C.rentDue(S(), t, m) - C.rentPaid(S(), t.id, m));
      if (!confirm('Let ' + t.tenant + ' off the remaining ' + cash(left) + ' for ' + monthName(m) + '? It will no longer show as owed.')) return;
      var w = Object.assign({}, t.waived); w[m] = C.money(C.money(w[m]) + left);
      save([['tenancies/' + t.id, bare(Object.assign({}, t, { waived: w }))]]).then(done);
    },
    'remove-line': function (e) {
      var path = e.dataset.path, p = path.split('/'), rec = S()[p[0]][p[1]];
      if (!rec) return;
      if (p[0] === 'deposits' && rec.kind === 'in' && C.depositHeld(S(), rec.tenancyId) < C.money(rec.amount)) return alert('Part of this deposit was already given back or kept. Remove that line first.');
      if (p[0] === 'bookingPays' && rec.amount > 0 && C.bookingPaid(S(), rec.bookingId) < C.money(rec.amount)) return alert('Part of this payment was already refunded. Remove the refund first.');
      if (!confirm('Remove this ' + cash(Math.abs(rec.amount)) + ' line? This can’t be undone.' + (p[0] === 'transfers' ? ' It will also be removed from the church ledger.' : ''))) return;
      save([[path, null]]).then(function () { if (p[0] === 'transfers') { takeFromChurch('building', p[1], rec); render(); } if (modal.classList.contains('active')) done(); });
    },
    'add-cost': function () { openEntry('cost'); },
    'add-income': function () { openEntry('income'); },
    'pay-landlord': openPayLandlord,
    'landlord-rate': openLandlordRate,
    'transfer': openTransfer,
    'church-share': function (e) { openShare(e.dataset.amount); },
    'fix-transfer': function (e) {
      var t = S().transfers[e.dataset.id], w = db.weeks[t.week] ? t.week : weekFor(t.date);
      if (!w) return alert('Add a Sunday on or after ' + shortDay(t.date) + ' in the Ledger first.');
      t = Object.assign({}, t, { week: w });
      save([['transfers/' + e.dataset.id, t]]).then(function () { putInChurch('building', e.dataset.id, t, shareText(t)); render(); });
    },
    'settings': openSettings,
    'new-booking': function (e) { openBookingForm(null, { unit: e.dataset.unit, date: e.dataset.date }); },
    'booking': function (e) { openBooking(e.dataset.id); },
    'edit-booking': function (e) { openBookingForm(e.dataset.id); },
    'guest-pay': function (e) { openGuestMoney(e.dataset.id, false); },
    'guest-refund': function (e) { openGuestMoney(e.dataset.id, true); },
    'arrive': function (e) {
      var b = get('bookings', e.dataset.id), day = C.today();
      if (b.in > day && !confirm(b.guest + ' is booked from ' + dayName(b.in) + '. Check in anyway?')) return;
      patchBooking(b.id, { arrived: day });
    },
    'depart': function (e) {
      var b = get('bookings', e.dataset.id), owes = C.bookingOwed(S(), b), day = C.today();
      if (owes > 0 && !confirm(b.guest + ' still owes ' + cash(owes) + '. Check out anyway?')) return;
      if (day < b.out && !confirm(b.guest + ' is booked until ' + dayName(b.out) + '. Check out early? The price stays the same; edit the booking to change it.')) return;
      patchBooking(b.id, { leftOn: day < b.in ? b.in : day });
    },
    'undo-arrive': function (e) { patchBooking(e.dataset.id, { arrived: null }); },
    'undo-depart': function (e) {
      var b = get('bookings', e.dataset.id), hit = C.clashes(S(), b.unitId, b.in, b.out, b.id)[0];
      if (hit) return alert('The room is now booked for ' + hit.guest + ' from ' + dayName(hit.in) + '.');
      patchBooking(b.id, { leftOn: null });
    },
    'cancel-booking': function (e) {
      var b = get('bookings', e.dataset.id), paid = C.bookingPaid(S(), b.id);
      if (confirm('Cancel the booking for ' + b.guest + '?' + (paid > 0 ? ' They paid ' + cash(paid) + ', which stays recorded until you refund it.' : ''))) patchBooking(b.id, { status: 'cancelled' });
    }
  };
  function onClick(e) {
    var el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (el && ACTIONS[el.dataset.act]) ACTIONS[el.dataset.act](el, e);
  }
  [bldRoot, hotelRoot, accRoot, modal, explorer].forEach(function (n) { n.addEventListener('click', onClick); });
  document.getElementById('modal-building-close-x').addEventListener('click', closeModal);
  document.getElementById('bld-add-unit').addEventListener('click', function () { openUnit(null); });
  document.getElementById('hotel-add-booking').addEventListener('click', function () { openBookingForm(null); });
  hotelRoot.addEventListener('change', function (e) { if (e.target.matches('[data-filter]')) { bookingFilter = e.target.value; e.target.blur(); render(); } });
  var lastDays = 0;
  window.addEventListener('resize', function () { if (currentView === 'hotel' && calendarDays() !== lastDays) { lastDays = calendarDays(); render(); } });

  function render() {
    if (currentView === 'tenants') renderBuilding();
    else if (currentView === 'hotel') renderHotel();
    else if (currentView === 'account') renderAccount();
  }

  // ── Cloud updates ──────────────────────────────────────────────────────────
  function onStoreChange() {
    render();
    window.dispatchEvent(new Event('cl:building-change'));
    var start = C.churchUntil(S());
    if (start !== lastStart) {                     // the ledger hides rent it no longer records
      lastStart = start;
      if (currentView === 'grid') renderGrid();
      if (currentView === 'governance') renderGovernance();
    }
  }
  function start() {
    return Promise.resolve().then(function () { return window.electronAPI.getFirebaseUrl(); }).catch(function () {}).then(function (u) {
      fbUrl = (u || DEFAULT_URL).trim().replace(/\/$/, '');
      store = window.createBuildingStore({ storage: localStorage, fetch: window.fetch.bind(window), url: function () { return fbUrl; }, onChange: onStoreChange });
      onStoreChange();
      store.pull();
      var live = false, timer = null;
      var soon = function () { clearTimeout(timer); timer = setTimeout(function () { store.pull(); }, 400); };
      try {
        var es = new EventSource(fbUrl + '/building.json');
        es.addEventListener('put', function () { live = true; soon(); });
        es.addEventListener('patch', soon);
        es.onerror = function () { live = false; };
      } catch (e) {}
      setInterval(function () { if (!document.hidden && (!live || store.pending)) store.pull(); }, 15000);
      window.addEventListener('online', soon);
    });
  }

  // ── Shared with the Functions page (functions.js) ──────────────────────────
  var kit = {
    esc: esc, cash: cash, btn: btn, field: field, options: options, moneyInput: moneyInput, dateInput: dateInput, form: form, shortDay: shortDay, newId: newId,
    openModal: function (title, html, onSubmit) { reopen = null; openModal(title, html, onSubmit); }, closeModal: closeModal, fail: fail, needMoney: needMoney, needDate: needDate, needWeek: needWeek, churchHas: churchHas, putInChurch: putInChurch, takeFromChurch: takeFromChurch, churchHint: CHURCH_HINT,
    paint: paint, save: save, saveLine: function () { return store ? saveLine() : ''; }, actions: ACTIONS, listen: function (n) { n.addEventListener('click', onClick); },
    state: S, loaded: function () { return !!(store && store.status.loaded); }, failed: function () { return !!(store && store.status.error); }
  };
  function functionSheets() {
    var s = S(), names = Object.keys(s.functions);
    if (!names.length) return [];
    return [{ name: 'Functions', rows: [].concat.apply([], C.list(s.functions).map(function (f) {
      return C.functionLines(s, f.id).reverse().map(function (x) { return { 'Function': f.name, 'Date': x.date, 'Details': x.kind === 'in' || x.kind === 'out' ? x.note : (x.amount < 0 ? 'Moved to ' : 'Moved from ') + (x.kind === 'move' ? (s.functions[x.other] || {}).name || 'another function' : 'the church'), 'Money in (Rs)': x.amount > 0 ? x.amount : 0, 'Money out (Rs)': x.amount < 0 ? -x.amount : 0 }; });
    })) }];
  }

  // ── What the rest of the app asks for ──────────────────────────────────────
  window.Building = {
    kit: kit,
    start: start,
    render: render,
    // Has this month's rent moved to the building account? Months where the church
    // ledger already holds rent always stay there.
    tookOver: function (m) { return ready() && m > C.churchUntil(S()); },
    records: function () { return ready() ? S() : null; },          // for the Rents page, to read only
    open: function (act, data) { reopen = null; ACTIONS[act]({ dataset: data }); },
    showRooms: function () { if (ready() && Object.keys((db.settings && db.settings.tenantRates) || {}).length) { tab = 'before'; render(); } legacy.scrollIntoView({ block: 'center' }); },
    // The room of a church ledger tenant, for the Rents page
    placeName: function (id) { var u = store && !ready() ? room(placeOf(id)) : null; return u ? u.name : ''; },
    backup: function () { return store && (ready() || Object.keys(S().units).length || Object.keys(S().areas).length || Object.keys(S().functions).length) ? JSON.parse(JSON.stringify(S())) : undefined; },
    restore: function (raw) { return store ? store.replaceAll(raw) : Promise.resolve(false); },
    sheets: function () {
      if (!store) return [];
      if (!ready()) return functionSheets();
      var s = S(), now = C.monthOf(C.today());
      return [
        { name: 'Building Account', rows: C.movements(s).reverse().map(function (x) { var d = describe(x); return { 'Date': x.date, 'Details': d[0], 'Type': d[1], 'Amount (Rs)': x.amount }; }) },
        { name: 'Building Rent', rows: [].concat.apply([], C.list(s.tenancies).map(function (t) { return C.rentMonths(s, t, now).map(function (r) { return { 'Month': r.month, 'Shop / Room': unitName(t.unitId), 'Tenant': t.tenant, 'Rent (Rs)': r.due, 'Paid (Rs)': r.paid, 'Left (Rs)': r.left }; }); })) },
        { name: 'Deposits', rows: C.list(s.tenancies).map(function (t) { return { 'Tenant': t.tenant, 'Shop / Room': unitName(t.unitId), 'Deposit Held (Rs)': C.depositHeld(s, t.id) }; }) },
        { name: 'Hotel Bookings', rows: C.list(s.bookings).sort(function (a, b) { return a.in < b.in ? -1 : 1; }).map(function (b) { return { 'Guest': b.guest, 'Room': unitName(b.unitId), 'Arrives': b.in, 'Leaves': b.out, 'Nights': C.nights(b.in, b.out), 'Total (Rs)': C.bookingTotal(b), 'Paid (Rs)': C.bookingPaid(s, b.id), 'Owes (Rs)': C.bookingOwed(s, b), 'Status': C.stage(b, C.today()), 'Note': b.note || '' }; }) }
      ].concat(functionSheets());
    }
  };
})();
