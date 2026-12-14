/**
 * CHURCH LEDGER: MICRO-INTERACTIONS ("Alive" layer, sits on top of ui-motion.js)
 * Purely visual. It watches the page and plays; it never reads or writes ledger
 * data and never calls the app's save functions. Nothing on screen is hidden
 * while waiting for an animation, so if this file fails the app is unaffected.
 *
 *  Living artwork   each page's header art is a small moving scene; tap it
 *  Titles           letters lean away from a finger or cursor and wave on tap
 *  Touch            ink spreads from the touch point, controls squash and spring
 *  Light            tiles catch a soft light that follows the pointer
 *  Money            figures count, changed cells flash, rent received throws confetti
 *                   cut from the header shapes
 *  Pages            months and tabs slide the way you step; rows rise as you scroll
 *  Popups           grow from the button you pressed; swipe down to close on phones
 *  Calendar, chart  stays draw themselves; drag along the chart to read it
 */
(function () {
  'use strict';

  var gsap = window.gsap;
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!gsap || calm || !Element.prototype.animate) return;

  var root = document.documentElement;
  var viewport = document.querySelector('.app-main-viewport');
  root.classList.add('is-alive');

  // ── Shared tools ───────────────────────────────────────────────────────────
  var SPRING = 'linear(0, 0.009, 0.035 2.1%, 0.141, 0.281 6.7%, 0.723 12.9%, 0.938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, 0.991, 0.977 51%, 0.974 53.8%, 0.975 57.1%, 0.997 69.8%, 1.003 76.9%, 1.004 83.8%, 1)';
  if (!(window.CSS && CSS.supports && CSS.supports('animation-timing-function', 'linear(0, 1)'))) SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
  var OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
  var SWIFT = 'cubic-bezier(0.76, 0, 0.24, 1)';

  function play(el, frames, ms, ease, delay, fill) {
    if (!el || !el.isConnected) return null;
    try { return el.animate(frames, { duration: ms, easing: ease || OUT, delay: delay || 0, fill: fill || (delay ? 'backwards' : 'none') }); }
    catch (e) { return null; }
  }
  function all(sel, from) { return Array.prototype.slice.call((from || document).querySelectorAll(sel)); }
  function shown(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function css(name, el) { return getComputedStyle(el || document.body).getPropertyValue(name).trim(); }
  // A small tap you can feel, on phones that allow it
  function buzz(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {} }
  function safe(fn) { return function () { try { return fn.apply(this, arguments); } catch (e) { console.warn('animation skipped:', e); } }; }

  var last = { x: window.innerWidth / 2, y: window.innerHeight / 2, el: null, rect: null, time: 0 };

  // ── Confetti cut from the header shapes ────────────────────────────────────
  var canvas = null, ctx = null, bits = [], running = false, lastFrame = 0;
  function burst(x, y, count, power) {
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'alive-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
      ctx = canvas.getContext('2d');
    }
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(window.innerWidth * dpr) || canvas.height !== Math.round(window.innerHeight * dpr)) {
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var colours = ['#b8f15f', '#2f54ff', '#ff6b3a', '#ff9fc6', '#ffd034'];
    power = power || 1;
    for (var i = 0; i < count; i++) {
      var a = -Math.PI / 2 + rand(-1.15, 1.15), v = rand(260, 860) * power;
      bits.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: rand(7, 17), r: rand(0, 6.28), vr: rand(-9, 9), f: rand(0, 6.28), vf: rand(5, 13), shape: i % 4, c: colours[i % colours.length], life: rand(0.9, 1.6), t: 0 });
    }
    if (!running) { running = true; lastFrame = performance.now(); requestAnimationFrame(frame); }
  }
  function frame(now) {
    var dt = Math.min(0.034, (now - lastFrame) / 1000);
    lastFrame = now;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    bits = bits.filter(function (b) { return b.t < b.life; });
    bits.forEach(function (b) {
      b.t += dt; b.vy += 1500 * dt; b.vx *= 1 - 1.1 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; b.f += b.vf * dt;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (b.life - b.t) * 3);
      ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.scale(1, Math.cos(b.f));       // tumbling like paper
      ctx.fillStyle = b.c;
      var h = b.s / 2;
      ctx.beginPath();
      if (b.shape === 0) ctx.arc(0, 0, h, 0, 6.29);                                // coin (Overview)
      else if (b.shape === 1) round(-b.s, -h / 2, b.s * 2, h, h / 2);               // bar (Ledger)
      else if (b.shape === 2) round(-h, -h, b.s, b.s, h * 0.45);                    // window (Building)
      else { ctx.arc(0, 0, h, Math.PI, 0); ctx.lineTo(h, h); ctx.lineTo(-h, h); }   // arch (Governance)
      ctx.fill();
      ctx.restore();
    });
    if (bits.length) requestAnimationFrame(frame);
    else { running = false; ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); }
  }
  function round(x, y, w, h, r) { if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }

  // ── Living header artwork ──────────────────────────────────────────────────
  var scenes = {}, activePane = null, sceneTimer = null;
  var SVG = 'http://www.w3.org/2000/svg';
  function addShape(svg, tag, attrs, cls) {
    var n = document.createElementNS(SVG, tag);
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    n.setAttribute('class', cls || '');
    svg.appendChild(n);
    return n;
  }
  function makeScene(pane) {
    var svg = pane.querySelector('.band-art');
    if (!svg) return null;
    if (root.classList.contains('has-3d')) return { start: function () {}, stop: function () {}, tap: function () {} };   // ui-3d.js draws a real model instead
    var els = all('.art-el', svg), name = pane.id.replace('view-', ''), tweens = [], timers = [];
    function every(min, max, fn) {
      var id = { stop: false };
      (function next() { gsap.delayedCall(rand(min, max), function () { if (id.stop) return; if (visible()) fn(); next(); }); })();
      timers.push(id);
    }
    function visible() { return !document.hidden && viewport.scrollTop < 420 && !document.querySelector('.modal-backdrop.active'); }
    function keep(t) { tweens.push(t); return t; }
    var s = { start: function () {}, tap: function () {} };

    if (name === 'dashboard') {                       // rings breathe; a coin rolls around them
      var radii = els.map(function (e) { return +e.getAttribute('r'); });
      var coin = addShape(svg, 'circle', { cx: 300, cy: 62, r: 15 }, 'art-coin');
      var orbit = { a: -Math.PI / 2 };
      var place = function () { coin.setAttribute('cx', 300 + Math.cos(orbit.a) * 237); coin.setAttribute('cy', 300 + Math.sin(orbit.a) * 237); };
      s.start = function () {
        els.forEach(function (e, i) { keep(gsap.fromTo(e, { attr: { r: radii[i] } }, { attr: { r: radii[i] + 15 }, duration: 2.6, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: i * 0.32 })); });
        keep(gsap.to(orbit, { a: orbit.a + Math.PI * 2, duration: 18, ease: 'none', repeat: -1, onUpdate: place }));
        gsap.fromTo(coin, { opacity: 0 }, { opacity: 1, duration: 0.8 });
      };
      s.tap = function () {
        gsap.to(orbit, { a: '+=' + Math.PI * 2, duration: 1.6, ease: 'power3.out', onUpdate: place, overwrite: false });
        els.slice().reverse().forEach(function (e, i) { gsap.fromTo(e, { scale: 1 }, { scale: 1.16, duration: 0.22, delay: i * 0.07, yoyo: true, repeat: 1, ease: 'power2.out' }); });
      };
    } else if (name === 'grid') {                     // bars slide like entries being written
      var start = els.map(function (e) { return +e.getAttribute('x'); });
      var slide = function (e, x, d, ease, delay) { gsap.to(e, { attr: { x: x, width: 560 - x }, duration: d, ease: ease, delay: delay || 0, overwrite: 'auto' }); };
      s.start = function () { every(0.5, 1.1, function () { var i = Math.floor(Math.random() * els.length); slide(els[i], rand(40, 380), 1.1, 'elastic.out(1, 0.75)'); }); };
      s.tap = function () { els.forEach(function (e, i) { slide(e, 40, 0.45, 'expo.inOut', i * 0.05); gsap.delayedCall(0.6 + i * 0.05, function () { slide(e, start[i], 1.2, 'elastic.out(1, 0.6)'); }); }); };
    } else if (name === 'tenants') {                  // windows light up and go dark
      var flip = function (e) {
        e.classList.toggle('art-cut');
        gsap.to(e, { attr: { rx: Math.random() < 0.3 ? 80 : 36 }, duration: 0.7, ease: 'back.out(2)', overwrite: 'auto' });
      };
      s.start = function () { every(0.6, 1.4, function () { flip(els[Math.floor(Math.random() * els.length)]); }); };
      s.tap = function () { els.forEach(function (e, i) { gsap.delayedCall((Math.floor(i / 3) + i % 3) * 0.07, function () { flip(e); }); gsap.delayedCall(0.5 + (Math.floor(i / 3) + i % 3) * 0.07, function () { flip(e); }); }); };
    } else if (name === 'hotel') {                    // the moon waxes and wanes under twinkling stars
      var stars = els.slice(2), sky = [[90, 90, 9], [560, 80, 12], [480, 470, 10], [380, 330, 7], [540, 210, 8]].map(function (p) { return addShape(svg, 'circle', { cx: p[0], cy: p[1], r: p[2] }, 'art-star'); });
      var shoot = addShape(svg, 'line', { x1: 0, y1: 0, x2: 0, y2: 0 }, 'art-shoot');
      var comet = function () {
        var x = rand(250, 420), y = rand(20, 90), k = { a: 0, b: 0 };
        var draw = function () { shoot.setAttribute('x1', x + k.a * 260); shoot.setAttribute('y1', y + k.a * 190); shoot.setAttribute('x2', x + k.b * 260); shoot.setAttribute('y2', y + k.b * 190); };
        gsap.timeline({ onUpdate: draw }).set(shoot, { opacity: 1 }).to(k, { b: 1, duration: 0.5, ease: 'power2.in' }).to(k, { a: 1, duration: 0.45, ease: 'power2.out' }, 0.22).set(shoot, { opacity: 0 });
      };
      s.start = function () {
        keep(gsap.fromTo(els[1], { attr: { cx: 400, cy: 230 } }, { attr: { cx: 350, cy: 250 }, duration: 7, ease: 'sine.inOut', yoyo: true, repeat: -1 }));
        stars.concat(sky).forEach(function (e, i) { var r = +e.getAttribute('r'); keep(gsap.fromTo(e, { attr: { r: r } }, { attr: { r: r * 0.5 }, duration: rand(0.9, 1.9), delay: i * 0.2, ease: 'sine.inOut', yoyo: true, repeat: -1 })); });
        every(4, 8, comet);
      };
      s.tap = function () { comet(); gsap.delayedCall(0.18, comet); gsap.fromTo(els[0], { scale: 1 }, { scale: 1.07, duration: 0.25, yoyo: true, repeat: 1, ease: 'power2.out' }); };
    } else if (name === 'account') {                  // the pig breathes, and hops when tapped
      s.start = function () { keep(gsap.fromTo(els[0], { attr: { r: 230 } }, { attr: { r: 244 }, duration: 2.4, ease: 'sine.inOut', yoyo: true, repeat: -1 })); };
      s.tap = function () { els.forEach(function (e, i) { gsap.fromTo(e, { y: 0 }, { y: -34, duration: 0.2, delay: i * 0.03, yoyo: true, repeat: 1, ease: 'power2.out' }); }); };
    } else if (name === 'governance') {               // arches rise and settle, one inside the other
      s.start = function () { els.forEach(function (e, i) { keep(gsap.fromTo(e, { y: 0 }, { y: -16 - i * 9, duration: 2.8, delay: i * 0.35, ease: 'sine.inOut', yoyo: true, repeat: -1 })); }); };
      s.tap = function () { els.forEach(function (e, i) { gsap.fromTo(e, { scaleY: 1 }, { scaleY: 1.14, transformOrigin: '50% 100%', duration: 0.24, delay: i * 0.08, yoyo: true, repeat: 1, ease: 'power2.out' }); }); };
    }
    s.stop = function () { tweens.forEach(function (t) { t.pause(0).kill(); }); tweens = []; timers.forEach(function (t) { t.stop = true; }); timers = []; };
    return s;
  }

  // The header folds away as you scroll, and its art turns
  var scrollQueued = false;
  function onScroll() {
    scrollQueued = false;
    var band = activePane && activePane.querySelector('.band');
    if (!band) return;
    var p = Math.max(0, Math.min(1, viewport.scrollTop / (band.offsetHeight || 1)));
    if (band._p !== p) { band._p = p; band.style.setProperty('--p', p.toFixed(3)); }
  }
  viewport.addEventListener('scroll', function () { if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(function () { onScroll(); depth(); }); } }, { passive: true });

  // ── Depth below the header ─────────────────────────────────────────────────
  // Behind everything a coloured ground drifts; inside every tile shapes move at
  // their own pace as you scroll, and a tile rises to full size as it comes up.
  var ground = document.createElement('div');
  ground.className = 'ground'; ground.setAttribute('aria-hidden', 'true');
  ground.innerHTML = '<i></i><i></i><i></i>';
  document.body.appendChild(ground);
  function dress() {
    if (!activePane) return;
    all('.tile, .rent-card', activePane).forEach(function (t, i) {
      if (t.querySelector(':scope > .tile-art')) return;
      var art = document.createElement('div');
      art.className = 'tile-art v' + i % 3; art.setAttribute('aria-hidden', 'true');
      art.innerHTML = '<i></i><i></i><i></i>';
      t.appendChild(art);
    });
    depth();
  }
  function depth() {
    if (!activePane) return;
    var H = viewport.clientHeight || 1, top = viewport.getBoundingClientRect().top;
    ground.style.setProperty('--y', viewport.scrollTop.toFixed(0));
    // read every position first, then write, so the page is measured only once
    all('.tile, .rent-card', activePane).map(function (t) { return [t, t.offsetParent ? t.getBoundingClientRect() : null]; }).forEach(function (p) {
      var r = p[1];
      if (!r || r.bottom < top - 200 || r.top > top + H + 200) return;
      var mid = Math.max(-1, Math.min(1, ((r.top + r.bottom) / 2 - top) / H * 2 - 1)), rise = Math.max(0, Math.min(1, (top + H - r.top + 46) / (H * 0.24)));
      p[0].style.setProperty('--shift', mid.toFixed(3));
      p[0].style.setProperty('--in', (viewport.scrollTop < 4 ? 1 : rise).toFixed(3));
    });
  }

  // Tilting the phone or tablet moves the header, and shaking it shakes whatever is in there.
  // iPhones and iPads only allow this after a tap on a button, which every open toy offers
  var asks = window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function', allowed = !asks;
  window.clMotion = {
    needs: function () { return !!asks && !allowed; },
    ask: function () {
      var two = [DeviceOrientationEvent.requestPermission()];
      if (window.DeviceMotionEvent && DeviceMotionEvent.requestPermission) two.push(DeviceMotionEvent.requestPermission());
      return Promise.all(two).then(function (r) { if (r[0] === 'granted') allowed = true; return allowed; }, function () { return false; });
    }
  };
  if (window.DeviceOrientationEvent) startMotion();          // some browsers ask but share anyway, so always listen
  function startMotion() {
    var jolts = 0, lastJolt = 0, lastShake = 0, was = null;
    window.addEventListener('devicemotion', function (e) {
      var a = e.accelerationIncludingGravity, t = performance.now(); if (!a || a.x === null || document.hidden) return;
      if (was && Math.abs(a.x - was[0]) + Math.abs(a.y - was[1]) + Math.abs(a.z - was[2]) > 22 && t - lastJolt > 70) { jolts = t - lastJolt < 500 ? jolts + 1 : 1; lastJolt = t; if (jolts >= 4 && t - lastShake > 1800) { lastShake = t; jolts = 0; window.dispatchEvent(new CustomEvent('cl:shake')); } }
      was = [a.x, a.y, a.z];
    });
    var tilt = window.clTilt = { x: 0, y: 0 }, base = null;
    var gx = gsap.quickTo(tilt, 'x', { duration: 0.8, ease: 'power3.out', onUpdate: function () { if (activePane) { var b = activePane.querySelector('.band-art'); if (b) { b.style.setProperty('--gx', tilt.x.toFixed(1) + 'px'); b.style.setProperty('--gy', tilt.y.toFixed(1) + 'px'); } } } });
    var gy = gsap.quickTo(tilt, 'y', { duration: 0.8, ease: 'power3.out' });
    window.addEventListener('deviceorientation', function (e) {
      if (e.gamma === null) return; allowed = true; if (document.hidden || viewport.scrollTop > 420) return;
      if (!base) base = { g: e.gamma, b: e.beta };
      base.g += (e.gamma - base.g) * 0.01; base.b += (e.beta - base.b) * 0.01;       // settles to however it is held
      gx(Math.max(-26, Math.min(26, (e.gamma - base.g) * 1.3)));
      gy(Math.max(-20, Math.min(20, (e.beta - base.b) * 1.1)));
    });
  }

  // ── Titles: letters lean away from the pointer ─────────────────────────────
  all('.view-header.band').forEach(function (band) {
    var title = band.querySelector('[data-split]'), queued = null;
    function move(e) {
      if (!title || queued) return;
      queued = requestAnimationFrame(function () {
        queued = null;
        all('.ch', title).forEach(function (c) {
          var r = c.getBoundingClientRect(), d = Math.hypot(e.clientX - (r.left + r.width / 2), (e.clientY - (r.top + r.height / 2)) * 0.8);
          var k = Math.max(0, 1 - d / 190);
          gsap.to(c, { yPercent: -13 * k, fontStretch: (75 + 20 * k) + '%', duration: 0.35, ease: 'power3.out', overwrite: 'auto' });
        });
      });
    }
    function settle() {
      if (queued) { cancelAnimationFrame(queued); queued = null; }
      if (title) gsap.to(all('.ch', title), { yPercent: 0, fontStretch: '75%', duration: 1.1, ease: 'elastic.out(1, 0.45)', stagger: 0.02, overwrite: 'auto' });
    }
    band.addEventListener('pointermove', move);
    band.addEventListener('pointerleave', settle);
    band.addEventListener('pointercancel', settle);
  });
  all('.band').forEach(function (band) {
    band.addEventListener('click', safe(function (e) {
      if (e.target.closest('button, select, input, label, a, .bx-plan')) return;
      var pane = band.closest('.view-pane'), s = scenes[pane.id];
      if (s) s.tap();
      all('[data-split] .ch', band).forEach(function (c, i) { play(c, [{ translate: '0 0' }, { translate: '0 -16%' }, { translate: '0 0' }], 620, OUT, i * 38); });
      buzz(8);
    }));
  });

  // ── Arriving on a page ─────────────────────────────────────────────────────
  var enteringUntil = 0;
  window.addEventListener('cl:view', safe(function (e) {
    var pane = e.detail.pane, wait = e.detail.delay * 1000;
    if (activePane && scenes[activePane.id]) scenes[activePane.id].stop();
    clearTimeout(sceneTimer);
    activePane = pane;
    enteringUntil = performance.now() + 900;
    onScroll();
    if (!scenes[pane.id]) scenes[pane.id] = makeScene(pane);
    sceneTimer = setTimeout(safe(function () { if (activePane === pane && scenes[pane.id]) scenes[pane.id].start(); }), wait + 1500);
    risen = new WeakMap(); risenKeys = {};
    requestAnimationFrame(safe(function () {
      all('.view-title .ch', pane).forEach(function (c, i) { c.style.setProperty('--i', i); });
      pills(false);
      watchRows();
      dress();
      var host = pane.querySelector('.bld-root');
      if (host) { countAll(host, true, wait + 320); drawStays(host, wait + 420); remember(host); }
      if (pane.id === 'view-dashboard') setTimeout(dressChart, 60);
    }));
  }));

  // ── Rows rise as they scroll into view ─────────────────────────────────────
  // Nothing is hidden beforehand: a row starts moving the moment its edge appears.
  var risen = new WeakMap(), risenKeys = {};
  var riser = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    var n = 0;
    entries.forEach(function (en) {
      var el = en.target;
      riser.unobserve(el);
      if (!en.isIntersecting) { if (en.boundingClientRect.top > 0) riser.observe(el); else risen.set(el, 1); return; }
      var key = rowKey(el);
      if (risen.has(el) || (key && risenKeys[key])) return;
      risen.set(el, 1);
      if (key) risenKeys[key] = 1;
      if (performance.now() < enteringUntil || en.boundingClientRect.top < window.innerHeight * 0.5) return;
      play(el, [{ opacity: 0, transform: 'perspective(1100px) translateY(46px) rotateX(-22deg) scale(0.97)', transformOrigin: '50% 0' }, { opacity: 1, transform: 'perspective(1100px)', transformOrigin: '50% 0' }], 780, OUT, Math.min(n++, 6) * 55);
    });
  }, { root: viewport, rootMargin: '0px 0px 24px 0px' }) : null;
  function rowKey(el) {
    var d = el.getAttribute('data-date-key');
    if (d) return 'w' + d;
    if (el.classList.contains('month-bracket-row')) { var t = el.querySelector('.month-title'); return t ? 'm' + t.textContent : ''; }
    return el.getAttribute('data-key') || '';
  }
  function watchRows() {
    if (!riser) return;
    all('.view-pane.active .excel-grid > tbody > tr:not(.sub-ledger-row), .view-pane.active .roster-table > tbody > tr, .view-pane.active .settings-table > tbody > tr, .view-pane.active .bld-root > .tile, .view-pane.active .rent-card').forEach(function (r) {
      if (!risen.has(r)) riser.observe(r);
    });
  }

  // ── Figures count up and changed figures flash ─────────────────────────────
  var MONEY = /^(-?)LKR\s?([\d,]+\.\d{2})$/;
  function readMoney(t) { var m = t.replace(/ /g, ' ').trim().match(MONEY); return m ? parseFloat(m[2].replace(/,/g, '')) * (m[1] ? -1 : 1) : null; }
  function countTo(el, from, ms, delay) {
    var node = el.firstChild;
    if (!node || node.nodeType !== 3 || el.childNodes.length !== 1) return;
    var final = node.nodeValue, to = readMoney(final), o = { v: from };
    if (to === null || to === from) return;
    el.setAttribute('aria-label', final);
    // The last frame always restores the app's own text, exactly as it wrote it
    var end = function () { if (node.nodeValue !== final && node.isConnected) node.nodeValue = final; el.removeAttribute('aria-label'); };
    node.nodeValue = formatCurrency(from);
    gsap.to(o, { v: to, duration: ms / 1000, delay: (delay || 0) / 1000, ease: 'expo.out', onUpdate: function () { node.nodeValue = formatCurrency(o.v); }, onComplete: end, onInterrupt: end });
  }
  function countAll(host, fromZero, delay) {
    all('.bld-fig-value, .bld-balance', host).forEach(function (el, i) { if (fromZero) countTo(el, 0, 1200, (delay || 0) + i * 70); });
  }

  // ── Building and Hotel: compare each redraw with the last one ──────────────
  var memory = new Map();
  function context(host) {
    var t = host.querySelector('.bld-tabs .active'), s = host.querySelector('.bld-stepper > span');
    return (t ? t.textContent : '') + '|' + (s ? s.textContent : '');
  }
  function remember(host) {
    var top = host.getBoundingClientRect().top, snap = { context: context(host), money: {}, items: {}, badges: {} };
    all('.bld-fig, .bld-account, .bld-lines .bld-line:not(:has([data-path]))', host).forEach(function (f) {
      var v = f.querySelector('.bld-fig-value, .bld-balance, .bld-amount'), l = f.querySelector('.bld-fig-label, span:first-child');
      if (v && l) snap.money[l.textContent] = readMoney(v.getAttribute('aria-label') || v.textContent);
    });
    all('[data-path], tr[data-key], .cal-bar', host).forEach(function (n) {
      var el = n.matches('[data-path]') ? n.closest('.bld-line') : n, k = itemKey(n);
      if (el && k) snap.items[k] = { top: el.getBoundingClientRect().top - top, html: n.matches('[data-path]') ? el : null };
    });
    all('tr[data-key]', host).forEach(function (r) { var b = r.querySelector('.status-badge'); if (b) snap.badges[itemKey(r)] = b.textContent; });
    memory.set(host, snap);
  }
  function itemKey(n) { return n.matches('.cal-bar') ? 'c' + n.dataset.id : n.dataset.path ? 'p' + n.dataset.path : 'r' + n.dataset.key; }
  var stepDir = 0, removing = null;

  all('.bld-root').forEach(function (host) {
    new MutationObserver(safe(function (list) {
      // ink and flying copies are ours; only a redraw by the app counts
      if (!list.some(function (m) { return m.target === host; })) return;
      if (host.closest('.view-pane') !== activePane) return;
      var old = memory.get(host);
      pills(true);
      watchRows();
      dress();
      if (!old || performance.now() < enteringUntil) { remember(host); return; }

      if (old.context !== context(host)) {                    // another month, week or tab: slide that way
        var dir = stepDir || 1; stepDir = 0;
        var blocks = host.querySelector('.cal') && old.context.split('|')[0] === '' ? all('.cal .cal-head .cal-days > span, .cal-bar', host) : all(':scope > .tile, :scope > .bld-cols > .tile', host);
        blocks.filter(shown).forEach(function (b, i) { risen.set(b, 1); play(b, [{ opacity: 0, transform: 'translateX(' + dir * 70 + 'px)' }, { opacity: 1, transform: 'none' }], 620, OUT, Math.min(i, 12) * 28); });
        var label = host.querySelector('.bld-stepper > span');
        play(label, [{ opacity: 0, transform: 'translateX(' + dir * 26 + 'px)' }, { opacity: 1, transform: 'none' }], 450, OUT);
        all('.bld-fig, .bld-account', host).forEach(function (f) { var v = f.querySelector('.bld-fig-value, .bld-balance'), l = f.querySelector('.bld-fig-label'); if (v && l && typeof old.money[l.textContent] === 'number') countTo(v, old.money[l.textContent], 800); });
        remember(host);
        return;
      }

      var top = host.getBoundingClientRect().top, seen = {};
      all('[data-path], tr[data-key], .cal-bar', host).forEach(function (n) {
        var k = itemKey(n), el = n.matches('[data-path]') ? n.closest('.bld-line') : n, was = old.items[k];
        if (!el || seen[k]) return;
        seen[k] = 1; risen.set(el, 1);
        if (!was) {
          if (n.matches('.cal-bar')) play(el, [{ clipPath: 'inset(0 100% 0 0 round 12px)', transform: 'scaleY(0.6)' }, { clipPath: 'inset(0 0% 0 0 round 12px)', transform: 'none' }], 800, SPRING);
          else { play(el, [{ opacity: 0, transform: 'translateX(-40px)' }, { opacity: 1, transform: 'none' }], 650, OUT, 60); glow(el); }
        } else if (!n.matches('.cal-bar')) {                  // same item, new place: travel there
          var dy = was.top - (el.getBoundingClientRect().top - top);
          if (Math.abs(dy) > 2 && Math.abs(dy) < 900) play(el, [{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], 600, OUT);
        }
      });
      // A removed line drops away from where it was
      if (removing && !seen[removing.key]) dropGhost(removing);
      removing = null;

      all('.bld-fig, .bld-account, .bld-lines .bld-line:not(:has([data-path]))', host).forEach(function (f) {
        var v = f.querySelector('.bld-fig-value, .bld-balance, .bld-amount'), l = f.querySelector('.bld-fig-label, span:first-child');
        if (!v || !l) return;
        var before = old.money[l.textContent], now = readMoney(v.textContent);
        if (typeof before === 'number' && now !== null && before !== now) { countTo(v, before, 1100); play(v, [{ scale: 1 }, { scale: 1.09 }, { scale: 1 }], 700, SPRING); }
      });
      all('tr[data-key]', host).forEach(function (r) {
        var b = r.querySelector('.status-badge'), k = itemKey(r);
        if (b && old.badges[k] && old.badges[k] !== b.textContent) stamp(b, r);
      });
      setTimeout(function () { if (host.isConnected) remember(host); }, 30);
    })).observe(host, { childList: true });
  });
  function glow(el) { play(el, [{ backgroundColor: 'var(--brand-soft)' }, { backgroundColor: 'transparent' }], 1600, 'ease-out'); }
  function stamp(badge, row) {
    play(badge, [{ transform: 'scale(2.1) rotate(-14deg)', opacity: 0 }, { transform: 'scale(0.92) rotate(2deg)', opacity: 1, offset: 0.45 }, { transform: 'none' }], 620, OUT, 160);
    glow(row);
    if (/^(Paid|Staying)$/.test(badge.textContent)) setTimeout(function () { var r = badge.getBoundingClientRect(); if (r.width) burst(r.left + r.width / 2, r.top, 26, 0.7); buzz([12, 40, 18]); }, 380);
  }
  function dropGhost(g) {
    document.body.appendChild(g.node);
    var a = play(g.node, [{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'translateX(14px) rotate(1deg)', offset: 0.25 }, { opacity: 0, transform: 'translate(60px, 120px) rotate(7deg)' }], 620, 'cubic-bezier(0.5, 0, 0.9, 0.5)');
    if (a) a.onfinish = function () { g.node.remove(); }; else g.node.remove();
  }
  function drawStays(host, delay) {
    all('.cal-bar', host).forEach(function (b, i) { play(b, [{ clipPath: 'inset(0 100% 0 0 round 12px)' }, { clipPath: 'inset(0 0% 0 0 round 12px)' }], 900, OUT, (delay || 0) + Math.min(i, 14) * 70); });
  }

  // ── Sliding highlight behind the chosen tab ────────────────────────────────
  var pillPos = {};
  function pills(slide) {
    all('.bld-tabs, .sub-ledger-tabs, .modal-backdrop.active .flow-switch-container').forEach(function (box) {
      var on = box.querySelector('.active');
      if (!on || !box.offsetWidth) return;
      var key = box.className + (box.closest('.sub-ledger-row') ? box.closest('.sub-ledger-row').previousElementSibling.getAttribute('data-date-key') : box.closest('.modal-backdrop') ? 'modal' : 'page');
      var to = { x: on.offsetLeft, w: on.offsetWidth, y: on.offsetTop, h: on.offsetHeight }, from = box._pill || pillPos[key], mark = box.querySelector(':scope > .pill-mark');
      if (!mark) { mark = document.createElement('span'); mark.className = 'pill-mark'; mark.setAttribute('aria-hidden', 'true'); box.appendChild(mark); box.classList.add('has-pill'); }
      mark.style.cssText = 'left:' + to.x + 'px;top:' + to.y + 'px;width:' + to.w + 'px;height:' + to.h + 'px';
      if (slide && from && from.x !== to.x) play(mark, [{ left: from.x + 'px', width: from.w + 'px' }, { left: Math.min(from.x, to.x) + 'px', width: Math.abs(from.x - to.x) + (from.x > to.x ? from.w : to.w) + 'px', offset: 0.4 }, { left: to.x + 'px', width: to.w + 'px' }], 480, OUT);
      box._pill = pillPos[key] = to;
    });
  }
  window.addEventListener('resize', function () { pills(false); });

  // ── Touch: ink, squash and spring ──────────────────────────────────────────
  var PRESS = '.btn, .icon-pill, .nav-item, .flow-tab, .sub-tab-btn, .cal-cell, .cal-bar, .cal-room, .row-expander, .modal-close-btn, .btn-add-payment, .panel-btn, .profile-pill, .select-pill, .month-chip, .rent-dot, .telemetry-card.stat';
  var INK = '.btn, .icon-pill, .nav-item, .flow-tab, .sub-tab-btn, .cal-cell, .cal-bar, .btn-add-payment, .panel-btn';
  document.addEventListener('pointerdown', safe(function (e) {
    last.x = e.clientX; last.y = e.clientY; last.time = performance.now();
    var el = e.target.closest ? e.target.closest(PRESS) : null;
    last.el = el; last.rect = el ? el.getBoundingClientRect() : null;
    light(e);
    if (!el || el.disabled) return;
    if (el.matches(INK)) {
      var r = last.rect, size = 2 * Math.hypot(Math.max(e.clientX - r.left, r.right - e.clientX), Math.max(e.clientY - r.top, r.bottom - e.clientY));
      var clip = document.createElement('span'), ink = document.createElement('span');
      clip.className = 'ink-clip'; ink.className = 'ink'; clip.setAttribute('aria-hidden', 'true');
      ink.style.cssText = 'width:' + size + 'px;height:' + size + 'px;left:' + (e.clientX - r.left - size / 2) + 'px;top:' + (e.clientY - r.top - size / 2) + 'px';
      clip.appendChild(ink); el.appendChild(clip);
      var a = play(ink, [{ transform: 'scale(0)', opacity: 0.3 }, { transform: 'scale(1)', opacity: 0.16, offset: 0.6 }, { transform: 'scale(1)', opacity: 0 }], 720, OUT);
      if (a) a.onfinish = function () { clip.remove(); }; else clip.remove();
    }
    el._held = play(el, [{ scale: 1 }, { scale: el.offsetWidth > 260 ? 0.985 : 0.93 }], 140, OUT, 0, 'forwards');
    var up = function () {
      ['pointerup', 'pointercancel'].forEach(function (n) { window.removeEventListener(n, up, true); });
      if (el._held) { el._held.cancel(); el._held = null; }
      play(el, [{ scale: el.offsetWidth > 260 ? 0.985 : 0.93 }, { scale: 1 }], 620, SPRING);
    };
    ['pointerup', 'pointercancel'].forEach(function (n) { window.addEventListener(n, up, true); });
  }), true);

  // ── A light that follows the pointer across tiles ──────────────────────────
  var lit = null, TILTS = '.telemetry-card.stat, .rent-card, .fixed-reserves';
  function light(e) {
    var t = e.target.closest ? e.target.closest('.rent-card, .fixed-reserves, .tile, .telemetry-card.stat, .modal-card') : null;
    if (lit && lit !== t) lit.classList.remove('is-lit');
    lit = t;
    if (!t) return;
    var r = t.getBoundingClientRect();
    t.style.setProperty('--mx', (e.clientX - r.left).toFixed(0) + 'px');
    t.style.setProperty('--my', (e.clientY - r.top).toFixed(0) + 'px');
    t.classList.add('is-lit');
    if (t.matches(TILTS)) {                                   // cards also tilt in space
      t.style.setProperty('--ry', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(3));
      t.style.setProperty('--rx', (1 - (e.clientY - r.top) / r.height * 2).toFixed(3));
    }
  }
  var lightQueued = false;
  document.addEventListener('pointermove', function (e) {
    if (lightQueued) return;
    lightQueued = true;
    requestAnimationFrame(function () { lightQueued = false; light(e); });
  }, { passive: true });
  function dim() { if (lit) { lit.classList.remove('is-lit'); if (lit.matches(TILTS)) { lit.style.setProperty('--rx', 0); lit.style.setProperty('--ry', 0); } lit = null; } }
  document.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') setTimeout(dim, 260); });
  // Without a mouse, the tile in the middle of the screen lights up while scrolling
  if (window.matchMedia('(hover: none)').matches) {
    var glowQueued = false, glowing = null;
    viewport.addEventListener('scroll', function () {
      if (glowQueued) return; glowQueued = true;
      requestAnimationFrame(function () {
        glowQueued = false; var mid = window.innerHeight * 0.48, best = null, off = 130;
        all('.view-pane.active .rent-card, .view-pane.active .fixed-reserves, .view-pane.active .tile, .view-pane.active .telemetry-card.stat').forEach(function (t) { var r = t.getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - mid); if (r.height < window.innerHeight * 0.7 && d < off) { off = d; best = t; } });
        if (best === glowing) { if (best) { best.style.setProperty('--my', (mid - best.getBoundingClientRect().top).toFixed(0) + 'px'); } return; }
        if (glowing) glowing.classList.remove('is-lit'); glowing = best;
        if (best) { best.style.setProperty('--mx', '50%'); best.classList.add('is-lit'); if (best.matches('.telemetry-card.stat')) play(best, [{ scale: '1' }, { scale: '1.018' }, { scale: '1' }], 520, OUT, 0); }
      });
    }, { passive: true });
  }
  document.addEventListener('pointercancel', dim);
  document.addEventListener('pointerout', function (e) { var t = e.target.closest && e.target.closest(TILTS); if (t && !t.contains(e.relatedTarget)) { t.style.setProperty('--rx', 0); t.style.setProperty('--ry', 0); } });

  // ── Popups grow from the button that opened them ───────────────────────────
  all('.modal-backdrop').forEach(function (back) {
    var card = back.querySelector('.modal-card'), body = back.querySelector('.modal-body'), open = back.classList.contains('active'), height = 0;
    if (!card || !body) return;
    var phone = function () { return window.innerWidth <= 760; };
    var parts = function () { return all('.form-group, .bld-hint, .payments-summary, .bld-acts-row, .bld-line, .bld-sub, .bld-copy, .bld-total, .modal-actions, .flow-switch-container, .payments-ledger-container', body).filter(function (n) { return n.offsetParent && !n.parentElement.closest('.payments-ledger-container'); }).slice(0, 16); };
    function enter() {
      var r = card.getBoundingClientRect(), fresh = performance.now() - last.time < 1200;
      if (phone()) play(card, [{ transform: 'perspective(1200px) translateY(100%) rotateX(-38deg)' }, { transform: 'perspective(1200px)' }], 780, 'cubic-bezier(0.16, 1.12, 0.3, 1)');
      else if (fresh) {
        var cx = card.offsetLeft + card.offsetWidth / 2, cy = card.offsetTop + card.offsetHeight / 2;
        play(card, [{ transform: 'perspective(1200px) translate(' + (last.x - cx) * 0.85 + 'px,' + (last.y - cy) * 0.85 + 'px) rotateX(' + (last.y > cy ? -60 : 60) + 'deg) rotateY(' + (last.x > cx ? 50 : -50) + 'deg) scale(0.12)', opacity: 0, borderRadius: '120px' }, { opacity: 1, offset: 0.3 }, { transform: 'perspective(1200px)', opacity: 1 }], 820, SPRING);
      }
      parts().forEach(function (n, i) { play(n, [{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], 560, OUT, 130 + i * 38); });
      height = card.offsetHeight;
      pills(false);
    }
    new MutationObserver(safe(function () {
      var now = back.classList.contains('active');
      if (now === open) return;
      open = now;
      if (now) enter();
    })).observe(back, { attributes: true, attributeFilter: ['class'] });

    // Going from one popup screen to the next: the card grows or shrinks to fit
    if (back.id === 'modal-building' || back.id === 'modal-rent') new MutationObserver(safe(function (list) {
      if (!open || !back.classList.contains('active') || !list.some(function (m) { return m.target === body; })) return;
      var h = card.offsetHeight;
      if (height && Math.abs(h - height) > 4) play(card, [{ height: height + 'px', overflow: 'hidden' }, { height: h + 'px', overflow: 'hidden' }], 460, OUT);
      parts().forEach(function (n, i) { play(n, [{ opacity: 0, transform: 'translateX(34px)' }, { opacity: 1, transform: 'none' }], 480, OUT, i * 28); });
      play(back.querySelector('.modal-title'), [{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], 480, OUT);
      height = h;
    })).observe(body, { childList: true });

    // A refused entry shakes its head
    body.addEventListener('invalid', function () { shake(card); }, true);
    new MutationObserver(safe(function (list) {
      list.forEach(function (m) {
        var t = m.target.nodeType === 3 ? m.target.parentElement : m.target;
        if (!t || !t.matches) return;
        if (t.matches('.bld-error') && t.textContent) shake(card);
        else if (t.matches('.bld-total')) play(t, [{ scale: 1 }, { scale: 1.025 }, { scale: 1 }], 380, SPRING);
      });
    })).observe(body, { childList: true, characterData: true, subtree: true });

    // Phones: pull the sheet down to close it
    var head = back.querySelector('.modal-header'), startY = null, dy = 0, t0 = 0;
    head.addEventListener('pointerdown', function (e) { if (!phone() || e.target.closest('button')) return; startY = e.clientY; dy = 0; t0 = performance.now(); try { head.setPointerCapture(e.pointerId); } catch (x) {} });
    head.addEventListener('pointermove', function (e) {
      if (startY === null) return;
      dy = e.clientY - startY;
      card.style.translate = '0 ' + (dy > 0 ? dy : dy * 0.12) + 'px';
    });
    var release = function () {
      if (startY === null) return;
      var speed = dy / Math.max(1, performance.now() - t0), from = dy > 0 ? dy : dy * 0.12;
      startY = null;
      card.style.translate = '';
      if (dy > 150 || (dy > 50 && speed > 0.7)) {
        buzz(10);
        var a = play(card, [{ translate: '0 ' + from + 'px' }, { translate: '0 110%' }], 240, 'ease-in', 0, 'forwards');
        var shut = function () { back.querySelector('.modal-close-btn').click(); setTimeout(function () { if (a) a.cancel(); }, 380); };
        if (a) a.onfinish = shut; else shut();
      } else play(card, [{ translate: '0 ' + from + 'px' }, { translate: '0 0' }], 520, SPRING);
    };
    head.addEventListener('pointerup', release);
    head.addEventListener('pointercancel', release);
  });
  var shaken = 0;
  function shake(card) {
    if (performance.now() - shaken < 300) return;
    shaken = performance.now();
    play(card, [{ translate: '0' }, { translate: '-11px' }, { translate: '9px' }, { translate: '-6px' }, { translate: '4px' }, { translate: '0' }], 420, 'ease-out');
    buzz([18, 40, 18]);
  }

  // ── Saving: the logo's windows light in turn ───────────────────────────────
  var blinked = 0;
  function blink() {
    if (performance.now() - blinked < 700) return;
    blinked = performance.now();
    all('.brand-mark .pane').forEach(function (p, i) { play(p, [{ opacity: 1 }, { opacity: 0.15 }, { opacity: 1 }], 460, 'ease-in-out', [0, 1, 3, 2][i] * 90); });
    play(document.querySelector('#live-cloud-badge span'), [{ boxShadow: '0 0 0 0 var(--pos)' }, { boxShadow: '0 0 0 12px transparent' }], 900, OUT);
  }
  window.addEventListener('cl:save', blink);
  window.addEventListener('cl:building-save', safe(function (e) {
    blink();
    var gain = (e.detail || []).some(function (c) {
      var p = c[0].split('/')[0], v = c[1];
      return v && ((p === 'rents') || (p === 'bookingPays' && v.amount > 0) || (p === 'deposits' && v.kind === 'in') || (p === 'entries' && v.kind === 'income'));
    });
    if (gain) { burst(last.x, last.y, 54, 1); buzz([10, 30, 22]); } else buzz(12);
  }));
  var brand = document.querySelector('.brand');
  if (brand) brand.addEventListener('pointerenter', function () { blinked = 0; blink(); });

  // Download, upload and export icons act out what they do
  [['btn-backup', 8], ['btn-import', -8]].forEach(function (b) {
    var el = document.getElementById(b[0]);
    if (el) el.addEventListener('click', function () { play(el.querySelector('svg'), [{ transform: 'none' }, { transform: 'translateY(' + b[1] * 2.6 + 'px)', opacity: 0, offset: 0.4 }, { transform: 'translateY(' + -b[1] * 2.6 + 'px)', opacity: 0, offset: 0.41 }, { transform: 'none', opacity: 1 }], 620, SWIFT); });
  });
  var exportBtn = document.getElementById('btn-export');
  if (exportBtn) exportBtn.addEventListener('click', function () { play(exportBtn.querySelector('.arrow'), [{ transform: 'none' }, { transform: 'translate(22px, -22px)', opacity: 0, offset: 0.45 }, { transform: 'translate(-22px, 22px)', opacity: 0, offset: 0.46 }, { transform: 'none', opacity: 1 }], 650, SWIFT); });

  // ── The Ledger ─────────────────────────────────────────────────────────────
  var grid = document.getElementById('grid-body'), cells = {}, opened = null, letThrough = false;
  function gridSnapshot() {
    var snap = {};
    all('tr[data-date-key]', grid).forEach(function (tr) {
      var key = tr.getAttribute('data-date-key'), tds = tr.cells;
      for (var i = 2; i < tds.length - 1; i++) if (!tds[i].querySelector('input')) snap[key + '|' + i] = tds[i].textContent;
    });
    return snap;
  }
  function amount(t) { return parseFloat(String(t).replace(/,/g, '')) || 0; }
  var gridQueued = false;
  function gridChanged() {
    gridQueued = false;
    if (!activePane || activePane.id !== 'view-grid') { cells = {}; return; }
    watchRows();
    pills(true);
    var now = gridSnapshot(), had = Object.keys(cells).length, n = 0;
    if (had) all('tr[data-date-key]', grid).forEach(function (tr) {
      var key = tr.getAttribute('data-date-key'), changed = [];
      for (var i = 2; i < tr.cells.length - 1; i++) { var k = key + '|' + i; if (k in cells && k in now && cells[k] !== now[k]) changed.push(i); }
      if (!changed.length || !shown(tr)) return;
      changed.forEach(function (i) {                          // a change runs down the balances like a wave
        var up = amount(now[key + '|' + i]) >= amount(cells[key + '|' + i]);
        play(tr.cells[i], [{ backgroundColor: up ? 'var(--pos-soft)' : 'var(--neg-soft)', transform: 'translateY(' + (up ? 9 : -9) + 'px)', opacity: 0.25 }, { backgroundColor: up ? 'var(--pos-soft)' : 'var(--neg-soft)', transform: 'none', opacity: 1, offset: 0.35 }, { backgroundColor: 'transparent', transform: 'none', opacity: 1 }], 1250, OUT, Math.min(n, 14) * 55);
      });
      n++;
    });
    cells = now;

    if (opened) {
      var row = grid.querySelector('tr[data-date-key="' + opened + '"]'), sub = row && row.nextElementSibling;
      opened = null;
      if (sub && sub.classList.contains('sub-ledger-row')) {
        var box = sub.querySelector('.sub-ledger-container');
        play(box, [{ clipPath: 'inset(0 0 100% 0)', transform: 'translateY(-18px)' }, { clipPath: 'inset(0 0 0% 0)', transform: 'none' }], 620, OUT);
        all('.sub-ledger-tabs, .sub-panel, .collections-col-left, .collections-col-right, .footer-stat, .sub-outgoings-table', box).slice(0, 14).forEach(function (p, i) { play(p, [{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], 560, OUT, 120 + i * 45); });
        play(row.querySelector('.row-expander'), [{ transform: 'rotate(0deg) scale(0.8)' }, { transform: 'rotate(90deg) scale(1)' }], 560, SPRING);
      }
    }

  }
  if (grid) {
    new MutationObserver(function () { if (!gridQueued) { gridQueued = true; requestAnimationFrame(safe(gridChanged)); } }).observe(grid, { childList: true, subtree: true });
    document.addEventListener('click', function (e) {
      var x = e.target.closest ? e.target.closest('.row-expander') : null;
      if (!x || !grid.contains(x) || letThrough) return;
      var row = x.closest('tr[data-date-key]'), sub = row.nextElementSibling;
      if (!row.classList.contains('expanded')) { opened = row.getAttribute('data-date-key'); buzz(8); return; }
      var box = sub && sub.querySelector('.sub-ledger-container');
      if (!box) return;                                       // fold it up first, then let the app remove it
      e.stopPropagation(); e.preventDefault();
      if (box._folding) return;
      box._folding = true;
      var shut = function () { letThrough = true; try { x.click(); } finally { letThrough = false; } };
      play(x, [{ transform: 'rotate(90deg)' }, { transform: 'rotate(0deg)' }], 260, OUT, 0, 'forwards');
      var a = play(box, [{ clipPath: 'inset(0 0 0% 0)', opacity: 1, height: box.offsetHeight + 'px', overflow: 'hidden' }, { clipPath: 'inset(0 0 100% 0)', opacity: 0, height: '0px', paddingTop: 0, paddingBottom: 0, overflow: 'hidden' }], 300, SWIFT, 0, 'forwards');
      if (a) a.onfinish = shut; else shut();
    }, true);
  }

  // ── Clicks that other effects need to know about ───────────────────────────
  document.addEventListener('click', safe(function (e) {
    var el = e.target.closest ? e.target.closest('[data-act], .sub-tab-btn, .flow-tab') : null;
    if (!el) return;
    var act = el.dataset.act;
    if (act === 'month' || act === 'cal') stepDir = +el.dataset.n;
    else if (act === 'cal-today') stepDir = -1;
    else if (act === 'tab') { var on = el.parentElement.querySelector('.active'); stepDir = on && on.offsetLeft > el.offsetLeft ? -1 : 1; }
    else if (act === 'remove-line') {
      var line = el.closest('.bld-line'), host = el.closest('.bld-root');
      if (host && line) {
        var r = line.getBoundingClientRect(), g = line.cloneNode(true);
        g.className += ' line-ghost';
        g.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
        removing = { key: 'p' + el.dataset.path, node: g };
      }
    }
    if (el.matches('.sub-tab-btn, .flow-tab') && !act) requestAnimationFrame(function () { pills(true); });
  }), true);

  // Swipe sideways to change week on the calendar or month on the Building page
  var swipe = null;
  viewport.addEventListener('touchstart', function (e) {
    var zone = e.touches.length === 1 && e.target.closest ? e.target.closest('.cal, .bld-figs, .bld-bar') : null;
    swipe = zone ? { x: e.touches[0].clientX, y: e.touches[0].clientY, zone: zone } : null;
  }, { passive: true });
  viewport.addEventListener('touchend', function (e) {
    if (!swipe) return;
    var t = e.changedTouches[0], dx = t.clientX - swipe.x, dy = t.clientY - swipe.y, zone = swipe.zone;
    swipe = null;
    if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * 0.5) return;
    var host = zone.closest('.bld-root'), b = host && host.querySelector('.bld-stepper [data-n="' + (dx < 0 ? 1 : -1) + '"]');
    if (zone.closest('#hotel-root') && !zone.matches('.cal')) return;
    if (b) { buzz(8); b.click(); }
  }, { passive: true });

  // The calendar column under the pointer lights its date
  document.addEventListener('pointerover', function (e) {
    var c = e.target.closest ? e.target.closest('.cal-cell') : null, cal = c && c.closest('.cal');
    all('.cal-head .is-over').forEach(function (n) { n.classList.remove('is-over'); });
    if (!cal) return;
    var h = cal.querySelectorAll('.cal-head .cal-days > span')[Array.prototype.indexOf.call(c.parentElement.children, c)];
    if (h) h.classList.add('is-over');
  });

  // ── The chart: a spark runs the line, and you can drag along it ────────────
  var svg = document.getElementById('dashboard-svg-chart'), spark = null;
  function dressChart() {
    if (!svg) return;
    var path = svg.querySelector('.chart-path-revenue');
    if (!path || svg.querySelector('.chart-spark')) return;
    if (spark) spark.kill();
    var d = path.getAttribute('d'), pts = d.match(/-?[\d.]+ -?[\d.]+/g) || [], axis = svg.querySelector('line.chart-axis-line:not([x1=""])'), bottom = +svg.getAttribute('height') - 45;
    if (pts.length > 1) {
      var defs = addShape(svg, 'defs', {});
      defs.innerHTML = '<linearGradient id="chart-fade" x1="0" y1="0" x2="0" y2="1"><stop class="fade-a" offset="0"/><stop class="fade-b" offset="1"/></linearGradient>';
      var area = addShape(svg, 'path', { d: d + ' L ' + pts[pts.length - 1].split(' ')[0] + ' ' + bottom + ' L ' + pts[0].split(' ')[0] + ' ' + bottom + ' Z' }, 'chart-area');
      svg.insertBefore(area, svg.firstChild);
      play(area, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }], 2200, OUT, 300);
    }
    var line = addShape(svg, 'line', { x1: 0, x2: 0, y1: 20, y2: bottom }, 'chart-cross');
    var dot = addShape(svg, 'circle', { r: 5, cx: -20, cy: -20 }, 'chart-spark'), len = path.getTotalLength(), o = { k: 0 };
    spark = gsap.to(o, { k: 1, duration: 4.5, ease: 'power1.inOut', repeat: -1, repeatDelay: 2.5, delay: 2.6, onUpdate: function () {
      if (!dot.isConnected) { spark.kill(); return; }
      if (viewport.scrollTop > 2000 || !activePane || activePane.id !== 'view-dashboard') return;
      var p = path.getPointAtLength(len * o.k);
      dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y); dot.style.opacity = o.k > 0.97 || o.k < 0.02 ? 0 : 1;
    } });
    svg._cross = line;
  }
  if (svg) {
    new MutationObserver(function (list) { if (list.some(function (m) { return Array.prototype.some.call(m.addedNodes, function (n) { return n.classList && n.classList.contains('chart-path-revenue'); }); })) requestAnimationFrame(safe(dressChart)); }).observe(svg, { childList: true });
    var near = null;
    var read = safe(function (e) {
      var dots = all('.chart-dot-revenue', svg), box = svg.getBoundingClientRect(), x = e.clientX - box.left, best = null, gap = 1e9;
      dots.forEach(function (c) { var g = Math.abs(+c.getAttribute('cx') - x); if (g < gap) { gap = g; best = c; } });
      if (!best) return;
      if (best !== near) {
        if (near) near.classList.remove('is-near');
        near = best; near.classList.add('is-near');
        if (svg._cross && svg._cross.isConnected) { gsap.to(svg._cross, { attr: { x1: best.getAttribute('cx'), x2: best.getAttribute('cx') }, duration: 0.25, ease: 'power3.out', overwrite: true }); svg._cross.classList.add('is-on'); }
        if (e.pointerType === 'touch') buzz(4);
      }
      var tip = document.getElementById('chart-tooltip'), cx = +best.getAttribute('cx') + box.left, left = cx + 190 > window.innerWidth ? cx - 195 : cx;
      best.dispatchEvent(new MouseEvent('mouseover', { clientX: left, clientY: Math.max(90, e.clientY - (e.pointerType === 'touch' ? 80 : 0)) }));
      if (tip) tip.classList.add('is-gliding');
    });
    var leave = function () {
      if (near) { near.classList.remove('is-near'); near.dispatchEvent(new MouseEvent('mouseout')); near = null; }
      if (svg._cross) svg._cross.classList.remove('is-on');
    };
    window.addEventListener('cl:view', leave);
    svg.addEventListener('pointermove', read);
    svg.addEventListener('pointerdown', read);
    svg.addEventListener('pointerleave', leave);
    svg.addEventListener('pointercancel', leave);
    svg.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') setTimeout(leave, 1400); });
  }

  // ── Opening card: the window becomes the logo in the top bar ───────────────
  var mark = document.querySelector('.intro-mark'), home = document.querySelector('.brand-mark');
  if (mark && home && root.classList.contains('has-intro')) {
    setTimeout(safe(function () {
      var a = mark.getBoundingClientRect(), b = home.getBoundingClientRect();
      if (!a.width || !b.width) return;
      var fly = mark.cloneNode(true);
      fly.setAttribute('class', 'intro-fly');
      fly.style.cssText = 'left:' + b.left + 'px;top:' + b.top + 'px;width:' + b.width + 'px;height:' + b.height + 'px';
      document.body.appendChild(fly);
      mark.style.visibility = 'hidden';
      home.style.visibility = 'hidden';
      var done = function () { home.style.visibility = ''; fly.remove(); blinked = 0; blink(); };
      var an = play(fly, [{ transform: 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px) scale(' + a.width / b.width + ')' }, { transform: 'none' }], 950, SWIFT);
      if (an) { an.onfinish = done; an.oncancel = done; } else done();
    }), 1300);
  }

  // ── Never still: something small is always happening ───────────────────────
  // Constant motion lives in style.css and ui-3d.js. On top of that, every second
  // or two one of these plays on the page you are looking at. They pause while
  // you type, while a popup is open and while the app is in the background.
  function few(sel, max) { return activePane ? all(sel, activePane).filter(shown).slice(0, max || 40) : []; }
  function wave(els, frames, ms, step, ease) { els.forEach(function (el, i) { play(el, frames, ms, ease || OUT, i * step); }); return els.length; }
  var HOP = [{ translate: '0 0' }, { translate: '0 -9px' }, { translate: '0 2px' }, { translate: '0 0' }];
  var moments = [
    function () { return wave(all('.nav-item:not(.active)').filter(shown), [{ translate: '0 0' }, { translate: '0 -8px' }, { translate: '0 0' }], 700, 85, SPRING); },
    function () { var b = document.querySelector('.brand-mark'); play(b, [{ transform: 'perspective(160px) rotateY(0deg)' }, { transform: 'perspective(160px) rotateY(360deg)' }], 1300, 'cubic-bezier(0.5, 0, 0.1, 1)'); blinked = 0; blink(); return 1; },
    function () { return wave(few('.view-title .ch'), [{ rotate: 'x 0deg' }, { rotate: 'x 360deg' }], 1100, 60, 'cubic-bezier(0.5, 0, 0.1, 1)'); },
    function () { return wave(few('.view-title .ch'), [{ translate: '0 0', scale: 1 }, { translate: '0 -13%', scale: 1.05 }, { translate: '0 0', scale: 1 }], 720, 55, SPRING); },
    function () { return wave(few('.hero-card .odo-d, .hero-card .odo-s'), [{ translate: '0 0' }, { translate: '0 -0.1em' }, { translate: '0 0' }], 620, 42); },
    function () { return wave(few('.telemetry-card.stat .odo-d'), [{ translate: '0 0' }, { translate: '0 -0.16em' }, { translate: '0 0' }], 560, 22); },
    function () { return wave(few('.telemetry-card.stat'), [{ rotate: 'y 0deg' }, { rotate: 'y 8deg' }, { rotate: 'y -5deg' }, { rotate: 'y 0deg' }], 1500, 130, 'ease-in-out'); },
    function () { return wave(few('.chart-bar-expense', 90), [{ scale: '1 1' }, { scale: '1 1.28' }, { scale: '1 1' }], 640, 16, SPRING); },
    function () { return wave(few('.chart-dot-revenue', 90), [{ scale: 1 }, { scale: 1.7 }, { scale: 1 }], 520, 18); },
    function () { return wave(few('.excel-grid > tbody > tr[data-date-key], .roster-table > tbody > tr, .settings-table > tbody > tr', 24), [{ backgroundColor: 'transparent' }, { backgroundColor: 'var(--brand-soft)' }, { backgroundColor: 'transparent' }], 900, 60, 'ease-in-out'); },
    function () { return wave(few('.row-expander'), [{ scale: 1 }, { scale: 1.28 }, { scale: 1 }], 560, 60, SPRING); },
    function () { return wave(few('.rent-card'), [{ rotate: 'y 0deg' }, { rotate: 'y 9deg' }, { rotate: 'y -5deg' }, { rotate: 'y 0deg' }], 1300, 90, 'ease-in-out'); },
    function () { return wave(few('.month-chip'), HOP, 620, 40, SPRING); },
    function () { return wave(few('.month-chip'), [{ rotate: 'x 0deg' }, { rotate: 'x 360deg' }], 1000, 55, 'cubic-bezier(0.5, 0, 0.1, 1)'); },
    function () { return wave(few('.rent-dot i', 80), [{ scale: 1 }, { scale: 1.6 }, { scale: 1 }], 480, 14); },
    function () { return wave(few('.rent-lines b, .rent-sum strong'), [{ translate: '0 0' }, { translate: '0 -4px' }, { translate: '0 0' }], 560, 60, SPRING); },
    function () { return wave(few('.status-badge'), [{ scale: 1 }, { scale: 1.1 }, { scale: 1 }], 560, 45, SPRING); },
    function () { return wave(few('.cal-bar'), HOP, 800, 90, SPRING); },
    function () { return wave(few('.cal-head .cal-days > span'), HOP, 620, 45, SPRING); },
    function () { return wave(few('.bld-fig-value, .bld-balance'), [{ translate: '0 0' }, { translate: '0 -5px' }, { translate: '0 0' }], 700, 90, SPRING); },
    function () { return wave(few('.tile-title, .month-title, .gov-head .card-meta', 6), [{ translate: '0 0' }, { translate: '7px 0' }, { translate: '0 0' }], 900, 110, SPRING); },
    function () { return wave(all('.titlebar-actions svg').filter(shown), [{ translate: '0 0' }, { translate: '0 -4px' }, { translate: '0 2px' }, { translate: '0 0' }], 620, 80, SPRING); },
    function () { return wave(few('.btn-band svg, .search-pill svg, .toolbar .btn svg'), [{ rotate: '0deg' }, { rotate: '-18deg' }, { rotate: '200deg' }, { rotate: '180deg' }, { rotate: '360deg' }], 1500, 150, 'ease-in-out'); },
    function () { if (viewport.scrollTop > 300 || !window.clScene) return 0; window.clScene.poke(); return 1; }
  ], recent = [];
  window.clMoments = moments;
  function typing() { var a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); }
  (function again() {
    setTimeout(safe(function () {
      again();
      if (document.hidden || typing() || performance.now() < enteringUntil + 900 || document.querySelector('.modal-backdrop.active')) return;
      for (var tries = 0; tries < 14; tries++) {
        var i = Math.floor(Math.random() * moments.length);
        if (recent.indexOf(i) >= 0) continue;
        if (moments[i]()) { recent.push(i); if (recent.length > 5) recent.shift(); return; }
      }
    }), rand(1000, 1900));
  })();

  // Choosing a month in the Ledger: its Sundays swing in from that side
  var strip = document.getElementById('ledger-months'), was = '';
  if (strip) strip.addEventListener('click', safe(function (e) {
    var chip = e.target.closest('[data-month]');
    if (!chip) return;
    var dir = was && chip.dataset.month < was ? -1 : 1; was = chip.dataset.month;
    watchRows();
    few('.excel-grid > tbody > tr', 16).forEach(function (r, i) { risen.set(r, 1); play(r, [{ opacity: 0, transform: 'perspective(1100px) translateX(' + dir * 90 + 'px) rotateY(' + dir * -14 + 'deg)' }, { opacity: 1, transform: 'perspective(1100px)' }], 640, OUT, i * 42); });
    depth();
  }));

  // The first page was already on screen when this file loaded
  var first = document.querySelector('.view-pane.active');
  if (first) window.dispatchEvent(new CustomEvent('cl:view', { detail: { pane: first, delay: root.classList.contains('has-intro') ? 1.55 : 0.05 } }));
})();
