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
  var TRANSFER_COLUMN = 'buildingTransfer';
  var KINDS = { shop: 'Shop', room: 'Long-term room', hotel: 'Hotel room', church: 'Used by the church' };
  var FLOORS = { '1': 'Ground floor', '2': '1st floor', '3': '2nd floor' };   // saved as 1, 2, 3 from the bottom
  var COSTS = { landlord: 'Landlord rent', electricity: 'Electricity', water: 'Water', cleaning: 'Cleaning & laundry', repairs: 'Repairs', staff: 'Staff', supplies: 'Hotel supplies', other: 'Other' };

  var bldRoot = document.getElementById('bld-root');
  var hotelRoot = document.getElementById('hotel-root');
  var legacy = document.getElementById('bld-legacy');
  var modal = document.getElementById('modal-building');
  if (!C || !bldRoot || !hotelRoot || !modal) return;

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
    if (st.cloudEmpty) return '<div class="bld-notice"><span>The cloud copy of the building records is missing. This device still has them.</span>' + btn('resend', 'Send to the cloud') + '</div>';
    if (n && st.denied) return '<div class="bld-notice"><span>The cloud refused to save the building records. Your changes are only on this device.</span>' + btn('retry', 'Try again') + '</div>';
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
  // Months in which the church ledger already has room rent or landlord rent
  // stay there; the building account can only start after the last of them.
  function earliestStart() {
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
      '<ul class="bld-steps"><li>Choose the month the building account starts</li><li>Bring your current rooms and tenants over</li><li>Add the shops and hotel rooms</li></ul>' +
      btn('setup', 'Set up the building', '', 'btn-primary') + '</div>';
  }
  function openSetup() {
    var first = earliestStart(), now = C.monthOf(C.today());
    var rates = (db.settings && db.settings.tenantRates) || {}, names = (db.settings && db.settings.tenantNames) || {};
    var kinds = { room: 'Long-term room', hotel: 'Hotel room', shop: 'Shop', church: 'Used by the church', skip: 'Don’t bring over' };
    var rooms = Object.keys(rates).map(function (id, i) {
      return '<div class="bld-copy" data-room><input name="unit_' + i + '" value="Room ' + (i + 1) + '" aria-label="Room name"><input name="tenant_' + i + '" value="' + esc(names[id] || '') + '" aria-label="Tenant" placeholder="Tenant (empty if vacant)">' +
        '<input type="number" inputmode="decimal" min="0" step="0.01" name="rate_' + i + '" value="' + esc(rates[id] || 0) + '" aria-label="Rent"><select name="kind_' + i + '" aria-label="Use">' + options(kinds, 'room') + '</select></div>';
    }).join('');
    openModal('Set up the building', form(
      field('Building account starts in', '<select name="start">' + options(monthChoices(first, 6), now > first ? now : first) + '</select>') +
      '<p class="bld-hint">From this month, room rent and landlord rent are recorded here instead of in the church ledger. Earlier months stay in the church ledger.</p>' +
      '<div class="bld-two">' + field('Rent you pay for the whole building, per month', moneyInput('landlord', '', 'required')) + field('Cash already in the building account', moneyInput('opening', '')) + '</div>' +
      (rooms ? '<div class="form-group"><label>Your current rooms: name, tenant, monthly rent and use</label>' + rooms + '</div>' : ''), 'Start the building account'),
      function (d) {
        if (ready()) fail('The building is already set up on another device. Close this box.');
        if (!store.status.loaded || store.status.error) fail('Connect to the internet to set up the building.');
        var changes = [
          ['settings/startMonth', d.start], ['settings/openingBalance', C.money(d.opening)]
        ];
        var lr = {}; lr[d.start] = needMoney(d.landlord, 'the rent you pay for the building');
        changes.push(['settings/landlordRates', lr]);
        Object.keys(rates).forEach(function (id, i) {
          var kind = d['kind_' + i];
          if (!kind || kind === 'skip') return;
          var name = d['unit_' + i] || 'Room ' + (i + 1), rate = C.money(d['rate_' + i]), uid = newId('u') + i;
          changes.push(['units/' + uid, { name: name, floor: '3', kind: kind, rate: kind === 'room' || kind === 'shop' ? rate : 0 }]);
          if ((kind === 'room' || kind === 'shop') && d['tenant_' + i]) {
            var r = {}; r[d.start] = rate;
            changes.push(['tenancies/' + newId('t') + i, { unitId: uid, tenant: d['tenant_' + i], from: d.start, rates: r }]);
          }
        });
        month = d.start > now ? d.start : now;
        return store.pull().then(function () {
          if (ready()) fail('The building is already set up on another device. Close this box.');
          if (store.status.error) fail('Connect to the internet to set up the building.');
          return save(changes).then(closeModal);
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
      else paint(bldRoot, setupCard());
      return;
    }
    addBtn.style.display = '';
    legacy.style.display = tab === 'before' ? '' : 'none';
    var tabs = [['units', 'Shops & rooms'], ['account', 'Account'], ['before', 'Before ' + monthName(S().settings.startMonth, true)]];
    paint(bldRoot, saveLine() + '<div class="bld-bar"><div class="flow-switch-container bld-tabs">' + tabs.map(function (t) {
      return '<button type="button" class="flow-tab' + (tab === t[0] ? ' active' : '') + '" data-act="tab" data-tab="' + t[0] + '">' + esc(t[1]) + '</button>';
    }).join('') + '</div>' + (tab === 'before' ? '' : stepper('month', monthName(month))) + '</div>' +
      (tab === 'units' ? unitsHtml() : tab === 'account' ? accountHtml() : '<p class="bld-hint bld-before">These rooms belong to the church ledger, up to ' + esc(monthName(C.addMonths(S().settings.startMonth, -1))) + '. Changing a rent here also changes past months already marked paid.</p>'));
  }

  // ── The building you can walk through ──────────────────────────────────────
  // This part decides what is selected and what each room says. ui-3d.js draws it
  // and reports taps back; without 3D the floor buttons and the card still work.
  var explorer = document.getElementById('bld-explorer'), spot = { floor: '', unit: '' };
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
    var t = C.tenancyFor(s, u.id, month);
    if (!t) return { state: 'empty', word: 'Empty', who: 'Nobody here in ' + monthName(month, true), money: u.rate ? 'Asking ' + cash(u.rate) + ' a month' : '', acts: btn('add-tenant', 'Add tenant', id, 'btn-primary') + edit };
    var due = C.rentDue(s, t, month), paid = C.rentPaid(s, t.id, month), left = C.money(Math.max(0, due - paid)), old = month < s.settings.startMonth;
    var total = C.rentOwed(s, t, C.monthOf(C.today()));
    return { state: old || left === 0 ? 'ok' : paid > 0 ? 'part' : 'owe', word: old ? 'In church ledger' : left === 0 ? 'Paid' : paid > 0 ? 'Part paid' : 'Not paid', who: t.tenant,
      money: left > 0 ? cash(left) + ' left for ' + monthName(month, true) : old ? '' : cash(due) + ' for ' + monthName(month, true), owes: left > 0,
      note: total > 0 && total !== left ? 'Owes ' + cash(total) + ' in total up to now' : '',
      acts: (left > 0 ? btn('pay-rent', 'Record rent', 'data-id="' + esc(t.id) + '" data-month="' + month + '"', 'btn-primary') : '') + btn('tenancy', 'Open tenant', 'data-id="' + esc(t.id) + '"') + edit };
  }
  // Before the building is set up, the rooms in the church ledger stand on the top floor (only read, never changed)
  function oldRooms() {
    var rates = (db && db.settings && db.settings.tenantRates) || {};
    return Object.keys(rates).map(function (id, i) { return { id: 'old_' + id, old: id, name: 'Room ' + (i + 1), kind: 'room', floor: '3', rate: rates[id] }; });
  }
  function oldInfo(u, setup) {
    var names = (db.settings && db.settings.tenantNames) || {}, t = ((db.months && db.months[month] && db.months[month].tenants) || {})[u.old], paid = !!(t && t.paid);
    return { state: paid ? 'ok' : 'owe', word: paid ? 'Paid' : 'Not paid', who: names[u.old] || 'No name yet', money: cash(u.rate) + ' for ' + monthName(month, true), owes: !paid, note: 'From the church ledger.', acts: setup };
  }
  function renderExplorer() {
    var up = ready(), on = !up || tab === 'units', all = up ? units() : oldRooms(), info = {};
    var setup = !up && store && store.status.loaded ? btn('setup', 'Set up the building', '', 'btn-primary') : '';
    explorer.parentNode.classList.toggle('is-explorer', on);
    var unit = all.filter(function (u) { return u.id === spot.unit; })[0];
    if (!unit) spot.unit = ''; else spot.floor = String(unit.floor);
    all.forEach(function (u) { info[u.id] = up ? roomInfo(u) : oldInfo(u, setup); });
    var onFloor = function (f) { return all.filter(function (u) { return String(u.floor) === f; }); };

    paint(explorer.querySelector('.bx-floors'), [['', 'Whole building']].concat(Object.keys(FLOORS).reverse().map(function (f) { return [f, FLOORS[f]]; })).map(function (f) {
      return '<button type="button" class="bx-floor' + (spot.floor === f[0] ? ' is-on' : '') + '" data-act="floor" data-floor="' + f[0] + '" aria-pressed="' + (spot.floor === f[0]) + '">' + esc(f[1]) + '</button>';
    }).join(''));

    var card, dot = function (i) { return '<i class="bx-dot is-' + i.state + '"></i>'; }, acts = function (h) { return h ? '<div class="bld-acts">' + h + '</div>' : ''; };
    if (unit) {
      var r = info[unit.id];
      card = '<button type="button" class="bx-back" data-act="floor" data-floor="' + esc(unit.floor) + '">‹ ' + esc(FLOORS[unit.floor] || 'Back') + '</button><div class="bx-name">' + esc(unit.name) + '</div><p class="bx-kind">' + dot(r) + esc(KINDS[unit.kind]) + (r.state === 'church' ? '' : ' · ' + esc(r.word)) + '</p>' +
        '<p class="bx-who">' + esc(r.who) + '</p>' + (r.money ? '<p class="bx-money' + (r.owes ? ' is-owed' : '') + '">' + esc(r.money) + '</p>' : '') + (r.note ? '<p class="bx-note">' + esc(r.note) + '</p>' : '') + acts(r.acts);
    } else if (spot.floor) {
      var here = onFloor(spot.floor);
      card = '<div class="bx-name">' + esc(FLOORS[spot.floor]) + '</div>' + (here.length
        ? '<div class="bx-chips">' + here.map(function (u) { return '<button type="button" class="bx-chip" data-act="room" data-id="' + esc(u.id) + '">' + dot(info[u.id]) + '<b>' + esc(u.name) + (/^(empty|free|church)$/.test(info[u.id].state) ? '' : '<small>' + esc(info[u.id].who) + '</small>') + '</b><span>' + esc(info[u.id].word) + '</span></button>'; }).join('') + '</div>'
        : '<p class="bx-note">' + (up ? 'Nothing on this floor yet.' : 'Set up the building to add the shops and rooms on this floor.') + '</p>') + acts(up ? btn('add-unit', 'Add to this floor', '', here.length ? '' : 'btn-primary') : setup);
    } else if (up && all.length) {
      var s = S(), now = C.monthOf(C.today()), used = all.filter(function (u) { return ['empty', 'free'].indexOf(info[u.id].state) < 0; }).length;
      var rent = C.money(C.list(s.tenancies).reduce(function (a, t) { return a + C.rentOwed(s, t, now); }, 0));
      card = '<div class="bx-name">Whole building</div><p class="bx-who">' + used + ' of ' + all.length + ' in use</p><p class="bx-money' + (rent > 0 ? ' is-owed' : '') + '">' + (rent > 0 ? cash(rent) + ' rent still owed' : 'All rent is paid') + '</p><p class="bx-note">Tap a floor to look inside.</p>';
    } else {
      card = '<div class="bx-name">Your building</div><p class="bx-note">' + (up ? 'Add your shops and rooms and they appear in the building.' : !store || (!store.status.loaded && !store.status.error) ? 'Loading your rooms…' : !store.status.loaded ? 'Can’t reach the building records. Check the internet connection.' : 'Your current rooms are on the top floor. Tap a floor to look inside, or set up the building to add shops and hotel rooms.') + '</p>' +
        acts(up ? btn('add-unit', 'Add shop or room', '', 'btn-primary') : setup);
    }
    paint(explorer.querySelector('.bx-card'), card);

    window.clRooms = { on: on, floor: spot.floor, room: spot.unit, floors: Object.keys(FLOORS).map(function (f) {
      return { id: f, name: FLOORS[f], rooms: onFloor(f).map(function (u) { return { id: u.id, name: u.name, kind: u.kind, state: info[u.id].state, word: info[u.id].word }; }) };
    }) };
    window.dispatchEvent(new Event('cl:rooms'));
  }
  window.addEventListener('cl:pick', function (e) {       // a tap on the 3D building
    spot = { floor: e.detail.floor || '', unit: e.detail.room || '' };
    renderExplorer();
  });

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
    var t = C.tenancyFor(s, u.id, month);
    if (!t) return '<tr data-key="' + esc(u.id) + '">' + name + '<td>Empty</td><td>' + (u.rate ? 'Asking ' + cash(u.rate) : '–') + '</td><td>–</td><td>' + badge('Empty', '') + '</td><td class="bld-acts">' + btn('add-tenant', 'Add tenant', id, 'btn-primary') + btn('edit-unit', 'Edit', id) + '</td></tr>';
    var due = C.rentDue(s, t, month), paid = C.rentPaid(s, t.id, month), left = C.money(Math.max(0, due - paid));
    var state = month < s.settings.startMonth ? badge('In church ledger', '') : left === 0 ? badge('Paid', 'badge-settled') : paid > 0 ? badge('Part paid', 'badge-partial') : badge('Not paid', 'badge-unpaid');
    return '<tr data-key="' + esc(u.id) + '">' + name + '<td>' + esc(t.tenant) + (t.to ? '<div class="bld-kind">Leaves after ' + esc(monthName(t.to, true)) + '</div>' : '') + '</td><td>' + cash(due) + '</td><td>' + cash(paid) + '</td><td>' + state + '</td><td class="bld-acts">' +
      (left > 0 ? btn('pay-rent', 'Record rent', 'data-id="' + esc(t.id) + '" data-month="' + month + '"', 'btn-primary') : '') + btn('tenancy', 'Open', 'data-id="' + esc(t.id) + '"') + '</td></tr>';
  }

  function openUnit(id, presetKind) {
    var at = (currentView === 'tenants' && spot.floor) || (presetKind === 'hotel' ? '2' : '1');
    var u = id ? get('units', id) : { kind: presetKind || (at === '1' ? 'shop' : 'room'), floor: at, name: '', rate: '' };
    openModal(id ? 'Edit ' + u.name : 'Add shop or room', form(
      field('What is it?', '<select name="kind">' + options(KINDS, u.kind) + '</select>') +
      '<div class="bld-two">' + field('Name or number', '<input name="name" value="' + esc(u.name) + '" placeholder="e.g. Shop 1" required maxlength="40">') + field('Floor', '<select name="floor">' + options(FLOORS, u.floor) + '</select>') + '</div>' +
      '<div class="bld-two">' + field('', moneyInput('rate', u.rate || ''), 'bld-rate') + (id ? '' : field('How many to add', '<input type="number" name="count" min="1" max="40" step="1" value="1">')) + '</div>' +
      (id ? '<button type="button" class="link-btn bld-remove" data-act="remove-unit" data-id="' + esc(id) + '">Remove this from the list</button>' : '<p class="bld-hint">Adding more than one numbers them for you: Room 1, Room 2, Room 3…</p>'), id ? 'Save' : 'Add'),
      function (d) {
        if (!d.name) fail('Enter a name.');
        var taken = units().filter(function (x) { return x.id !== id; }).map(function (x) { return x.name.toLowerCase(); });
        if (id) {
          if (taken.indexOf(d.name.toLowerCase()) >= 0) fail('Another shop or room already has this name.');
          if (d.kind !== u.kind) checkFree(u);
          var next = bare(Object.assign({}, get('units', id), { name: d.name, floor: d.floor, kind: d.kind, rate: C.money(d.rate) }));
          return save([['units/' + id, next]]).then(closeModal);
        }
        var n = Math.min(40, Math.max(1, parseInt(d.count, 10) || 1)), changes = [];
        var m = d.name.match(/^(.*?)(\d+)$/), base = m ? m[1] : d.name + ' ', from = m ? parseInt(m[2], 10) : 1;
        for (var i = 0; i < n; i++) {
          var name = n === 1 ? d.name : base + (from + i);
          if (taken.indexOf(name.toLowerCase()) >= 0) fail('“' + name + '” already exists. Choose another name or starting number.');
          changes.push(['units/' + newId('u') + i, { name: name, floor: d.floor, kind: d.kind, rate: C.money(d.rate) }]);
        }
        return save(changes).then(closeModal);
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
    var now = C.monthOf(C.today()), day = C.today();
    var t = C.list(S().tenancies).filter(function (x) { return x.unitId === u.id && (!x.to || x.to >= now); })[0];
    if (t) fail(t.tenant + ' still has ' + u.name + '. Open the tenant and choose “Tenant leaves” first.');
    var b = C.list(S().bookings).filter(function (x) { return x.unitId === u.id && x.status !== 'cancelled' && C.freeFrom(x) > day; })[0];
    if (b) fail(u.name + ' has a booking for ' + b.guest + ' (' + dayName(b.in) + '). Move or cancel it first.');
  }

  // ── Tenants ────────────────────────────────────────────────────────────────
  function openAddTenant(unitId) {
    var u = get('units', unitId), from = month < S().settings.startMonth ? S().settings.startMonth : month;
    openModal('New tenant for ' + u.name, form(
      field('Tenant’s name', '<input name="tenant" required maxlength="60">') +
      '<div class="bld-two">' + field('Pays rent from', '<select name="from">' + options(monthChoices(C.addMonths(from, -2) < S().settings.startMonth ? S().settings.startMonth : C.addMonths(from, -2), 12), from) + '</select>') + field('Monthly rent', moneyInput('rate', u.rate || '', 'required')) + '</div>' +
      '<div class="bld-two">' + field('Advance / deposit received', moneyInput('deposit', '')) + field('Received on', '<input type="date" name="date" value="' + C.today() + '">') + '</div>' +
      '<p class="bld-hint">The deposit is money you may have to give back, so it is kept apart from income.</p>', 'Add tenant'),
      function (d) {
        if (!d.tenant) fail('Enter the tenant’s name.');
        var rate = needMoney(d.rate, 'the monthly rent');
        var clash = C.tenancyOverlaps(S(), unitId, d.from, '')[0];
        if (clash) fail(clash.tenant + ' has ' + u.name + ' from ' + monthName(clash.from) + (clash.to ? ' to ' + monthName(clash.to) : '') + '.');
        var id = newId('t'), rates = {}; rates[d.from] = rate;
        var changes = [['tenancies/' + id, { unitId: unitId, tenant: d.tenant, from: d.from, rates: rates }]];
        if (C.money(d.deposit) > 0) changes.push(['deposits/' + newId('d'), { tenancyId: id, kind: 'in', amount: C.money(d.deposit), date: needDate(d.date) }]);
        return save(changes).then(closeModal);
      });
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
      '<div class="payments-summary">' + sumItem('Monthly rent', cash(C.rateAt(t.rates, t.to && t.to < now ? t.to : now))) + sumItem('Owes now', cash(C.rentOwed(s, t, now)), C.rentOwed(s, t, now) > 0 ? 'remaining' : 'settled') + sumItem('Deposit held', cash(held)) + '</div>' +
      '<div class="bld-acts bld-acts-row">' + btn('deposit', 'Deposit', key) + btn('change-rent', 'Change rent', key) + btn('rename-tenant', 'Edit name', key) + (t.to ? btn('stay', 'Tenant stays', key) : btn('leave', 'Tenant leaves', key)) + '</div>' +
      '<h4 class="bld-sub">Rent by month</h4><div class="bld-lines">' + (rows.length ? rows.map(function (r) {
        return '<div class="bld-line"><span>' + esc(monthName(r.month)) + '<small>' + (r.left ? cash(r.left) + ' left of ' + cash(r.due) : cash(r.due) + ' paid') + '</small></span><span class="bld-acts">' + (r.left ? btn('waive', 'Let off', key + ' data-month="' + esc(r.month) + '"', 'btn-ghost') + btn('pay-rent', 'Record rent', key + ' data-month="' + esc(r.month) + '"', 'btn-primary') : badge('Paid', 'badge-settled')) + '</span></div>';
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
      '<p class="bld-hint">Months before this keep the old rent.</p>', 'Save', true),
      function (d) {
        var rates = {}, old = t.rates || {};
        Object.keys(old).forEach(function (m) { if (m < d.from) rates[m] = old[m]; });
        rates[d.from] = needMoney(d.rate, 'the new rent');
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
    var l = C.landlordMonth(s, month), lOwed = C.landlordOwed(s, now);
    var line = function (label, v) { return '<div class="bld-line"><span>' + esc(label) + '</span><span class="bld-amount ' + (v < 0 ? 'is-neg' : v > 0 ? 'is-pos' : '') + '">' + cash(v) + '</span></div>'; };
    var list = C.movements(s).filter(function (x) { return C.monthOf(x.date) === month; });
    return '<div class="tile bld-account"><div><span class="bld-fig-label">Building account</span><div class="bld-balance' + (bal < 0 ? ' is-neg' : '') + '">' + cash(bal) + '</div><p class="tile-sub">' + (dep > 0 ? 'Plus ' + cash(dep) + ' in tenants’ deposits, which you may have to give back.' : 'Separate from the church offerings.') + '</p></div>' +
      '<div class="bld-acts">' + btn('add-cost', 'Add cost', '', 'btn-primary') + btn('add-income', 'Add income') + btn('transfer', 'Move money') + btn('settings', 'Settings') + '</div></div>' +
      '<div class="bld-cols"><div class="tile gov-card"><div class="gov-head"><div class="card-meta">' + esc(monthName(month)) + '</div></div><div class="bld-lines bld-pad">' +
      line('Shop and room rent', st.rent) + line('Hotel', st.hotel) + line('Other income', st.other) + line('Landlord rent', st.landlord) + line('Other costs', st.cost) + line('Moved to or from the church', st.transfer) +
      '<div class="bld-line is-total"><span>Change this month</span><span class="bld-amount ' + (st.net < 0 ? 'is-neg' : '') + '">' + cash(st.net) + '</span></div></div></div>' +
      '<div class="tile gov-card"><div class="gov-head"><div><div class="card-meta">Landlord rent</div><span class="sub-label">For the whole building</span></div>' + (month < s.settings.startMonth ? badge('In church ledger', '') : l.left === 0 ? badge('Paid', 'badge-settled') : l.paid > 0 ? badge('Part paid', 'badge-partial') : badge('Not paid', 'badge-unpaid')) + '</div><div class="bld-lines bld-pad">' +
      '<div class="bld-line"><span>Due for ' + esc(monthName(month, true)) + '</span><span class="bld-amount">' + cash(l.due) + '</span></div><div class="bld-line"><span>Paid</span><span class="bld-amount">' + cash(l.paid) + '</span></div><div class="bld-line"><span>Left to pay</span><span class="bld-amount ' + (l.left > 0 ? 'is-neg' : '') + '">' + cash(l.left) + '</span></div>' +
      (lOwed > l.left ? '<p class="bld-hint">Total owed to the landlord up to now: ' + cash(lOwed) + '</p>' : '') + '<div class="bld-acts bld-acts-row">' + (l.left > 0 ? btn('pay-landlord', 'Record payment', '', 'btn-primary') : '') + btn('landlord-rate', 'Change amount') + '</div></div></div></div>' +
      '<div class="tile gov-card"><div class="gov-head"><div class="card-meta">Money in and out</div></div><div class="bld-lines bld-pad">' + (list.length ? list.map(movementRow).join('') : '<p class="bld-hint">Nothing recorded in ' + esc(monthName(month)) + ' yet.</p>') + '</div></div>';
  }
  function describe(x) {
    var s = S(), t, b, e;
    if (x.coll === 'rents') { t = s.tenancies[x.ref]; return [t ? t.tenant + ', ' + unitName(t.unitId) : 'Rent', 'Rent for ' + monthName(x.month, true)]; }
    if (x.coll === 'deposits') { t = s.tenancies[x.ref]; return [t ? t.tenant : 'Tenant', 'Deposit kept']; }
    if (x.coll === 'bookingPays') { b = s.bookings[x.ref]; return [b ? b.guest + ', ' + unitName(b.unitId) : 'Guest', x.amount < 0 ? 'Hotel refund' : 'Hotel']; }
    if (x.coll === 'transfers') return [x.amount < 0 ? 'Moved to the church' : 'Moved from the church', 'Transfer'];
    e = s.entries[x.id] || {};
    if (e.category === 'landlord') return ['Landlord rent for ' + monthName(e.month, true), 'Cost'];
    return [e.description || COSTS[e.category] || 'Other', e.kind === 'cost' ? COSTS[e.category] || 'Cost' : 'Other income'];
  }
  function movementRow(x) {
    var d = describe(x), warn = '';
    if (x.coll === 'transfers' && !churchHasTransfer(x.id)) warn = btn('fix-transfer', 'Missing in church ledger: add it', 'data-id="' + esc(x.id) + '"');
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
    var s = S().settings, first = earliestStart(), choices = monthChoices(first < s.startMonth ? first : s.startMonth, 12);
    openModal('Building settings', form(
      field('Building account starts in', '<select name="start">' + options(choices, s.startMonth) + '</select>') + '<p class="bld-hint">Only change this if you picked the wrong month.</p>' +
      field('Cash in the building account at the start', moneyInput('opening', s.openingBalance || '')), 'Save'),
      function (d) {
        if (d.start !== s.startMonth && d.start < first) fail('The church ledger already has rent for ' + monthName(C.addMonths(first, -1)) + ', so the earliest start is ' + monthName(first) + '.');
        var used = C.list(S().rents).concat(C.list(S().entries).filter(function (e) { return e.month; })).filter(function (r) { return r.month < d.start; })[0];
        if (used) fail('Rent is already recorded here for ' + monthName(used.month) + '. Remove it first.');
        return save([['settings/startMonth', d.start], ['settings/openingBalance', C.money(d.opening)]]).then(closeModal);
      });
  }

  // ── Moving money between the building and the church ────────────────────────
  // To the church: an amount in the "From building" column of that Sunday.
  // From the church: an expense on that Sunday.
  function weekFor(date) {
    return Object.keys(db.weeks || {}).sort().filter(function (k) { return k >= date; })[0] || '';
  }
  function churchHasTransfer(id, t) {
    t = t || S().transfers[id];
    var w = t && db.weeks && db.weeks[t.week];
    if (!w) return false;
    if (t.dir === 'fromChurch') return (w.outgoings || []).some(function (o) { return o.id === 'bt_' + id; });
    return !!(w.buildingTransfers && w.buildingTransfers[id]);
  }
  function putInChurch(id, t) {
    var w = db.weeks[t.week];
    if (t.dir === 'fromChurch') {
      w.outgoings = (w.outgoings || []).filter(function (o) { return o.id !== 'bt_' + id; });
      w.outgoings.push({ id: 'bt_' + id, description: 'Moved to the building account', amount: t.amount, receipt: '' });
    } else {
      if (!db.settings.columns.some(function (c) { return c.id === TRANSFER_COLUMN; })) db.settings.columns.push({ id: TRANSFER_COLUMN, label: 'From Building', type: 'inflow', editable: false });
      w.buildingTransfers = Object.assign({}, w.buildingTransfers); w.buildingTransfers[id] = t.amount;
      sumTransferCell(w);
    }
    recalculateLedger();
  }
  function takeFromChurch(id, t) {
    var w = db.weeks && db.weeks[t.week];
    if (!w || !churchHasTransfer(id, t)) return;
    if (t.dir === 'fromChurch') w.outgoings = w.outgoings.filter(function (o) { return o.id !== 'bt_' + id; });
    else { delete w.buildingTransfers[id]; sumTransferCell(w); }
    recalculateLedger();
  }
  function sumTransferCell(w) {
    w.customCells = w.customCells || {};
    w.customCells[TRANSFER_COLUMN] = C.money(Object.keys(w.buildingTransfers || {}).reduce(function (a, k) { return a + C.money(w.buildingTransfers[k]); }, 0));
  }
  function openTransfer() {
    openModal('Move money', form(
      field('Direction', '<select name="dir">' + options({ toChurch: 'From the building to the church', fromChurch: 'From the church to the building' }, 'toChurch') + '</select>') +
      '<div class="bld-two">' + field('Amount', moneyInput('amount', '', 'required')) + field('Date', dateInput('date', C.today())) + '</div>' +
      '<p class="bld-hint">This also adds a matching line to that Sunday in the church ledger.</p>', 'Move money'),
      function (d) {
        var t = { dir: d.dir, amount: needMoney(d.amount, 'an amount'), date: needDate(d.date) };
        t.week = weekFor(t.date);
        if (!t.week) fail('The church ledger has no Sunday on or after ' + shortDay(t.date) + '. Add that Sunday in the Ledger first.');
        var id = newId('x');
        return save([['transfers/' + id, t]]).then(function () { putInChurch(id, t); render(); closeModal(); });
      });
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
    'floor': function (e) { spot = { floor: e.dataset.floor, unit: '' }; renderExplorer(); },
    'room': function (e) { spot.unit = e.dataset.id; renderExplorer(); },
    'add-unit': function (e) { openUnit(null, e.dataset.kind); },
    'edit-unit': function (e) { openUnit(e.dataset.id); },
    'remove-unit': function (e) {
      var u = get('units', e.dataset.id);
      try { checkFree(u); } catch (x) { modalBody.querySelector('.bld-error').textContent = x.friendly; return; }
      if (confirm('Remove ' + u.name + ' from the list? Its past rent and bookings are kept.')) save([['units/' + u.id, Object.assign(bare(u), { archived: true })]]).then(closeModal);
    },
    'add-tenant': function (e) { openAddTenant(e.dataset.id); },
    'tenancy': function (e) { openTenancy(e.dataset.id); },
    'pay-rent': function (e) { openPayRent(e.dataset.id, e.dataset.month); },
    'deposit': function (e) { openDeposit(e.dataset.id); },
    'change-rent': function (e) { openChangeRent(e.dataset.id); },
    'rename-tenant': function (e) { openRename(e.dataset.id); },
    'leave': function (e) { openLeave(e.dataset.id); },
    'stay': function (e) {
      var t = get('tenancies', e.dataset.id), next = C.tenancyOverlaps(S(), t.unitId, C.addMonths(t.to, 1), '', t.id)[0];
      if (next) return alert(next.tenant + ' has this from ' + monthName(next.from) + '.');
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
      save([[path, null]]).then(function () { if (p[0] === 'transfers') { takeFromChurch(p[1], rec); render(); } if (modal.classList.contains('active')) done(); });
    },
    'add-cost': function () { openEntry('cost'); },
    'add-income': function () { openEntry('income'); },
    'pay-landlord': openPayLandlord,
    'landlord-rate': openLandlordRate,
    'transfer': openTransfer,
    'fix-transfer': function (e) {
      var t = S().transfers[e.dataset.id], w = db.weeks[t.week] ? t.week : weekFor(t.date);
      if (!w) return alert('Add a Sunday on or after ' + shortDay(t.date) + ' in the Ledger first.');
      t = Object.assign({}, t, { week: w });
      save([['transfers/' + e.dataset.id, t]]).then(function () { putInChurch(e.dataset.id, t); render(); });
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
    if (el && ACTIONS[el.dataset.act]) ACTIONS[el.dataset.act](el);
  }
  [bldRoot, hotelRoot, modal, explorer].forEach(function (n) { n.addEventListener('click', onClick); });
  document.getElementById('modal-building-close-x').addEventListener('click', closeModal);
  document.getElementById('bld-add-unit').addEventListener('click', function () { openUnit(null); });
  document.getElementById('hotel-add-booking').addEventListener('click', function () { openBookingForm(null); });
  hotelRoot.addEventListener('change', function (e) { if (e.target.matches('[data-filter]')) { bookingFilter = e.target.value; e.target.blur(); render(); } });
  var lastDays = 0;
  window.addEventListener('resize', function () { if (currentView === 'hotel' && calendarDays() !== lastDays) { lastDays = calendarDays(); render(); } });

  function render() {
    if (currentView === 'tenants') renderBuilding();
    else if (currentView === 'hotel') renderHotel();
  }

  // ── Cloud updates ──────────────────────────────────────────────────────────
  function onStoreChange() {
    render();
    window.dispatchEvent(new Event('cl:building-change'));
    var start = S().settings.startMonth || '';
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

  // ── What the rest of the app asks for ──────────────────────────────────────
  window.Building = {
    start: start,
    render: render,
    // Has this month's rent moved to the building account? Months where the church
    // ledger already holds rent always stay there.
    tookOver: function (m) { return ready() && m >= S().settings.startMonth; },
    records: function () { return ready() ? S() : null; },          // for the Rents page, to read only
    open: function (act, data) { reopen = null; ACTIONS[act]({ dataset: data }); },
    showRooms: function () { if (ready() && Object.keys((db.settings && db.settings.tenantRates) || {}).length) { tab = 'before'; render(); } legacy.scrollIntoView({ block: 'center' }); },
    backup: function () { return ready() ? JSON.parse(JSON.stringify(S())) : undefined; },
    restore: function (raw) { return store ? store.replaceAll(raw) : Promise.resolve(false); },
    sheets: function () {
      if (!ready()) return [];
      var s = S(), now = C.monthOf(C.today());
      return [
        { name: 'Building Account', rows: C.movements(s).reverse().map(function (x) { var d = describe(x); return { 'Date': x.date, 'Details': d[0], 'Type': d[1], 'Amount (Rs)': x.amount }; }) },
        { name: 'Building Rent', rows: [].concat.apply([], C.list(s.tenancies).map(function (t) { return C.rentMonths(s, t, now).map(function (r) { return { 'Month': r.month, 'Shop / Room': unitName(t.unitId), 'Tenant': t.tenant, 'Rent (Rs)': r.due, 'Paid (Rs)': r.paid, 'Left (Rs)': r.left }; }); })) },
        { name: 'Deposits', rows: C.list(s.tenancies).map(function (t) { return { 'Tenant': t.tenant, 'Shop / Room': unitName(t.unitId), 'Deposit Held (Rs)': C.depositHeld(s, t.id) }; }) },
        { name: 'Hotel Bookings', rows: C.list(s.bookings).sort(function (a, b) { return a.in < b.in ? -1 : 1; }).map(function (b) { return { 'Guest': b.guest, 'Room': unitName(b.unitId), 'Arrives': b.in, 'Leaves': b.out, 'Nights': C.nights(b.in, b.out), 'Total (Rs)': C.bookingTotal(b), 'Paid (Rs)': C.bookingPaid(s, b.id), 'Owes (Rs)': C.bookingOwed(s, b), 'Status': C.stage(b, C.today()), 'Note': b.note || '' }; }) }
      ];
    }
  };
})();
