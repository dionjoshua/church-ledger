/**
 * CHURCH LEDGER — MOTION LAYER (v4 "Bento / Dock")
 * Purely visual. It watches the page and animates it; it never reads or writes
 * ledger data and never calls the app's save/sync functions. If GSAP or Lenis
 * fail to load, the app keeps working without animation.
 *
 * Effects (vanilla re-creations of React Bits-style components):
 *  - Lenis smooth scrolling             - BlurText title reveal
 *  - Bento grid stagger entrance        - CountUp on the money figures
 *  - Sliding dock pill (active view)    - TiltedCard + light sheen on the hero
 *  - Cursor-following border glow       - Magnetic primary buttons
 *  - Top bar frosts on scroll           - Theme crossfade
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var gsap = window.gsap;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var animate = !!gsap && !reduceMotion;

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

  // Frost the top bar once content scrolls under it
  if (viewport) {
    viewport.addEventListener('scroll', function () {
      root.classList.toggle('is-scrolled', viewport.scrollTop > 8);
    }, { passive: true });
  }

  // ── Greeting ───────────────────────────────────────────────────────────────
  var greet = document.querySelector('[data-greeting]');
  if (greet) {
    var h = new Date().getHours();
    greet.textContent = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }

  // ── Title split into characters (BlurText) ─────────────────────────────────
  function splitTitle(el) {
    if (!el || el.getAttribute('data-split-done')) return;
    var text = el.textContent.trim();
    el.setAttribute('aria-label', text);
    el.textContent = '';
    Array.prototype.forEach.call(text, function (c) {
      var s = document.createElement('span');
      s.setAttribute('aria-hidden', 'true');
      if (c === ' ') { s.className = 'sp'; }
      else { s.className = 'ch'; s.textContent = c; }
      el.appendChild(s);
    });
    el.setAttribute('data-split-done', '1');
  }

  // ── View entrance choreography ─────────────────────────────────────────────
  function visible(list) {
    return Array.prototype.filter.call(list, function (n) { return n.offsetParent !== null; });
  }

  function playView(pane) {
    if (!pane) return;
    if (!animate) { revealAll(); return; }

    var header = pane.querySelector('.view-header');
    var title = pane.querySelector('[data-split]');
    splitTitle(title);

    var tl = gsap.timeline({ defaults: { ease: 'expo.out' }, onComplete: revealAll });
    if (header) gsap.set(header, { opacity: 1 });

    if (title) {
      tl.fromTo(title.querySelectorAll('.ch'),
        { opacity: 0, yPercent: 35, filter: 'blur(14px)' },
        { opacity: 1, yPercent: 0, filter: 'blur(0px)', duration: 1, stagger: 0.035, clearProps: 'filter' }, 0);
    }

    var lead = visible(pane.querySelectorAll('.kicker, .view-header .header-actions, .view-header > .btn'));
    if (lead.length) tl.fromTo(lead, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.9, stagger: 0.06 }, 0.1);

    var bento = visible(pane.querySelectorAll('.telemetry-card'));
    if (bento.length) {
      tl.fromTo(bento,
        { opacity: 0, y: 40, scale: 0.94 },
        { opacity: 1, y: 0, scale: 1, duration: 1.2, stagger: { each: 0.08, from: 'start' }, clearProps: 'transform' }, 0.15);
    }

    var rest = visible(pane.querySelectorAll('.toolbar, .tile'));
    if (rest.length) {
      tl.fromTo(rest,
        { opacity: 0, y: 34 },
        { opacity: 1, y: 0, duration: 1.1, stagger: 0.08, clearProps: 'transform' }, bento.length ? 0.4 : 0.18);
    }
    revealAll();
  }

  // ── CountUp on the money figures ───────────────────────────────────────────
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
    var shown = 0, lastWritten = null, tween = null;
    function write(v) { lastWritten = money.format(v); el.textContent = lastWritten; }
    new MutationObserver(function () {
      var current = el.textContent;
      if (current === lastWritten) return;            // our own write
      var target = parseMoney(current);
      if (target === null) return;
      if (!animate || target === shown) { shown = target; lastWritten = current; return; }
      var from = shown;
      shown = target;
      if (tween) tween.kill();
      var obj = { v: from };
      write(from);
      tween = gsap.to(obj, {
        v: target, duration: 1.8, ease: 'expo.out',
        onUpdate: function () { write(obj.v); },
        onComplete: function () { write(target); }
      });
    }).observe(el, { childList: true, characterData: true, subtree: true });
  });

  // ── Dock: sliding pill behind the active view ──────────────────────────────
  var dock = document.querySelector('.dock');
  var navList = document.querySelector('.nav-list');
  var pill = document.querySelector('.nav-indicator');
  var pillReady = false;
  function movePill(immediate) {
    if (!navList || !pill) return;
    var active = navList.querySelector('.nav-item.active');
    if (!active || active.offsetParent === null) { pill.style.opacity = '0'; return; }
    var props = { x: active.offsetLeft, width: active.offsetWidth, opacity: 1 };
    if (gsap) {
      if (immediate || !pillReady || reduceMotion) gsap.set(pill, props);
      else gsap.to(pill, Object.assign({ duration: 0.7, ease: 'elastic.out(1, 0.75)' }, props));
    } else {
      pill.style.transform = 'translateX(' + props.x + 'px)';
      pill.style.width = props.width + 'px';
      pill.style.opacity = '1';
    }
    pillReady = true;
  }
  if (navList && pill) {
    root.classList.add('has-indicator');
    new MutationObserver(function () { movePill(false); })
      .observe(navList, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'] });
    window.addEventListener('resize', function () { movePill(true); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { movePill(true); });
  }

  // ── Watch for view switches made by the app ────────────────────────────────
  var panes = document.querySelectorAll('.view-pane');
  var wasActive = new Map();
  panes.forEach(function (p) { wasActive.set(p, p.classList.contains('active')); });
  var paneObserver = new MutationObserver(function () {
    panes.forEach(function (p) {
      var now = p.classList.contains('active');
      if (now && !wasActive.get(p)) { scrollToTop(); playView(p); }
      wasActive.set(p, now);
    });
  });
  panes.forEach(function (p) { paneObserver.observe(p, { attributes: true, attributeFilter: ['class'] }); });

  // ── Pointer effects ────────────────────────────────────────────────────────
  if (finePointer) {
    // Border glow that follows the cursor
    document.querySelectorAll('.tile, .telemetry-card.stat').forEach(function (n) { n.classList.add('glow'); });
    document.addEventListener('pointermove', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('.glow, .hero-card') : null;
      if (!t) return;
      var r = t.getBoundingClientRect();
      t.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      t.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }, { passive: true });
  }

  if (animate && finePointer) {
    // Hero "bank card" tilts toward the cursor
    var hero = document.querySelector('.hero-card');
    if (hero) {
      var rx = gsap.quickTo(hero, 'rotationX', { duration: 0.8, ease: 'power3.out' });
      var ry = gsap.quickTo(hero, 'rotationY', { duration: 0.8, ease: 'power3.out' });
      gsap.set(hero, { transformPerspective: 1400 });
      hero.addEventListener('pointermove', function (e) {
        var r = hero.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        ry(px * 7);
        rx(-py * 7);
      });
      hero.addEventListener('pointerleave', function () { rx(0); ry(0); });
    }

    // Magnetic primary buttons
    document.querySelectorAll('.btn-primary').forEach(function (btn) {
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

  // ── Theme crossfade ────────────────────────────────────────────────────────
  var themeBtn = document.getElementById('btn-theme-toggle');
  if (themeBtn && !reduceMotion) {
    themeBtn.addEventListener('click', function () {
      root.classList.add('theme-fading');
      setTimeout(function () { root.classList.remove('theme-fading'); }, 500);
    }, true);
  }

  // Close the devices popover when clicking elsewhere
  document.addEventListener('click', function (e) {
    var pop = document.querySelector('.devices-pop[open]');
    if (pop && !pop.contains(e.target)) pop.removeAttribute('open');
  });

  // ── Start ──────────────────────────────────────────────────────────────────
  movePill(true);
  if (animate && dock) {
    gsap.fromTo(dock, { y: 90, opacity: 0 }, { y: 0, opacity: 1, duration: 1.3, delay: 0.35, ease: 'expo.out', clearProps: 'transform' });
  }
  playView(document.querySelector('.view-pane.active'));
  setTimeout(revealAll, 2500);   // safety net: never leave content hidden
})();
