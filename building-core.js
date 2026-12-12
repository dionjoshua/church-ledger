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
 *   units        {name, floor, kind: shop|room|hotel|church, rate, order, archived}
 *   tenancies    {unitId, tenant, from: 'YYYY-MM', to, rates: {month: amount}, waived: {month: amount}}
 *   rents        {tenancyId, month, amount, date}
 *   deposits     {tenancyId, kind: in|back|kept, amount, date}
 *   bookings     {unitId, guest, in, out, rate, note, status: ok|cancelled, arrived, leftOn}
 *   bookingPays  {bookingId, amount (negative = refund), date}
 *   entries      {kind: cost|income, category, description, amount, date, month}
 *   transfers    {dir: toChurch|fromChurch, amount, date, week}
 *   settings     {startMonth, openingBalance, landlordRates: {month: amount}}
 */
(function (global) {
  'use strict';

  var COLLECTIONS = ['units', 'tenancies', 'rents', 'deposits', 'bookings', 'bookingPays', 'entries', 'transfers', 'settings'];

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
  function tenancyFor(s, unitId, m) {
    return list(s.tenancies).filter(function (t) { return t.unitId === unitId && lives(t, m); })[0] || null;
  }
  function tenancyOverlaps(s, unitId, from, to, exceptId) {
    return list(s.tenancies).filter(function (t) {
      return t.unitId === unitId && t.id !== exceptId && (!to || t.from <= to) && (!t.to || t.to >= from);
    });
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

  // ── Landlord ───────────────────────────────────────────────────────────────
  function landlordPaid(s, m) {
    return sum(list(s.entries).filter(function (e) { return e.category === 'landlord' && e.month === m; }), function (e) { return money(e.amount); });
  }
  function landlordMonth(s, m) {
    var due = m >= (s.settings.startMonth || '') ? rateAt(s.settings.landlordRates, m) : 0;
    var paid = landlordPaid(s, m);
    return { month: m, due: due, paid: paid, left: money(Math.max(0, due - paid)) };
  }
  function landlordOwed(s, upTo) {
    var t = 0;
    for (var m = s.settings.startMonth; m && m <= upTo; m = addMonths(m, 1)) t += landlordMonth(s, m).left;
    return money(t);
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
    emptyState: emptyState, normalise: normalise, rateAt: rateAt, lives: lives, tenancyFor: tenancyFor, tenancyOverlaps: tenancyOverlaps,
    rentDue: rentDue, rentPaid: rentPaid, rentMonths: rentMonths, rentOwed: rentOwed, depositHeld: depositHeld, depositsHeld: depositsHeld,
    nights: nights, bookingTotal: bookingTotal, bookingPaid: bookingPaid, bookingOwed: bookingOwed, freeFrom: freeFrom, clashes: clashes, stage: stage,
    landlordMonth: landlordMonth, landlordOwed: landlordOwed, movements: movements, balance: balance, statement: statement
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
        var hadData = !!state.settings.startMonth;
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
