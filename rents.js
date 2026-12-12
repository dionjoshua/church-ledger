/**
 * RENTS PAGE
 * Who has to pay, who has paid and what is left, for every tenant in one place.
 *
 * Two sources, shown as one list:
 *  - the church ledger (db.months[month].tenants), one amount and one date a month;
 *  - the building account (building-core.js), from the month it was started.
 * Building tenants keep using the Building page's own forms. Nothing is written
 * until somebody saves a form here.
 */
(function () {
  'use strict';

  var C = window.BuildingCalc;
  var rootEl = document.getElementById('rents-root');
  var modal = document.getElementById('modal-rent');
  if (!C || !rootEl || !modal) return;

  var month = C.monthOf(C.today());

  // ── Small helpers ──────────────────────────────────────────────────────────
  function esc(v) { return String(v === undefined || v === null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function cash(v) { return formatCurrency(C.money(v)); }
  function thisMonth() { return C.monthOf(C.today()); }
  function monthName(m, style) { return new Date(m + '-01T00:00:00').toLocaleDateString('en-US', style === 'only' ? { month: 'long' } : { month: style || 'long', year: 'numeric' }); }
  function dayName(d) { return /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''; }
  function btn(act, label, attrs, cls) { return '<button type="button" class="btn btn-sm ' + (cls || 'btn-quiet') + '" data-rent="' + act + '" ' + (attrs || '') + '>' + esc(label) + '</button>'; }
  function sum(list, pick) { return C.money(list.reduce(function (a, x) { return a + pick(x); }, 0)); }
  function paint(el, html) { if (el._html !== html) { el._html = html; el.innerHTML = html; } }

  // ── The church ledger's tenants ────────────────────────────────────────────
  function record(m, id) { var x = db.months && db.months[m]; return (x && x.tenants && x.tenants[id]) || null; }
  function anyPaid(m) { var t = (db.months && db.months[m] && db.months[m].tenants) || {}; return Object.keys(t).some(function (id) { return t[id] && t[id].paid; }); }
  // From its first month the building account records rent, unless the church ledger already holds some
  function inChurch(m) { return !(window.Building && window.Building.tookOver(m) && !anyPaid(m)); }
  function churchPerson(id) {
    var rate = C.money(db.settings.tenantRates[id]), now = thisMonth(), first = '';
    // Rent is only owed from the first month somebody paid: before that they were not here yet
    Object.keys(db.months || {}).forEach(function (m) { var r = record(m, id); if (r && r.paid && C.money(r.amount) > 0 && (!first || m < first)) first = m; });
    if (!first) first = now;
    function at(m) {
      var r = record(m, id), paid = r && r.paid ? C.money(r.amount) : 0, off = C.money(r && r.waived), here = m >= first && inChurch(m);
      var due = here ? C.money(Math.max(0, rate - off)) : 0, left = C.money(Math.max(0, due - paid));
      return { month: m, due: due, paid: paid, left: left, off: off, date: paid ? r.paymentDate : '', state: !here && !paid ? 'none' : !rate && !paid ? 'free' : left === 0 ? 'ok' : paid > 0 ? 'part' : m > now ? 'soon' : 'owe' };
    }
    return finish({ src: 'church', id: id, name: (db.settings.tenantNames || {})[id] || id, place: window.Building && window.Building.placeName ? window.Building.placeName(id) : '', first: first, rate: rate, at: at, here: inChurch(month) });
  }

  // ── The building account's tenants ─────────────────────────────────────────
  function buildingPerson(s, t) {
    var now = thisMonth(), start = s.settings.startMonth, first = t.from > start ? t.from : start;
    function at(m) {
      var due = C.rentDue(s, t, m), paid = C.rentPaid(s, t.id, m), left = C.money(Math.max(0, due - paid)), dates = C.list(s.rents).filter(function (r) { return r.tenancyId === t.id && r.month === m; }).map(function (r) { return r.date; }).sort();
      var here = m >= first && (!t.to || m <= t.to);
      return { month: m, due: due, paid: paid, left: left, date: dates[dates.length - 1] || '', state: !here && !paid ? 'none' : !paid && !C.rateAt(t.rates, m) ? 'free' : left === 0 ? 'ok' : paid > 0 ? 'part' : m > now ? 'soon' : 'owe' };
    }
    var u = s.units[t.unitId];
    return finish({ src: 'building', id: t.id, name: t.tenant, place: u ? u.name : '', first: first, rate: C.rateAt(t.rates, month), at: at, here: month >= first && (!t.to || month <= t.to), deposit: C.depositHeld(s, t.id) });
  }
  function finish(p) {
    p.owed = [];
    for (var m = p.first, now = thisMonth(); m <= now; m = C.addMonths(m, 1)) { var x = p.at(m); if (x.left > 0) p.owed.push(x); }
    p.total = sum(p.owed, function (x) { return x.left; });
    p.now = p.at(month);
    return p;
  }
  function people() {
    if (!db || !db.settings) return [];
    var list = Object.keys(db.settings.tenantRates || {}).map(churchPerson), s = window.Building && window.Building.records && window.Building.records();
    if (s) list = list.concat(C.list(s.tenancies).map(function (t) { return buildingPerson(s, t); }));
    return list.filter(function (p) { return p.here || p.total > 0 || p.now.paid > 0; })
      .sort(function (a, b) { return b.total - a.total || a.name.localeCompare(b.name); });
  }
  // Every tenant who was ever here, for the year strip
  function monthTotals(m, all) {
    var due = 0, paid = 0, n = 0, done = 0;
    all.forEach(function (p) { var x = p.at(m); if (x.state === 'none' || x.state === 'free') return; n++; due += Math.max(x.due, x.paid); paid += x.paid; if (x.left === 0) done++; });
    return { due: C.money(due), paid: C.money(paid), people: n, done: done };
  }

  // ── The page ───────────────────────────────────────────────────────────────
  var WORD = { ok: 'Paid', part: 'Part paid', owe: 'Not paid', soon: 'Not due yet', free: 'No rent', none: '' };
  var BADGE = { ok: 'badge-settled', part: 'badge-partial', owe: 'badge-unpaid', soon: '', free: '', none: '' };
  function card(p) {
    var id = 'data-src="' + p.src + '" data-id="' + esc(p.id) + '"', x = p.now, late = p.total > 0, free = !late && x.state === 'free', year = month.slice(0, 4), now = thisMonth();
    var lines = p.owed.slice().reverse(), shown = lines.slice(0, 4), rest = lines.slice(4);
    var list = shown.map(function (o) { return '<li><span>' + esc(monthName(o.month)) + (o.paid > 0 ? '<small>' + cash(o.paid) + ' already paid</small>' : '') + '</span><b>' + cash(o.left) + '</b></li>'; }).join('') +
      (rest.length ? '<li><span>' + rest.length + ' earlier ' + (rest.length === 1 ? 'month' : 'months') + '</span><b>' + cash(sum(rest, function (o) { return o.left; })) + '</b></li>' : '');
    var dots = '';
    for (var i = 1; i <= 12; i++) {
      var m = year + '-' + String(i).padStart(2, '0'), d = p.at(m), tip = monthName(m) + (WORD[d.state] ? ': ' + WORD[d.state] + (d.paid ? ', ' + cash(d.paid) : '') : ': nothing recorded');
      dots += '<button type="button" class="rent-dot is-' + d.state + (m === month ? ' is-here' : '') + '" data-rent="month" data-month="' + m + '" ' + id + ' aria-label="' + esc(tip) + '" title="' + esc(tip) + '"><i></i>' + 'JFMAMJJASOND'[i - 1] + '</button>';
    }
    var pay = x.left > 0 ? month : p.owed.length ? p.owed[0].month : month > now ? month : C.addMonths(now, 1);
    return '<article class="rent-card ' + (late ? 'is-late' : 'is-clear') + '" data-key="' + esc(p.src + p.id) + '">' +
      '<header><span class="rent-face" aria-hidden="true">' + esc(p.name.trim().charAt(0).toUpperCase() || '?') + '</span><div><h3>' + esc(p.name) + '</h3><small>' + (p.place ? esc(p.place) + ', ' : '') + (p.rate ? cash(p.rate) + ' a month' : 'stays for free') + '</small></div>' +
      (x.state !== 'none' ? '<span class="status-badge ' + BADGE[x.state] + '">' + esc(monthName(month, 'short').slice(0, 3)) + ': ' + WORD[x.state] + '</span>' : '') + '</header>' +
      '<div class="rent-sum"><span>' + (late ? 'Has to pay' : 'Nothing to pay') + '</span><strong>' + (late ? cash(p.total) : free ? 'No rent' : 'All paid') + '</strong></div>' +
      (late ? '<ul class="rent-lines">' + list + '</ul>' : free ? '' : '<p class="rent-ok">' + (x.paid > 0 ? cash(x.paid) + ' paid for ' + esc(monthName(month)) + (x.date ? ', on ' + esc(dayName(x.date)) : '') : 'Up to date until ' + esc(monthName(now))) + '</p>') +
      (p.deposit > 0 ? '<p class="rent-ok">' + cash(p.deposit) + ' deposit held</p>' : '') +
      '<div class="rent-dots" role="group" aria-label="' + esc(p.name + ', ' + year) + '">' + dots + '</div>' +
      '<div class="rent-acts">' + (free ? '' : btn('pay', late ? 'Record payment' : 'Pay ahead', id + ' data-month="' + pay + '"', late ? 'btn-primary' : '')) + btn('open', 'History', id) + (late ? btn('remind', 'Send reminder', id) : '') + '</div></article>';
  }
  function render() {
    if (currentView !== 'rents' || !db) return;
    var list = people(), now = thisMonth(), year = +month.slice(0, 4);
    var shareBtn = document.getElementById('rents-share'), late = list.filter(function (p) { return p.total > 0; }), free = list.filter(function (p) { return p.total <= 0 && p.now.state === 'free'; }), clear = list.filter(function (p) { return p.total <= 0 && p.now.state !== 'free'; });
    shareBtn.style.display = late.length ? '' : 'none';
    var everyone = Object.keys((db.settings && db.settings.tenantRates) || {}).map(churchPerson), s = window.Building && window.Building.records && window.Building.records();
    if (s) everyone = everyone.concat(C.list(s.tenancies).map(function (t) { return buildingPerson(s, t); }));
    if (!everyone.length) {
      paint(rootEl, '<div class="tile bld-setup"><div class="tile-title">No tenants yet</div><p class="tile-sub">Add a room and who rents it, then their rent shows up here every month.</p>' + btn('rooms', 'Add a room', '', 'btn-primary') + '</div>');
      return;
    }
    var t = monthTotals(month, everyone), owedAll = sum(late, function (p) { return p.total; }), left = C.money(Math.max(0, t.due - t.paid)), share = t.due > 0 ? Math.min(1, t.paid / t.due) : 0;
    var strip = monthStripHtml(year, month, function (m) {
      var x = monthTotals(m, everyone);
      return { fill: x.due > 0 ? x.paid / x.due : 0, note: x.people ? x.done + '/' + x.people : '–', late: m <= now && x.paid < x.due, off: false, tip: monthName(m) + ': ' + x.done + ' of ' + x.people + ' paid in full' };
    });
    var html = '<div class="tile rent-year"><div class="rent-year-head"><div><div class="tile-title">' + esc(monthName(month)) + '</div><p class="tile-sub">' + (t.people ? t.done + ' of ' + t.people + (t.people === 1 ? ' tenant has' : ' tenants have') + ' paid in full' : 'No rent this month') + '</p></div>' +
      '<div class="bld-stepper"><button type="button" class="icon-pill" data-rent="step" data-n="-1" aria-label="Month before">‹</button><span>' + esc(monthName(month, 'short')) + '</span><button type="button" class="icon-pill" data-rent="step" data-n="1" aria-label="Month after">›</button></div></div>' + strip +
      '<div class="rent-bar" role="img" aria-label="' + Math.round(share * 100) + ' percent collected"><i style="width:' + (share * 100).toFixed(1) + '%"></i><span>' + Math.round(share * 100) + '% collected</span></div></div>' +
      '<div class="tile bld-figs">' + fig('Rent for ' + monthName(month, 'short'), cash(t.due)) + fig('Received', cash(t.paid), t.paid > 0 ? 'is-pos' : '') + fig('Left for ' + monthName(month, 'short'), cash(left), left > 0 && month <= now ? 'is-neg' : '') + fig('Owed in total', cash(owedAll), owedAll > 0 ? 'is-neg' : '', 'Every unpaid month up to ' + monthName(now, 'short')) + '</div>';
    if (late.length) html += group('Has to pay', late.length, late);
    if (clear.length) html += group('All paid', clear.length, clear);
    if (free.length) html += group('Stays for free', free.length, free);
    html += '<div class="rent-foot"><p>A month counts as owed from the first month a tenant paid rent.</p>' + btn('rooms', 'Change rooms or rent amounts') + '</div>';
    paint(rootEl, html);
  }
  function group(title, n, list) { return '<section class="rent-group"><h2>' + title + ' <span>' + n + '</span></h2><div class="rent-cards">' + list.map(card).join('') + '</div></section>'; }
  function fig(label, value, cls, note) { return '<div class="bld-fig ' + (cls || '') + '"><span class="bld-fig-label">' + esc(label) + '</span><span class="bld-fig-value">' + esc(value) + '</span>' + (note ? '<span class="bld-fig-note">' + esc(note) + '</span>' : '') + '</div>'; }

  // ── Reminders ──────────────────────────────────────────────────────────────
  function reminder(p) {
    return 'Hello ' + p.name + ', this is a reminder about your rent' + (p.place ? ' for ' + p.place : '') + '.\n\n' +
      p.owed.map(function (o) { return monthName(o.month) + ': ' + cash(o.left) + (o.paid > 0 ? ' (' + cash(o.paid) + ' already paid)' : ''); }).join('\n') + '\n\nTotal to pay: ' + cash(p.total) + '\n\nThank you.';
  }
  function summary() {
    var late = people().filter(function (p) { return p.total > 0; });
    return 'Rent still to be paid, ' + dayName(C.today()) + ' ' + C.today().slice(0, 4) + '\n\n' + late.map(function (p) { return p.name + (p.place ? ' (' + p.place + ')' : '') + ': ' + cash(p.total) + '\n  ' + p.owed.map(function (o) { return monthName(o.month, 'short') + ' ' + cash(o.left); }).join(', '); }).join('\n') + '\n\nTotal: ' + cash(sum(late, function (p) { return p.total; }));
  }
  // Phones open their own share sheet (WhatsApp, messages); elsewhere the text is copied
  function send(text, button) {
    var label = button.querySelector('[data-t]') || button, was = label.textContent;
    var say = function (t) { label.textContent = t; setTimeout(function () { if (label.isConnected) label.textContent = was; }, 1800); };
    var copy = function () { return navigator.clipboard.writeText(text).then(function () { say('Copied'); }).catch(function () { window.prompt('Copy this message:', text); }); };
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) navigator.share({ text: text }).catch(function (e) { if (e && e.name !== 'AbortError') copy(); });
    else copy();
  }

  // ── Popup for church ledger rents ──────────────────────────────────────────
  var title = modal.querySelector('.modal-title'), body = modal.querySelector('.modal-body'), back = null;
  function open(heading, html) { title.textContent = heading; body.innerHTML = html; modal.classList.add('active'); modal.querySelector('.modal-card').scrollTop = 0; }
  function close() { modal.classList.remove('active'); if (modal.contains(document.activeElement)) document.activeElement.blur(); back = null; }
  function find(src, id) { return people().concat(src === 'church' && db.settings.tenantRates[id] !== undefined ? [churchPerson(id)] : []).filter(function (p) { return p.src === src && p.id === id; })[0]; }
  // Always looks the record up again: another device may have replaced the data meanwhile
  function change(m, id, fn) {
    if (!db.months) db.months = {};
    if (!db.months[m]) db.months[m] = { tenants: {} };
    if (!db.months[m].tenants) db.months[m].tenants = {};
    var r = db.months[m].tenants[id] || (db.months[m].tenants[id] = { paid: false, paymentDate: m + '-01', amount: 0 });
    fn(r);
    r.updatedAt = Date.now();
    recalculateLedger();
    render();
  }
  function payForm(id, m) {
    var p = churchPerson(id), now = thisMonth(), from = m < p.first ? m : p.first, to = C.addMonths(m > now ? m : now, 6), opts = '';
    for (var x = from; x <= to; x = C.addMonths(x, 1)) if (inChurch(x)) { var a = p.at(x); opts += '<option value="' + x + '"' + (x === m ? ' selected' : '') + '>' + esc(monthName(x) + (a.state === 'ok' ? ' (paid)' : a.paid > 0 ? ' (' + cash(a.left) + ' left)' : '')) + '</option>'; }
    open('Rent from ' + p.name, '<form class="modal-form bld-form"><div class="form-group"><label>For<select name="month">' + opts + '</select></label></div>' +
      '<div class="bld-two"><div class="form-group"><label><span class="rent-amt-label"></span><input type="number" inputmode="decimal" name="amount" step="0.01" min="0" required></label></div><div class="form-group"><label>Received on<input type="date" name="date" required></label></div></div>' +
      '<p class="bld-hint rent-hint"></p><div class="bld-acts rent-more"></div><p class="bld-error" role="alert"></p><div class="modal-actions"><button type="button" class="btn btn-secondary" data-rent="' + (back ? 'back' : 'close') + '">' + (back ? 'Back' : 'Cancel') + '</button><button type="submit" class="btn btn-primary">Save</button></div></form>');
    var f = body.querySelector('form');
    var sync = function () {
      var a = churchPerson(id).at(f.elements.month.value), k = 'data-src="church" data-id="' + esc(id) + '" data-month="' + a.month + '"';
      f.elements.amount.value = a.state === 'ok' && a.paid > 0 ? a.paid : C.money(Math.max(0, p.rate - a.off)) || p.rate;
      f.elements.date.value = a.paid > 0 && /^\d{4}-\d{2}-\d{2}$/.test(a.date || '') ? a.date : C.today();
      f.querySelector('.rent-amt-label').textContent = a.paid > 0 ? 'Total received for the month' : 'Amount received';
      f.querySelector('.rent-hint').textContent = a.paid > 0 ? cash(a.paid) + ' is already recorded' + (a.date ? ' on ' + dayName(a.date) : '') + '. Enter the new total: the ledger keeps one amount and one date for each month.' : 'It counts towards the first Sunday on or after this date.';
      f.querySelector('.rent-more').innerHTML = (a.paid > 0 ? btn('unpay', 'Mark as not paid', k) : '') + (a.left > 0 && a.month <= now ? btn('waive', 'Let them off ' + cash(a.left), k) : '') + (a.off > 0 ? btn('unwaive', 'Ask for the ' + cash(a.off) + ' again', k) : '');
    };
    f.elements.month.addEventListener('change', sync);
    sync();
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var amount = C.money(f.elements.amount.value), date = f.elements.date.value, err = f.querySelector('.bld-error');
      err.textContent = '';
      if (!(amount > 0)) { err.textContent = 'Enter the amount received.'; return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { err.textContent = 'Choose a date.'; return; }
      change(f.elements.month.value, id, function (r) {
        r.paid = true; r.amount = amount; r.paymentDate = date;
        if (amount === p.rate) delete r.customAmount; else r.customAmount = amount;
      });
      done();
    });
  }
  function done() { if (back) back(); else close(); }
  function history(id) {
    var p = churchPerson(id), rows = '', now = thisMonth();
    for (var m = now; m >= p.first; m = C.addMonths(m, -1)) {
      var a = p.at(m);
      if (a.state === 'none') continue;
      rows += '<div class="bld-line"><span>' + esc(monthName(m)) + '<small>' + (a.paid > 0 ? esc(cash(a.paid) + (a.date ? ' on ' + dayName(a.date) : '')) + (a.off ? ', let off ' + cash(a.off) : '') : a.off ? 'Let off ' + cash(a.off) : a.state === 'free' ? 'Nothing to pay' : 'Nothing recorded') + '</small></span><span class="status-badge ' + BADGE[a.state] + '">' + (a.left > 0 ? cash(a.left) + ' left' : a.state === 'free' ? 'No rent' : 'Paid') + '</span>' + btn('pay', 'Change', 'data-src="church" data-id="' + esc(id) + '" data-month="' + m + '"') + '</div>';
    }
    var paid = 0; Object.keys(db.months || {}).forEach(function (x) { paid += p.at(x).paid; });
    open(p.name, '<div class="payments-summary"><div class="sum-item"><label>Rent a month</label><span class="val">' + (p.rate ? cash(p.rate) : 'No rent') + '</span></div><div class="sum-item"><label>Paid so far</label><span class="val settled">' + cash(paid) + '</span></div><div class="sum-item"><label>Has to pay</label><span class="val ' + (p.total > 0 ? 'remaining' : 'settled') + '">' + cash(p.total) + '</span></div></div>' +
      '<div class="bld-acts bld-acts-row">' + (p.total > 0 ? btn('pay', 'Record payment', 'data-src="church" data-id="' + esc(id) + '" data-month="' + p.owed[0].month + '"', 'btn-primary') + btn('remind', 'Send reminder', 'data-src="church" data-id="' + esc(id) + '"') : '') + btn('rename', 'Edit name', 'data-id="' + esc(id) + '"') + '</div><h4 class="bld-sub">Month by month</h4><div class="bld-lines">' + rows + '</div>');
    back = function () { history(id); };
  }

  // ── Clicks ─────────────────────────────────────────────────────────────────
  function act(el) {
    var d = el.dataset, church = d.src === 'church', inside = modal.contains(el);
    if (!inside) back = null;
    switch (d.rent) {
      case 'close': close(); break;
      case 'back': done(); break;
      case 'step': month = C.addMonths(month, +d.n); render(); break;
      case 'rooms': switchView('tenants'); if (window.Building && window.Building.showRooms) window.Building.showRooms(); break;
      case 'pay': if (church) payForm(d.id, d.month); else window.Building.open('pay-rent', { id: d.id, month: d.month }); break;
      case 'month': if (!church) window.Building.open('tenancy', { id: d.id }); else if (inChurch(d.month)) payForm(d.id, d.month); break;
      case 'open': if (church) history(d.id); else window.Building.open('tenancy', { id: d.id }); break;
      case 'rename': close(); window.Building.open('church-person', { id: d.id }); break;
      case 'remind': var p = find(d.src, d.id); if (p) send(reminder(p), el); break;
      case 'unpay':
        if (!confirm('Mark ' + monthName(d.month) + ' as not paid? The amount is taken out of the ledger.')) return;
        change(d.month, d.id, function (r) { r.paid = false; r.amount = 0; delete r.customAmount; }); done(); break;
      case 'waive':
        var a = churchPerson(d.id).at(d.month);
        if (!confirm('Let them off the remaining ' + cash(a.left) + ' for ' + monthName(d.month) + '? It will no longer show as owed.')) return;
        change(d.month, d.id, function (r) { r.waived = C.money(C.money(r.waived) + a.left); }); done(); break;
      case 'unwaive': change(d.month, d.id, function (r) { delete r.waived; }); done(); break;
    }
  }
  [rootEl, modal].forEach(function (n) {
    n.addEventListener('click', function (e) {
      var el = e.target.closest('[data-rent]'), chip = e.target.closest('.month-chip, [data-year-step]');
      if (el) act(el);
      else if (chip && n === rootEl) { month = chip.dataset.month || C.addMonths(month, 12 * +chip.dataset.yearStep); render(); }
    });
  });
  document.getElementById('modal-rent-close-x').addEventListener('click', close);
  document.getElementById('rents-share').addEventListener('click', function () { send(summary(), this); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal.classList.contains('active')) close(); });
  window.addEventListener('cl:building-change', render);

  window.Rents = {
    render: render,
    show: function (m) { month = m; var tab = document.querySelector('.nav-item[data-view="rents"]'); if (tab) tab.click(); },
    // For the Ledger's month heading
    month: function (m) { var all = Object.keys((db.settings && db.settings.tenantRates) || {}).map(churchPerson); return Object.assign(monthTotals(m, all), { here: inChurch(m) }); }
  };
})();
