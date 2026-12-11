/**
 * CHURCH LEDGER — MOTION LAYER
 * Purely visual. It observes the page and animates it; it never reads or writes
 * ledger data, never calls the app's save/sync functions, and if GSAP or Lenis
 * fail to load the app keeps working without animation.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var gsap = window.gsap;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var animate = !!gsap && !reduceMotion;

  function revealAll() { root.classList.remove('motion-pending'); }

  // ── 1. Smooth scrolling (Lenis) on the main content area ─────────────────
  var viewport = document.querySelector('.app-main-viewport');
  var inner = document.querySelector('.viewport-inner');
  var lenis = null;
  if (animate && window.Lenis && viewport && inner) {
    try {
      lenis = new window.Lenis({
        wrapper: viewport,
        content: inner,
        duration: 1.05,
        easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
        smoothWheel: true
      });
      gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
      gsap.ticker.lagSmoothing(0);
    } catch (e) {
      lenis = null;
    }
  }

  function scrollToTop() {
    if (lenis) lenis.scrollTo(0, { immediate: true });
    else if (viewport) viewport.scrollTop = 0;
  }

  // ── 2. Split page titles into words for a masked slide-up reveal ──────────
  function splitTitle(el) {
    if (!el || el.getAttribute('data-split-done')) return;
    var text = el.textContent.trim();
    el.setAttribute('aria-label', text);
    el.textContent = '';
    text.split(/\s+/).forEach(function (word, i) {
      if (i) el.appendChild(document.createTextNode(' '));
      var mask = document.createElement('span');
      mask.className = 'w';
      mask.setAttribute('aria-hidden', 'true');
      var innerSpan = document.createElement('span');
      innerSpan.textContent = word;
      mask.appendChild(innerSpan);
      el.appendChild(mask);
    });
    el.setAttribute('data-split-done', '1');
  }

  // ── 3. View entrance choreography ─────────────────────────────────────────
  function playView(pane) {
    if (!pane) return;
    var header = pane.querySelector('.view-header');
    if (!animate) { revealAll(); return; }

    var title = pane.querySelector('[data-split]');
    splitTitle(title);

    var tl = gsap.timeline({ defaults: { ease: 'expo.out' }, onComplete: revealAll });
    if (header) gsap.set(header, { opacity: 1 });

    if (title) {
      tl.fromTo(title.querySelectorAll('.w > span'),
        { yPercent: 115 },
        { yPercent: 0, duration: 1.15, stagger: 0.07 }, 0);
    }

    var lead = [];
    var sub = pane.querySelector('.view-subtitle');
    if (sub) lead.push(sub);
    pane.querySelectorAll('.view-header .header-actions, .view-header .grid-actions, .view-header > .btn')
      .forEach(function (n) { lead.push(n); });
    if (lead.length) {
      tl.fromTo(lead, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.9, stagger: 0.06 }, 0.12);
    }

    var blocks = Array.prototype.filter.call(
      pane.querySelectorAll('.telemetry-card, .chart-panel, .grid-table-container, .panel-card, .gov-card'),
      function (n) { return n.offsetParent !== null; }
    );
    if (blocks.length) {
      tl.fromTo(blocks,
        { opacity: 0, y: 26 },
        { opacity: 1, y: 0, duration: 1.1, stagger: 0.07, clearProps: 'transform' }, 0.18);
    }
    root.classList.remove('motion-pending');
  }

  // ── 4. Count-up for the dashboard figures ─────────────────────────────────
  var money = new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR' });
  function parseMoney(str) {
    var cleaned = String(str || '').replace(/[^0-9.\-]/g, '');
    if (!cleaned || cleaned === '-' || cleaned === '.') return null;
    var n = parseFloat(cleaned);
    return isNaN(n) ? null : n;
  }

  ['metric-liquid-assets', 'metric-fixed-reserves', 'metric-sunday-collections',
   'metric-estate-yield', 'metric-operating-losses'].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    var shown = 0;
    var lastWritten = null;
    var tween = null;

    function write(v) {
      lastWritten = money.format(v);
      el.textContent = lastWritten;
    }

    new MutationObserver(function () {
      var current = el.textContent;
      if (current === lastWritten) return;           // our own update
      var target = parseMoney(current);
      if (target === null) return;
      if (!animate || target === shown) { shown = target; lastWritten = current; return; }
      var from = shown;
      shown = target;
      if (tween) tween.kill();
      var obj = { v: from };
      write(from);
      tween = gsap.to(obj, {
        v: target,
        duration: 1.6,
        ease: 'expo.out',
        onUpdate: function () { write(obj.v); },
        onComplete: function () { write(target); }
      });
    }).observe(el, { childList: true, characterData: true, subtree: true });
  });

  // ── 5. Sliding highlight behind the active sidebar item ───────────────────
  var navList = document.querySelector('.nav-list');
  var indicator = document.querySelector('.nav-indicator');
  var indicatorReady = false;

  function moveIndicator(immediate) {
    if (!navList || !indicator) return;
    var active = navList.querySelector('.nav-item.active');
    if (!active || active.offsetParent === null) { indicator.style.opacity = '0'; return; }
    var lr = navList.getBoundingClientRect();
    var ar = active.getBoundingClientRect();
    var props = { x: ar.left - lr.left, y: ar.top - lr.top, width: ar.width, height: ar.height, opacity: 1 };
    if (gsap) {
      if (immediate || !indicatorReady || reduceMotion) gsap.set(indicator, props);
      else gsap.to(indicator, Object.assign({ duration: 0.6, ease: 'expo.out' }, props));
    } else {
      indicator.style.transform = 'translate(' + props.x + 'px,' + props.y + 'px)';
      indicator.style.width = props.width + 'px';
      indicator.style.height = props.height + 'px';
      indicator.style.opacity = '1';
    }
    indicatorReady = true;
  }
  if (navList && indicator) {
    root.classList.add('has-indicator');
    new MutationObserver(function () { moveIndicator(false); })
      .observe(navList, { subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    window.addEventListener('resize', function () { moveIndicator(true); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { moveIndicator(true); });
  }

  // ── 6. Breadcrumb follows the current view ────────────────────────────────
  var crumb = document.getElementById('crumb-current');
  function updateCrumb() {
    if (!crumb) return;
    var active = document.querySelector('.nav-item.active');
    if (active) crumb.textContent = active.textContent.trim();
  }

  // ── 7. Watch for view switches done by the app ────────────────────────────
  var panes = document.querySelectorAll('.view-pane');
  var wasActive = new Map();
  panes.forEach(function (p) { wasActive.set(p, p.classList.contains('active')); });
  var paneObserver = new MutationObserver(function () {
    panes.forEach(function (p) {
      var now = p.classList.contains('active');
      if (now && !wasActive.get(p)) {
        scrollToTop();
        updateCrumb();
        playView(p);
      }
      wasActive.set(p, now);
    });
  });
  panes.forEach(function (p) { paneObserver.observe(p, { attributes: true, attributeFilter: ['class'] }); });

  // Keep the breadcrumb right if the app renames a tab (personal profile)
  if (navList) new MutationObserver(updateCrumb).observe(navList, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });

  // ── 8. Cursor spotlight on surfaces ───────────────────────────────────────
  if (finePointer) {
    document.querySelectorAll('.telemetry-grid, .chart-panel, .panel-card, .gov-card').forEach(function (n) {
      n.classList.add('spot');
    });
    document.addEventListener('pointermove', function (e) {
      var target = e.target && e.target.closest ? e.target.closest('.spot') : null;
      if (!target) return;
      var r = target.getBoundingClientRect();
      target.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      target.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }, { passive: true });
  }

  // ── 9. Magnetic primary buttons ───────────────────────────────────────────
  if (animate && finePointer) {
    document.querySelectorAll('.btn-primary').forEach(function (btn) {
      var xTo = gsap.quickTo(btn, 'x', { duration: 0.5, ease: 'power3.out' });
      var yTo = gsap.quickTo(btn, 'y', { duration: 0.5, ease: 'power3.out' });
      btn.addEventListener('pointermove', function (e) {
        var r = btn.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * 0.22);
        yTo((e.clientY - (r.top + r.height / 2)) * 0.35);
      });
      btn.addEventListener('pointerleave', function () {
        gsap.to(btn, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.45)' });
      });
    });
  }

  // ── 10. Smooth colour crossfade when switching theme ──────────────────────
  var themeBtn = document.getElementById('btn-theme-toggle');
  if (themeBtn && !reduceMotion) {
    themeBtn.addEventListener('click', function () {
      root.classList.add('theme-fading');
      setTimeout(function () { root.classList.remove('theme-fading'); }, 450);
    }, true);
  }

  // ── Start ─────────────────────────────────────────────────────────────────
  updateCrumb();
  moveIndicator(true);
  playView(document.querySelector('.view-pane.active'));
  // Safety net: never leave content hidden
  setTimeout(revealAll, 2500);
})();
