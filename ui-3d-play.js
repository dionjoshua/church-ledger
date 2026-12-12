/**
 * CHURCH LEDGER: A TOY ON EVERY TAB
 * Opened from the button in each page's header and drawn in that header.
 *   Overview    grow your own planet
 *   Ledger      a band of beads that plays what you compose
 *   Rents       an endless street of front doors, with somebody behind each one
 *   Hotel       guests arrive, ask for something and leave a review
 *   Governance  a parliament that votes on laws, and the laws really happen
 * (Building has its own little world in ui-3d-toys.js.)
 *
 * Everything is put together from parts at random, so it hardly ever repeats.
 * Purely for fun: it never reads or writes ledger or building data. Only the
 * planet is remembered, on this device (localStorage "cl_planet").
 *
 * ui-3d.js creates it once with its drawing tools. Each toy is an object with
 * draw(s) and, for hands, tap / hold / grab / drag / drop. While drawing, spot(id, r)
 * marks something that can be touched.
 */
window.ClPlay = function (K, T) {
  'use strict';
  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, C = K.C, hex = K.rgb, clamp = K.clamp, smooth = K.smooth, shape = K.shape;
  var push = K.push, pop = K.pop, move = K.move, size = K.size, rx = K.rx, ry = K.ry, rz = K.rz, draw = K.draw, basis = K.basis, spot = K.spot, MATTE = K.MATTE, GLOSS = K.GLOSS, METAL = K.METAL, GLOW = K.GLOW;
  var kit = T.kit, part = kit.part, stick = kit.stick, dot = kit.dot, ball = kit.ball, cone = kit.cone, tube = kit.tube, bar = kit.bar, cube = kit.cube, heart = kit.heart, burst = kit.burst, face = T.face, tone = T.tone, find = T.find;
  var INK = hex('1d1512'), LEAF = hex('5aa83a'), PINE = hex('2f7d4f'), SNOW = hex('fffdf8'), WATER = hex('7fd0ff'), RED = hex('f0432f'), GREY = hex('b9b4ae'), WOOD = hex('a8693a'), SAND = hex('f5d896'), PURPLE = hex('8f6bff'), MINT = hex('8ff0c8'), NIGHT = hex('241a4a'), STONE = hex('8f8a86');
  var MANY = [C.lime, C.cobalt, C.tang, C.sun, C.rose, C.pink, PURPLE, MINT, WATER, RED, C.cream, C.limeD];

  // ── Chance ─────────────────────────────────────────────────────────────────
  function dice(seed) {                                   // the same number always gives the same results
    var a = seed >>> 0;
    var r = function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    r.to = function (a, b) { return a + r() * (b - a); };
    r.any = function (l) { if (typeof l === 'string') l = l.split('|'); return l[r() * l.length | 0]; };
    r.n = function (n) { return r() * n | 0; };
    r.few = function (l, n) { l = l.slice(); var o = []; while (n-- > 0 && l.length) o.push(l.splice(r() * l.length | 0, 1)[0]); return o; };
    return r;
  }
  function fresh() { return (Math.random() * 4294967296) >>> 0; }
  var R = dice(fresh());
  function name(r) {
    var a = 'Bo|Mip|Zu|Ola|Pim|Tuk|Wob|Fi|Lumi|Gog|Nib|Quo|Dudu|Kip|Moa|Plo|Snu|Ri|Bim|Yoyo|Hum|Tee|Oof|Jil|Vo'.split('|'), b = 'lo|bert|na|ster|mo|ka|zle|wick|bean|ti|dora|pop|gle|nu|ver|sy|lina|foo|ra|bun'.split('|');
    return r.any(a) + r.any(b) + (r() < 0.18 ? ' ' + r.any('the Great|the Small|Junior|the Second|the Loud|of Nowhere|the Damp|the Brave') : '');
  }
  var decks = {};
  function line(key, list) {                              // nothing is said twice until everything has been said
    if (typeof list === 'string') list = list.split('|');
    var d = decks[key]; if (!d || !d.length) d = decks[key] = R.few(list.map(function (_, i) { return i; }), list.length);
    return list[d.pop() % list.length];
  }

  // ── Creatures: a few million of them ───────────────────────────────────────
  var BODY = [                                            // half width, half height, middle, depth, then where the face sits: y, z, eye, gap, top, shoulder
    { m: ball, w: 0.3, h: 0.33, y: 0.4, d: 0.27, fy: 0.46, fz: 0.25, r: 0.07, g: 0.1, top: 0.72, arm: 0.36 },
    { m: ball, w: 0.2, h: 0.48, y: 0.55, d: 0.19, fy: 0.74, fz: 0.175, r: 0.058, g: 0.075, top: 1.02, arm: 0.52 },
    { m: cube, w: 0.25, h: 0.27, y: 0.38, d: 0.2, fy: 0.44, fz: 0.2, r: 0.068, g: 0.1, top: 0.64, arm: 0.36 },
    { m: cone, w: 0.36, h: 0.86, y: 0.08, d: 0.36, fy: 0.4, fz: 0.2, r: 0.06, g: 0.075, top: 0.86, arm: 0.3, low: 1 },
    { m: ball, w: 0.27, h: 0.25, y: 0.32, d: 0.25, fy: 0.7, fz: 0.2, r: 0.058, g: 0.08, top: 0.9, arm: 0.38, head: [0.22, 0.2, 0.7] },
    { m: ball, w: 0.42, h: 0.23, y: 0.3, d: 0.3, fy: 0.34, fz: 0.28, r: 0.07, g: 0.12, top: 0.52, arm: 0.28 },
    { m: ball, w: 0.26, h: 0.2, y: 0.3, d: 0.26, fy: 0.98, fz: 0.13, r: 0.05, g: 0.065, top: 1.1, arm: 0.32, head: [0.15, 0.14, 0.97], neck: 1 }
  ];
  var KINDS = 'blob|noodle|box|cone|puff|pancake|giraffe-ish thing'.split('|');
  function creature(r) {
    return { b: r.n(7), col: r.any(MANY), col2: r.any(MANY), eyes: r.any([2, 2, 2, 2, 1, 3]), ear: r.n(11), hat: r.n(19), skin: r.n(6), legs: r.any([2, 2, 2, 4, 3, 0, 1]), tail: r.n(5), s: r.to(0.85, 1.15), seed: r() * 9, name: name(r), pace: r.to(0.8, 1.3) };
  }
  function hat(n, c) {                                    // stands on the head
    if (n === 1) { part(tube, 0, 0.01, 0, 0.19, 0.015, 0.19, INK); part(tube, 0, 0.12, 0, 0.12, 0.12, 0.12, INK); part(tube, 0, 0.05, 0, 0.124, 0.025, 0.124, c); }
    else if (n === 2) { part(cone, 0, 0, 0, 0.12, 0.3, 0.12, c, GLOSS); part(dot, 0, 0.3, 0, 0.04, 0.04, 0.04, C.white); }
    else if (n === 3) { part(tube, 0, 0.04, 0, 0.13, 0.04, 0.13, C.gold, METAL); for (var i = 0; i < 5; i++) part(cone, sin(i * 1.257) * 0.105, 0.06, cos(i * 1.257) * 0.105, 0.035, 0.1, 0.035, C.gold, METAL); }
    else if (n === 4) { part(ball, 0, 0.02, 0, 0.17, 0.12, 0.17, c); part(dot, 0, 0.15, 0, 0.05, 0.05, 0.05, C.white); }
    else if (n === 5) { push(); move(0, 0.16, 0); rx(PI / 2); size(0.13); draw(shape.thin, C.sun, GLOW); pop(); }
    else if (n === 6) { part(ball, 0, 0, 0, 0.14, 0.08, 0.14, c); part(tube, 0, 0.1, 0, 0.012, 0.05, 0.012, INK); push(); move(0, 0.15, 0); ry(now * 9); part(bar, 0, 0, 0, 0.2, 0.04, 0.12, C.tang); pop(); }
    else if (n === 7) { part(tube, 0, 0.05, 0, 0.12, 0.06, 0.12, C.white); part(ball, 0, 0.16, 0, 0.16, 0.1, 0.16, C.white); }
    else if (n === 8) { part(tube, 0, 0.01, 0, 0.26, 0.015, 0.2, WOOD); part(ball, 0, 0.06, 0, 0.12, 0.1, 0.12, WOOD); }
    else if (n === 9) { for (var j = 0; j < 6; j++) part(dot, sin(j * 1.047) * 0.07, 0.05, cos(j * 1.047) * 0.07, 0.05, 0.02, 0.05, c); part(dot, 0, 0.06, 0, 0.04, 0.03, 0.04, C.sun); }
    else if (n === 10) { part(cube, 0, 0.005, 0, 0.16, 0.012, 0.16, C.tang); part(cone, 0, 0, 0, 0.11, 0.32, 0.11, C.tang); part(tube, 0, 0.12, 0, 0.078, 0.025, 0.078, C.white); }
    else if (n === 11) { part(ball, 0, 0.1, 0, 0.1, 0.13, 0.1, SNOW); }
    else if (n === 12) { part(tube, 0, 0.06, 0, 0.15, 0.07, 0.15, C.wine); part(cube, 0, 0.14, 0, 0.2, 0.012, 0.2, C.wine); part(dot, 0.17, 0.08, 0.17, 0.02, 0.07, 0.02, C.sun); }
    else if (n === 13) { part(ball, 0, 0.08, -0.02, 0.1, 0.07, 0.12, C.sun); part(dot, 0, 0.17, 0.08, 0.055, 0.055, 0.055, C.sun); part(cone, 0, 0.16, 0.12, 0.02, 0.02, 0.05, C.tang); }       // a duck
  }
  function ears(n, g, b, t) {
    var h = b.head ? b.head[0] : b.w, top = b.top, i, w = sin(t * 2 + g.seed) * 0.08;
    for (i = -1; i <= 1; i += 2) {
      push(); move(i * h * 0.62, top - (b.low ? 0.3 : 0.07), 0); rz(-i * (0.25 + w));
      if (n === 1) part(cone, 0, 0, 0, 0.08, 0.2, 0.05, g.col);
      else if (n === 2) { part(ball, 0, 0.18, 0, 0.055, 0.2, 0.035, g.col); part(ball, 0, 0.18, 0.02, 0.03, 0.14, 0.025, C.pink); }
      else if (n === 3) part(ball, i * 0.03, 0.04, 0, 0.09, 0.09, 0.05, g.col2);
      else if (n === 4) { part(tube, 0, 0.12, 0, 0.012, 0.12, 0.012, INK); part(dot, 0, 0.26, 0, 0.04, 0.04, 0.04, g.col2, GLOW); }
      else if (n === 5) { rz(-i * 0.5); part(cone, 0, 0, 0, 0.05, 0.22, 0.05, C.cream); }
      else if (n === 6 && i > 0) { pop(); push(); move(0, top - 0.03, 0.05); part(cone, 0, 0, 0, 0.04, 0.28, 0.04, C.sun, GLOSS); }
      else if (n === 7) { stick(i * 0.03, 0.12, 0, 0.13, 0.12, PI / 2 - i * 0.3, WOOD); stick(i * 0.1, 0.16, 0, 0.07, 0.11, i * 0.5, WOOD); }
      else if (n === 8) { rz(-i * 1.6); part(ball, 0, 0.1, 0, 0.06, 0.15, 0.03, g.col2); }
      else if (n === 9 && i > 0) { pop(); push(); move(0, top - 0.03, 0); part(tube, 0, 0.05, 0, 0.01, 0.06, 0.01, LEAF); part(ball, 0.07, 0.12, 0, 0.07, 0.025, 0.035, LEAF); part(ball, -0.06, 0.1, 0, 0.06, 0.025, 0.03, LEAF); }
      pop();
    }
  }
  // Stands on the ground at the current place, looking along +z. o: mood, look, walk (0 to 1), up (arms), hat
  function body(g, t, o) {
    o = o || {};
    var b = BODY[g.b], i, step = t * 11 * g.pace, w = o.walk || 0, bob = w ? abs(sin(step)) * 0.06 * w : 0, breathe = 1 + sin(t * 2.4 + g.seed) * 0.018, mood = o.mood || 'calm', cup = o.up || 0;
    push(); size(g.s);
    for (i = 0; i < g.legs; i++) {
      var lx = g.legs === 1 ? 0 : g.legs === 3 ? (i - 1) * b.w * 0.6 : (i % 2 ? 1 : -1) * b.w * 0.5, lz = g.legs === 4 ? (i < 2 ? 0.1 : -0.1) : g.legs === 3 && i === 1 ? 0.09 : 0, sw = sin(step + i * PI) * w;
      if (g.legs === 1) part(tube, 0, 0.1, 0, 0.1, 0.1, 0.1, g.col2); else { part(tube, lx, 0.09 + Math.max(0, sw) * 0.05, lz + sw * 0.08, 0.035, 0.1, 0.035, INK); part(ball, lx, 0.025 + Math.max(0, sw) * 0.07, lz + sw * 0.1 + 0.03, 0.055, 0.03, 0.08, g.col2); }
    }
    move(0, bob + (g.legs ? 0 : 0.06 + sin(t * 2 + g.seed) * 0.04), 0); size(1 / Math.sqrt(breathe), breathe, 1 / Math.sqrt(breathe));
    part(b.m, 0, b.y, 0, b.w, b.h, b.d, g.col);
    if (b.neck) part(tube, 0, 0.62, 0, 0.07, 0.3, 0.07, g.col);
    if (b.head) part(ball, 0, b.head[2], 0, b.head[0], b.head[1], b.head[0] * 0.95, g.col);
    if (g.skin === 1 && !b.low) part(ball, 0, b.y - b.h * 0.15, b.d * 0.36, b.w * 0.7, b.h * 0.65, b.d * 0.7, C.cream);
    else if (g.skin === 2) for (i = 0; i < 5; i++) { var sa = 1.9 + i * 0.85, sy = b.y + (b.low ? 0.2 : 0) + (i % 3 - 1) * b.h * (b.low ? 0.12 : 0.4), k = b.low ? 0.62 : 0.9; part(dot, sin(sa) * b.w * k, sy, cos(sa) * b.d * k, 0.06, 0.06, 0.06, g.col2); }
    else if (g.skin === 3 && !b.low && b.m !== cube) part(ball, 0, b.y - b.h * 0.1, 0, b.w * 1.03, b.h * 0.2, b.d * 1.03, g.col2);
    else if (g.skin === 4) for (i = -1; i <= 1; i += 2) { push(); move(i * b.w * 0.8, b.y + (b.low ? 0.35 : b.h * 0.2), -0.1); rz(i * (0.5 + 0.35 * sin(t * (w || o.fly ? 22 : 3)))); part(ball, i * 0.14, 0, 0, 0.18, 0.02, 0.1, C.white); pop(); }
    else if (g.skin === 5) { part(tube, 0, b.low ? 0.24 : b.y - b.h * 0.3, 0, b.w * (b.low ? 0.8 : 1.02), 0.02, b.d * (b.low ? 0.8 : 1.02), g.col2); }
    if (g.tail === 1) part(dot, 0, 0.22, -b.d - 0.02, 0.07, 0.07, 0.07, C.white);
    else if (g.tail === 2) { push(); move(0, 0.2, -b.d * 0.8); rx(-0.9 + sin(t * 5) * 0.15); part(cone, 0, 0, 0, 0.06, 0.35, 0.06, g.col2); pop(); }
    else if (g.tail === 3) { push(); move(0, 0.25, -b.d * 0.8); rz(sin(t * 8) * 0.4); rx(-0.6); part(ball, 0, 0.14, 0, 0.03, 0.16, 0.03, g.col); part(dot, 0, 0.3, 0, 0.06, 0.06, 0.06, g.col2); pop(); }
    for (i = -1; i <= 1; i += 2) {                        // arms
      push(); move(i * b.w * (b.low ? 0.62 : 0.92), b.arm, 0.03); rz(i * (0.5 + (2 - 0.5) * cup + sin(t * (cup ? 12 : 2) + i) * (cup ? 0.3 : 0.08)));
      part(ball, 0, -0.1, 0, 0.035, 0.13, 0.035, g.col); part(dot, 0, -0.21, 0, 0.045, 0.045, 0.045, g.col2); pop();
    }
    if (g.ear) ears(g.ear, g, b, t);
    if (g.hat || o.hat) { push(); move(0, b.top - 0.035, 0); rz(sin(t * 3) * 0.04 + (g.b === 2 ? 0 : 0.08)); hat(o.hat || g.hat, g.col2); pop(); }
    push(); move(0, b.fy, b.fz);
    if (g.eyes === 1) { push(); size(1.5); face(mood, b.r, 0.0001, o.look, t, { seed: g.seed, mute: true }); pop(); push(); move(0, -b.r * 0.9, 0); face(mood === 'cool' ? 'calm' : mood, b.r * 0.8, 9, o.look, t, { seed: g.seed, mute: false, only: true }); pop(); }
    else face(mood, b.r, b.g, o.look, t, { seed: g.seed });
    if (g.eyes === 3 && mood !== 'cool') { push(); move(0, b.r * 1.7, -0.02); face(mood === 'sad' || mood === 'mad' ? 'calm' : mood, b.r * 0.8, 0.0001, o.look, t, { seed: g.seed + 1, mute: true }); pop(); }
    pop(); pop();
  }

  // ── What all toys share ────────────────────────────────────────────────────
  var P = { defs: {}, on: null }, now = 0, cur = null, panel = null, kept = { title: '', sub: '' };
  function feelOf(c, d) { return c.mt > 0 ? c.mood : d || 'calm'; }
  function feel(c, m, secs) { c.mood = m; c.mt = secs || 1.8; }
  function caption(title, sub) {
    kept.title = title; kept.sub = sub || ''; if (!panel) return;
    if (panel.t.textContent !== title) { panel.t.textContent = title; panel.t.classList.remove('is-new'); void panel.t.offsetWidth; panel.t.classList.add('is-new'); }
    panel.s.textContent = kept.sub;
  }
  function say(id, text) { K.speak(id, text); }
  function spring(o, key, to, dt, stiff, damp) { var v = key + 'V'; o[v] = (o[v] || 0) + ((to - (o[key] || 0)) * (stiff || 160) - (o[v] || 0) * (damp || 11)) * dt; o[key] = (o[key] || 0) + o[v] * dt; return o[key]; }
  function chirp(g, up) { var f = 300 + (g.seed * 137) % 420; tone(up ? [[f, f * 1.5], [f * 1.2, f * 1.9]] : [[f, f * 1.25], [f * 1.3, f]], R.any(['triangle', 'sine', 'square']), 0.09); }
  function keep(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (x) {} return null; }
  function bits(s, z) { kit.bits(s.dt, z || 1); }

  // ══ Overview: grow your own planet ═════════════════════════════════════════
  var THING = {
    // things of the land: draw with the ground at 0 and up along +y. c is its own colour, o is the thing itself
    tree: function (t, c) { part(tube, 0, 0.07, 0, 0.025, 0.08, 0.025, WOOD); part(ball, 0, 0.21, 0, 0.11, 0.12, 0.11, LEAF); part(dot, 0.06, 0.24, 0.08, 0.025, 0.025, 0.025, c); part(dot, -0.07, 0.19, 0.07, 0.025, 0.025, 0.025, c); },
    pine: function () { part(tube, 0, 0.04, 0, 0.022, 0.05, 0.022, WOOD); for (var i = 0; i < 3; i++) part(cone, 0, 0.06 + i * 0.08, 0, 0.12 - i * 0.027, 0.14, 0.12 - i * 0.027, PINE); },
    house: function (t, c) { part(cube, 0, 0.07, 0, 0.09, 0.08, 0.08, SNOW); part(cone, 0, 0.14, 0, 0.15, 0.12, 0.14, c); part(cube, 0, 0.05, 0.08, 0.025, 0.045, 0.008, WOOD); part(cube, 0.055, 0.09, 0.08, 0.018, 0.018, 0.006, C.sun, GLOW); },
    tower: function (t, c) { part(cube, 0, 0.17, 0, 0.07, 0.18, 0.07, c); for (var i = 0; i < 6; i++) part(cube, (i % 2 - 0.5) * 0.06, 0.07 + (i >> 1) * 0.1, 0.07, 0.016, 0.026, 0.006, sin(t * 0.7 + i * 2) > 0 ? C.sun : INK, GLOW); },
    mushroom: function (t, c) { part(tube, 0, 0.07, 0, 0.04, 0.08, 0.04, C.cream); part(shape.dome, 0, 0.12, 0, 0.13, 0.1, 0.13, c, GLOSS); part(dot, 0.04, 0.2, 0.05, 0.022, 0.014, 0.022, SNOW); part(dot, -0.06, 0.18, 0.04, 0.022, 0.014, 0.022, SNOW); },
    volcano: function (t, c, o) { part(cone, 0, -0.02, 0, 0.2, 0.34, 0.2, STONE); part(tube, 0, 0.22, 0, 0.07, 0.03, 0.07, RED, GLOW); if (sin(t * 0.8 + o.a) > 0.6 || o.hot > 0) part(dot, 0, 0.27 + 0.02 * sin(t * 20), 0, 0.05, 0.06, 0.05, C.tang, GLOW, true); },
    cactus: function (t, c) { part(ball, 0, 0.13, 0, 0.05, 0.14, 0.05, LEAF); part(ball, 0.08, 0.13, 0, 0.028, 0.06, 0.028, LEAF); part(ball, -0.08, 0.16, 0, 0.028, 0.05, 0.028, LEAF); part(dot, 0, 0.27, 0, 0.03, 0.02, 0.03, c); },
    sheep: function (t, c, o) { var e = sin(t * 2 + o.a) > 0.6 ? -0.05 : 0; part(ball, 0, 0.1, 0, 0.09, 0.075, 0.1, SNOW); part(dot, 0, 0.11 + e, 0.11, 0.04, 0.045, 0.04, INK); part(tube, 0.04, 0.02, 0.04, 0.012, 0.03, 0.012, INK); part(tube, -0.04, 0.02, 0.04, 0.012, 0.03, 0.012, INK); },
    igloo: function () { part(shape.dome, 0, 0, 0, 0.13, 0.12, 0.13, SNOW, GLOSS); part(shape.dome, 0, 0, 0.11, 0.055, 0.07, 0.05, WATER); part(dot, 0, 0.02, 0.155, 0.035, 0.045, 0.01, INK); },
    mill: function (t, c) { part(cone, 0, 0, 0, 0.1, 0.4, 0.1, SNOW); push(); move(0, 0.26, 0.07); rz(t * 2); for (var i = 0; i < 4; i++) { rz(PI / 2); part(cube, 0, 0.09, 0, 0.022, 0.08, 0.006, c); } pop(); },
    tent: function (t, c) { part(cone, 0, 0, 0, 0.14, 0.2, 0.14, c); part(cone, 0, 0, 0.06, 0.05, 0.12, 0.09, INK); part(tube, 0, 0.23, 0, 0.005, 0.05, 0.005, INK); part(cube, 0.03, 0.26, 0, 0.03, 0.018, 0.004, C.white); },
    flower: function (t, c) { part(tube, 0, 0.08, 0, 0.01, 0.09, 0.01, LEAF); push(); move(0, 0.18, 0); rx(0.5); ry(t * 0.6); for (var i = 0; i < 5; i++) part(dot, sin(i * 1.257) * 0.055, 0, cos(i * 1.257) * 0.055, 0.038, 0.016, 0.038, c); part(dot, 0, 0.01, 0, 0.03, 0.022, 0.03, C.sun); pop(); },
    rock: function (t, c, o) { part(ball, 0, 0.05, 0, 0.1, 0.07, 0.08, STONE); part(ball, 0.07, 0.03, 0.04, 0.05, 0.04, 0.05, GREY); push(); move(0, 0.06, 0.075); face(o.mt > 0 ? o.mood : 'sleepy', 0.02, 0.028, null, t, { seed: o.a }); pop(); },
    castle: function (t, c) { part(cube, 0, 0.09, 0, 0.12, 0.1, 0.08, C.cream); for (var i = -1; i <= 1; i += 2) { part(tube, i * 0.13, 0.13, 0, 0.045, 0.15, 0.045, C.cream); part(cone, i * 0.13, 0.27, 0, 0.065, 0.13, 0.065, c); } part(cube, 0, 0.06, 0.08, 0.032, 0.06, 0.01, WOOD); part(tube, 0, 0.26, 0, 0.005, 0.08, 0.005, INK); part(cube, 0.035, 0.31, 0, 0.035, 0.02, 0.004, RED); },
    snowman: function (t, c, o) { part(ball, 0, 0.07, 0, 0.08, 0.075, 0.08, SNOW); part(ball, 0, 0.18, 0, 0.058, 0.055, 0.058, SNOW); part(tube, 0, 0.13, 0, 0.055, 0.012, 0.055, c); part(cone, 0, 0.175, 0.05, 0.012, 0.012, 0.05, C.tang); push(); move(0, 0.195, 0.05); face(o.mt > 0 ? o.mood : 'happy', 0.012, 0.022, null, t, { mute: true }); pop(); },
    crystal: function (t, c) { for (var i = 0; i < 4; i++) { push(); rz((i - 1.5) * 0.35); rx(sin(i * 2) * 0.25); part(cone, 0, 0, 0, 0.035, 0.24 - (i % 2) * 0.08, 0.035, c, [0.1, 0, 0.35 + 0.2 * sin(t * 2 + i), 0]); pop(); } },
    flag: function (t, c) { part(tube, 0, 0.16, 0, 0.008, 0.17, 0.008, SNOW); for (var i = 0; i < 4; i++) part(cube, 0.025 + i * 0.04, 0.28, sin(t * 6 - i) * 0.012 * (i + 1), 0.021, 0.04, 0.005, i % 2 ? C.white : c); },
    fire: function (t) { stick(0, 0.02, 0, 0.09, 0.1, 0.2, WOOD); stick(0, 0.02, 0.02, 0.09, 0.1, -0.3, WOOD); for (var i = 0; i < 3; i++) part(cone, (i - 1) * 0.03, 0.03, 0, 0.04, 0.12 + 0.05 * sin(t * 13 + i * 2), 0.04, i % 2 ? C.sun : C.tang, GLOW, true); },
    rocket: function (t, c) { part(ball, 0, 0.17, 0, 0.05, 0.15, 0.05, SNOW, GLOSS); part(cone, 0, 0.26, 0, 0.037, 0.09, 0.037, c); part(dot, 0, 0.2, 0.045, 0.022, 0.022, 0.012, WATER, GLOSS); for (var i = 0; i < 3; i++) { push(); ry(i * 2.094); part(cube, 0.055, 0.05, 0, 0.022, 0.045, 0.008, c); pop(); } },
    critter: function (t, c, o) { o.g = o.g || creature(dice(o.seed)); push(); size(0.27 * (o.giant || 1)); body(o.g, t, { mood: o.mt > 0 ? o.mood : 'calm', walk: o.roam ? 1 : 0, up: o.mt > 0 && o.mood !== 'sad' ? 1 : 0 }); pop(); },
    swing: function (t, c) { stick(-0.1, 0.1, 0, 0.11, 0.06, PI / 2, WOOD); stick(0.1, 0.1, 0, 0.11, 0.06, PI / 2, WOOD); stick(0, 0.21, 0, 0.11, 0.06, 0, WOOD); push(); move(0, 0.21, 0); rx(sin(t * 2.4) * 0.8); part(tube, -0.035, -0.07, 0, 0.004, 0.07, 0.004, INK); part(tube, 0.035, -0.07, 0, 0.004, 0.07, 0.004, INK); part(cube, 0, -0.14, 0, 0.045, 0.008, 0.02, c); pop(); },
    dish: function (t, c) { part(tube, 0, 0.06, 0, 0.02, 0.07, 0.02, GREY); push(); move(0, 0.15, 0); ry(t * 0.5); rx(0.9); part(shape.dome, 0, 0.05, 0, 0.11, -0.06, 0.11, SNOW); part(tube, 0, 0.06, 0, 0.006, 0.05, 0.006, c); part(dot, 0, 0.11, 0, 0.016, 0.016, 0.016, RED, GLOW); pop(); },
    bus: function (t, c) { part(cube, 0, 0.09, 0, 0.07, 0.06, 0.13, c, GLOSS); for (var i = -1; i <= 1; i++) part(cube, 0.07, 0.11, i * 0.07, 0.004, 0.022, 0.025, WATER); part(tube, 0, 0.03, 0.07, 0.075, 0.03, 0.03, INK); part(tube, 0, 0.03, -0.07, 0.075, 0.03, 0.03, INK); },
    sign: function (t, c) { part(tube, 0, 0.08, 0, 0.012, 0.09, 0.012, WOOD); part(cube, 0, 0.17, 0, 0.09, 0.045, 0.01, c); push(); move(0, 0.17, 0.011); face('happy', 0.018, 0.03, null, t); pop(); },
    // things of the sea
    whale: function (t, c, o) { push(); move(0, -0.02 + 0.03 * sin(t * 1.5 + o.a), 0); part(ball, 0, 0.04, 0, 0.11, 0.09, 0.16, C.cobalt, GLOSS); push(); move(0, 0.08, -0.17); rx(0.5 + sin(t * 3) * 0.3); part(ball, 0.05, 0.03, 0, 0.06, 0.015, 0.03, C.cobalt); part(ball, -0.05, 0.03, 0, 0.06, 0.015, 0.03, C.cobalt); pop(); push(); move(0, 0.07, 0.14); face(o.mt > 0 ? o.mood : 'calm', 0.018, 0.05, null, t, { seed: o.a }); pop(); if (sin(t * 0.9 + o.a) > 0.5) part(tube, 0, 0.18, 0.04, 0.012, 0.06, 0.012, WATER, GLOSS, true); pop(); },
    boat: function (t, c, o) { push(); rz(sin(t * 1.7 + o.a) * 0.12); part(ball, 0, 0.03, 0, 0.065, 0.045, 0.13, WOOD); part(tube, 0, 0.15, 0, 0.006, 0.13, 0.006, INK); part(cone, 0, 0.07, -0.02, 0.008, 0.2, 0.09, c); pop(); },
    palm: function (t, c) { part(ball, 0, 0, 0, 0.14, 0.035, 0.12, SAND); push(); rz(0.2); part(tube, 0, 0.12, 0, 0.016, 0.12, 0.016, WOOD); move(0, 0.24, 0); for (var i = 0; i < 5; i++) { push(); ry(i * 1.257 + sin(t) * 0.1); rx(0.5); part(ball, 0, 0, 0.07, 0.025, 0.01, 0.08, LEAF); pop(); } part(dot, 0.02, -0.02, 0.02, 0.02, 0.02, 0.02, c); pop(); },
    iceberg: function (t) { push(); rz(sin(t) * 0.06); part(cone, 0, -0.02, 0, 0.12, 0.22, 0.1, SNOW, GLOSS); part(cone, 0.09, -0.02, 0.02, 0.06, 0.12, 0.06, WATER, GLOSS); pop(); },
    duck: function (t, c, o) { push(); rz(sin(t * 2 + o.a) * 0.1); part(ball, 0, 0.05, 0, 0.06, 0.05, 0.085, C.sun, GLOSS); part(ball, 0, 0.13, 0.05, 0.042, 0.042, 0.042, C.sun, GLOSS); part(cone, 0, 0.12, 0.085, 0.018, 0.012, 0.045, C.tang); push(); move(0, 0.145, 0.085); face(o.mt > 0 ? o.mood : 'calm', 0.012, 0.02, null, t, { mute: true }); pop(); pop(); },
    lighthouse: function (t, c) { part(ball, 0, 0, 0, 0.1, 0.04, 0.1, STONE); for (var i = 0; i < 4; i++) part(tube, 0, 0.06 + i * 0.07, 0, 0.05 - i * 0.005, 0.037, 0.05 - i * 0.005, i % 2 ? SNOW : c); part(tube, 0, 0.33, 0, 0.03, 0.03, 0.03, C.sun, GLOW); push(); move(0, 0.33, 0); ry(t * 2); part(cone, 0.1, 0, 0, 0.1, 0.02, 0.02, C.sun, GLOW, true); pop(); part(cone, 0, 0.35, 0, 0.045, 0.05, 0.045, INK); },
    fin: function (t, c, o) { push(); ry(t * 0.9 + o.a); move(0.09, -0.01, 0); part(cone, 0, 0, 0, 0.012, 0.11, 0.05, GREY, GLOSS); pop(); },
    octopus: function (t, c, o) { part(ball, 0, 0.09, 0, 0.075, 0.085, 0.07, c, GLOSS); for (var i = 0; i < 5; i++) { push(); ry(i * 1.257); rz(-0.9 + sin(t * 3 + i) * 0.3); part(ball, 0.09, 0.02, 0, 0.06, 0.018, 0.018, c, GLOSS); pop(); } push(); move(0, 0.1, 0.065); face(o.mt > 0 ? o.mood : 'calm', 0.018, 0.028, null, t, { seed: o.a }); pop(); }
  };
  var LAND = 'tree|pine|house|tower|mushroom|volcano|cactus|sheep|igloo|mill|tent|flower|rock|snowman|crystal|flag|fire|rocket|critter|swing|dish|bus|sign|critter|tree|flower'.split('|'), SEA = 'whale|boat|palm|iceberg|duck|lighthouse|fin|octopus'.split('|');
  var TALK = {
    tree: 'Rustle|I am branching out|Leaf me be|An apple? For you', pine: 'Is it December yet?|Sharp and proud|Smells like me', house: 'Nobody is home|Who is at the roof?|We have wifi|Wipe your feet', tower: 'Ding. Floor nine|Best view here|The lift is stuck', mushroom: 'Boing|I am a fun guy|Do not lick',
    volcano: 'Hic!|Excuse me|I feel… warm|Stand back', cactus: 'Hug?|No? Okay|I am nice inside', sheep: 'Baa|Is this grass round?|I count humans', igloo: 'Shut the door!|Cool place|Echo… echo…', mill: 'Round and round|Wheeee|I am a big fan', tent: 'Ghost story time|Zip it|Is that a bear?', flower: 'Pretty, I know|Achoo!|Sniff me',
    rock: 'Hello. I am a rock|I have not moved since Tuesday|Solid chat|…', castle: 'Who goes there?|The king is napping|Lower the bridge!', snowman: 'Do you smell carrots?|Brr-illiant|Nobody say summer', crystal: 'Ting|I see a snack in your future|Shiny', flag: 'I claim this everything!|Flap|Salute!', fire: 'Marshmallow?|Crackle|Too close', rocket: 'Three, two, one…|To the moon!|Seatbelts',
    critter: 'I live here now|Is this the top?|It is a small world|Hi giant!|Where does it end?|I walked all the way round|Do not spin so fast', swing: 'Higher!|Creeeak|My turn', dish: 'Beep|Aliens say hi|Only adverts again', bus: 'All aboard|Next stop: here again|This is a round trip', sign: 'You are here|Welcome!|Other way round',
    whale: 'Wooooo|Is this sea round too?|Pffffsh', boat: 'Ahoy!|Land! Oh. Same land|I sank once', palm: 'Holiday mode|Mind the coconut|Nobody found me yet', iceberg: 'There is more below|Chill|Drip', duck: 'Quack|QUACK|Bread?', lighthouse: 'Over here!|Blink|Night shift again', fin: 'Dun-dun…|Just a dolphin. Promise|Boo', octopus: 'Eight high fives|I juggle|Inky promise'
  };
  // Two neighbours can become something new
  var MIX = {
    'house+house': ['tower', 'They built upwards!'], 'tower+tower': ['castle', 'A castle!'], 'tree+tree': ['swing', 'Enough wood for a swing'], 'flower+flower': ['flower', 'Giant flower!', 2.1], 'mushroom+mushroom': ['mushroom', 'Mega mushroom!', 2.1], 'rock+rock': ['castle', 'Somebody stacked them'],
    'fire+snowman': ['duck', 'Splosh. A puddle, and a duck'], 'igloo+fire': ['whale', 'It melted. There was a whale inside'], 'critter+critter': ['critter', 'A baby!', 0.6, true], 'sheep+sheep': ['sheep', 'A lamb!', 0.65, true], 'critter+mushroom': ['critter', 'It ate the mushroom…', 2], 'tree+fire': ['tent', 'Camping!'],
    'volcano+crystal': ['rocket', 'Pressure makes rockets'], 'volcano+volcano': ['crystal', 'Diamonds!', 1.8], 'pine+snowman': ['house', 'A winter cabin'], 'tent+tent': ['bus', 'Road trip!'], 'duck+duck': ['duck', 'Duckling!', 0.6, true], 'boat+whale': ['octopus', 'The whale had a friend'], 'boat+boat': ['lighthouse', 'They needed a light'],
    'iceberg+iceberg': ['igloo', 'A floating igloo'], 'fin+duck': ['octopus', 'The duck won'], 'dish+dish': ['rocket', 'Message received'], 'cactus+flower': ['crystal', 'A desert jewel'], 'critter+house': ['sign', 'They put up a sign'], 'mill+mill': ['dish', 'Free energy, free television'], 'flag+castle': ['castle', 'Long live the king', 1.7], 'pine+pine': ['mill', 'Timber!'], 'palm+palm': ['tent', 'Beach club!'],
    'sheep+rock': ['snowman', 'It is a very odd sheep'], 'bus+bus': ['house', 'They settled down'], 'critter+rocket': ['flag', 'One small step'], 'octopus+octopus': ['whale', 'Sixteen arms, one whale'], 'cactus+cactus': ['critter', 'It had legs all along'], 'critter+tent': ['fire', 'Story time']
  };
  Object.keys(MIX).forEach(function (k) { MIX[k.split('+').reverse().join('+')] = MIX[k]; });
  var WORLDS = [['9b7bff', '7fe0c0'], ['2f9bff', '7cc242'], ['ff9fc6', 'fff0d8'], ['12a594', 'f5d896'], ['3b3f8f', 'b9a7ff'], ['ff8a5e', '8f3f2a'], ['bfeaff', 'ffffff'], ['ffd034', 'ff9a3c'], ['1fb6c9', 'ff7fa8'], ['5a3a2a', 'a8d04a'], ['1d3f8f', '2f8f4f'], ['e84a5f', 'ffb199']];
  var planet = null, BIG = 1.2;
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function inner(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function upOn(d) { var x = norm(cross(abs(d[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], d)); basis(x, d, cross(x, d)); }
  function around(r) { var z = r.to(-1, 1), a = r() * TAU, k = Math.sqrt(1 - z * z); return [k * cos(a), z, k * sin(a)]; }
  function newPlanet(seed, things) {
    var r = dice(seed), w = WORLDS[r.n(WORLDS.length)], n = 3 + r.n(6), p = { seed: seed, name: name(r) + r.any(['', '', ' Prime', '-9', ' Minor', 'ia', ' B', 'topia']), sea: hex(w[0]), land: hex(w[1]), lands: [], things: [], moons: [], o: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], v: [0, 0.25], born: 0, mixed: {}, next: 9, ring: r() < 0.35 ? r.any(MANY) : null, lean: r.to(-0.5, 0.5), puffs: r.n(5), wet: r() < 0.12 };
    while (n--) { var th = r.to(0.3, 0.75), hi = r.to(0.03, 0.07), up = BIG + hi, c = (up * up - BIG * BIG) / (2 * up - 2 * BIG * cos(th)); p.lands.push({ d: around(r), c: c, q: up - c, th: th }); }
    for (n = r.n(3); n--;) p.moons.push(moon(r, null));
    (things || []).forEach(function (a) { if (THING[a[0]]) p.things.push(thing(a[0], [a[1], a[2], a[3]], a[4], a[5])); });
    return p;
  }
  function moon(r, kind, seed) { return { kind: kind, seed: seed || fresh(), s: r.to(0.12, 0.24), c: r.any(MANY), far: r.to(1.75, 2.15), a: r() * TAU, v: r.to(0.3, 0.8) * (r() < 0.5 ? -1 : 1), tip: r.to(-0.6, 0.6), mood: 'calm', mt: 0, a0: r() * 9 }; }
  function thing(kind, d, s, seed) { seed = seed || fresh(); var r = dice(seed); return { kind: kind, d: norm(d), s: s || r.to(0.85, 1.25), seed: seed, c: r.any(MANY), a: r() * TAU, g: null, age: 0, mood: 'calm', mt: 0, j: 0, giant: 1 }; }
  function height(p, d) { var h = BIG, land = false; p.lands.forEach(function (l) { var c = inner(l.d, d), k = l.q * l.q - l.c * l.c * (1 - c * c), e = k > 0 ? l.c * c + Math.sqrt(k) : 0; if (e > h) { h = e; land = true; } }); return { h: h, land: land }; }
  function toWorld(p, d) { var o = p.o; return [0, 1, 2].map(function (i) { return o[0][i] * d[0] + o[1][i] * d[1] + o[2][i] * d[2]; }); }
  function toLocal(p, w) { return p.o.map(function (c) { return inner(c, w); }); }
  function turn(p, ax, ay) {                              // ax: over the top, ay: sideways
    p.o = p.o.map(function (c) {
      var x = c[0] * cos(ay) + c[2] * sin(ay), z = -c[0] * sin(ay) + c[2] * cos(ay), y = c[1] * cos(ax) - z * sin(ax); z = c[1] * sin(ax) + z * cos(ax); return [x, y, z];
    });
    var a = norm(p.o[0]), b = p.o[1], k = inner(a, b); b = norm([b[0] - a[0] * k, b[1] - a[1] * k, b[2] - a[2] * k]); p.o = [a, b, cross(a, b)];
  }
  function savePlanet() { if (planet) keep('cl_planet', { seed: planet.seed, things: planet.things.slice(-60).map(function (o) { return [o.kind, +o.d[0].toFixed(3), +o.d[1].toFixed(3), +o.d[2].toFixed(3), +o.s.toFixed(2), o.seed]; }) }); }
  function planetNote() { var n = planet.things.length; caption(planet.name, n ? n + (n === 1 ? ' thing lives here' : ' things live here') + (planet.moons.length ? ', ' + planet.moons.length + (planet.moons.length === 1 ? ' moon' : ' moons') : '') : 'Nobody lives here yet. Tap the planet.'); }
  function spray(p, o, kind, n, wide) { var w = toWorld(p, o.d), h = height(p, o.d).h + 0.25; burst(kind, w[0] * h, w[1] * h, w[2] * h, n, wide || 0.5); }
  function settle(p, o) {                                 // has it landed beside somebody it goes with?
    var b = null, best = 0.3;
    p.things.forEach(function (q) { if (q === o) return; var a = Math.acos(clamp(inner(q.d, o.d), -1, 1)); if (a < best && MIX[o.kind + '+' + q.kind]) { best = a; b = q; } });
    if (b) {
      var m = MIX[o.kind + '+' + b.kind], d = norm([o.d[0] + b.d[0], o.d[1] + b.d[1], o.d[2] + b.d[2]]), k = thing(m[0], m[3] ? o.d : d, m[2] || 1.2);
      setTimeout(function () {
        if (planet !== p || p.things.indexOf(o) < 0 || p.things.indexOf(b) < 0) return;
        if (m[3]) { k.d = norm([d[0] + 0.12, d[1] - 0.1, d[2] + 0.1]); feel(o, 'love', 3); feel(b, 'love', 3); } else p.things = p.things.filter(function (q) { return q !== o && q !== b; });
        p.things.push(k); spray(p, k, 'confetti', 14, 0.9); spray(p, k, 'puff', 8, 0.6); tone([[300, 600], [500, 900], [700, 1400]], 'triangle', 0.09);
        p.mixed[m[1]] = 1; find('mix'); if (Object.keys(p.mixed).length > 3) find('mix4'); caption(m[1], p.name); p.hush = 3; savePlanet();
      }, 650);
    }
  }
  P.defs.dashboard = {
    open: 'Grow a planet', field: C.lime, tilt: 0.14, wide: 4.1, high: 4, bits: [C.limeD, C.white, C.sun],
    acts: [['Plant something', function () { var d = around(R); d = norm([d[0], d[1] * 0.7, abs(d[2]) + 0.4]); plant(toLocal(planet, d)); }], ['New planet', function () {
      if (planet.things.length > 5 && !(planet.sure > now - 5)) { planet.sure = now; caption('Say goodbye to ' + planet.name + '?', 'Tap “New planet” once more.'); planet.hush = 5; return; }
      planet.gone = 0.001; tone([[700, 90]], 'sine', 0.5);
    }]],
    start: function () { if (!planet) { var k = keep('cl_planet'); planet = k && k.seed ? newPlanet(k.seed, k.things) : newPlanet(fresh()); } planet.born = 0; planetNote(); },
    draw: function (s) {
      var p = planet, t = s.t, dt = s.dt, i, sky = s.aim;
      p.born += dt; p.next -= dt; if (p.hush > 0 && (p.hush -= dt) <= 0) planetNote();
      if (p.gone) { p.gone += dt; if (p.gone > 0.7) { planet = p = newPlanet(fresh()); savePlanet(); planetNote(); tone([[120, 500]], 'sine', 0.3); } }
      if (!p.held) { turn(p, p.v[0] * dt, p.v[1] * dt); p.v[0] *= Math.exp(-1.1 * dt); p.v[1] += ((p.v[1] < 0 ? -0.2 : 0.2) - p.v[1]) * (1 - Math.exp(-1.1 * dt)); }
      var quick = Math.hypot(p.v[0], p.v[1]); if (quick > 13) find('fastday'); if (quick > 8 && !(p.dizzy > 0)) { p.dizzy = 3; p.things.forEach(function (o) { feel(o, 'dizzy', 3); }); } p.dizzy = (p.dizzy || 0) - dt;
      p.mt = (p.mt || 0) - dt;
      if (p.next < 0 && !p.gone) event(p);
      push(); move(p.gone ? p.gone * p.gone * 9 : 0, sin(t * 0.9) * 0.05 + (p.gone ? p.gone * 2 : 0), 0); size(Math.max(0.01, spring(p, 'grow', 1, Math.min(dt, 0.03), 120, 9)) * (p.gone ? 1 - p.gone : 1));
      push(); basis(p.o[0], p.o[1], p.o[2]); spot('planet', BIG, -1);
      part(shape.ball, 0, 0, 0, BIG, BIG, BIG, p.sea, GLOSS);
      p.lands.forEach(function (l) { push(); upOn(l.d); part(shape.ball, 0, l.c, 0, l.q, l.q, l.q, p.land, MATTE); pop(); });
      push(); move(0, 0, height(p, [0, 0, 1]).h - 0.01); face(p.dizzy > 0 ? 'dizzy' : p.held ? 'wow' : p.mt > 0 ? p.mood : t % 40 > 34 ? 'sleepy' : 'calm', 0.13, 0.19, [sky[0], -sky[1]], t, { seed: 3 }); pop();
      p.things.forEach(function (o, n) {
        o.age += dt; o.mt -= dt; o.hot = (o.hot || 0) - dt;
        if (o.kind === 'critter' || o.kind === 'sheep' || o.kind === 'boat' || o.kind === 'duck' || o.kind === 'bus' || o.kind === 'whale') roam(p, o, dt);
        if (o.held) return;
        var h = height(p, o.d).h, j = spring(o, 'j', 1, Math.min(dt, 0.03), 190, 9);
        push(); upOn(o.d); move(0, h - 0.012 + (o.leap > 0 ? sin((o.leap -= dt * 1.4) * PI) * 0.35 : 0), 0); ry(o.a); size(Math.max(0.01, o.s * j), Math.max(0.01, o.s * (2 * j - j * j > 0.2 ? j : 0.2)), Math.max(0.01, o.s * j));
        if (toWorld(p, o.d)[2] > 0.05) { push(); move(0, 0.13, 0); spot('t' + n, 0.15); pop(); }
        THING[o.kind](t + o.a * 2, o.c, o); pop();
      });
      for (i = 0; i < p.puffs; i++) { push(); ry(t * (0.1 + i * 0.03) + i * 2.2); rz(0.4 * sin(i * 3)); move(BIG + 0.36, 0, 0); part(ball, 0, 0, 0, 0.07, 0.09, 0.13, SNOW, MATTE, true); part(ball, 0, 0.02, 0.1, 0.05, 0.06, 0.08, SNOW, MATTE, true); pop(); }
      pop();
      if (p.ring) { push(); rx(PI / 2 + 0.35); ry(p.lean); size(1.42); draw(shape.wave, p.ring, GLOSS); size(1.09); draw(shape.wave, C.white, GLOSS); pop(); }
      p.moons.forEach(function (m, n) {
        m.mt -= dt; m.boost = (m.boost || 0) * Math.exp(-0.6 * dt); if (!m.held) m.a += (m.v + m.boost * (m.v < 0 ? -1 : 1)) * dt;
        push(); if (m.held) move(m.held[0], m.held[1], 0.9); else { rz(m.tip); move(cos(m.a) * m.far, 0, sin(m.a) * m.far * 0.8); rz(-m.tip); }
        spot('m' + n, 0.22); rz(m.kind ? t * 0.7 : 0);
        if (m.kind) { size(1.3); move(0, -0.12, 0); THING[m.kind](t, m.c, m); } else { part(ball, 0, 0, 0, m.s, m.s, m.s, m.c); part(dot, m.s * 0.5, m.s * 0.55, m.s * 0.5, m.s * 0.2, m.s * 0.2, m.s * 0.2, C.white); push(); move(0, 0, m.s * 0.93); face(m.mt > 0 ? m.mood : 'calm', m.s * 0.26, m.s * 0.36, [sky[0], -sky[1]], t, { seed: m.a0 }); pop(); }
        pop();
      });
      if (p.rock) {                                       // something is falling from the sky
        var q = p.rock; q.t += dt * 0.9; var w = toWorld(p, q.d), f = BIG + (1 - q.t) * 3; push(); move(w[0] * f, w[1] * f + (1 - q.t), w[2] * f); part(ball, 0, 0, 0, 0.1, 0.1, 0.1, C.tang, GLOW); pop(); burst('spark', w[0] * f, w[1] * f + (1 - q.t), w[2] * f, 1, 0.3);
        if (q.t >= 1) { p.rock = null; var o = thing(R.any(['crystal', 'rock', 'critter', 'volcano', 'mushroom']), q.d, 1.3); p.things.push(o); spray(p, o, 'smoke', 12, 1); spray(p, o, 'spark', 14, 1.4); p.mood = 'wow'; p.mt = 2; p.v[0] += 1.2; tone([[180, 40]], 'sawtooth', 0.5, { dull: 500 }); find('meteor'); caption('Something landed!', 'It brought a ' + o.kind); p.hush = 3; savePlanet(); }
      }
      if (p.sky) { p.sky.t -= dt; for (i = 0; i < 2; i++) { var a = R() * TAU, b = R.to(0.2, 1); burst(p.sky.kind, cos(a) * b * 1.2, 1.9, sin(a) * b * 1.2, 1, 0.1); } if (p.sky.t < 0) p.sky = null; }
      pop(); bits(s);
    },
    down: function (id) { if (id === 'planet') { planet.held = true; planet.v = [0, 0]; } },
    release: function () { planet.held = false; },
    tap: function (id, g) {
      var p = planet, o;
      if (id === 'planet') {
        p.held = false; var w = K.onBall(g.x, g.y, 'planet'), d = toLocal(p, w);
        if (d[2] > 0.955) { p.mood = line('pm', 'happy|love|wow|cool|mad|happy'); p.mt = 2.2; p.v[0] += 0.9; say('planet', line('planet', 'Hee hee|That is my nose|Again!|I am a whole planet, you know|Tickles|Spin me!|I contain multitudes|Careful, they live here')); tone([[240, 420], [300, 500]], 'sine', 0.12); return; }
        plant(d);
      } else if (id[0] === 't') {
        o = p.things[+id.slice(1)]; if (!o) return; o.jV = (o.jV || 0) + 9; feel(o, R.any(['happy', 'wow', 'love', 'cool', 'mad', 'happy'])); say(id, line('t' + o.kind, TALK[o.kind])); chirp(o, R() < 0.5);
        if (o.kind === 'volcano') { o.hot = 2; spray(p, o, 'spark', 26, 1.1); spray(p, o, 'smoke', 6, 0.5); p.v[1] += 0.8; }
        else if (o.kind === 'rocket') { p.things.splice(+id.slice(1), 1); p.moons.push(Object.assign(moon(R, 'rocket', o.seed), { c: o.c })); spray(p, o, 'smoke', 14, 0.8); find('moon'); tone([[80, 900]], 'sawtooth', 0.8, { dull: 900 }); while (p.moons.length > 6) p.moons.shift(); planetNote(); }
        else if (o.kind === 'critter' || o.kind === 'sheep' || o.kind === 'duck') o.leap = 1;
        else spray(p, o, { tree: 'leaf', pine: 'leaf', flower: 'petal', crystal: 'star', whale: 'drop', octopus: 'drop', fire: 'spark', mushroom: 'puff', snowman: 'puff', castle: 'confetti' }[o.kind] || 'star', 5, 0.5);
      } else if (id[0] === 'm') { o = p.moons[+id.slice(1)]; if (!o) return; o.boost = 4; feel(o, R.any(['happy', 'wow', 'dizzy', 'love'])); say(id, line('moon', 'Wheee|I am in charge of the tides|Do I look full?|Orbit, orbit, orbit|No cheese here|Round we go')); tone([[600, 900]], 'sine', 0.2); }
    },
    hold: function (id) {
      var p = planet, o = id[0] === 't' ? p.things[+id.slice(1)] : id[0] === 'm' ? p.moons[+id.slice(1)] : p; if (!o) return;
      if (id === 'planet') { p.mood = 'love'; p.mt = 3; p.things.forEach(function (q) { feel(q, 'love', 3); q.leap = 1; }); burst('heart', 0, 1.3, 0.6, 14, 0.9); say('planet', line('ph', 'A planet-sized hug|Everybody felt that|I needed this')); }
      else { feel(o, 'love', 3); if (id[0] === 't') { o.s = Math.min(2.6, o.s * 1.25); o.jV = 8; spray(p, o, 'heart', 6, 0.4); say(id, line('grow', 'I am growing!|Bigger!|Is that love?|Look at me now')); savePlanet(); } else say(id, 'Love you to me and back'); }
      find('hug'); tone([[392, 523], [523, 659]], 'sine', 0.14);
    },
    grab: function (id) { var o = id[0] === 't' ? planet.things[+id.slice(1)] : null; if (o) { planet.lift = o; o.held = true; say(id, line('lift', 'Hey! My home!|Up, up!|Where to?|Put me on the sea side')); tone([[420, 760]], 'sine', 0.12); planet.moons.push(Object.assign(moon(R, o.kind, o.seed), { c: o.c, held: [0, 0], of: o })); } },
    drag: function (id, dx, dy, g) {
      var p = planet, m = p.lift ? p.moons[p.moons.length - 1] : id[0] === 'm' ? p.moons[+id.slice(1)] : null;
      if (m) m.held = K.flat(g.x, g.y); else if (id === 'planet') { p.held = true; turn(p, -dy / BIG, dx / BIG); p.v = [-g.vy / BIG, g.vx / BIG]; }
    },
    drop: function (id, g) {
      var p = planet, m = p.lift ? p.moons[p.moons.length - 1] : id[0] === 'm' ? p.moons[+id.slice(1)] : null, o = p.lift; p.held = false; p.lift = null;
      if (id === 'planet') { p.v = [clamp(-g.vy / BIG, -16, 16), clamp(g.vx / BIG, -16, 16)]; return; }
      if (!m) return; var at = m.held || [9, 9]; m.held = null;
      if (Math.hypot(at[0], at[1]) < BIG * 1.06) {        // put back, somewhere else perhaps
        var d = toLocal(p, K.onBall(g.x, g.y, 'planet')); p.moons.splice(p.moons.indexOf(m), 1);
        if (!o) { if (m.kind) { o = thing(m.kind, d, 1, m.seed); p.things.push(o); } else { o = thing('rock', d, 1.4); p.things.push(o); caption('The moon came down', p.name); p.hush = 3; } } else { o.held = false; o.d = d; }
        o.j = 0.3; spray(p, o, 'puff', 6); settle(p, o); tone([[300, 140]], 'sine', 0.14);
      } else {
        m.a = Math.atan2(0.4, at[0]); m.far = clamp(Math.abs(at[0]) + 0.1, 1.7, 2.2); if (o) { p.things.splice(p.things.indexOf(o), 1); find('moon'); caption('A ' + o.kind + ' in orbit', p.name); p.hush = 3; } m.boost = 3; tone([[300, 900]], 'sine', 0.3); while (p.moons.length > 6) p.moons.shift();
      }
      savePlanet(); if (!p.hush) planetNote();
    },
    shake: function () { planet.things.forEach(function (o) { o.leap = 1; feel(o, 'dizzy', 3); }); planet.v = [R.to(-9, 9), R.to(-9, 9)]; say('planet', 'PLANETQUAKE!'); }
  };
  function plant(d) {
    var p = planet, land = height(p, d).land, kind = line(land ? 'land' : 'sea', land ? LAND : SEA), o = thing(kind, d);
    p.things.push(o); if (p.things.length > 60) p.things.shift();
    find('plant'); if (p.things.length >= 30) find('crowd30'); var f = land ? [[260, 520]] : [[700, 300]]; tone(f, 'sine', 0.13); spray(p, o, land ? 'dirt' : 'drop', 7, 0.6); p.mood = 'happy'; p.mt = 1.2;
    var sides = p.things.length; planetNote(); if (sides % 5 === 0) setTimeout(function () { say('planet', line('five', 'Getting cosy|I feel heavier|Room for more!|What a neighbourhood|Who ordered that?')); }, 400);
    settle(p, o); savePlanet();
  }
  function roam(p, o, dt) {                               // walks or sails about, but only where it belongs
    o.wait = (o.wait === undefined ? R.to(1, 5) : o.wait) - dt; if (o.held) return;
    if (o.wait < 0) { o.wait = R.to(2, 6); o.roam = o.roam ? null : R() * TAU; }
    if (!o.roam) return;
    var x = norm(cross(abs(o.d[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], o.d)), z = cross(x, o.d), k = 0.11 * dt, d = norm([0, 1, 2].map(function (i) { return o.d[i] + (x[i] * sin(o.roam) + z[i] * cos(o.roam)) * k; })), sea = SEA.indexOf(o.kind) >= 0;
    if (height(p, d).land === sea) { o.roam = R() * TAU; return; }
    o.d = d; o.a += Math.atan2(sin(o.roam - o.a), cos(o.roam - o.a)) * Math.min(1, dt * 5);
  }
  function event(p) {
    p.next = R.to(12, 24); var k = R.n(6), any = p.things.length && R.any(p.things);
    if (k < 2) p.rock = { t: 0, d: toLocal(p, norm([R.to(-0.7, 0.7), R.to(0, 0.8), 0.7])) };
    else if (k === 2) { p.sky = { t: 4, kind: 'drop' }; say('planet', 'Rain!'); setTimeout(function () { if (planet === p && p.things.length < 60) plant(toLocal(p, norm([R.to(-0.6, 0.6), R.to(-0.4, 0.6), 0.8]))); }, 2500); }
    else if (k === 3) { p.sky = { t: 4, kind: 'puff' }; say('planet', 'Snow day!'); }
    else if (k === 4 && any) { p.things.forEach(function (o) { o.leap = 1; feel(o, 'happy', 3); }); caption('Everybody jump!', 'It is ' + name(R) + '’s birthday'); p.hush = 3; burst('confetti', 0, 1.6, 0.4, 24, 1.4); }
    else if (p.moons.length < 4) { p.moons.push(moon(R)); caption('A new moon drifted in', p.name); p.hush = 3; }
  }

  // ══ Ledger: the abacus band ════════════════════════════════════════════════
  var COLS = 8, ROWS = [{ c: C.lime, n: 'bells' }, { c: C.tang, n: 'flutes' }, { c: C.sun, n: 'strings' }, { c: C.rose, n: 'bass' }, { c: C.white, n: 'drums' }], band = null;
  var SCALES = [[0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 7, 8], [0, 4, 5, 7, 11], [0, 2, 4, 6, 8, 10], [0, 1, 5, 7, 8], [0, 3, 4, 7, 9, 10]], MOODS = 'sunny|blue|royal|mysterious|dreamy|floating|far-away|cheeky'.split('|');
  function song(seed, thick) {
    var r = dice(seed), b = { seed: seed, scale: r.n(SCALES.length), root: r.n(12), pace: r.to(0.15, 0.3), swing: r() < 0.4 ? r.to(0.1, 0.3) : 0, on: [], p: [], x: [], step: -1, wait: 0, play: false, wave: r.any(['triangle', 'sine', 'square']), bird: { x: 0, y: 0 } };
    b.name = 'The ' + r.any('Wobbly|Midnight|Salty|Backwards|Polite|Invisible|Sunday|Tin|Galloping|Left-handed|Sleepy|Electric|Unpaid|Sparkling|Second-best|Velvet|Upstairs|Rainy|Forgotten|Extra Large') + ' ' + r.any('Penguin|Umbrella|Biscuit|Accountant|Moon|Teapot|Camel|Sock|Balcony|Trombone|Pickle|Cloud|Pigeon|Staircase|Jelly|Otter|Button|Landlord|Comet|Sandwich') + ' ' + r.any('Polka|Waltz|Shuffle|Lullaby|March|Boogie|Samba|Blues|Anthem|Tango|Stomp|Serenade|Rag|Remix');
    for (var y = 0; y < 5; y++) { b.on.push([]); b.p.push([]); for (var x = 0; x < COLS; x++) { b.on[y].push(thick ? r() < [0.3, 0.22, 0.4, x % 2 ? 0.15 : 0.6, x % 4 ? 0.3 : 1][y] : false); b.p[y].push(r.n(7)); } }
    return b;
  }
  function pitch(b, y, p) { var s = SCALES[b.scale]; return 220 * Math.pow(2, (b.root + s[p % s.length] + 12 * Math.floor(p / s.length)) / 12) * [2, 1, 1, 0.25, 1][y] * (b.root > 6 ? 0.5 : 1); }
  function sing(b, y, x, loud) {
    var f = pitch(b, y, b.p[y][x]), o = { free: true, ring: 2, loud: loud || 0.8 };
    if (y === 0) { o.ring = 4; tone([f], 'sine', 0.13, o); } else if (y === 1) tone([[f * 0.97, f]], 'triangle', 0.2, o); else if (y === 2) { o.dull = 1600; tone([f], b.wave, 0.12, o); } else if (y === 3) { o.loud = 2; tone([f], 'triangle', 0.22, o); }
    else { var d = b.p[4][x] % 4; o.loud = d ? 0.7 : 3; o.dull = d === 1 ? 900 : 7000; o.ring = 1; tone(d === 0 ? [[150, 45]] : d === 1 ? [[300, 120]] : d === 2 ? [[6200, 4200]] : [[900, 1400]], d === 0 ? 'sine' : d === 2 ? 'square' : 'triangle', d === 2 ? 0.04 : 0.12, o); }
  }
  function bead(x, y) { return [(x - 3.5) * 0.5, 0.95 - y * 0.5]; }
  function playing(on) { band.play = on; band.wait = 0; if (on) { band.step = -1; find('band'); } acts(); bandNote(); }
  function bandNote() { var n = band.on.reduce(function (a, r) { return a + r.filter(Boolean).length; }, 0); caption(band.name, n ? (n === 1 ? '1 singer' : n + ' singers') + ', ' + MOODS[band.scale] + ', ' + Math.round(30 / band.pace) + ' beats a minute' : 'Everybody is asleep. Tap a bead to wake it.'); }
  P.defs.grid = {
    open: 'Start the band', field: C.cobalt, tilt: 0.1, wide: 4.75, high: 3.9, bits: [C.sky, C.white, C.lime],
    acts: function () { return [[band && band.play ? 'Stop' : 'Play', function () { playing(!band.play); }], ['New song', function () { var p = band; band = song(fresh(), true); band.x = p.x; playing(true); find('newsong'); }], ['Clear', function () { band.on = band.on.map(function (r) { return r.map(function () { return false; }); }); bandNote(); tone([[500, 120]], 'sine', 0.3); }]]; },
    start: function () { if (!band) band = song(fresh(), true); bandNote(); },
    stop: function () { band.play = false; },
    draw: function (s) {
      var b = band, t = s.t, dt = s.dt, x, y, beat = b.hit = (b.hit || 0) * Math.exp(-7 * dt);
      if (b.play && (b.wait -= dt) <= 0) {                // the next column sings
        b.step = (b.step + 1) % COLS; b.wait += b.pace * (b.step % 2 ? 1 - b.swing : 1 + b.swing); if (b.wait < 0) b.wait = b.pace; b.hit = 1;
        var all = 0; for (y = 0; y < 5; y++) if (b.on[y][b.step]) { all++; var c = cell(b, b.step, y); c.sing = 1; c.jV = 7; sing(b, y, b.step); if (R() < 0.4) { var q = bead(b.step, y); burst('note', q[0], q[1] + 0.2, 0.2, 1, 0.3); } }
        if (all === 5) { find('choir'); burst('confetti', bead(b.step, 0)[0], 1.4, 0.2, 6, 0.8); }
        if (!all && R() < 0.05) say('bird', line('rest', 'Dramatic pause|Anybody?|Cue the beads|…'));
      }
      move(0, -0.12 + beat * 0.03, 0); rz(b.play ? sin(t * 3) * 0.015 : 0);
      part(K.box(2.3, 0.1, 0.16, 0.09), 0, 1.4, -0.1, 1, 1, 1, C.white, GLOSS); part(K.box(2.3, 0.1, 0.16, 0.09), 0, -1.5, -0.1, 1, 1, 1, C.white, GLOSS); part(K.box(0.1, 1.5, 0.16, 0.09), -2.24, -0.05, -0.1, 1, 1, 1, C.white, GLOSS); part(K.box(0.1, 1.5, 0.16, 0.09), 2.24, -0.05, -0.1, 1, 1, 1, C.white, GLOSS);
      for (y = 0; y < 5; y++) {
        push(); move(0, bead(0, y)[1], -0.1); rz(PI / 2); size(0.5, 2.2, 0.5); draw(shape.rod, C.sky, METAL); pop();
        for (x = 0; x < COLS; x++) {
          var o = cell(b, x, y), at = bead(x, y), on = b.on[y][x], g; o.mt -= dt; o.sing = (o.sing || 0) * Math.exp(-5 * dt); g = spring(o, 'j', on ? 1 : 0.62, Math.min(dt, 0.03), 260, 12);
          push(); move(at[0], at[1] + (on ? o.sing * 0.06 + (b.p[y][x] - 3) * 0.018 : 0), (on ? 0.08 : 0) + (o.held ? 0.15 : 0)); spot(x + ',' + y, 0.24);
          rz((o.held ? sin(t * 20) * 0.1 : 0) + (on && b.play ? sin(t * 6 + x) * 0.08 : 0)); size(0.2 * g); push(); size(1.05, 0.95 + o.sing * 0.25, 0.95); draw(ball, on ? ROWS[y].c : dim(ROWS[y].c), GLOSS); pop();
          if (on) { if (b.p[y][x] > 4) part(cone, 0, 0.75, 0, 0.4, 0.6, 0.4, MANY[(x + y * 3) % 12]); else if (b.p[y][x] < 2) part(ball, 0, 0.75, 0, 0.75, 0.35, 0.75, MANY[(x * 2 + y) % 12]); }
          move(0, 0.08, 0.88); face(o.mt > 0 ? o.mood : !on ? 'sleepy' : o.sing > 0.25 ? 'wow' : 'calm', 0.27, 0.38, [s.aim[0], -s.aim[1]], t, { seed: x + y * 3, mute: !on }); pop();
        }
      }
      var to = b.play && b.step >= 0 ? bead(b.step, 0)[0] : -1.95; b.bird.x += (to - b.bird.x) * (1 - Math.exp(-16 * dt)); var fly = b.play ? abs(sin((1 - clamp(b.wait / b.pace, 0, 1)) * PI)) * 0.16 : 0;
      push(); move(b.bird.x, 1.5 + fly, 0); spot('bird', 0.22); part(ball, 0, 0.11, 0, 0.13, 0.12, 0.13, C.sun, GLOSS); part(cone, 0.1, 0.11, 0.06, 0.05, 0.02, 0.02, C.tang); for (x = -1; x <= 1; x += 2) { push(); move(x * 0.12, 0.12, 0); rz(x * (fly ? 0.8 : -0.5)); part(ball, x * 0.05, 0, 0, 0.07, 0.02, 0.05, C.tang); pop(); } push(); move(0, 0.15, 0.115); face(b.play ? 'happy' : 'calm', 0.028, 0.04, [s.aim[0], -s.aim[1]], t); pop(); pop();
      if (b.play && sin(t * 2) > 0.2) { push(); move(0, 0, -0.6); bits(s); pop(); } else bits(s);
    },
    tap: function (id) {
      if (id === 'bird') { if (!band.play) playing(true); else { band.pace = clamp(band.pace * R.any([0.7, 1.4, 0.85, 1.2]), 0.09, 0.5); say('bird', line('tempo', 'Faster!|Slower!|And a one, and a two|I conduct, you clap')); bandNote(); } return; }
      var q = id.split(','), x = +q[0], y = +q[1], on = band.on[y][x] = !band.on[y][x], c = cell(band, x, y); c.jV = 8; if (on) { sing(band, y, x, 1.2); feel(c, 'happy', 0.8); } else { tone([[300, 180]], 'sine', 0.1); } bandNote();
      if (R() < 0.25) say(id, on ? line('wake', 'La!|My moment|Mi mi mi|Laaaa|From the top!|I was asleep') : line('zz', 'Finally, a break|Zzz|Wake me for the chorus|Was I flat?'));
    },
    hold: function (id) {
      if (id === 'bird') { feelBand('love'); say('bird', 'Encore!'); return; } var q = id.split(','), x = +q[0], y = +q[1], c = cell(band, x, y); if (!band.on[y][x]) { band.on[y][x] = true; bandNote(); }
      feel(c, 'cool', 3); c.sing = 3; find('solo'); say(id, line('solo', 'SOLO!|Stand back|This one is for mum|Watch this')); var f = pitch(band, y === 4 ? 2 : y, band.p[y][x]), run = [0, 1, 2, 3, 2, 4, 3, 5, 6].map(function (n) { return pitch(band, y === 4 ? 2 : y, n + R.n(3)); }); run.push(f); tone(run, 'square', 0.09, { free: true, ring: 1.6 }); var at = bead(x, y); burst('star', at[0], at[1], 0.3, 10, 0.9);
    },
    grab: function (id) { if (id === 'bird') return; var q = id.split(','); if (!band.on[+q[1]][+q[0]]) { band.on[+q[1]][+q[0]] = true; bandNote(); } cell(band, +q[0], +q[1]).held = true; band.pull = band.p[+q[1]][+q[0]]; },
    drag: function (id, dx, dy, g) {                      // up is higher, down is lower
      if (id === 'bird') return; var q = id.split(','), x = +q[0], y = +q[1], n; band.pull = clamp(band.pull + dy * 5, 0, 11.9); n = Math.floor(band.pull); if (n === band.p[y][x]) return; band.p[y][x] = n; cell(band, x, y).mood = n > 8 ? 'strain' : 'wow'; cell(band, x, y).mt = 0.5; sing(band, y, x); g.notes = (g.notes || 0) + 1; if (g.notes > 5) find('tuner'); if (n > 9) say(id, line('high', 'Too high!|Aaaah!|Glass is breaking'));
    },
    drop: function (id) { if (id !== 'bird') { var q = id.split(','); cell(band, +q[0], +q[1]).held = false; } },
    shake: function () { var p = band; band = song(fresh(), true); band.x = p.x; playing(true); feelBand('dizzy'); }
  };
  function cell(b, x, y) { var i = y * COLS + x; return b.x[i] || (b.x[i] = { j: 0.6, mt: 0, mood: 'calm' }); }
  function feelBand(m) { for (var i = 0; i < 40; i++) feel(cell(band, i % 8, i >> 3), m, 2); }
  var dims = {};
  function dim(c) { var k = c.join(); return dims[k] || (dims[k] = c.map(function (n, i) { return n * 0.35 + C.cobalt[i] * 0.5; })); }

  // ══ Rents: who lives behind this door? ═════════════════════════════════════
  var PLACES = [
    ['the beach', 'bfeaff', 'f5d896', function (t) { part(ball, -0.2, 0.95, -0.1, 0.12, 0.12, 0.04, C.sun, GLOW); push(); move(0.28, 0, -0.1); size(1.6); THING.palm(t, C.tang); pop(); part(ball, 0, 0.02, -0.2, 0.5, 0.05, 0.1, WATER, GLOSS); }],
    ['the moon', '1b1740', 'b9b4ae', function (t) { for (var i = 0; i < 6; i++) part(dot, -0.35 + i * 0.14, 0.6 + sin(i * 4) * 0.35, -0.3, 0.015, 0.015, 0.015, C.white, GLOW); part(ball, 0.22, 1.02, -0.2, 0.1, 0.1, 0.05, C.cobalt); part(tube, -0.25, 0.01, 0, 0.1, 0.012, 0.08, STONE); }],
    ['a forest', '2f7d4f', '5aa83a', function (t) { for (var i = 0; i < 4; i++) { push(); move(-0.36 + i * 0.24, 0, -0.25 + (i % 2) * 0.1); size(2 + (i % 3) * 0.5); THING.pine(t); pop(); } }],
    ['the bottom of the sea', '0f5c8c', 'f5d896', function (t) { for (var i = 0; i < 5; i++) { var e = (t * 0.3 + i * 0.21) % 1; part(dot, -0.35 + i * 0.17, e * 1.2, 0, 0.025, 0.025, 0.025, WATER, GLOSS, true); } push(); move(sin(t * 0.7) * 0.4, 0.85, -0.15); ry(cos(t * 0.7) > 0 ? PI / 2 : -PI / 2); size(0.7); THING.whale(t, C.sun, { a: 1 }); pop(); for (i = 0; i < 3; i++) part(ball, -0.3 + i * 0.3, 0.12, -0.2, 0.02, 0.18 + 0.02 * sin(t * 2 + i), 0.02, LEAF); }],
    ['a disco', '3a1060', '1d1512', function (t) { push(); move(0, 1.02, 0); ry(t); part(ball, 0, 0, 0, 0.12, 0.12, 0.12, C.white, METAL); pop(); for (var i = 0; i < 9; i++) part(cube, -0.3 + i % 3 * 0.3, 0.01, -0.25 + (i / 3 | 0) * 0.25, 0.14, 0.012, 0.11, MANY[(i + (t * 3 | 0)) % 12], GLOW); }],
    ['a snowstorm', 'cfe9ff', 'ffffff', function (t) { for (var i = 0; i < 9; i++) { var e = (t * 0.35 + i * 0.13) % 1; part(dot, -0.4 + (i * 0.37 + e * 0.2) % 0.8, 1.15 - e * 1.1, 0.05 - (i % 3) * 0.12, 0.02, 0.02, 0.02, C.white, MATTE, true); } push(); move(0.28, 0, -0.1); size(1.5); THING.snowman(t, RED, { mt: 0 }); pop(); }],
    ['a library', '6b3f26', 'a8693a', function () { for (var r = 0; r < 3; r++) { part(cube, 0, 0.3 + r * 0.32, -0.3, 0.44, 0.015, 0.07, WOOD); for (var i = 0; i < 8; i++) part(cube, -0.37 + i * 0.105, 0.41 + r * 0.32, -0.3, 0.035, 0.09 + (i * 7 + r) % 3 * 0.012, 0.05, MANY[(i * 5 + r * 3) % 12]); } }],
    ['a kitchen', 'ffe9a8', 'f0432f', function (t) { part(cube, 0, 0.15, -0.25, 0.44, 0.15, 0.1, C.white); part(tube, -0.2, 0.36, -0.2, 0.08, 0.06, 0.08, GREY, METAL); part(dot, -0.2 + sin(t * 2) * 0.02, 0.5 + (t * 0.4 % 0.3), -0.2, 0.04, 0.04, 0.04, C.white, MATTE, true); part(cube, 0.2, 0.75, -0.3, 0.18, 0.14, 0.06, C.cobalt); }],
    ['a desert', 'ffb45e', 'f5d896', function (t) { part(ball, 0.15, 0.9, -0.3, 0.16, 0.16, 0.05, C.tang, GLOW); push(); move(-0.28, 0, -0.1); size(2); THING.cactus(t, C.pink); pop(); part(cone, 0.25, 0, -0.25, 0.22, 0.35, 0.1, SAND); }],
    ['a circus', 'f0432f', 'f5d896', function (t) { for (var i = 0; i < 6; i++) part(cube, -0.4 + i * 0.16, 0.95, -0.28, 0.08, 0.2, 0.02, i % 2 ? C.white : RED); for (i = 0; i < 3; i++) { var a = t * 4 + i * 2.09; part(dot, cos(a) * 0.2, 1 + sin(a) * 0.12, 0.1, 0.04, 0.04, 0.04, MANY[i * 3], GLOSS); } }],
    ['a cloud', '9fd8ff', 'ffffff', function (t) { for (var i = 0; i < 6; i++) part(ball, -0.36 + i * 0.145, 0.03 + (i % 2) * 0.04, -0.1 + (i % 3) * 0.1, 0.13, 0.1, 0.12, C.white); push(); move(0, 0.92, -0.25); rz(PI); rx(0); size(0.3); [RED, C.sun, C.limeD, C.cobalt].forEach(function (c, i) { push(); size(1 - i * 0.16); draw(kit.arc, c, MATTE, true); pop(); }); pop(); }],
    ['a cave', '2a211d', '5a4a40', function (t) { for (var i = 0; i < 5; i++) { push(); move(-0.36 + i * 0.18, 1.25, -0.15); rz(PI); part(cone, 0, 0, 0, 0.06, 0.2 + i % 3 * 0.1, 0.06, STONE); pop(); } push(); move(0.28, 0, -0.1); size(1.3); THING.crystal(t, MINT); pop(); if (sin(t) > 0) { part(dot, -0.28, 0.7, -0.25, 0.03, 0.03, 0.02, C.sun, GLOW); part(dot, -0.18, 0.7, -0.25, 0.03, 0.03, 0.02, C.sun, GLOW); } }],
    ['a greenhouse', 'd8f5c0', '7cc242', function (t) { for (var i = 0; i < 4; i++) { push(); move(-0.34 + i * 0.23, 0, -0.2); size(2.2 + i % 2); THING.flower(t + i, MANY[i * 2 + 3]); pop(); } }],
    ['a city at night', '1c2350', '3d3a4a', function (t) { for (var i = 0; i < 4; i++) { push(); move(-0.35 + i * 0.23, 0, -0.25); size(1.4 + (i * 7 % 3) * 0.5); THING.tower(t + i, MANY[i * 3 + 1]); pop(); } }],
    ['a volcano', '4a1020', '8f3f2a', function (t) { push(); move(0.1, 0, -0.2); size(2.2); THING.volcano(t, RED, { a: 0, hot: 1 }); pop(); part(ball, 0, 0.01, 0.1, 0.4, 0.02, 0.08, C.tang, GLOW); }],
    ['an upside-down room', 'ff9fc6', 'fff0d8', function (t) { push(); move(0, 1.2, -0.1); rz(PI); part(cube, 0.1, 0.2, 0, 0.16, 0.015, 0.12, WOOD); part(tube, 0.1, 0.1, 0, 0.02, 0.1, 0.02, WOOD); part(tube, 0.1, 0.25, 0, 0.04, 0.04, 0.04, C.cobalt); pop(); part(tube, -0.2, 0.1, -0.1, 0.005, 0.1, 0.005, INK); part(cone, -0.2, 0.18, -0.1, 0.07, 0.07, 0.07, C.sun, GLOW); }]
  ];
  var DOING = [
    ['having a bath', function (t) { part(ball, 0, 0.12, 0.2, 0.34, 0.16, 0.16, C.white, GLOSS); for (var i = 0; i < 5; i++) part(dot, -0.2 + i * 0.1, 0.26 + 0.02 * sin(t * 3 + i), 0.2, 0.05, 0.05, 0.05, SNOW, MATTE, true); }],
    ['baking', function (t) { part(cube, 0, 0.14, 0.24, 0.26, 0.015, 0.1, WOOD); part(tube, 0, 0.19, 0.24, 0.1, 0.04, 0.08, C.cream); part(cone, 0, 0.22, 0.24, 0.02, 0.07, 0.02, C.tang, GLOW); }], ['reading upside down', function () { part(cube, 0, 0.26, 0.3, 0.1, 0.07, 0.015, RED); }],
    ['painting you', function (t) { part(cube, 0.27, 0.35, 0.2, 0.12, 0.14, 0.012, C.white); push(); move(0.27, 0.36, 0.215); face('happy', 0.03, 0.04, null, t); pop(); }], ['counting coins', function (t) { for (var i = 0; i < 6; i++) { push(); move(-0.25, 0.02 + i * 0.03, 0.22); size(0.07); draw(shape.coin, C.gold, METAL); pop(); } }],
    ['watching television', function (t) { part(cube, -0.27, 0.15, 0.22, 0.11, 0.1, 0.06, INK); part(cube, -0.27, 0.16, 0.285, 0.09, 0.07, 0.006, MANY[(t * 2 | 0) % 12], GLOW); }], ['weightlifting', function (t) { var y = 0.75 + 0.14 * sin(t * 3); stick(0, y, 0.15, 0.3, 0.1, 0, GREY); part(tube, -0.3, y, 0.15, 0.03, 0.09, 0.09, INK); part(tube, 0.3, y, 0.15, 0.03, 0.09, 0.09, INK); }],
    ['practising the drums', function (t) { part(tube, 0, 0.1, 0.25, 0.12, 0.09, 0.1, RED); stick(0.07, 0.28 + abs(sin(t * 8)) * 0.06, 0.25, 0.08, 0.06, 0.7, WOOD); stick(-0.07, 0.28 + abs(cos(t * 8)) * 0.06, 0.25, 0.08, 0.06, -0.7, WOOD); }], ['growing a pumpkin', function () { part(ball, 0.26, 0.1, 0.2, 0.13, 0.1, 0.12, C.tang); part(tube, 0.26, 0.21, 0.2, 0.015, 0.025, 0.015, LEAF); }], ['hiding', function (t) { part(cube, 0, 0.18, 0.28, 0.24, 0.18, 0.06, WOOD); }],
    ['feeding a duck', function (t) { push(); move(-0.25, 0, 0.25); size(1.2); THING.duck(t, C.sun, { a: 0 }); pop(); }], ['inventing something', function (t) { part(cube, 0.26, 0.09, 0.22, 0.1, 0.09, 0.08, GREY, METAL); part(dot, 0.26, 0.22, 0.22, 0.04, 0.04, 0.04, sin(t * 8) > 0 ? RED : LEAF, GLOW); }], ['asleep standing up', function () { part(cube, 0, 0.6, -0.15, 0.2, 0.12, 0.05, C.white); }], ['having a party alone', function (t) { for (var i = 0; i < 3; i++) { part(ball, -0.3 + i * 0.3, 1 + 0.04 * sin(t * 2 + i), 0, 0.07, 0.09, 0.07, MANY[i * 4 + 1], GLOSS); } }]
  ];
  var HELLO = 'Yes?|Who is it?|It is open!|One moment…|Nobody is home|Password?|Not today, thank you|Is that the pizza?|Come in, quickly!|Did you bring the duck?|We are closed|Knock louder|Is it Sunday already?|I paid! I promise!|Wrong door|I am in the bath|Who sent you?|Finally|Shh, the baby|What year is it?', LATER = 'Oh! Visitors|Close the door, it is cold|Do you live here too?|You have seen nothing|Tea?|This is not what it looks like|I can explain|Welcome!|How did you get in?|Mind the step|I was just leaving|Do you like it?|Took you long enough|Sit anywhere|Have we met?|Rent? What rent?|You are letting the cloud out|Is this about the noise?|I tidied up for you|It is bigger on the inside';
  var OUT = [['confetti', 'a surprise party'], ['star', 'a lot of stars'], ['drop', 'all that water'], ['leaf', 'a gust of leaves'], ['feather', 'a pillow fight'], ['heart', 'a great deal of love'], ['note', 'loud music'], ['smoke', 'something burning'], ['petal', 'spring'], ['spark', 'fireworks'], ['wool', 'forty balls of wool'], ['puff', 'nothing but a sneeze']];
  var street = { n: 0, at: 0, to: 0, v: 0, made: {}, seen: {}, out: [] };
  function house(n) {
    if (street.made[n]) return street.made[n];
    var r = dice(n * 7919 + 13), ks = Object.keys(street.made); if (ks.length > 40) ks.forEach(function (k) { if (abs(k - n) > 6) delete street.made[k]; });
    return (street.made[n] = { n: n, wall: r.any(MANY), door: r.any(MANY), roof: r.any(MANY), top: r.n(4), knob: r.n(3), win: r.n(3), tall: r.to(0, 0.5), place: r.n(PLACES.length), doing: r.n(DOING.length), who: creature(r), out: r.n(OUT.length), mood: r.any(['calm', 'happy', 'wow', 'cool', 'love', 'sleepy', 'mad', 'scared']), plant: r.n(4), mt: 0, o: 0, want: 0, knock: 0, wrong: r() < 0.06, many: r() < 0.12 });
  }
  function doorNote() {
    var h = house(Math.round(street.to)), key = String(h.n).replace(/\B(?=(\d{3})+$)/g, ',');
    if (h.want > 0.3) caption(h.who.name + ' lives in ' + PLACES[h.place][0], 'Number ' + key + '. ' + (h.many ? 'All of them are ' : 'Right now: ') + DOING[h.doing][0] + '.');
    else caption('Number ' + key, h.knock ? 'Somebody is in there.' : 'Knock, or pull the handle.');
  }
  function openDoor(h, on) {
    h.want = on ? 1 : 0; tone(on ? [[180, 260], [230, 190]] : [[120, 60]], on ? 'sawtooth' : 'triangle', on ? 0.16 : 0.12, { dull: 700 }); doorNote(); if (!on) return;
    var first = !street.seen[h.n]; street.seen[h.n] = 1; var many = Object.keys(street.seen).length; find('door1'); if (many >= 5) find('door5'); if (many >= 25) find('door25');
    setTimeout(function () {
      if (h.want < 0.5 || P.on !== 'rents') return; var x = h.n - street.at; feel(h, h.mood, 2.5);
      if (first || R() < 0.4) { burst(OUT[h.out][0], x * 2.5, 0.1, 0.4, h.wrong ? 40 : 18, 1.3); }
      if (h.wrong) { say('who' + h.n, 'WRONG HOUSE!'); feel(h, 'mad', 3); find('wrong'); setTimeout(function () { openDoor(h, false); }, 1300); tone([[160, 80], [140, 60]], 'sawtooth', 0.25); }
      else { say('who' + h.n, line('later', LATER)); chirp(h.who, true); }
    }, 380);
  }
  P.defs.rents = {
    open: 'Knock on a door', soft: function (id) { return !id || id.indexOf('door') === 0; }, field: hex('3fd8c6'), tilt: 0.1, wide: 2.75, high: 4, spread: true, bits: [hex('a8f2e8'), C.white, C.sun],
    acts: function () { var h = house(Math.round(street.to)); return [[h.want > 0.3 ? 'Close the door' : 'Open the door', function () { openDoor(house(Math.round(street.to)), house(Math.round(street.to)).want < 0.3); acts(); }], ['Next house', function () { go(1); }], ['Far away', function () { var n = 1 + R.n(9999999); street.at = n - 5; street.to = n; tone([[200, 900]], 'sine', 0.5); doorNote(); find('faraway'); acts(); }]]; },
    start: function () { if (!street.n) { street.n = 1 + R.n(9999); street.at = street.to = street.n; } doorNote(); },
    draw: function (s) {
      var w = street, t = s.t, dt = s.dt; if (!w.held) { w.at += (w.to - w.at) * (1 - Math.exp(-7 * dt)); }
      var near = Math.round(w.at), span = Math.ceil(s.span / 2.5) + 1;
      part(K.box(14, 0.06, 1.1, 0.04), 0, -1.56, 0.75, 1, 1, 1, hex('17a594')); part(K.box(14, 0.02, 0.28, 0.01), 0, -1.49, 1.35, 1, 1, 1, C.cream);
      for (var n = near - span; n <= near + span; n++) {
        if (n < 1) continue; var h = house(n), x = (n - w.at) * 2.5, up = h.tall; h.mt -= dt; h.o = spring(h, 'o', h.want, Math.min(dt, 0.03), 70, 9); var o = clamp(h.o, 0, 1.15);
        push(); move(x, -1.5, 0); h.shV = h.shV || 0; move(spring(h, 'sh', 0, Math.min(dt, 0.03), 600, 14), 0, 0);
        // the front wall, with a hole where the door is
        for (var i = -1; i <= 1; i += 2) part(K.box(0.3, 0.75, 0.1, 0.03), i * 0.79, 0.75, 0, 1, 1, 1, h.wall);
        push(); move(0, 1.5 + 0.42 + up / 2 - 0.04, 0); size(1, (0.46 + up / 2) / 0.46, 1); draw(K.box(1.09, 0.46, 0.1, 0.03), h.wall, MATTE); pop();
        for (i = -1; i <= 1; i += 2) part(K.box(0.045, 0.76, 0.14, 0.03), i * 0.5, 0.76, 0, 1, 1, 1, C.white); part(K.box(0.55, 0.045, 0.14, 0.03), 0, 1.52, 0, 1, 1, 1, C.white);
        var top = 2.34 + up;
        if (h.top === 0) for (i = -1; i <= 1; i += 2) { push(); move(i * 0.56, top + 0.22, 0); rz(-i * 0.45); part(K.box(0.7, 0.06, 0.2, 0.05), 0, 0, 0, 1, 1, 1, h.roof); pop(); if (i > 0) part(cone, 0, top - 0.02, 0, 1.05, 0.5, 0.09, h.wall); }
        else if (h.top === 1) part(K.box(1.2, 0.09, 0.2, 0.06), 0, top + 0.05, 0, 1, 1, 1, h.roof); else if (h.top === 2) part(shape.dome, 0, top - 0.02, 0, 1.12, 0.62, 0.16, h.roof); else for (i = 0; i < 4; i++) part(cube, -0.82 + i * 0.547, top + 0.08, 0, 0.15, 0.12, 0.1, h.roof);
        if (h.top % 2 === 0) { part(cube, 0.7, top + 0.45, -0.08, 0.1, 0.24, 0.08, C.brown); var e = (t * 0.35 + n * 0.3) % 1; part(dot, 0.7 + e * 0.15, top + 0.75 + e * 0.5, -0.08, 0.05 + e * 0.08, 0.05 + e * 0.08, 0.05, C.white, MATTE, true); }
        for (i = -1; i <= 1; i += 2) { push(); move(i * 0.55, 1.98 + up * 0.6, 0.1); part(h.win === 1 ? tube : cube, 0, 0, 0, 0.19, 0.22, 0.02, C.white); var lit = sin(t * 0.4 + n * 3 + i) > -0.3; part(cube, 0, 0, 0.015, 0.15, 0.18, 0.015, lit ? C.sun : C.cobalt, lit ? GLOW : GLOSS); if (lit && sin(t * 0.6 + n * 5 + i * 2) > 0.3) { push(); move(sin(t) * 0.05, -0.08, 0.028); part(dot, 0, 0, 0, 0.085, 0.095, 0.012, h.roof); push(); move(0, 0.03, 0.012); face('calm', 0.02, 0.032, [s.aim[0], -s.aim[1]], t, { seed: n, mute: true }); pop(); pop(); } part(bar, 0, 0, 0.032, 0.15, 0.05, 0.02, C.white); pop(); }
        push(); move(0, 1.75, 0.1); part(cube, 0, 0, 0, 0.2, 0.075, 0.015, C.white); push(); move(0, 0.01, 0.02); face(h.want > 0.5 ? 'happy' : h.knock ? 'wow' : 'calm', 0.028, 0.045, [s.aim[0], -s.aim[1]], t, { seed: n }); pop(); pop();
        if (h.plant) for (i = -1; i <= 1; i += 2) { push(); move(i * 0.82, 0, 0.35); part(tube, 0, 0.1, 0, 0.1, 0.1, 0.1, C.tang); move(0, 0.18, 0); size(h.plant === 2 ? 1.5 : 1.8); [THING.flower, THING.cactus, THING.pine][h.plant - 1](t + i, h.door); pop(); }
        part(K.box(0.42, 0.02, 0.18, 0.015), 0, 0.02, 0.34, 1, 1, 1, h.door);
        // what is behind it
        if (o > 0.02) {
          var pl = PLACES[h.place]; push(); move(0, 0.02, -0.5); part(K.box(0.62, 0.8, 0.03, 0.01), 0, 0.76, -0.4, 1, 1, 1, hexOf(pl[1])); part(K.box(0.62, 0.02, 0.45, 0.01), 0, 0, 0, 1, 1, 1, hexOf(pl[2])); part(K.box(0.03, 0.8, 0.45, 0.01), -0.6, 0.76, 0, 1, 1, 1, hexOf(pl[1])); part(K.box(0.03, 0.8, 0.45, 0.01), 0.6, 0.76, 0, 1, 1, 1, hexOf(pl[1]));
          pl[3](t); if (!h.away) { push(); move(0, h.hop > 0 ? sin((h.hop -= dt * 2) * PI) * 0.3 : 0, 0.02); DOING[h.doing][1](t); push(); move(0, 0.4, 0); spot('who' + n, 0.4, 2); pop(); size(0.85 * (1 + 0.1 * sin(t * 2) * (h.mt > 0 ? 1 : 0))); body(h.who, t, { mood: feelOf(h, DOING[h.doing][0] === 'asleep standing up' ? 'sleepy' : h.mood === 'wow' ? 'happy' : h.mood), up: h.mt > 0 ? 1 : 0, look: [s.aim[0], -s.aim[1]] }); pop(); }
          if (h.many) for (i = -1; i <= 1; i += 2) { push(); move(i * 0.32, abs(sin(t * 4 + i)) * 0.08, 0.1); size(0.42); body(h.who, t + i, { mood: 'happy', up: 1 }); pop(); }
          pop();
        }
        push(); move(-0.46, 0, 0.02); ry(-o * 1.9); move(0.46, 0, 0); spot('door' + n, 0.62, 0); part(K.box(0.455, 0.74, 0.035, 0.03), 0, 0.75, 0, 1, 1, 1, h.door, GLOSS);
        for (i = 0; i < 2; i++) part(K.box(0.3, 0.2, 0.012, 0.01), 0, 0.42 + i * 0.6, 0.035, 1, 1, 1, dark(h.door));
        push(); move(0.34, 0.72, 0.07); rz(h.turn > 0 ? sin((h.turn -= dt * 3) * 9) * 0.6 : 0); spot('knob' + n, 0.17, 1); if (h.knob === 0) part(ball, 0, 0, 0, 0.06, 0.06, 0.06, C.gold, METAL); else if (h.knob === 1) part(bar, -0.04, 0, 0.01, 0.09, 0.14, 0.14, C.gold, METAL); else { size(0.1); draw(shape.star, C.gold, METAL); } pop(); pop();
        pop();
      }
      w.out.forEach(function (g) { g.mt -= dt; if (!g.held) { g.y += g.vy * dt; g.vy -= 7 * dt; g.x += g.vx * dt; if (g.y < -1.48) { g.y = -1.48; if (g.vy < -1.5) { burst('puff', g.x, -1.4, 0.9, 5, 0.6); g.vy *= -0.4; } else g.vy = 0; g.vx *= Math.exp(-6 * dt); if (!g.vy && (g.rest += dt) > 1.6) { var back = (g.h.n - w.at) * 2.5 - g.x; g.x += clamp(back, -1.3 * dt, 1.3 * dt); g.go = clamp(back * 3, -1, 1); if (abs(back) < 0.06 && g.h.want > 0.3) { g.done = true; g.h.away = false; g.h.hop = 1; say('who' + g.h.n, line('back', 'Home again|What an adventure|I hate fresh air|Never do that again. Again?')); } } } } push(); move(g.x, g.y, 0.95); push(); move(0, 0.4, 0); spot('out' + g.h.n, 0.4, 3); pop(); if (g.held) rz(sin(t * 12) * 0.2); ry((g.go || 0) * 1.1); size(0.85); body(g.h.who, t, { mood: feelOf(g, g.held ? 'wow' : 'happy'), walk: g.vy === 0 && g.go ? 1 : 0, up: g.held ? 1 : 0 }); pop(); });
      w.out = w.out.filter(function (g) { return !g.done; });
      bits(s);
    },
    tap: function (id, g) {
      if (id === null) return; var n = +id.replace(/\D/g, ''), h = house(n);
      if (id.indexOf('who') === 0) { h.hop = 1; feel(h, R.any(['happy', 'love', 'wow', 'cool', 'mad', 'dizzy', 'scared'])); say(id, line('who', LATER + '|Higher!|Do that again|I live here, you know|Ooh, cold hands|My neighbour is louder|Have a biscuit|Boo!|The duck did it')); chirp(h.who, R() < 0.5); return; }
      if (id.indexOf('out') === 0) { var q = street.out.filter(function (o) { return o.h.n === n; })[0]; if (q) { q.vy = 2.6; feel(q, 'happy'); chirp(h.who, true); say(id, line('outside', 'So this is outside|Is that the sun?|I want my sofa|Hop!')); } return; }
      if (n !== Math.round(street.to)) { street.to = n; doorNote(); acts(); tone([[300, 420]], 'sine', 0.1); return; }
      if (id.indexOf('knob') === 0 || h.want > 0.3 || h.knock >= 2) { h.turn = 1; h.knock = 0; openDoor(h, h.want < 0.3); acts(); return; }
      h.knock++; h.shV += 2.4; tone([150, 150, 130], 'triangle', 0.1, { dull: 600, loud: 2 }); find('knock'); doorNote(); setTimeout(function () { say('door' + n, line('hello', HELLO)); chirp(h.who); }, 420);
    },
    hold: function (id) { if (!id) return; var h = house(+id.replace(/\D/g, '')); if (id.indexOf('who') && id.indexOf('out')) { h.shV += 6; for (var i = 0; i < 6; i++) setTimeout(function () { h.shV += 3; tone([160], 'triangle', 0.06, { dull: 600, loud: 2 }); }, i * 90); say(id, line('bang', 'ALL RIGHT, ALL RIGHT!|Police?|I am coming!|The neighbours!')); return; } feel(h, 'love', 3); var g = K.at(id); if (g) burst('heart', g[0], g[1] + 0.4, 1, 8, 0.5); find('hug'); say(id, line('hug', 'You are nice for a giant|Cosy|Stay for dinner?|Do I know you?')); tone([[392, 523], [523, 659]], 'sine', 0.14); },
    grab: function (id) { if (!id) { street.held = true; return; } if (id.indexOf('who') === 0) { var h = house(+id.slice(3)); h.away = true; street.mine = { h: h, x: 0, y: 0, vx: 0, vy: 0, rest: 0, held: true, mt: 0 }; street.out.push(street.mine); find('comeout'); tone([[420, 800]], 'sine', 0.14); } else if (id.indexOf('out') === 0) { street.mine = street.out.filter(function (o) { return 'out' + o.h.n === id; })[0]; if (street.mine) street.mine.held = true; } else if (house(+id.replace(/\D/g, '')).n === Math.round(street.to)) street.pull = true; else street.held = true; },
    drag: function (id, dx, dy, g) {
      var w = street; if (w.mine) { var f = K.flat(g.x, g.y); w.mine.x = f[0]; w.mine.y = f[1] - 0.4; w.mine.rest = 0; return; }
      if (w.pull) { var h = house(Math.round(w.to)); if (g.far < 0.5 && abs(g.fy) < 0.6 && dx < 0 && h.want < 0.5 && g.fx < -0.35) { w.pull = false; g.dead = true; openDoor(h, true); acts(); return; } if (g.fx > 0.35 || (h.want > 0.5 && g.fx < -0.35)) { w.pull = false; w.held = true; } return; }
      if (w.held && !g.dead) w.at -= dx / 2.5;
    },
    drop: function (id, g) {
      var w = street; if (w.mine) { var m = w.mine; w.mine = null; m.held = false; m.vx = clamp(g.vx, -4, 4); m.vy = clamp(g.vy, -2, 5); if (Math.hypot(g.vx, g.vy) > 2) { feel(m, 'scared', 2); say('out' + m.h.n, line('fly', 'Waaah!|My slippers!|I can see my house!')); } return; }
      w.pull = false; if (!w.held) return; w.held = false; w.to = Math.max(1, Math.round(w.at - clamp(g.vx * 0.12, -3, 3))); doorNote(); acts();
    },
    shake: function () { for (var i = -1; i <= 1; i++) { var h = house(Math.max(1, Math.round(street.to) + i)); h.shV = 9; openDoor(h, true); } acts(); }
  };
  function go(k) { street.to = Math.max(1, Math.round(street.to) + k); doorNote(); acts(); tone([[300, 420]], 'sine', 0.1); }
  function dark(c) { var k = 'd' + c.join(); return dims[k] || (dims[k] = c.map(function (n) { return n * 0.62; })); }
  function hexOf(h) { return dims[h] || (dims[h] = hex(h)); }

  // ══ Hotel: the front desk ══════════════════════════════════════════════════
  var ITEM = {
    'a pillow': function () { part(cube, 0, 0.09, 0, 0.17, 0.07, 0.11, C.white); }, 'a cup of tea': function (t) { part(tube, 0, 0.08, 0, 0.09, 0.08, 0.09, C.cobalt, GLOSS); part(tube, 0, 0.15, 0, 0.075, 0.01, 0.075, WOOD); part(dot, 0.02 * sin(t * 3), 0.24 + t * 0.2 % 0.1, 0, 0.025, 0.035, 0.025, C.white, MATTE, true); },
    'a cake': function (t) { part(tube, 0, 0.07, 0, 0.14, 0.07, 0.14, C.pink); part(tube, 0, 0.14, 0, 0.145, 0.015, 0.145, C.white); part(tube, 0, 0.2, 0, 0.01, 0.05, 0.01, C.cobalt); part(dot, 0, 0.27, 0, 0.018, 0.03 + 0.006 * sin(t * 20), 0.018, C.sun, GLOW); }, 'a fish': function (t) { push(); move(0, 0.1, 0); rz(sin(t * 7) * 0.2); part(ball, 0, 0, 0, 0.13, 0.07, 0.04, C.tang, GLOSS); part(cone, -0.17, 0, 0, 0.06, 0.06, 0.015, C.tang); part(dot, 0.08, 0.02, 0.035, 0.015, 0.015, 0.01, INK); pop(); },
    'an umbrella': function () { part(tube, 0, 0.14, 0, 0.01, 0.15, 0.01, WOOD); part(shape.dome, 0, 0.2, 0, 0.17, 0.1, 0.17, RED); }, 'a balloon': function (t) { part(tube, 0, 0.12, 0, 0.004, 0.13, 0.004, INK); part(ball, sin(t) * 0.01, 0.34, 0, 0.11, 0.13, 0.11, PURPLE, GLOSS); }, 'a cactus': function (t) { size(1.2); THING.cactus(t, C.pink); },
    'a book': function () { part(cube, 0, 0.05, 0, 0.13, 0.04, 0.1, C.wine); part(cube, 0.01, 0.05, 0.01, 0.125, 0.03, 0.1, C.cream); }, 'one sock': function () { part(tube, 0, 0.16, 0, 0.05, 0.1, 0.05, C.lime); part(ball, 0.05, 0.05, 0, 0.1, 0.05, 0.05, C.lime); part(tube, 0, 0.24, 0, 0.053, 0.02, 0.053, RED); }, 'a duck': function (t) { size(1.5); THING.duck(t, C.sun, { a: 0 }); },
    'a potion': function (t) { part(ball, 0, 0.09, 0, 0.1, 0.09, 0.1, PURPLE, [0.1, 0, 0.3 + 0.2 * sin(t * 5), 0]); part(tube, 0, 0.2, 0, 0.03, 0.06, 0.03, PURPLE, GLOSS); part(dot, 0, 0.27, 0, 0.035, 0.025, 0.035, WOOD); }, 'an alarm clock': function (t) { push(); rz(sin(t * 30) * 0.05 * (sin(t) > 0.7 ? 1 : 0)); part(tube, 0, 0.12, 0, 0.1, 0.1, 0.05, C.sun); part(dot, 0, 0.12, 0.045, 0.075, 0.075, 0.01, C.white); stick(0, 0.14, 0.055, 0.03, 0.04, t, INK); part(dot, 0.08, 0.23, 0, 0.035, 0.03, 0.03, RED); part(dot, -0.08, 0.23, 0, 0.035, 0.03, 0.03, RED); pop(); },
    'a trumpet': function () { push(); move(0, 0.1, 0); rz(PI / 2); part(tube, 0, 0, 0, 0.02, 0.14, 0.02, C.gold, METAL); move(0, -0.2, 0); part(cone, 0, 0, 0, 0.08, 0.12, 0.08, C.gold, METAL); pop(); }, 'a melon': function () { part(ball, 0, 0.12, 0, 0.16, 0.12, 0.13, LEAF); part(ball, 0, 0.12, 0, 0.05, 0.123, 0.133, PINE); }, 'a magnet': function () { push(); move(0, 0.17, 0); rz(PI); size(0.1); draw(kit.arc, RED); pop(); part(cube, 0.1, 0.06, 0, 0.022, 0.04, 0.02, C.white); part(cube, -0.1, 0.06, 0, 0.022, 0.04, 0.02, C.white); }, 'a candle': function (t) { part(tube, 0, 0.1, 0, 0.04, 0.1, 0.04, C.cream); part(dot, 0, 0.24, 0, 0.022, 0.04 + 0.008 * sin(t * 17), 0.022, C.tang, GLOW); }
  }, ITEMS = Object.keys(ITEM);
  var WANTS = 'I would like a room with no corners|One night. Or nine hundred|Do you take buttons?|My last hotel floated away|A bed for me and my shadow|Something quiet, near the noise|I booked yesterday, for last week|Is breakfast shaped like anything?|I am in disguise. Act normal|One room, hold the walls|My luggage has luggage|Do the pillows bite?|I need to sleep upside down|Is the moon included?|I am allergic to Tuesdays|A room with a view of the room|I was told there would be cake|Where do I park my cloud?|I only walk on odd floors|Wake me last spring|Is this the bus?|I have been standing here since 1904|A room for one and a half|I will pay in compliments';
  var LOVE = 'My favourite!|How did you know?|I will treasure it|I am never leaving|Marry this hotel!|This is the best day|You understand me', MEH = 'Oh. Thanks|Interesting|I have nine of these|Is it a hat?|Hmm. Crunchy|I shall lick it later|It smells of Wednesday', HATE = 'Get it away!|How DARE you|I am calling my mother|That is my cousin!|No. No no no|It is looking at me';
  var REVIEW = ['The bed was too flat|A ghost made my breakfast. Lovely ghost|The bell speaks to me|I left with a different head|Very soft walls|Nobody asked about the goat|I slept for a week by accident|The stairs went sideways|Would float again', 'and the soup was loud|and I kept the door|but the moon was crooked|and everyone clapped|though my sock is missing|and I have told no one|and the lift knows my name|but I forgive the carpet|and I am coming back as a lamp'];
  var hotel = { guests: [], desk: [], n: 0, ring: 99, bag: [], night: 0 };
  function dealDesk() { while (hotel.desk.length < 5) { var i = line('desk', ITEMS); if (hotel.desk.some(function (d) { return d.k === i; })) continue; hotel.desk.push({ k: i, born: 0 }); } }
  function arrive() {
    var h = hotel, r = dice(fresh()), g = { who: creature(r), x: 4.6, y: 0, vy: 0, want: 0, love: r.few(ITEMS, 5), bag: r.n(6), bagc: r.any(MANY), mood: 'calm', mt: 0, given: 0, stars: 3, big: 1, turns: 0, i: h.n++ };
    g.hate = r.few(ITEMS.filter(function (k) { return g.love.indexOf(k) < 0; }), 4); if (h.guests.filter(function (q) { return !q.leaving; }).length >= 3) leave(h.guests.filter(function (q) { return !q.leaving; })[0]);
    h.guests.push(g); h.ring = 0; find('checkin'); if (h.n >= 10) find('guest10'); tone([1568, 2093], 'sine', 0.3, { ring: 3 }); lineUp(); caption(g.who.name + ' has arrived', 'A ' + KINDS[g.who.b] + ' with ' + ['no luggage', 'a suitcase', 'three parcels', 'a goldfish', 'a lamp', 'a very long scarf'][g.bag] + '. Give them something.'); setTimeout(function () { if (P.on === 'hotel') { say('g' + g.i, line('want', WANTS)); chirp(g.who); } }, 1500);
  }
  function lineUp() { var q = hotel.guests.filter(function (g) { return !g.leaving; }), n = q.length; q.forEach(function (g, i) { g.want = n === 1 ? 0.15 : (i - (n - 1) / 2) * 1.15 + 0.1; }); }
  function leave(g) {
    if (!g || g.leaving) return; g.leaving = true; g.want = g.stars > 3 ? -4.8 : 4.8; lineUp(); var s = clamp(Math.round(g.stars), 1, 5); say('g' + g.i, s > 3 ? line('bye', 'Farewell!|I will write|To my room!|Goodnight, everybody') : line('grump', 'I am leaving|Hmph|My lawyer is a goose|Never again. See you tomorrow'));
    caption('★★★★★'.slice(0, s) + '☆☆☆☆☆'.slice(0, 5 - s), '“' + line('r0', REVIEW[0]) + ' ' + line('r1', REVIEW[1]) + '.” ' + g.who.name);
  }
  // What a present does to a guest
  var FX = [
    function (g) { g.big = Math.min(1.9, g.big * 1.35); return 'grew'; }, function (g) { g.big = Math.max(0.5, g.big * 0.7); return 'shrank'; }, function (g) { g.who.col = R.any(MANY); return 'changed colour'; }, function (g) { g.who.hat = 1 + R.n(13); return 'found a hat'; }, function (g) { g.who.ear = 1 + R.n(9); return 'grew new ears'; },
    function (g) { g.float = 5; return 'floated'; }, function (g) { g.spin = 2.5; return 'danced'; }, function (g) { g.who.b = R.n(7); return 'turned into a ' + KINDS[g.who.b]; }, function (g) { g.who.legs = R.any([0, 1, 2, 3, 4]); return 'has ' + ['no legs', 'one leg', 'two legs', 'three legs', 'four legs'][g.who.legs] + ' now'; }, function (g) { g.who.eyes = R.any([1, 2, 3]); return 'sees things differently'; },
    function (g) { g.who.skin = 1 + R.n(5); return 'got a new coat'; }, function (g) { g.twin = 8; return 'saw double'; }, function (g) { g.vy = 4.5; g.spin = 1; return 'jumped for joy'; }, function (g) { g.hic = 6; return 'has the hiccups'; }, function (g) { g.flip = 6; return 'stood on their head'; }
  ];
  function give(g, item) {
    var love = g.love.indexOf(item) >= 0, hate = g.hate.indexOf(item) >= 0, what; g.given++;
    if (love) { g.stars += 1.2; feel(g, 'love', 3.5); g.vy = 2.6; say('g' + g.i, line('love', LOVE)); burst('heart', g.x, 0.1, 0.5, 12, 0.8); tone([523, 659, 784, 1047], 'triangle', 0.09, { ring: 2 }); find('loved'); } else if (hate) { g.stars -= 1.3; feel(g, 'mad', 3); say('g' + g.i, line('hate', HATE)); burst('smoke', g.x, 0.3, 0.4, 8, 0.6); tone([[220, 110], [180, 80]], 'sawtooth', 0.2); find('hated'); } else { feel(g, R.any(['happy', 'wow', 'cool', 'dizzy']), 2.5); say('g' + g.i, line('meh', MEH)); burst('star', g.x, 0.2, 0.5, 7, 0.7); chirp(g.who, true); }
    what = FX[item === 'a potion' ? R.any([0, 1, 2, 4, 7, 8, 9, 11]) : item === 'a balloon' ? 5 : R.n(FX.length)](g); if (item === 'a potion') { FX[R.any([2, 4, 7, 9])](g); find('potion'); burst('spark', g.x, 0.3, 0.5, 20, 1); }
    caption(g.who.name + (love ? ' loves ' : hate ? ' hates ' : ' takes ') + item, '…and ' + what + '.'); if (g.given >= 3) setTimeout(function () { leave(g); }, 2600);
  }
  P.defs.hotel = {
    open: 'Ring for guests', field: C.rose, tilt: 0.12, wide: 4.3, high: 4, bits: [C.cream, C.white, C.moon],
    acts: [['Ring the bell', function () { arrive(); }], ['Check them in', function () { var q = hotel.guests.filter(function (g) { return !g.leaving; }); if (q[0]) leave(q[0]); else arrive(); }], ['New gifts', function () { hotel.desk = []; dealDesk(); tone([[300, 600]], 'sine', 0.12); }]],
    start: function () { dealDesk(); if (!hotel.guests.length) setTimeout(function () { if (P.on === 'hotel' && !hotel.guests.length) arrive(); }, 700); else caption('The front desk', hotel.n + ' guests so far'); },
    draw: function (s) {
      var h = hotel, t = s.t, dt = s.dt, i, look = [s.aim[0], -s.aim[1]]; h.ring += dt; h.night += ((h.dark ? 1 : 0) - h.night) * (1 - Math.exp(-3 * dt)); h.mt = (h.mt || 0) - dt;
      push(); move(1.45, 1.4 + sin(t * 0.8) * 0.06, -0.9); spot('moon', 0.55); rz(0.35 + sin(t * 0.7) * 0.07); size(0.5); draw(shape.moon, C.moon, [0.55, 0, 0.06 + h.night * 0.3, 0]); push(); move(-0.86, 0.04, 0.5); rz(-0.35); face(h.mt > 0 ? h.mood : h.dark ? 'happy' : 'calm', 0.1, 0.14, look, t); pop(); pop();
      for (i = 0; i < 6; i++) { push(); move(-1.7 + i * 0.62, 1.2 + sin(i * 4) * 0.42, -1.2); rz(t * 0.4 + i); size(0.06 + h.night * 0.05 * (1 + sin(t * 3 + i))); draw(shape.star, i % 2 ? C.white : C.sun, GLOW, true); pop(); }
      part(K.box(3.4, 0.05, 1.3, 0.04), 0, -1.12, -0.1, 1, 1, 1, hex('e8629a')); part(K.box(1.2, 0.012, 0.5, 0.01), 0.1, -1.062, 0.05, 1, 1, 1, C.wine);
      h.guests.forEach(function (g) {
        g.mt -= dt; var d = g.want - g.x, walk = !g.held && abs(d) > 0.03 ? 1 : 0; if (!g.held) { if (g.flung) { g.x += g.flung * dt; g.flung *= Math.exp(-1.5 * dt); if (g.y <= 0 && abs(g.flung) < 0.5) g.flung = 0; } else g.x += clamp(d * 4, -1.7, 1.7) * dt; g.vy -= 7.5 * dt; if (g.float > 0) { g.float -= dt; g.vy = (0.5 + sin(t * 2) * 0.1 - g.y) * 2; } g.y += g.vy * dt; if (g.y < 0) { g.y = 0; if (g.vy < -2.5) { burst('puff', g.x, -1, 0.2, 5, 0.7); g.sqV = -7; } g.vy = g.vy < -1.5 ? -g.vy * 0.35 : 0; } }
        if (g.hic > 0) { g.hic -= dt; if (sin(t * 4.2) > 0.97 && g.y === 0) { g.vy = 1.6; tone([[500, 900]], 'square', 0.05); } } g.spin = (g.spin || 0) - dt; g.flip = (g.flip || 0) - dt; g.twin = (g.twin || 0) - dt; g.bs = (g.bs || 0.3) + (g.big - (g.bs || 0.3)) * (1 - Math.exp(-6 * dt));
        for (var q = 0; q < (g.twin > 0 ? 2 : 1); q++) {
          push(); move(g.x + q * 0.35, -1.07 + g.y, 0.05 - q * 0.3); if (g.held) rz(sin(t * 12) * 0.15); ry(walk && !g.flung ? (d < 0 ? -0.9 : 0.9) : g.spin > 0 ? g.spin * 8 : 0); push(); move(0, 0.5 * g.bs, 0); if (!q) spot('g' + g.i, 0.5 * Math.max(0.7, g.bs)); pop(); size(1.25 * g.bs); spring(g, 'sq', 0, Math.min(dt, 0.03), 260, 10); size(1 - g.sq * 0.1, 1 + g.sq * 0.15, 1 - g.sq * 0.1); if (g.flip > 0) { move(0, 0.95, 0); rz(PI); }
          body(g.who, t, { mood: g.held ? (g.wild > 3 ? 'dizzy' : 'wow') : feelOf(g, g.stars > 4 ? 'happy' : g.stars < 2 ? 'mad' : 'calm'), walk: walk, up: g.held || g.float > 0 || (g.mt > 0 && g.mood === 'love') ? 1 : 0, look: look }); pop();
        }
        push(); move(g.x + 0.42, -1.07, -0.1); if (g.bag === 1) { part(cube, 0, 0.15, 0, 0.16, 0.13, 0.07, g.bagc); part(bar, 0, 0.31, 0, 0.05, 0.06, 0.06, INK); } else if (g.bag === 2) { part(cube, 0, 0.08, 0, 0.14, 0.08, 0.1, g.bagc); part(cube, 0.02, 0.22, 0, 0.1, 0.06, 0.08, C.white); part(cube, -0.01, 0.33, 0, 0.07, 0.05, 0.06, C.tang); } else if (g.bag === 3) { part(ball, 0, 0.13, 0, 0.13, 0.13, 0.13, WATER, GLOSS); part(dot, 0.06 * sin(t * 2), 0.15, 0.12, 0.035, 0.025, 0.02, C.tang); } else if (g.bag === 4) { part(tube, 0, 0.2, 0, 0.015, 0.2, 0.015, INK); part(cone, 0, 0.34, 0, 0.14, 0.18, 0.14, C.sun, GLOW); } else if (g.bag === 5) for (i = 0; i < 4; i++) part(ball, i * 0.11, 0.03, sin(t * 2 + i) * 0.03, 0.07, 0.025, 0.05, i % 2 ? C.white : g.bagc); pop();
      });
      h.guests = h.guests.filter(function (g) { return !(g.leaving && abs(g.want - g.x) < 0.15); });
      // the desk, the bell and the gifts
      part(K.box(2.05, 0.2, 0.3, 0.05), 0, -1.62, 1.05, 1, 1, 1, C.wine); part(K.box(2.15, 0.04, 0.38, 0.035), 0, -1.4, 1.05, 1, 1, 1, C.cream);
      var d = h.ring, hit = d < 0.16 ? sin(d / 0.16 * PI) : 0; push(); move(-1.72, -1.35, 1.05); rz(0.12 * Math.exp(-d * 4) * sin(d * 46)); size(0.46); push(); move(0, 0.3, 0); spot('bell', 0.5); pop(); part(shape.button, 0, 0, 0, 0.6, 0.22, 0.6, C.wine); part(shape.dome, 0, 0.07, 0, 0.5, 0.44, 0.5, C.gold, METAL); part(shape.button, 0, 0.56 - hit * 0.09, 0, 0.1, 0.16, 0.1, C.wine); push(); move(0, 0.25, 0.47); face(d < 1.2 ? 'happy' : 'calm', 0.08, 0.13, look, t); pop(); pop();
      h.desk.forEach(function (k, n) { k.born += dt; var x = -0.98 + n * 0.66, at = k.held || [x, -1.36]; k.x = (k.x === undefined ? x : k.x) + (at[0] - (k.x === undefined ? x : k.x)) * Math.min(1, dt * 18); k.y = (k.y === undefined ? -1.36 : k.y) + (at[1] - (k.y === undefined ? -1.36 : k.y)) * Math.min(1, dt * 18); push(); move(k.x, k.y + abs(sin(t * 2 + n)) * 0.02, 1.08); push(); move(0, 0.14, 0); spot('i' + n, 0.28); pop(); ry(sin(t + n) * 0.3); size(1.25 * Math.max(0.01, K.bounce(clamp(k.born / 0.5, 0, 1)))); ITEM[k.k](t + n); pop(); });
      h.bag = h.bag.filter(function (b) { b.t += dt * 2.2; var e = Math.min(1, b.t), g = b.g; push(); move(b.x + (g.x - b.x) * e, b.y + (-0.6 + g.y - b.y) * e + sin(e * PI) * 0.9, 1.08 - e); rz(e * TAU); size(1.25); ITEM[b.k](t); pop(); if (e === 1) give(g, b.k); return e < 1; });
      bits(s);
    },
    tap: function (id) {
      var h = hotel, n = +id.slice(1);
      if (id === 'bell') { arrive(); return; } if (id === 'moon') { h.dark = !h.dark; h.mood = h.dark ? 'happy' : 'wow'; h.mt = 1.5; say('moon', line('hm', 'Lights out|Good morning!|Shh, guests|I do the night shift|Boo')); tone(h.dark ? [[600, 300]] : [[300, 600]], 'sine', 0.3); h.guests.forEach(function (g) { feel(g, h.dark ? 'sleepy' : 'wow', 3); }); find('nightshift'); return; }
      if (id[0] === 'i') { var q = h.guests.filter(function (g) { return !g.leaving; }); if (!q.length) { arrive(); return; } send(n, q.sort(function (a, b) { return a.given - b.given; })[0]); return; }
      var g = h.guests.filter(function (g) { return g.i === n; })[0]; if (!g) return; g.vy = 2.2; feel(g, R.any(['happy', 'wow', 'mad', 'cool', 'happy', 'scared'])); chirp(g.who, R() < 0.5); say(id, line('chat', WANTS + '|Boop yourself|I am a guest!|Is this room service?|That was my good side|Again, but slower|Do I get points for this?'));
    },
    hold: function (id) { if (id[0] !== 'g') { P.defs.hotel.tap(id); return; } var g = hotel.guests.filter(function (g) { return 'g' + g.i === id; })[0]; if (!g) return; feel(g, 'love', 3); g.stars += 0.5; burst('heart', g.x, -0.1, 0.5, 9, 0.5); find('hug'); say(id, line('hh', 'Five stars for hugs|Is this included?|I came for this|Do not tell the others')); tone([[392, 523], [523, 659]], 'sine', 0.14); },
    grab: function (id) { if (id[0] === 'g') { var g = hotel.guests.filter(function (g) { return 'g' + g.i === id; })[0]; if (g) { g.held = true; g.wild = 0; hotel.mine = g; say(id, line('hl', 'Room service!|Put me DOWN, please|Is this the lift?|Top floor!')); tone([[420, 760]], 'sine', 0.12); } } },
    drag: function (id, dx, dy, g) { var f = K.flat(g.x, g.y), m = hotel.mine; if (m) { m.x = f[0]; m.y = Math.max(0, f[1] + 0.5); m.vy = 0; if (g.turned) { m.wild = (m.wild || 0) + 1; if (m.wild > 3) find('dizzy'); } } else if (id[0] === 'i' && hotel.desk[+id.slice(1)]) hotel.desk[+id.slice(1)].held = [f[0], f[1] - 0.1]; },
    drop: function (id, g) {
      var h = hotel, m = h.mine; if (m) { m.held = false; h.mine = null; m.vy = clamp(g.vy, -1, 5.5); m.flung = clamp(g.vx, -5, 5); if (Math.hypot(g.vx, g.vy) > 2.5) { feel(m, R.any(['scared', 'happy', 'dizzy']), 2); say('g' + m.i, line('hf', 'Wheeee!|Check OUT!|My luggage!|I can see the kitchen!')); m.stars += R.any([-1, 1]); } if (m.wild > 3) feel(m, 'dizzy', 3); return; }
      var n = +id.slice(1), k = id[0] === 'i' && h.desk[n]; if (!k || !k.held) return; var f = k.held; k.held = null; if (f[1] < -0.95) return; var q = h.guests.filter(function (g) { return !g.leaving; }).sort(function (a, b) { return abs(a.x - f[0]) - abs(b.x - f[0]); })[0]; if (q) send(n, q);
    },
    shake: function () { hotel.guests.forEach(function (g) { g.vy = 4; feel(g, 'dizzy', 3); g.spin = 1.5; }); hotel.desk = []; dealDesk(); }
  };
  function send(n, g) { var k = hotel.desk.splice(n, 1)[0]; if (!k) return; hotel.bag.push({ k: k.k, g: g, t: 0, x: k.x, y: k.y }); tone([[300, 700]], 'sine', 0.16); setTimeout(dealDesk, 500); }

  // ══ Governance: the parliament of arches ═══════════════════════════════════
  var WHO = 'all arches|every duck|all chairs|the moon|every landlord|all left shoes|every member|all clouds|the whole street|anyone named ' + name(R) + '|all sandwiches|every second Tuesday', WHEN = 'Until further notice,|On Sundays,|When nobody is looking,|From this very minute,|In public,|While humming,|Before breakfast,|During rain,|On odd days,|After a nap,|Twice a day,|By candlelight,|With immediate effect,|Within reason,';
  var WHY = 'because the moon asked nicely|because it was raining sideways|as a favour to a goose|because nobody objected in time|for reasons of style|to confuse the pigeons|as our grandmothers intended|because the clock stopped|to keep the soup warm|in memory of a good sandwich|because the last law was boring|on the advice of a cloud|to balance the books|because somebody sneezed|as foretold by a biscuit|for the good of all ducks';
  var LAWS = [
    ['wear a hat', 'hat'], ['be enormous', 'big'], ['be tiny', 'small'], ['hop everywhere', 'hop'], ['stand on their head', 'flip'], ['dance', 'dance'], ['accept raining ducks', 'ducks'], ['live in the snow', 'snow'], ['be pink', 'pink'], ['float', 'float'], ['move slowly', 'slow'], ['hurry up', 'fast'], ['wear sunglasses', 'cool'], ['be in love', 'love'], ['wobble', 'wobble'], ['throw confetti', 'party'], ['sneeze', 'sneeze'], ['keep their legs very long', 'stilts'], ['spin in the evening', 'spin'], ['have no bones', 'jelly'], ['glow', 'glow'], ['trade places', 'swap']
  ], PERSON = [['Archibald', C.ink, 0.95, 'I was here first|In my day we had no days|Hmm. Hmm. HMM|Order!|I object to myself'], ['Archie', C.tang, 0.8, 'YES! To everything!|What are we voting on?|Is it lunch?|I love laws!|Again, again!'], ['Archana', C.white, 0.9, 'Let us read page nine hundred|Technically, no|I brought charts|Only if it is tidy|Source?'], ['Little Arch', C.cobalt, 0.62, 'Can I vote twice?|I can see under everybody|When I am big…|Pick me!|No! Wait. Yes! Wait'], ['Arcadia', RED, 0.86, 'Dramatic, I like it|I vote with my heart|Gasp!|Over my dead legs|Sing it to me']];
  var house5 = { m: PERSON.map(function (p, i) { return { i: i, name: p[0], col: p[1], s: p[2], talk: p[3], mood: 'calm', mt: 0, vote: 0, x: 0, at: i, st: [0, 0], lobby: 0 }; }), laws: [], bill: null, t: 0, n: 0, sayT: 4, ducks: [], k: {} };
  var LEGS = [shape.arch2, shape.arch2, shape.arch2, shape.arch3, shape.arch2];
  function fx(k) { return house5.laws.some(function (l) { return l.fx === k; }); }
  function newLaw() {
    var h = house5, r = dice(fresh()), l = line('laws', LAWS.map(function (_, i) { return String(i); })), L = LAWS[+l], who = r.any(WHO), one = /^(every|the|anyone)/.test(who);
    h.bill = { fx: L[1], text: r.any(WHEN) + ' ' + who + ' must ' + (one ? L[0].replace('their head', 'its head').replace('their legs', 'its legs') : L[0]) + ' ' + r.any(WHY) + '.', n: 100 + r.n(99900), t: 0, done: 0 }; h.m.forEach(function (m, i) { m.vote = 0; m.think = 0.9 + i * 0.45 + r() * 0.3; m.will = r() < [0.4, 0.9, 0.45, 0.6, 0.55][i] ? 1 : -1; }); caption('Law ' + h.bill.n, h.bill.text); find('law'); h.gavel = 1; tone([220, 180], 'triangle', 0.14, { dull: 900, loud: 2 });
  }
  function result() {
    var h = house5, b = h.bill, yes = h.m.filter(function (m) { return m.vote > 0; }).length; b.done = 1; h.gavel = 1; tone([200, 200, 200], 'triangle', 0.12, { dull: 800, loud: 2.4 });
    if (yes > 2) { if (!fx(b.fx)) { h.laws.push({ fx: b.fx, n: b.n }); if (h.laws.length > 4) h.laws.shift(); } caption('Passed, ' + yes + ' to ' + (5 - yes), b.text); burst('confetti', 0, 1.2, 0.5, 26, 1.8); h.m.forEach(function (m) { feel(m, m.vote > 0 ? 'happy' : 'mad', 3); m.j = 1; }); tone([523, 659, 784], 'triangle', 0.12, { ring: 2 }); if (h.laws.length >= 3) find('law3'); if (b.fx === 'ducks') find('duckrain'); if (b.fx === 'swap') { var o = h.m.map(function (m) { return m.at; }); o.push(o.shift()); h.m.forEach(function (m, i) { m.at = o[i]; }); } }
    else { caption('Rejected, ' + (5 - yes) + ' to ' + yes, b.text); burst('smoke', 0, 0.8, 0.5, 10, 0.9); h.m.forEach(function (m) { feel(m, m.vote < 0 ? 'cool' : 'sad', 3); }); tone([[300, 150], [240, 110]], 'sawtooth', 0.22); }
  }
  P.defs.governance = {
    open: 'Call a vote', field: C.sun, tilt: 0.12, wide: 4.7, high: 3.9, bits: [C.cream, C.white, C.lime],
    acts: [['New law', newLaw], ['Repeal everything', function () { var h = house5; if (h.laws.length) find('repeal'); h.laws = []; h.bill = null; h.m.forEach(function (m) { feel(m, 'wow', 2); m.vote = 0; m.at = m.i; }); caption('No laws at all', 'Everybody may do as they like.'); tone([[600, 200], [500, 100]], 'sine', 0.25); }]],
    start: function () { if (!house5.bill) newLaw(); },
    draw: function (s) {
      var h = house5, rate = (fx('slow') ? 0.35 : 1) * (fx('fast') ? 2.4 : 1), dt = s.dt * rate, t = h.t += dt, i, b = h.bill, look = [s.aim[0], -s.aim[1]], k = h.k, e = 1 - Math.exp(-4 * s.dt);
      ['hat', 'big', 'small', 'hop', 'flip', 'dance', 'pink', 'float', 'cool', 'love', 'wobble', 'stilts', 'spin', 'jelly', 'glow'].forEach(function (n) { k[n] = (k[n] || 0) + ((fx(n) ? 1 : 0) - (k[n] || 0)) * e; });
      part(K.box(2.45, 0.08, 0.9, 0.06), 0, -1.55, 0, 1, 1, 1, C.amber); part(K.box(2.1, 0.06, 0.7, 0.05), 0, -1.43, 0, 1, 1, 1, C.cream);
      if (b && !b.done) { b.t += s.dt; if (h.m.every(function (m) { return m.vote; }) && b.t > 3.4) result(); }
      h.sayT -= s.dt; if (h.sayT < 0) { h.sayT = R.to(4, 9); var q = R.any(h.m); say('a' + q.i, line('p' + q.i, q.talk)); }
      h.m.forEach(function (m) {
        m.mt -= s.dt; var to = (m.at - 2) * 0.92; m.x += (to - m.x) * e; if (b && !b.done && !m.vote && (m.think -= dt) < 0) { m.vote = m.will; m.j = 0.6; feel(m, m.vote > 0 ? 'happy' : 'mad', 1.4); tone([m.vote > 0 ? [400, 700] : [300, 180]], 'sine', 0.1); }
        for (i = 0; i < 2; i++) { m.st[i] += ((m.vs && m.vs[i] || 0)) * Math.min(0.03, s.dt); m.vs = m.vs || [0, 0]; m.vs[i] += (((m.pull ? m.pull[i] : 0) - m.st[i]) * 150 - m.vs[i] * 8) * Math.min(0.03, s.dt); }
        m.j = Math.max(0, (m.j || 0) - dt * 1.7); var p = t * 3 + m.i * 1.3, up = sin(m.j * PI) * 0.45 + k.hop * abs(sin(p * 1.6)) * 0.35 + k.float * (0.45 + 0.12 * sin(p * 0.7)), sc = m.s * (1 + 0.32 * k.big - 0.45 * k.small), len = 1 + k.stilts * 0.55, j = k.jelly * sin(p * 2.4) * 0.16;
        push(); move(m.x + k.dance * sin(p * 1.3) * 0.13, -1.37 + up, m.at % 2 ? 0.25 : -0.1); size(sc * 0.52); size(1 - j, 1 + j, 1); K.skew(-m.st[0] * 0.8 + k.wobble * sin(p * 2) * 0.25, 0); size(1, (1 + clamp(m.st[1], -0.5, 1.2) * 0.8) * len, 1); ry(k.spin * p * 1.2); if (k.flip > 0.01) { move(0, 1.2 * k.flip, 0); rz(PI * k.flip); move(0, -1.2 * k.flip, 0); }
        push(); move(0, 1.4, 0); spot('a' + m.i, 1.05); pop();
        var col = k.pink > 0.02 ? m.col.map(function (n, q) { return n + (C.pink[q] - n) * k.pink; }) : m.col; push(); move(0, 1.25, 0); draw(LEGS[m.i], col, k.glow > 0.3 ? [0.3, 0, 0.5 + 0.3 * sin(p * 2), 0] : GLOSS); pop();
        push(); move(0, m.i === 3 ? 1.9 : 2.17, 0.2); size(1, 1 / len, 1); var mood = k.cool > 0.5 ? 'cool' : m.pull ? (Math.hypot(m.pull[0], m.pull[1]) > 0.7 ? 'strain' : 'wow') : m.mt > 0 ? m.mood : k.love > 0.5 ? 'love' : b && !b.done && !m.vote ? 'wow' : 'calm'; face(mood, 0.13, 0.17, look, t, { seed: m.i * 2, drop: 1.5, col: m.i === 0 && (mood === 'happy' || mood === 'sleepy' || mood === 'strain' || mood === 'dizzy') ? C.white : undefined }); pop();
        if (k.hat > 0.03) { push(); move(0, m.i === 3 ? 1.98 : 2.26, 0); size(2.3 * k.hat, 2.3 * k.hat / len, 2.3 * k.hat); hat(1 + (m.i * 5 + h.laws.length * 3) % 13, MANY[(m.i * 4 + 1) % 12]); pop(); }
        if (m.vote) { push(); move(0.95, 1.5, 0.35); rz(sin(t * 4 + m.i) * 0.12 - 0.2); stick(0, -0.35, 0, 0.35, 0.25, PI / 2, WOOD); part(dot, 0, 0.2, 0, 0.32, 0.32, 0.06, C.white); if (m.vote > 0) { stick(-0.1, 0.12, 0.08, 0.1, 0.3, -0.8, C.limeD); stick(0.07, 0.2, 0.08, 0.18, 0.3, 0.9, C.limeD); } else { stick(0, 0.2, 0.08, 0.17, 0.3, 0.8, RED); stick(0, 0.2, 0.08, 0.17, 0.3, -0.8, RED); } pop(); }
        if (fx('sneeze') && sin(p * 0.9) > 0.995) { m.j = 0.4; feel(m, 'strain', 0.6); burst('drop', m.x, 0, 0.5, 8, 0.8); say('a' + m.i, line('sn', 'ACHOO!|Choo!|Aaah… no. Choo!')); tone([[1200, 300]], 'square', 0.1); }
        pop();
      });
      // the speaker and the gavel
      push(); move(0, -1.4, 0.95); h.gavel = Math.max(0, (h.gavel || 0) - s.dt * 2.2); push(); move(0, 0.3, 0); spot('speaker', 0.36); pop(); part(tube, 0, 0.1, 0, 0.16, 0.12, 0.16, C.wine); push(); move(0, 0.45, 0); ry(sin(t) * 0.3); rx(PI / 2); size(0.24); draw(shape.coin, C.gold, METAL); pop(); push(); move(0, 0.47, 0.05); ry(sin(t) * 0.3); face(h.gavel > 0 ? 'mad' : h.mt > 0 ? h.mood : 'calm', 0.05, 0.075, look, t); pop(); push(); move(0.28, 0.25, 0); rz(-0.4 - sin(h.gavel * 9) * 0.9 * h.gavel); stick(0.12, 0, 0, 0.12, 0.1, 0, WOOD); part(tube, 0.24, 0, 0, 0.045, 0.08, 0.045, WOOD); pop(); pop(); h.mt = (h.mt || 0) - s.dt;
      if (fx('snow') && R() < s.dt * 14) burst('puff', R.to(-2.2, 2.2), 1.9, R.to(-0.5, 0.8), 1, 0.2); if (fx('party') && R() < s.dt * 4) burst('confetti', R.to(-2, 2), R.to(-0.5, 0.6), 0.4, 4, 0.6); if (fx('love') && R() < s.dt * 3) burst('heart', R.to(-2, 2), 0.3, 0.5, 1, 0.2);
      if (fx('ducks') && h.ducks.length < 14 && R() < s.dt * 3) h.ducks.push({ x: R.to(-2.1, 2.1), y: 2.6, z: R.to(0.3, 0.8), v: 0, a: R() * TAU, t: 0 });
      h.ducks = h.ducks.filter(function (d, n) { d.v -= 5 * dt; d.y += d.v * dt; d.t += dt; if (d.y < -1.36) { d.y = -1.36; if (d.v < -1) { d.v *= -0.5; if (R() < 0.4) tone([[700, 500]], 'square', 0.06); } else d.v = 0; } push(); move(d.x, d.y, d.z); spot('d' + n, 0.2); ry(d.a + d.v); size(1.5 * Math.min(1, (9 - d.t) * 2)); THING.duck(t, C.sun, { a: d.a, mt: 0 }); pop(); return d.t < 8.9; });
      bits(s);
    },
    tap: function (id) {
      var h = house5; if (id === 'speaker') { if (h.bill && !h.bill.done) { h.m.forEach(function (m) { if (!m.vote) m.think = 0; }); h.gavel = 1; h.bill.t = 9; say('speaker', line('sp', 'ORDER!|Quickly now|Vote!|I have a bus to catch')); tone([200, 180], 'triangle', 0.12, { dull: 800, loud: 2.4 }); } else newLaw(); return; }
      if (id[0] === 'd') { var d = h.ducks[+id.slice(1)]; if (d) { d.v = 3; say(id, line('dq', 'Quack|Point of order: quack|I second that|QUACK')); tone([[700, 480]], 'square', 0.08); } return; }
      var m = h.m[+id.slice(1)]; m.j = 1;
      if (h.bill && !h.bill.done) { m.lobby++; m.vote = m.vote ? -m.vote : (m.will = -m.will); feel(m, m.vote > 0 ? 'happy' : 'mad'); say(id, m.vote > 0 ? line('yes', 'Fine. YES|You convinced me|Aye!|For you, yes|I always said yes') : line('no', 'On second thought, NO|Nay!|Never!|I was tickled, it does not count|My mind is changed')); find('lobby'); tone([m.vote > 0 ? [400, 800] : [400, 200]], 'sine', 0.14); if (h.bill.t > 2) h.bill.t = 2; } else { feel(m, R.any(['happy', 'mad', 'wow', 'cool', 'love', 'dizzy'])); say(id, line('p' + m.i, m.talk)); tone([[260 + m.i * 90, 420 + m.i * 110]], 'triangle', 0.12); }
    },
    hold: function (id) { if (id[0] !== 'a') return; var h = house5, m = h.m[+id.slice(1)]; feel(m, 'love', 3); if (h.bill && !h.bill.done) m.vote = 1; burst('heart', m.x, 0.4, 0.6, 9, 0.5); find('hug'); say(id, line('ah', 'This is bribery. Go on|I feel supported|Motion carried|Arch hug!')); tone([[392, 523], [523, 659]], 'sine', 0.14); },
    drag: function (id, dx, dy, g) { if (id[0] !== 'a') return; house5.m[+id.slice(1)].pull = [clamp(g.fx, -1.4, 1.4), clamp(g.fy, -0.6, 1.5)]; },
    drop: function (id) { if (id[0] !== 'a') return; var m = house5.m[+id.slice(1)], far = m.pull ? Math.hypot(m.pull[0], m.pull[1]) : 0; m.pull = null; tone([[160 + far * 120, 520], [480, 200]], 'sine', 0.16 + far * 0.08); if (far > 0.6) { feel(m, far > 1.1 ? 'dizzy' : 'happy', 2); say(id, line('tw', 'Boing!|My back!|I feel taller|That was unparliamentary|Do the other side')); if (far > 1.1) find('stretch'); } },
    shake: function () { house5.m.forEach(function (m) { m.j = 1; feel(m, 'dizzy', 3); if (m.vote) m.vote = R() < 0.5 ? 1 : -1; m.vs = [R.to(-9, 9), R.to(0, 9)]; }); say('speaker', 'Disorder!'); }
  };

  // ── The card beside the toy, with its name and buttons ─────────────────────
  function acts() {
    if (!panel || !P.on) return; var l = P.defs[P.on].acts; l = typeof l === 'function' ? l() : l;
    l.forEach(function (a, i) { var b = panel.b.children[i]; if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = i ? 'play-act' : 'play-act is-main'; panel.b.appendChild(b); b.addEventListener('click', function () { T.touched = performance.now(); var f = P.defs[P.on].acts; f = typeof f === 'function' ? f() : f; f[i][1](); }); } if (b.textContent !== a[0]) b.textContent = a[0]; });
  }
  P.open = function (nm, host) {
    if (P.on) P.close(); P.on = nm; cur = P.defs[nm]; kit.clear();
    var e = document.createElement('div'), t = document.createElement('p'), s = document.createElement('p'), b = document.createElement('div');
    e.className = 'play-card'; t.className = 'play-name'; s.className = 'play-sub'; b.className = 'play-acts'; e.setAttribute('role', 'group'); e.setAttribute('aria-label', cur.open); t.setAttribute('aria-live', 'polite'); e.appendChild(t); e.appendChild(s); e.appendChild(b); host.appendChild(e); panel = { e: e, t: t, s: s, b: b };
    T.touched = performance.now(); cur.start(); acts(); return e;
  };
  P.close = function () { if (!P.on) return; if (cur.stop) cur.stop(); if (panel) panel.e.remove(); panel = null; P.on = null; cur = null; kit.clear(); };
  P.draw = function (s) { now = s.t; cur.draw(s); };
  P.body = body; P.creature = creature; P.dice = dice; P.hat = hat;
  P.look = function () { return { planet: planet, band: band, street: street, hotel: hotel, house: house5, mixes: Object.keys(MIX), things: Object.keys(THING) }; };
  return P;
};
