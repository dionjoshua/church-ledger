/**
 * FUNCTIONS: money given for a programme (carols, a camp, a meal) and spent on it
 * Each function has its own small account on the Ledger page. The church ledger only
 * changes when money is moved to or from the church, and then both get a line. Records are kept with the building records
 * (building-core.js), and the popup, forms and saving come from building.js.
 */
(function () {
  'use strict';

  var root = document.getElementById('functions-root'), tabs = document.getElementById('ledger-tabs'), pane = document.getElementById('view-grid');
  var kit = window.Building && window.Building.kit;
  if (!root || !tabs || !pane || !kit) return;
  var C = window.BuildingCalc, esc = kit.esc, cash = kit.cash, btn = kit.btn, field = kit.field;
  var openId = '';                                  // the function being looked at, or '' for the list

  function S() { return kit.state(); }
  function get(id) { var f = S().functions[id]; return f ? Object.assign({ id: id }, f) : null; }
  function bare(f) { var o = Object.assign({}, f); delete o.id; return o; }
  function all() {                                  // newest first; those without a date come first
    return C.list(S().functions).sort(function (a, b) { return (b.date || '9').localeCompare(a.date || '9') || a.name.localeCompare(b.name); });
  }
  function loaded() { if (!kit.loaded()) kit.fail('Connect to the internet once so your records can load, then try again.'); }
  function leftText(t) { return t.left < 0 ? 'Short by ' + cash(-t.left) : t.left > 0 ? cash(t.left) + ' left' : 'Nothing left'; }

  // ── The page ───────────────────────────────────────────────────────────────
  function render() {
    if (openId && !get(openId)) openId = '';
    kit.paint(root, kit.saveLine() + (!kit.loaded() ? waiting() : openId ? oneHtml(get(openId)) : listHtml()));
  }
  function waiting() {
    return kit.failed()
      ? '<div class="tile bld-setup"><div class="tile-title">Can’t reach your records</div><p class="tile-sub">Check the internet connection.</p>' + btn('retry', 'Try again', '', 'btn-primary') + '</div>'
      : '<div class="tile bld-setup"><p class="tile-sub">Loading your functions…</p></div>';
  }
  function listHtml() {
    var list = all(), now = list.filter(function (f) { return !f.finished; }), past = list.filter(function (f) { return f.finished; });
    if (!list.length) return '<div class="tile bld-setup"><div class="tile-title">Give each function its own money</div><p class="tile-sub">For money people give for something special, like Christmas carols. It is kept apart from the church balance, and you always see what is left to spend.</p>' + btn('fn-new', 'Add a function', '', 'btn-primary') + '</div>';
    var left = C.money(list.reduce(function (a, f) { return a + C.functionTotals(S(), f.id).left; }, 0));
    var group = function (title, items) {
      return items.length ? '<div class="tile gov-card"><div class="gov-head"><div class="card-meta">' + title + '</div></div><div class="bld-lines bld-pad">' + items.map(rowHtml).join('') + '</div></div>' : '';
    };
    return '<div class="tile bld-account"><div><span class="bld-fig-label">Money for functions</span><div class="bld-balance' + (left < 0 ? ' is-neg' : '') + '">' + cash(left) + '</div><p class="tile-sub">Not part of the church balance.</p></div><div class="bld-acts">' + btn('fn-new', 'Add a function', '', 'btn-primary') + '</div></div>' +
      group('Functions', now) + group('Finished', past);
  }
  function rowHtml(f) {
    var t = C.functionTotals(S(), f.id);
    return '<button type="button" class="bld-line fn-row" data-act="fn-open" data-id="' + esc(f.id) + '"><span>' + esc(f.name) + '<small>' + (f.date ? esc(kit.shortDay(f.date)) + ' · ' : '') + cash(t.given) + ' in, ' + cash(t.spent) + ' out</small></span><span class="bld-amount ' + (t.left < 0 ? 'is-neg' : '') + '">' + leftText(t) + '</span></button>';
  }
  function oneHtml(f) {
    var id = 'data-id="' + esc(f.id) + '"', t = C.functionTotals(S(), f.id), lines = C.functionLines(S(), f.id);
    var column = function (title, list, total, none) {
      return '<div class="tile gov-card"><div class="gov-head"><div class="card-meta">' + title + '</div></div><div class="bld-lines bld-pad">' +
        (list.length ? list.map(lineHtml).join('') + '<div class="bld-line is-total"><span>Total</span><span class="bld-amount">' + cash(total) + '</span></div>' : '<p class="bld-hint">' + none + '</p>') + '</div></div>';
    };
    return '<div class="bld-bar">' + btn('fn-back', '‹ All functions') + '<div class="bld-acts">' + btn('fn-edit', 'Edit', id) + btn('fn-finish', f.finished ? 'Open again' : 'Mark as finished', id) + '</div></div>' +
      '<div class="tile bld-account"><div><span class="bld-fig-label">' + esc(f.name) + (f.date ? ', ' + esc(kit.shortDay(f.date)) : '') + '</span><div class="bld-balance' + (t.left < 0 ? ' is-neg' : '') + '">' + cash(t.left) + '</div><p class="tile-sub">' + (t.left < 0 ? 'More was spent than was given.' : 'Left to spend.') + (f.finished ? ' This function is finished.' : '') + '</p></div>' +
      (f.finished && t.left <= 0 ? '' : '<div class="bld-acts">' + (f.finished ? '' : btn('fn-money', 'Add money given', id + ' data-kind="in"', 'btn-primary') + btn('fn-money', 'Add cost', id + ' data-kind="out"') + btn('fn-ask', 'Get money from the church', id)) + (t.left > 0 ? btn('fn-move', 'Move what’s left', id) : '') + '</div>') + '</div>' +
      '<div class="bld-cols">' + column('Money in', lines.filter(function (x) { return x.amount > 0; }), t.given, 'Nobody has given yet.') + column('Money out', lines.filter(function (x) { return x.amount < 0; }), t.spent, 'Nothing spent yet.') + '</div>';
  }
  function lineHtml(x) {
    var path = 'functionMoney/' + x.id, own = x.kind === 'in' || x.kind === 'out', church = x.kind === 'toChurch' || x.kind === 'fromChurch';
    var name = own ? x.note || 'No name' : (x.amount < 0 ? 'Moved to ' : 'Moved from ') + (church ? 'the church' : (S().functions[x.other] || {}).name || 'another function');
    var lost = church && !kit.churchHas('functions', x.id, link(S().functionMoney[x.id]));
    return '<div class="bld-line"><span>' + esc(name) + '<small>' + esc(kit.shortDay(x.date)) + '</small></span>' + (lost ? btn('fn-fix', 'Missing in church ledger: add it', 'data-id="' + esc(x.id) + '"') : '') + '<span class="bld-amount">' + cash(Math.abs(x.amount)) + '</span>' +
      (!own ? '' : btn('fn-line', 'Edit', 'data-id="' + esc(x.id) + '"')) + '<button type="button" class="btn-delete-payment" data-act="fn-remove-line" data-path="' + esc(path) + '" data-id="' + esc(x.id) + '">Remove</button></div>';
  }

  // ── Popups ─────────────────────────────────────────────────────────────────
  function openFunction(id) {
    var f = id ? get(id) : { name: '', date: '' };
    kit.openModal(id ? 'Edit function' : 'Add a function', kit.form(
      field('Name', '<input name="name" required maxlength="60" placeholder="Christmas carols" value="' + esc(f.name) + '">') +
      field('Date (optional)', '<input type="date" name="date" value="' + esc(f.date || '') + '">') +
      (id ? '<div class="bld-acts">' + btn('fn-delete', 'Remove this function', 'data-id="' + esc(id) + '"') + '</div>' : ''), id ? 'Save' : 'Add function'),
      function (d) {
        loaded();
        if (!d.name) kit.fail('Enter a name.');
        if (all().some(function (o) { return o.id !== id && o.name.toLowerCase() === d.name.toLowerCase() && (o.date || '') === d.date; })) kit.fail('You already have ' + d.name + '.');
        var key = id || kit.newId('f');
        return kit.save([['functions/' + key, bare(Object.assign({}, id ? get(id) : {}, { name: d.name, date: d.date }))]]).then(function () { openId = key; kit.closeModal(); render(); });
      });
  }
  function openMoney(functionId, kind, lineId) {
    var m = lineId ? S().functionMoney[lineId] : { functionId: functionId, kind: kind, note: '', amount: '', date: C.today() };
    if (!m) return;
    var given = m.kind === 'in';
    kit.openModal(given ? 'Money given' : 'Cost', kit.form(
      field(given ? 'Who gave it? (optional)' : 'What was it for?', '<input name="note" maxlength="80" value="' + esc(m.note || '') + '"' + (given ? '' : ' required') + '>') +
      '<div class="bld-two">' + field('Amount', kit.moneyInput('amount', m.amount, 'required')) + field('Date', kit.dateInput('date', m.date)) + '</div>', lineId ? 'Save' : given ? 'Add money' : 'Add cost'),
      function (d) {
        loaded();
        if (!get(m.functionId)) kit.fail('This function was removed on another device.');
        if (lineId && !S().functionMoney[lineId]) kit.fail('This line was removed on another device.');
        return kit.save([['functionMoney/' + (lineId || kit.newId('m')), { functionId: m.functionId, kind: m.kind, note: d.note, amount: kit.needMoney(d.amount, 'an amount'), date: kit.needDate(d.date) }]]).then(kit.closeModal);
      });
  }
  // The same line as the church ledger sees it
  function link(m) { return { dir: m.kind, amount: m.amount, week: m.week }; }
  function churchText(m) { return 'Given to ' + (S().functions[m.functionId] || { name: 'a function' }).name; }
  function withChurch(id, kind, d) {
    var m = { kind: kind, functionId: id, amount: kit.needMoney(d.amount, 'an amount'), date: kit.needDate(d.date) }, key = kit.newId('m');
    m.week = kit.needWeek(m.date);
    return kit.save([['functionMoney/' + key, m]]).then(function () { kit.putInChurch('functions', key, link(m), churchText(m)); render(); kit.closeModal(); });
  }
  function openAsk(id) {
    var left = C.functionTotals(S(), id).left;
    kit.openModal('Money from the church', kit.form(
      '<div class="bld-two">' + field('Amount', kit.moneyInput('amount', left < 0 ? -left : '', 'required')) + field('Date', kit.dateInput('date', C.today())) + '</div>' + kit.churchHint, 'Move money'),
      function (d) { loaded(); if (!get(id)) kit.fail('This function was removed on another device.'); return withChurch(id, 'fromChurch', d); });
  }
  function openMove(id) {
    var to = { church: 'The main church account' };
    all().forEach(function (f) { if (f.id !== id) to[f.id] = f.name + (f.date ? ', ' + kit.shortDay(f.date) : ''); });
    kit.openModal('Move what’s left', kit.form(
      field('Move to', '<select name="to">' + kit.options(to) + '</select>') +
      '<div class="bld-two">' + field('Amount', kit.moneyInput('amount', C.functionTotals(S(), id).left, 'required')) + field('Date', kit.dateInput('date', C.today())) + '</div><p class="bld-hint">To keep it for next year, leave it here or move it to next year’s function.</p>', 'Move money'),
      function (d) {
        loaded();
        var amount = kit.needMoney(d.amount, 'an amount'), left = C.functionTotals(S(), id).left;
        if (!get(id) || (d.to !== 'church' && !get(d.to))) kit.fail('This function was removed on another device.');
        if (amount > left) kit.fail('Only ' + cash(left) + ' is left.');
        if (d.to === 'church') return withChurch(id, 'toChurch', d);
        return kit.save([['functionMoney/' + kit.newId('m'), { kind: 'move', functionId: id, to: d.to, amount: amount, date: kit.needDate(d.date) }]]).then(kit.closeModal);
      });
  }

  Object.assign(kit.actions, {
    'fn-new': function () { openFunction(''); },
    'fn-edit': function (e) { openFunction(e.dataset.id); },
    'fn-open': function (e) { openId = e.dataset.id; render(); top(); },
    'fn-back': function () { openId = ''; render(); top(); },
    'fn-money': function (e) { openMoney(e.dataset.id, e.dataset.kind); },
    'fn-line': function (e) { openMoney('', '', e.dataset.id); },
    'fn-ask': function (e) { openAsk(e.dataset.id); },
    'fn-fix': function (e) {
      var m = S().functionMoney[e.dataset.id], w;
      if (!m) return;
      try { w = db.weeks[m.week] ? m.week : kit.needWeek(m.date); } catch (x) { return alert(x.friendly); }
      m = Object.assign({}, m, { week: w });
      kit.save([['functionMoney/' + e.dataset.id, m]]).then(function () { kit.putInChurch('functions', e.dataset.id, link(m), churchText(m)); render(); });
    },
    'fn-move': function (e) { openMove(e.dataset.id); },
    'fn-finish': function (e) {
      var f = get(e.dataset.id);
      if (!f) return;
      if (f.finished) delete f.finished; else f.finished = C.today();
      kit.save([['functions/' + f.id, bare(f)]]);
    },
    'fn-delete': function (e) {
      var f = get(e.dataset.id);
      if (!f) return;
      if (C.functionLines(S(), f.id).length) return alert('This function has money recorded in it. Remove those lines first, or mark it as finished instead.');
      if (confirm('Remove ' + f.name + '?')) kit.save([['functions/' + f.id, null]]).then(kit.closeModal);
    },
    'fn-remove-line': function (e) {
      var m = S().functionMoney[e.dataset.id];
      if (m && confirm('Remove this ' + cash(m.amount) + ' line? This can’t be undone.' + (m.kind === 'move' ? ' The money goes back to ' + (S().functions[m.functionId] || { name: 'the other function' }).name + '.' : /Church$/.test(m.kind) ? ' It will also be removed from the church ledger.' : ''))) kit.save([['functionMoney/' + e.dataset.id, null]]).then(function () { if (/Church$/.test(m.kind)) { kit.takeFromChurch('functions', e.dataset.id, link(m)); render(); } });
    }
  });
  kit.listen(root);
  function top() { var v = document.querySelector('.app-main-viewport'), d = tabs.getBoundingClientRect().top; if (v && d < 0) v.scrollTop += d - 80; }

  // ── The switch between Sundays and functions ───────────────────────────────
  function show(functions) {
    pane.classList.toggle('is-functions', functions);
    Array.prototype.forEach.call(tabs.children, function (b) { var on = (b.dataset.ledger === 'functions') === functions; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
    if (functions) render();
  }
  tabs.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ledger]');
    if (!b) return;
    openId = '';
    show(b.dataset.ledger === 'functions');
    if (b.dataset.ledger !== 'functions') renderGrid();      // money may have moved meanwhile
  });
  window.addEventListener('cl:building-change', function () { if (pane.classList.contains('is-functions')) render(); });
  window.Functions = { showSundays: function () { show(false); tabs.hidden = activeProfile === 'personal'; } };
})();
