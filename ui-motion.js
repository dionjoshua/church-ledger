/**
 * CHURCH LEDGER — MOTION LAYER (v5 "Spine")
 * Purely visual. It watches the page and animates it; it never reads or writes
 * ledger data and never calls the app's save/sync functions. Page changes and
 * the theme switch still go through the app's own handlers. If GSAP or Lenis
 * fail to load, the app keeps working without animation.
 *
 *  - Odometer figures: every digit rolls to its value
 *  - Colour flood: a page change floods the screen from where you clicked
 *  - Each page has its own colour; its folder tab, band and controls follow it
 *  - Titles squeeze into place letter by letter (variable-font width axis)
 *  - Theme switch opens as a circle from the button (View Transitions)
 *  - Band artwork pops in and drifts with the cursor; magnetic buttons
 *  - Lenis smooth scrolling
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var body = document.body;
  var gsap = window.gsap;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var animate = !!gsap && !reduceMotion;
  var TONES = { dashboard: 'lime', grid: 'cobalt', rents: 'aqua', account: 'violet', tenants: 'tangerine', hotel: 'rose', governance: 'sun' };
  var DEEP = { lime: '#10301c', cobalt: '#0a1440', aqua: '#03302b', violet: '#1d0f4a', tangerine: '#3a1005', rose: '#3d0a22', sun: '#2e2302' };

  function revealAll() { root.classList.remove('motion-pending'); }

  // ── Smooth scrolling ───────────────────────────────────────────────────────
  var viewport = document.querySelector('.app-main-viewport');
  var inner = document.querySelector('.viewport-inner');
  var lenis = null;
  if (animate && window.Lenis && viewport && inner) {
    try {
      lenis = new window.Lenis({
        wrapper: viewport,
        content: inner,
        duration: 1.1,
        easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
        smoothWheel: true
      });
      gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
      gsap.ticker.lagSmoothing(0);
    } catch (e) { lenis = null; }
  }
  function scrollToTop() {
    if (lenis) lenis.scrollTo(0, { immediate: true });
    else if (viewport) viewport.scrollTop = 0;
  }

  var toTop = document.getElementById('btn-to-top');
  if (toTop) toTop.addEventListener('click', function () { if (lenis) lenis.scrollTo(0, { duration: 1.4 }); else if (viewport) viewport.scrollTop = 0; });

  // ── Today's date in the top bar ────────────────────────────────────────────
  var today = document.querySelector('[data-today]');
  if (today) {
    try {
      today.textContent = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).replace(',', '');
    } catch (e) {}
  }

  // ── Page colour ────────────────────────────────────────────────────────────
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  function setTone(view) {
    var tone = TONES[view] || 'lime';
    Object.keys(TONES).forEach(function (k) { body.classList.remove('tone-' + TONES[k]); });
    body.classList.add('tone-' + tone);
    if (themeMeta) themeMeta.setAttribute('content', DEEP[tone]);
  }
  function activeView() {
    var a = document.querySelector('.nav-item.active');
    return a ? a.getAttribute('data-view') : 'dashboard';
  }

  // ── Odometer figures ───────────────────────────────────────────────────────
  // The app writes plain text into the original element (kept for screen
  // readers). We mirror it next door as rolling digit columns.
  var odometers = [];
  function makeOdometer(src) {
    var out = document.createElement('span');
    out.className = src.className + ' odo';
    out.setAttribute('aria-hidden', 'true');
    src.parentNode.insertBefore(out, src.nextSibling);
    src.classList.add('odo-src');

    var lastText = null;
    var prevDigits = [];          // right-to-left

    function column(d) {
      var wrap = document.createElement('span');
      wrap.className = 'odo-d';
      var col = document.createElement('span');
      col.className = 'odo-col';
      for (var i = 0; i < 10; i++) { var s = document.createElement('span'); s.textContent = i; col.appendChild(s); }
      wrap.appendChild(col);
      wrap._col = col;
      wrap._digit = d;
      return wrap;
    }
    function stat(ch, cls) {
      var s = document.createElement('span');
      s.className = cls || 'odo-s';
      s.textContent = ch;
      return s;
    }

    function render(text, roll, fromZero) {
      lastText = text;
      var s = String(text || '').replace(/ /g, ' ').trim();
      var m = s.match(/^(-?)\s*([^\d\s.,\-]+)?\s*(-?)(.*)$/) || [null, '', '', '', s];
      var cur = m[2] || '';
      var rest = (m[1] || m[3] || '') + (m[4] || '');
      var dot = rest.lastIndexOf('.');
      var intPart = dot >= 0 ? rest.slice(0, dot) : rest;
      var decPart = dot >= 0 ? rest.slice(dot + 1) : '';

      out.textContent = '';
      var cols = [];
      if (cur) { var label = stat('', 'odo-cur'); label.appendChild(stat(cur, 'odo-cur-text')); out.appendChild(label); }
      Array.prototype.forEach.call(intPart, function (ch) {
        if (ch >= '0' && ch <= '9') { var c = column(+ch); cols.push(c); out.appendChild(c); }
        else out.appendChild(stat(ch));
      });
      if (dot >= 0) {
        var dec = document.createElement('span');
        dec.className = 'odo-dec';
        dec.appendChild(stat('.'));
        Array.prototype.forEach.call(decPart, function (ch) {
          if (ch >= '0' && ch <= '9') { var c = column(+ch); cols.push(c); dec.appendChild(c); }
          else dec.appendChild(stat(ch));
        });
        out.appendChild(dec);
      }

      var n = cols.length;
      cols.forEach(function (c, i) {
        var fromRight = n - 1 - i;
        var to = c._digit;
        var from = fromZero ? 0 : (prevDigits[fromRight] != null ? prevDigits[fromRight] : 0);
        if (roll && animate) {
          gsap.fromTo(c._col, { yPercent: -from * 10 }, {
            yPercent: -to * 10,
            duration: 1.5 + fromRight * 0.06,
            delay: i * 0.035,
            ease: 'expo.out'
          });
        } else {
          c._col.style.transform = 'translateY(' + (-to * 10) + '%)';
        }
      });
      prevDigits = cols.map(function (c) { return c._digit; }).reverse();
    }

    render(src.textContent, false);
    new MutationObserver(function () {
      var t = src.textContent;
      if (t !== lastText) render(t, true);
    }).observe(src, { childList: true, characterData: true, subtree: true });

    return { replay: function (delay) {
      if (!animate) return;
      if (delay) gsap.delayedCall(delay, function () { render(src.textContent, true, true); });
      else render(src.textContent, true, true);
    } };
  }
  ['metric-liquid-assets', 'metric-fixed-reserves', 'metric-sunday-collections',
   'metric-estate-yield', 'metric-operating-losses'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) { try { odometers.push(makeOdometer(el)); } catch (e) { el.classList.remove('odo-src'); } }
  });

  // ── Titles: split into letters ─────────────────────────────────────────────
  function splitTitle(el) {
    if (!el || el.getAttribute('data-split-done')) return;
    var text = el.textContent.trim();
    el.setAttribute('aria-label', text);
    el.textContent = '';
    Array.prototype.forEach.call(text, function (c) {
      var s = document.createElement('span');
      s.setAttribute('aria-hidden', 'true');
      if (c === ' ') s.className = 'sp';
      else { s.className = 'ch'; s.textContent = c; }
      el.appendChild(s);
    });
    el.setAttribute('data-split-done', '1');
  }

  // ── Page entrance ──────────────────────────────────────────────────────────
  function visible(list) {
    return Array.prototype.filter.call(list, function (n) { return n.offsetParent !== null; });
  }
  function playView(pane, delay) {
    if (!pane) return;
    if (!animate) { revealAll(); return; }
    delay = delay || 0;
    window.dispatchEvent(new CustomEvent('cl:view', { detail: { pane: pane, delay: delay } }));

    var band = pane.querySelector('.band');
    var title = pane.querySelector('[data-split]');
    splitTitle(title);

    var tl = gsap.timeline({ delay: delay, defaults: { ease: 'expo.out' } });

    if (band) {
      var kids = Array.prototype.filter.call(band.children, function (n) {
        return !n.classList.contains('band-art') && n !== title;
      });
      tl.fromTo(kids, { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: 1.1, stagger: 0.08, clearProps: 'transform' }, 0.05);

      var art = band.querySelectorAll('.art-el');
      if (art.length) {
        tl.fromTo(art, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 1.2, stagger: 0.07, ease: 'back.out(1.5)' }, 0);
      }
    }
    if (title) {
      gsap.set(title, { opacity: 1 });
      tl.fromTo(title.querySelectorAll('.ch'),
        { opacity: 0, yPercent: 70, rotate: 7, fontStretch: '100%' },
        { opacity: 1, yPercent: 0, rotate: 0, fontStretch: '75%', duration: 1.15, stagger: 0.04, clearProps: 'transform,fontStretch' }, 0.08);
    }

    var tiles = visible(pane.querySelectorAll('.telemetry-card.stat'));
    if (tiles.length) {
      tl.fromTo(tiles, { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 1.2, stagger: 0.09, clearProps: 'transform' }, 0.25);
    }
    var rest = visible(pane.querySelectorAll('.toolbar, .tile, .rent-group'));
    if (rest.length) {
      tl.fromTo(rest, { opacity: 0, y: 44 }, { opacity: 1, y: 0, duration: 1.15, stagger: 0.08, clearProps: 'transform' }, tiles.length ? 0.5 : 0.3);
    }

    if (pane.id === 'view-dashboard') {
      odometers.forEach(function (o, i) { o.replay(delay + 0.15 + i * 0.08); });
    }
    revealAll();
  }

  // ── Page change: colour flood from the click, then the app switches view ───
  var curtain = document.querySelector('.curtain');
  var busy = false, bypass = false, viaCurtain = false;
  if (animate && curtain) {
    document.addEventListener('click', function (e) {
      if (bypass) return;
      var item = e.target && e.target.closest ? e.target.closest('.nav-item') : null;
      if (!item) return;
      var view = item.getAttribute('data-view');
      if (!view || item.classList.contains('active')) return;
      e.stopPropagation();
      e.preventDefault();
      if (busy) return;
      busy = true;

      var x = e.clientX, y = e.clientY;
      if (!x && !y) { var r = item.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
      var R = Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))) + 4;
      curtain.className = 'curtain tone-' + (TONES[view] || 'lime');

      gsap.set(curtain, { yPercent: 0 });
      gsap.fromTo(curtain,
        { clipPath: 'circle(0px at ' + x + 'px ' + y + 'px)' },
        { clipPath: 'circle(' + R + 'px at ' + x + 'px ' + y + 'px)', duration: 0.62, ease: 'power3.inOut',
          onComplete: function () {
            viaCurtain = true;
            bypass = true;
            try { item.click(); } finally { bypass = false; }     // the app's own handler does the switch
            setTone(view);
            scrollToTop();
            playView(document.querySelector('.view-pane.active'), 0.32);
            setTimeout(function () { viaCurtain = false; }, 0);
            gsap.to(curtain, { yPercent: -101, duration: 0.85, ease: 'expo.inOut', onComplete: function () {
              gsap.set(curtain, { clipPath: 'circle(0px at 50% 50%)', yPercent: 0 });
              busy = false;
            } });
          } });
    }, true);
  }

  // View changes that did not come through the flood (e.g. switching ledger)
  var panes = document.querySelectorAll('.view-pane');
  var wasActive = new Map();
  panes.forEach(function (p) { wasActive.set(p, p.classList.contains('active')); });
  var paneObserver = new MutationObserver(function () {
    panes.forEach(function (p) {
      var now = p.classList.contains('active');
      if (now && !wasActive.get(p) && !viaCurtain) { setTone(activeView()); scrollToTop(); playView(p); }
      wasActive.set(p, now);
    });
  });
  panes.forEach(function (p) { paneObserver.observe(p, { attributes: true, attributeFilter: ['class'] }); });

  // ── Theme switch: circular reveal from the button ──────────────────────────
  var themeBtn = document.getElementById('btn-theme-toggle');
  if (themeBtn && !reduceMotion) {
    themeBtn.addEventListener('click', function (e) {
      if (!document.startViewTransition || typeof window.toggleTheme !== 'function') {
        root.classList.add('theme-fading');
        setTimeout(function () { root.classList.remove('theme-fading'); }, 500);
        return;                                   // the button's own onclick still runs
      }
      e.stopImmediatePropagation();
      e.preventDefault();
      var r = themeBtn.getBoundingClientRect();
      var x = r.left + r.width / 2, y = r.top + r.height / 2;
      var R = Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)));
      var vt = document.startViewTransition(function () { window.toggleTheme(); });
      vt.ready.then(function () {
        root.animate(
          { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + R + 'px at ' + x + 'px ' + y + 'px)'] },
          { duration: 750, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', pseudoElement: '::view-transition-new(root)' }
        );
      }).catch(function () {});
    }, true);
  }

  // ── Pointer details ────────────────────────────────────────────────────────
  if (animate && finePointer) {
    // Band artwork drifts gently against the cursor
    document.querySelectorAll('.band').forEach(function (band) {
      var art = band.querySelector('.band-art');
      if (!art) return;
      var xTo = gsap.quickTo(art, 'x', { duration: 1.2, ease: 'power3.out' });
      var yTo = gsap.quickTo(art, 'y', { duration: 1.2, ease: 'power3.out' });
      var rTo = gsap.quickTo(art, 'rotation', { duration: 1.6, ease: 'power3.out' });
      band.addEventListener('pointermove', function (e) {
        var r = band.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        xTo(-px * 34); yTo(-py * 26); rTo(px * 5);
      });
      band.addEventListener('pointerleave', function () { xTo(0); yTo(0); rTo(0); });
    });

    // Magnetic buttons
    document.querySelectorAll('.btn-band, #btn-export').forEach(function (btn) {
      var xTo = gsap.quickTo(btn, 'x', { duration: 0.5, ease: 'power3.out' });
      var yTo = gsap.quickTo(btn, 'y', { duration: 0.5, ease: 'power3.out' });
      btn.addEventListener('pointermove', function (e) {
        var r = btn.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * 0.25);
        yTo((e.clientY - (r.top + r.height / 2)) * 0.35);
      });
      btn.addEventListener('pointerleave', function () {
        gsap.to(btn, { x: 0, y: 0, duration: 1, ease: 'elastic.out(1, 0.4)' });
      });
    });
  }

  // Close the devices popover when clicking elsewhere
  document.addEventListener('click', function (e) {
    var pop = document.querySelector('.devices-pop[open]');
    if (pop && !pop.contains(e.target)) pop.removeAttribute('open');
  });

  // ── Tables: give every cell its column heading ──────────────────────────────
  // On narrow screens the CSS turns table rows into stacked cards; each value
  // then needs its heading beside it. Display only: nothing is read back.
  var labelQueued = false;
  function labelTables() {
    labelQueued = false;
    checkLedgerWidth();
    var tables = document.querySelectorAll('.viewport-inner table');
    for (var t = 0; t < tables.length; t++) {
      var table = tables[t];
      if (!table.tHead || !table.tHead.rows.length || !table.tBodies.length) continue;
      var heads = table.tHead.rows[table.tHead.rows.length - 1].cells;
      var rows = table.tBodies[0].rows;
      for (var r = 0; r < rows.length; r++) {
        var cells = rows[r].cells;
        if (cells.length !== heads.length) continue;      // month headings, expanded detail rows
        for (var c = 0; c < cells.length; c++) {
          var text = heads[c].textContent.trim();
          if (cells[c].getAttribute('data-label') !== text) cells[c].setAttribute('data-label', text);
        }
      }
    }
  }
  // Many custom columns can still be wider than the screen; only then does the
  // ledger get its own sideways scrollbar.
  function checkLedgerWidth() {
    var box = document.querySelector('.grid-table-container');
    var table = box && box.querySelector('.excel-grid');
    if (!table || !box.clientWidth) return;
    box.classList.toggle('is-wide', table.offsetWidth > box.clientWidth + 2);
  }
  window.addEventListener('resize', checkLedgerWidth);
  function queueLabels() {
    if (labelQueued) return;
    labelQueued = true;
    requestAnimationFrame(labelTables);
  }
  var tableHost = document.querySelector('.viewport-inner');
  if (tableHost) {
    new MutationObserver(queueLabels).observe(tableHost, { childList: true, subtree: true });
    queueLabels();
  }

  // ── Start ──────────────────────────────────────────────────────────────────
  setTone(activeView());
  playView(document.querySelector('.view-pane.active'), root.classList.contains('has-intro') ? 1.55 : 0.05);
  setTimeout(revealAll, 4000);   // safety net: never leave content hidden
})();
