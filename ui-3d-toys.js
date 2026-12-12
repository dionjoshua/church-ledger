/**
 * CHURCH LEDGER: THE LITTLE WORLD
 * The characters that live around the 3D building, their faces and moods, and the
 * list of secrets people find by playing with them. Purely for fun: it never reads
 * or writes ledger or building data. Finds and the sound switch are kept on this
 * device only (localStorage "cl_finds" and "cl_quiet").
 *
 * ui-3d.js creates it once with its drawing tools and tells it about taps, drags
 * and cuddles. Positions are measured like the cars: x along the road, z towards
 * you, y up.
 *
 * A character is a plain object: where it stands (x, y, z), which way it looks (a),
 * how it feels (mood), and functions for what makes it itself (body, tap, idle…).
 *   pin: rooted to its spot. Pulling bends or stretches it and it springs back
 *   otherwise it can be picked up, shaken, thrown and put down anywhere
 */
window.ClToys = function (K) {
  'use strict';
  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, C = K.C, clamp = K.clamp, smooth = K.smooth, shape = K.shape;
  var push = K.push, pop = K.pop, move = K.move, size = K.size, rx = K.rx, ry = K.ry, rz = K.rz, draw = K.draw, MATTE = K.MATTE, GLOSS = K.GLOSS, METAL = K.METAL, GLOW = K.GLOW;
  var hex = K.rgb, LEAF = hex('5aa83a'), GRASS = hex('7cc242'), GREY = hex('b9b4ae'), FUR = hex('f2a24b'), DOG = hex('c98a4b'), BLUSH = hex('ff8fa8'), WATER = hex('7fd0ff'), RED = hex('f0432f'), WOOL = hex('fff8ee'), SPIKE = hex('8a5a3c'), PURPLE = hex('8f6bff'), INK = hex('1d1512');
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function any(l) { return l[Math.random() * l.length | 0]; }
  function near(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }

  // ── Small shapes ───────────────────────────────────────────────────────────
  var dot = K.surface(16, 10, function (u, v) { var t = u * TAU, f = (v - 0.5) * PI, c = cos(f); return [c * cos(t), sin(f), c * sin(t), c * cos(t), sin(f), c * sin(t)]; });
  var ball = K.surface(26, 16, function (u, v) { var t = u * TAU, f = (v - 0.5) * PI, c = cos(f); return [c * cos(t), sin(f), c * sin(t), c * cos(t), sin(f), c * sin(t)]; });
  var cone = K.surface(18, 4, function (u, v) { var t = u * TAU; return [(1 - v) * cos(t), v, (1 - v) * sin(t), cos(t) * 0.8, 0.6, sin(t) * 0.8]; });
  var tube = K.round(1, 1, 0.22, 20), bar = K.box(1, 0.2, 0.2, 0.15), cube = K.box(1, 1, 1, 0.18);
  var arc = K.surface(14, 8, function (u, v) { var t = PI + u * PI, a = v * TAU, r = 0.17; return [(1 + r * cos(a)) * cos(t), (1 + r * cos(a)) * sin(t) + 0.5, r * sin(a), cos(a) * cos(t), cos(a) * sin(t), sin(a)]; });
  var heart = K.surface(30, 8, K.byHand(function (u, v) {
    var t = u * TAU, f = (v - 0.5) * PI, c = Math.pow(Math.max(0, cos(f)), 0.7), s = sin(t);
    return [s * s * s * c, (0.81 * cos(t) - 0.31 * cos(2 * t) - 0.13 * cos(3 * t) - 0.06 * cos(4 * t)) * c, 0.36 * sin(f)];
  }));
  function part(m, x, y, z, a, b, c, col, mat, quiet) { push(); move(x, y, z); size(a, b, c); draw(m, col, mat || MATTE, quiet); pop(); }
  function stick(x, y, z, w, h, turn, col) { push(); move(x, y, z); rz(turn); size(w, h, h); draw(bar, col || INK, MATTE, true); pop(); }

  // ── Faces ──────────────────────────────────────────────────────────────────
  // Looks along +z. r: size of an eye, gap: half the distance between the eyes
  function face(mood, r, gap, look, t, o) {
    o = o || {};
    var i, col = o.col || INK, my = -r * (o.drop || 1.75), shut = (t * 0.31 + (o.seed || 0) * 0.37) % 1 < 0.035, L = look || [0, 0];
    if (mood === 'cool' && !o.only) {
      part(bar, 0, 0, r * 0.5, gap + r * 1.25, r * 1.3, r * 1.2, INK, GLOSS, true); part(bar, -gap, -r * 0.5, r * 0.5, r, r * 2.6, r * 1.1, INK, GLOSS, true); part(bar, gap, -r * 0.5, r * 0.5, r, r * 2.6, r * 1.1, INK, GLOSS, true);
    } else for (i = o.only ? 2 : -1; i <= 1; i += 2) {        // only: just the mouth
      push(); move(i * gap, 0, 0);
      if (mood === 'love') { var k = r * (1.25 + 0.18 * sin(t * 9)); part(heart, 0, 0, r * 0.4, k, k, k, RED, GLOSS, true); }
      else if (mood === 'happy' || (mood === 'calm' && shut && o.smiley)) { push(); move(0, r * 0.25, r * 0.5); rz(PI); size(r * 0.85, r * 0.95, r); draw(arc, col, MATTE, true); pop(); }
      else if (mood === 'sleepy' || shut) { push(); move(0, 0, r * 0.5); size(r * 0.85, r * 0.6, r); draw(arc, col, MATTE, true); pop(); }
      else if (mood === 'strain') { stick(0, r * 0.35, r * 0.5, r * 0.85, r * 0.95, -i * -0.5, col); stick(0, -r * 0.35, r * 0.5, r * 0.85, r * 0.95, -i * 0.5, col); }
      else if (mood === 'dizzy') { var d = t * 7 * i; stick(0, 0, r * 0.5, r * 1.05, r * 1.05, d + 0.8, col); stick(0, 0, r * 0.5, r * 1.05, r * 1.05, d - 0.77, col); }
      else {
        var open = mood === 'wow' ? 1.35 : mood === 'scared' ? 1.3 : mood === 'mad' ? 0.95 : 1.08, p = mood === 'wow' ? 0.42 : mood === 'scared' ? 0.32 : 0.6, jit = mood === 'scared' ? sin(t * 43 + i) * 0.09 : 0;
        part(dot, 0, 0, 0, r * open, r * open, r * 0.55, C.white, GLOSS, true);
        part(dot, (L[0] * 0.38 + jit) * r, L[1] * 0.36 * r, r * 0.42, r * p, r * p, r * 0.25, INK, GLOSS, true);
        part(dot, (L[0] * 0.38 + jit - 0.16) * r, (L[1] * 0.36 + 0.2) * r, r * 0.66, r * 0.16, r * 0.16, r * 0.08, C.white, GLOSS, true);
        if (mood === 'mad') stick(0, r * 1.05, r * 0.5, r, r * 1.5, i * 0.5, col);
        if (mood === 'sad' || mood === 'scared') stick(0, r * 1.5, r * 0.4, r * 0.75, r, -i * 0.45, col);
        if (mood === 'sad') { var e = (t * 0.8 + (i > 0 ? 0.5 : 0)) % 1; part(dot, i * r * 0.5, -r * (0.8 + e * 2.2), r * 0.5, r * 0.28 * (1 - e * 0.5), r * 0.4, r * 0.28, WATER, GLOSS, true); }
      }
      pop();
      if (mood === 'happy' || mood === 'love') part(dot, i * (gap + r * 0.75), -r * 1.15, r * 0.05, r * 0.5, r * 0.32, r * 0.2, BLUSH, MATTE, true);
    }
    if (o.mute) return;
    push(); move(0, my, r * 0.45);
    if (mood === 'wow') { size(r * 0.5, r * (0.62 + 0.1 * sin(t * 12)), r * 0.3); draw(dot, col, MATTE, true); }
    else if (mood === 'scared' || mood === 'strain') { stick(-r * 0.4, 0, 0, r * 0.45, r * 0.9, 0.5 * sin(t * 26), col); stick(r * 0.4, 0, 0, r * 0.45, r * 0.9, -0.5 * sin(t * 26), col); }
    else if (mood === 'mad' || mood === 'sad') { rz(PI); size(r * 0.7, r * 0.65, r); draw(arc, col, MATTE, true); }
    else if (mood === 'dizzy') { size(r * 0.7, r * 0.35, r * 0.3); rz(sin(t * 5) * 0.4); draw(dot, col, MATTE, true); }
    else if (mood === 'happy' || mood === 'love') { part(dot, 0, r * 0.05, 0, r * 0.72, r * 0.6, r * 0.25, col, MATTE, true); part(dot, 0, -r * 0.2, r * 0.14, r * 0.42, r * 0.26, r * 0.2, RED, MATTE, true); }
    else if (mood === 'sleepy') { var b = 0.3 + 0.3 * Math.abs(sin(t * 1.3)); size(r * b, r * b, r * 0.2); draw(dot, col, MATTE, true); }
    else { size(r * 0.72, r * 0.62, r); draw(arc, col, MATTE, true); }
    pop();
  }

  // ── Bits that fly about ────────────────────────────────────────────────────
  var bits = [];
  var KIND = {
    heart: { m: heart, c: [RED, C.rose, C.pink], s: 0.05, up: 0.7, g: -0.2, life: 1.3 }, star: { m: shape.star, c: [C.sun, C.white], s: 0.05, up: 1.3, g: 2.4, life: 1, k: GLOW },
    confetti: { m: bar, c: [C.lime, C.pink, C.sun, C.cobalt, C.white, C.tang], s: 0.035, up: 2.2, g: 2.6, life: 1.9 }, drop: { m: dot, c: [WATER, C.white], s: 0.026, up: 1.7, g: 5, life: 0.9 },
    puff: { m: dot, c: [C.cream, C.white], s: 0.07, up: 0.4, g: -0.1, life: 0.7 }, smoke: { m: dot, c: [GREY, C.white], s: 0.1, up: 0.15, g: -0.2, life: 1.1 }, leaf: { m: dot, c: [LEAF, C.limeD], s: 0.035, up: 0.9, g: 1.1, life: 1.7 },
    feather: { m: dot, c: [C.white, C.sky], s: 0.035, up: 0.8, g: 0.7, life: 1.5 }, spark: { m: dot, c: [C.sun, C.tang], s: 0.03, up: 1.6, g: 3, life: 0.6, k: GLOW }, petal: { m: dot, c: [C.sun, C.white], s: 0.04, up: 0.6, g: 0.6, life: 1.6 },
    dirt: { m: dot, c: [C.brown, SPIKE], s: 0.035, up: 1.6, g: 5, life: 0.7 }, wool: { m: dot, c: [WOOL], s: 0.08, up: 0.9, g: -0.1, life: 2 }, zed: { m: bar, c: [C.white], s: 0.03, up: 0.35, g: -0.05, life: 1.6 }, note: { m: dot, c: [C.ink, C.cobalt, C.pink], s: 0.04, up: 0.8, g: -0.3, life: 1.3 }
  };
  function burst(kind, x, y, z, n, wide) {
    var k = KIND[kind]; wide = wide || 0.6;
    while (n-- > 0 && bits.length < 150) { var a = Math.random() * TAU, w = Math.random() * wide; bits.push({ kind: kind, k: k, c: any(k.c), x: x + rnd(-0.04, 0.04), y: y, z: z + rnd(-0.04, 0.04), vx: cos(a) * w, vy: k.up * rnd(0.6, 1.2), vz: sin(a) * w, t: 0, life: k.life * rnd(0.7, 1.2), a: rnd(0, 6), s: k.s * rnd(0.7, 1.3) }); }
  }
  function puffOf(c, kind, n, wide) { burst(kind, c.x, c.y + c.tall * c.z0 * 0.9, c.z, n || 6, wide); }
  function drawBits(dt) {
    for (var i = bits.length - 1; i >= 0; i--) {
      var b = bits[i]; b.t += dt;
      if (b.t > b.life) { bits[i] = bits[bits.length - 1]; bits.pop(); continue; }
      b.vy -= b.k.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vx *= 1 - dt; b.vz *= 1 - dt;
      var e = b.t / b.life, s = b.s * Z * Math.min(1, b.t * 12) * (b.kind === 'smoke' || b.kind === 'puff' ? (0.6 + e) * (1 - e * e) : 1 - e * e);
      push(); move(b.x, b.y, b.z);
      if (b.kind === 'heart' || b.kind === 'star' || b.kind === 'zed') ry(T.cam);
      if (b.kind === 'star') rz(b.a + b.t * 4); else if (b.kind === 'heart') rz(sin(b.t * 6 + b.a) * 0.3); else if (b.kind === 'confetti' || b.kind === 'leaf' || b.kind === 'feather' || b.kind === 'petal') { rx(b.a + b.t * 5); rz(b.a + b.t * 4); }
      if (b.kind === 'zed') { stick(0, s, 0, s, s, 0, C.white); stick(0, 0, 0, s * 1.2, s, 0.9, C.white); stick(0, -s, 0, s, s, 0, C.white); }
      else if (b.kind === 'note') { size(s); draw(dot, b.c, MATTE, true); part(bar, 0.85, 1.6, 0, 0.18, 8, 0.8, b.c, MATTE, true); }
      else { size(s, b.kind === 'leaf' || b.kind === 'feather' || b.kind === 'petal' ? s * 0.25 : s, s); draw(b.k.m, b.c, b.k.k || MATTE, true); }
      pop();
    }
  }

  // ── Sounds: small, soft, and only ever after somebody touches something ─────
  var sound = null, quiet = keep('cl_quiet') === 1;
  function keep(key, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(key)); localStorage.setItem(key, JSON.stringify(v)); } catch (x) {} return null; }
  function tone(notes, kind, each, o) {                   // notes: [pitch] or [[from, to]]
    if (quiet || (performance.now() - T.touched > 6000 && !(o && o.free))) return;        // nothing makes a sound on its own (free: music somebody started)
    try {
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      sound = sound || new A(); if (sound.state === 'suspended') sound.resume();
      o = o || {}; each = each || 0.12;
      var now = sound.currentTime, soft = sound.createBiquadFilter(), loud = (o.loud || 1) * (kind === 'sine' || kind === 'triangle' ? 0.07 : 0.03);
      soft.type = 'lowpass'; soft.frequency.value = o.dull || 2400; soft.connect(sound.destination);
      notes.forEach(function (n, i) {
        var at = now + i * each * (o.gap || 1), w = sound.createOscillator(), g = sound.createGain(), a = n.length ? n[0] : n, b = n.length ? n[1] : n;
        w.type = kind || 'sine'; w.frequency.setValueAtTime(a, at); if (b !== a) w.frequency.exponentialRampToValueAtTime(b, at + each);
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0004, at + each * (o.ring || 1));
        w.connect(g); g.connect(soft); w.start(at); w.stop(at + each * (o.ring || 1) + 0.02);
      });
    } catch (x) {}
  }

  // ── What there is to find ──────────────────────────────────────────────────
  var SECRETS = [
    ['beep', 'Beep beep', 'Say hello to a car'], ['flip', 'Stunt driver', 'One car does a trick if you keep asking'], ['windup', 'Full throttle', 'Pull a car backwards along the road as far as it goes'], ['carroof', 'Rooftop parking', 'Cars do not belong up there'], ['wash', 'Car wash', 'A car, and something that sprays'],
    ['hug', 'First cuddle', 'Press somebody and hold still'], ['dizzy', 'Seeing stars', 'Shake somebody'], ['mad', 'Too far', 'Keep poking the same friend'], ['sorry', 'Sorry!', 'Cuddle somebody who is cross'], ['edge', 'Off the edge', 'The world is flat'], ['splash', 'Belly flop', 'Somebody needs a bath'], ['boing', 'Trampoline', 'One of the mushrooms is very springy'], ['crowd', 'Best friends', 'Put three friends close together'],
    ['disco', 'Street disco', 'Two lamps, one colour'], ['letter', 'You have mail', 'The post box has something to say'], ['purr', 'Purrfect', 'Cuddle the cat'], ['feet', 'Always on her feet', 'Cats are good at falling'], ['fetch', 'Good dog', 'Throw the ball where the dog can see it'], ['keepup', 'Keep it up', 'Tap the ball again before it lands'], ['turbo', 'Turbo snail', 'Believe in the snail'],
    ['petals', 'Loves me…', 'Pick every petal of the sunflower'], ['bloom', 'Soft inside', 'Even a cactus wants a cuddle'], ['duckling', 'Mum!', 'Take a duckling for a trip'], ['fly', 'Snack time', 'The frog is watching something'], ['egg', 'Fresh egg', 'Ask the hen nicely'], ['hatch', 'Hello, world', 'Tap what the hen left behind'], ['family', 'Big family', 'Four chicks at once'],
    ['apples', 'Apple rain', 'Bend the apple tree and let go'], ['hog', 'Fruit salad', 'The hedgehog loves what falls off the tree'], ['liftoff', 'Lift-off', 'There is a rocket behind the building'], ['robot', 'Robot dance', 'The robot knows three dances'], ['mole', 'Got you', 'Somebody pops up in the garden'], ['mole5', 'Quick hands', 'Catch the mole five times'], ['treasure', 'X marks the spot', 'Dig where the cross is'], ['crown', 'Your majesty', 'Hold a friend, then open the treasure'],
    ['sheep', 'Counting sheep', 'Count her five times'], ['wool', 'Fresh haircut', 'Pull the sheep by her wool'], ['whale', 'What is in the tank?', 'Knock on the blue water tank'], ['song', 'Dawn chorus', 'Tap the three birds one after another'], ['ride', 'Hitchhiker', 'Honk at a car with a passenger on the roof'], ['kite', 'Loop the loop', 'Pull the kite far and let go'], ['rain', 'Rain, rain', 'Tickle the cloud'], ['thunder', 'Storm brewing', 'Annoy the cloud'], ['rainbow', 'Over the rainbow', 'Rain first, then wake the sun'],
    ['shades', 'Too cool', 'The sun has an accessory'], ['gift', 'Special delivery', 'The hot-air balloon carries something'], ['giftall', 'Every present', 'Open six different presents'], ['butterfly', 'Gentle hands', 'Hold somebody still and wait for a visitor'], ['ufo', 'We come in peace', 'Watch the sky for a while'], ['beam', 'Taken', 'Tap the visitors'], ['piano', 'Zebra piano', 'The crossing is not only for crossing'], ['tune', 'Encore', 'Play the crossing from one side to the other'],
    ['coin', 'Dizzy money', 'Spin the model on another page really fast'], ['pop', 'Bubble popper', 'Pop ten of the little shapes drifting across a page'], ['town', 'Whole town', 'Tap the little town at the end of a page'],
    ['plant','Green fingers','Overview: plant something on your planet'],
    ['mix','Good neighbours','Overview: plant two things right beside each other'],
    ['mix4','Matchmaker','Overview: find four different pairs'],
    ['moon','New moon','Overview: pull something off the planet'],
    ['meteor','Look out!','Overview: keep watching your planet'],
    ['fastday','A very short day','Overview: spin the planet as hard as you can'],
    ['crowd30','Standing room only','Overview: thirty things on one planet'],
    ['band','First hit','Ledger: start the band'],
    ['newsong','Songwriter','Ledger: ask for a new song'],
    ['choir','Full choir','Ledger: wake a whole column of beads'],
    ['solo','Solo!','Ledger: press one singer and hold still'],
    ['tuner','Perfect pitch','Ledger: slide a singer up and down'],
    ['knock','Who is there?','Rents: knock on a door'],
    ['door1','Come in','Rents: open a door'],
    ['door5','Nosy neighbour','Rents: look behind five doors'],
    ['door25','Knows everybody','Rents: look behind twenty-five doors'],
    ['comeout','Fresh air','Rents: pull somebody out of their house'],
    ['wrong','Wrong house','Rents: some doors are better left shut'],
    ['faraway','The other end','Rents: the street is longer than you think'],
    ['checkin','Front desk','Hotel: ring the bell'],
    ['guest10','Fully booked','Hotel: welcome ten guests'],
    ['loved','Perfect host','Hotel: find a gift that a guest loves'],
    ['hated','Awkward','Hotel: find a gift that a guest hates'],
    ['potion','Side effects','Hotel: somebody should not drink that'],
    ['nightshift','Night shift','Hotel: ask the moon'],
    ['law','Order, order','Governance: call a vote'],
    ['lobby','Change of heart','Governance: change somebody’s vote'],
    ['law3','Rule of three','Governance: three laws at the same time'],
    ['duckrain','Quack','Governance: one law has feathers'],
    ['stretch','Flexible member','Governance: pull an arch as far as it goes'],
    ['repeal','Anarchy','Governance: get rid of every law']
  ];
  var found = {}; (keep('cl_finds') || []).forEach(function (id) { found[id] = 1; });
  function count() { return SECRETS.filter(function (s) { return found[s[0]]; }).length; }
  function find(id) {
    if (found[id]) return;
    var s = SECRETS.filter(function (x) { return x[0] === id; })[0]; if (!s) return;
    found[id] = 1; keep('cl_finds', Object.keys(found)); K.found(s[1], count(), SECRETS.length);
    tone([523, 659, 784, 1047], 'triangle', 0.1, { ring: 2.4 });
  }

  // ── Characters ─────────────────────────────────────────────────────────────
  var T = { touched: -1e9, cam: 0, focus: null, held: null, fx: {}, rainbow: 0, party: 0 }, all = [], by = {}, Z = 1, G = null, V = null, now = 0, last = null, thrown = 0;
  function add(id, o) {
    var c = Object.assign({ id: id, x: 0, y: 0, z: 0, a: 0, vx: 0, vy: 0, vz: 0, r: 0.17, tall: 0.3, z0: 1, mood: 'calm', base: 'calm', mt: 0, seed: all.length * 1.7, sq: 0, sv: 0, big: 1, spin: 0, spun: 0, show: 1, off: [0, 0, 0], ov: [0, 0, 0], pull: null, held: null, n: 0, idleFor: 0, wait: rnd(0.5, 4), phase: 0, look: [0, 0], deck: {}, poke: 0, speed: 0.22, gait: 'walk', bounce: 0.35, road: 0 }, o);
    all.push(c); by[id] = c; return c;
  }
  function feel(c, mood, secs) { c.mood = mood; c.mt = secs || 1.5; }
  function from(c, key, list) {                           // works through a shuffled list, so nothing repeats until all have been used
    if (typeof list === 'string') list = list.split('|');
    var d = c.deck[key]; if (!d || !d.length) d = c.deck[key] = list.map(function (_, i) { return i; }).sort(function () { return Math.random() - 0.5; });
    return list[d.pop()];
  }
  function say(c, text) { if (!text || now - (c.said || -9) < 0.35) return; c.said = now; K.say(text, c.x, c.y + (c.tall + 0.14) * c.z0 * c.big + c.off[1], c.z); }
  function squash(c, v) { c.sv += v; }
  function hop(c, v) { if (!c.pin && !c.held && !c.leap && c.y < (c.under || 0) + 0.05) c.vy = v || 1.6; squash(c, 5); }
  function face2(c, to, dt, k) { c.a += Math.atan2(sin(to - c.a), cos(to - c.a)) * (1 - Math.exp(-(k || 6) * dt)); }
  function leap(c, x, z, h, then) { c.go = null; c.leap = { t: 0, x: c.x, y: c.y, z: c.z, to: [x, z], h: h || 0.6, then: then }; }
  function onRoad(x, z) { return Math.abs(x) < G.w + 0.5 && z > 1.76 && z < 2.87; }
  function inPond(x, z) { var p = T.pond; return p && Math.hypot((x - p.x) / p.w, (z - p.z) / p.d) < 1; }
  function open(x, z, y) { return Math.abs(K.landing(V, x, z) - y) < 0.1 && !onRoad(x, z) && (z > 1.78 || !blocked(x, z)); }
  function blocked(x, z) { return all.some(function (b) { return b.solid && !b.none && Math.hypot(b.x - x, b.z - z) < b.solid * Z; }); }
  function walk(c, x, z, speed, then) { c.go = { x: x, z: z, s: speed || c.speed, then: then, t: 0 }; }
  function wander(c, dt, far, swim) {
    if (c.go || (c.wait -= dt) > 0) return;
    c.wait = rnd(1.5, 6);
    for (var i = 0; i < 8; i++) { var x = c.hx + rnd(-far, far), z = c.hz + rnd(-far, far); if (open(x, z, c.y) && inPond(x, z) === !!swim) { walk(c, x, z); return; } }
  }
  function around(c, r, fn) { all.forEach(function (b) { if (b !== c && !b.none && b.show > 0.5 && near(b, c) < r) fn(b); }); K.cars.forEach(function (b) { if (b !== c && near(b, c) < r) fn(b); }); }
  function startle(x, z, r) {                             // birds leave, sleepers wake, everybody close jumps
    all.forEach(function (c) {
      if (c.none || c === T.held || c.show < 0.5 || Math.hypot(c.x - x, c.z - z) > r) return;
      c.idleFor = 0;
      if (c.scare) c.scare(c, x, z); else if (!c.calmly && !c.key) { feel(c, 'wow', rnd(0.6, 1.1)); hop(c, rnd(0.8, 1.4)); }
    });
  }

  // ── How they move ──────────────────────────────────────────────────────────
  function place(c, fresh) { var h = c.home(G), up; c.none = !h; if (!h) return; up = h[2] || 0; if (fresh) c.a = h[1] < T.back ? PI : 0; c.hx = c.x = h[0]; c.hz = c.z = h[1]; c.y = up === 'roof' ? K.landing(V, c.x, c.z) : up; c.under = c.y; c.roof = c.y > 0.5 && !c.air; c.vx = c.vy = c.vz = 0; c.go = c.leap = null; if (fresh) c.show = 0; if (c.placed) c.placed(c); }
  function landed(c, v) {
    squash(c, -Math.min(9, v * 3.2)); c.spun = Math.round(c.spun / TAU) * TAU; c.rest = 0;
    if (v > 1.3) burst('puff', c.x, c.y + 0.03, c.z, 4, 0.7);
    if (T.pond && c.y < 0.1 && inPond(c.x, c.z)) { burst('drop', c.x, 0.06, c.z, 16, 1.1); tone([[300, 900]], 'sine', 0.12); if (!c.swims) { feel(c, 'wow', 1.4); say(c, from(c, 'wet', 'Cold!|Splash!|I am soaked|Blub|Brrr')); find('splash'); } }
    if (!c.thrown) return;
    c.thrown = false; c.hx = c.x; c.hz = c.z; c.roof = c.y > 0.5;
    if (v > 2.4) startle(c.x, c.z, 0.9 * Z);
    if (c.land) c.land(c, v); else { if (v > 2.6) { feel(c, 'dizzy', 2); puffOf(c, 'star', 5); } else feel(c, 'happy', 1.4); say(c, from(c, 'drop', c.drop || 'Phew')); }
    var close = 0; around(c, 0.55 * Z, function (b) { if (!b.pin && !b.key) close++; });
    if (close > 1) { find('crowd'); around(c, 0.55 * Z, function (b) { if (b.mood !== undefined) { feel(b, 'love', 2); if (b.tall) puffOf(b, 'heart', 2); } }); feel(c, 'love', 2); }
  }
  function steady(c, dt) {                                // everything that can be picked up
    var e = function (k) { return 1 - Math.exp(-k * dt); };
    if (c.held) {
      var ox = c.x, oz = c.z, oy = c.y;
      c.x += (c.held[0] - c.x) * e(15); c.y += (c.held[1] + 0.3 - c.y) * e(14); c.z += (c.held[2] - c.z) * e(15);
      var nx = (c.x - ox) / dt, nz = (c.z - oz) / dt, turn = nx * c.vx + nz * c.vz < -0.5 ? 1 : 0;
      c.shake = (c.shake || 0) * Math.exp(-1.1 * dt) + turn * 0.9; c.vx += (nx - c.vx) * e(14); c.vz += (nz - c.vz) * e(14); c.vy = 0; c.still = Math.hypot(c.vx, c.vz) < 0.25 ? (c.still || 0) + dt : 0;
      c.up = (c.up || 0) + dt; c.go = c.leap = null;
      if (c.shake > 3) { if (c.mood !== 'dizzy') { say(c, from(c, 'shake', 'Whoa whoa whoa|Everything is spinning|Stop the ride|I see two of you')); find('dizzy'); } feel(c, 'dizzy', 2.2); }
      else if (c.mood !== 'dizzy') {
        var f = Math.hypot(c.vx, c.vz);
        if (f > 2.6) feel(c, c.brave ? 'happy' : 'scared', 0.5); else if (c.still > 4) { feel(c, c.brave ? 'sleepy' : 'love', 0.5); if (c.still < 4 + dt * 1.5) say(c, from(c, 'bored', c.bored || 'Nice view up here|So… now what?|I could get used to this')); } else if (c.mt <= 0.1 || c.up < 0.1) feel(c, c.up < 0.9 ? 'wow' : c.brave ? 'happy' : 'scared', 0.4);
      }
      return;
    }
    c.up = 0; c.shake = 0; c.still = 0;
    if (c.leap) {
      var j = c.leap; j.t += dt / (0.45 + j.h * 0.45); var k = Math.min(1, j.t), ground = K.landing(V, j.to[0], j.to[1]); if (ground < -9) ground = 0;
      c.x = j.x + (j.to[0] - j.x) * k; c.z = j.z + (j.to[1] - j.z) * k; c.y = j.y + (ground - j.y) * k + sin(k * PI) * j.h; face2(c, Math.atan2(j.to[0] - j.x, j.to[1] - j.z), dt, 10);
      if (k === 1) { c.leap = null; c.hx = c.x; c.hz = c.z; c.roof = c.y > 0.5; c.under = ground; squash(c, -5); if (T.pond && inPond(c.x, c.z)) landed(c, 1); if (j.then) j.then(); }
      return;
    }
    var g = T.fx.float > 0 ? 1.4 : 7;
    c.under = K.landing(V, c.x, c.z);
    if (c.y > c.under + 0.004 || c.vy > 0) {              // in the air
      c.spun += c.spin * dt;
      var ax = c.x + c.vx * dt, az = c.z + c.vz * dt, next = K.landing(V, ax, az);
      if (next > c.y + 0.12) { c.vx *= -0.5; c.vz *= -0.5; squash(c, -4); } else { c.x = ax; c.z = az; c.under = next; }
      c.vy -= g * dt; c.y += c.vy * dt;
      if (c.y < -4) { find('edge'); place(c); c.y = Math.max(0, c.under) + 3; c.vy = 0; c.thrown = true; feel(c, 'wow', 2); say(c, 'I am back!'); return; }
      if (c.y <= c.under && c.y > c.under - 0.9 && c.vy <= 0) {
        var v = -c.vy, m = by.mushroom; c.y = c.under;
        if (m && !m.none && near(m, c) < 0.3 * Z && v > 0.7 && c.y < 0.1) { c.vy = Math.min(5.2, v * 0.9 + 2); squash(c, -9); squash(m, -14); feel(m, 'happy', 1); feel(c, 'happy', 1.5); find('boing'); tone([[180, 620]], 'sine', 0.22); say(c, from(c, 'boing', 'Boing!|Wheee!|Again!|Higher!')); if (v > 4) { c.vx = rnd(-1, 1); c.vz = rnd(-1, 1); } return; }
        var b = c.bounce; landed(c, v); c.vy = v > 0.8 ? v * b : 0; c.vx *= 0.6; c.vz *= 0.6; c.spin = 0;
      }
      return;
    }
    if (c.y < c.under && c.y > c.under - 0.9) c.y = c.under;
    if (c.roof && c.y < c.under) c.y = c.under;
    c.spun += (Math.round(c.spun / TAU) * TAU - c.spun) * e(9); c.vx *= Math.exp(-(c.roll ? 1 : 6) * dt); c.vz *= Math.exp(-(c.roll ? 1 : 6) * dt); c.vy = 0;
    if (Math.hypot(c.vx, c.vz) > 0.02) { var bx = c.x + c.vx * dt, bz = c.z + c.vz * dt; if (K.landing(V, bx, bz) > c.y + 0.12) { c.vx *= -0.6; c.vz *= -0.6; } else { c.x = bx; c.z = bz; } }
    if (onRoad(c.x, c.z) && c.y < 0.1 && !c.go) { c.road += dt; if (c.road > 2.2) { c.road = 0; say(c, from(c, 'road', c.roadSay || 'Sorry, sorry!|Coming through|Excuse me')); leap(c, clamp(c.x, -G.w, G.w), c.z < 2.32 ? 1.6 : 3.2, 0.5); } return; }
    c.road = 0;
    if (T.pond && !c.swims && !c.roof && inPond(c.x, c.z)) { c.rest = (c.rest || 0) + dt; if (c.rest > 1.3) { c.rest = 0; var o = Math.atan2(c.x - T.pond.x, c.z - T.pond.z); leap(c, T.pond.x + sin(o) * (T.pond.w + 0.15), T.pond.z + cos(o) * (T.pond.d + 0.13), 0.5); } return; }
    if (c.go) {
      var w = c.go, dx = w.x - c.x, dz = w.z - c.z, d = Math.hypot(dx, dz); w.t += dt;
      if (d < 0.04 || w.t > 14) { c.go = null; if (w.then) w.then(); return; }
      face2(c, Math.atan2(dx, dz), dt, 8); var s = Math.min(d, w.s * Z * dt), qx = c.x + dx / d * s, qz = c.z + dz / d * s;
      if (Math.abs(K.landing(V, qx, qz) - c.y) > 0.12) { c.go = null; return; }
      c.x = qx; c.z = qz; c.phase += w.s * dt * 34;
      if (c.gait === 'hop' && (c.hopIn = (c.hopIn || 0) - dt) < 0) { c.hopIn = 0.42; c.vy = 1.05; c.vx = dx / d * w.s; c.vz = dz / d * w.s; }
    }
  }
  function rooted(c, dt) {                                // everything that bends
    var i, far = c.give || 0.55, st = c.stiff || 90, to = [0, 0, 0];
    if (c.pull) {
      var l = Math.hypot(c.pull[0], c.pull[1], c.pull[2]) || 1, k = far * (1 - Math.exp(-l / far)) / l; for (i = 0; i < 3; i++) to[i] = c.pull[i] * k;
      c.tense = l * k / far; feel(c, c.tense > 0.85 ? 'strain' : c.tense > 0.5 ? 'scared' : 'wow', 0.3);
    }
    for (i = 0; i < 3; i++) { c.ov[i] += ((to[i] - c.off[i]) * (c.pull ? 260 : st) - c.ov[i] * (c.pull ? 26 : c.damp || 5)) * dt; c.off[i] += c.ov[i] * dt; }
  }
  function think(c, dt) {
    var e = function (k) { return 1 - Math.exp(-k * dt); }, at = +V.floor, hide = at && (c.roof || (c.air && c.y > 1)), f;
    c.show += ((hide ? 0 : 1) - c.show) * e(7);
    if ((c.mt -= dt) <= 0) c.mood = c.idleFor > 28 && !c.lively ? 'sleepy' : c.base;
    c.idleFor += dt; c.poke = Math.max(0, c.poke - dt * 0.8);
    if (c.mood === 'sleepy' && c.show > 0.5 && Math.random() < dt * 0.35) burst('zed', c.x, c.y + c.tall * c.z0 * 1.15, c.z, 1, 0.1);
    c.sv += (-c.sq * 240 - c.sv * 12) * dt; c.sq = clamp(c.sq + c.sv * dt, -0.5, 0.6);
    f = (c.held ? 1.45 : c === T.over ? 1.1 : 1) * (T.fx.giant > 0 && !c.key ? 1.6 : T.fx.tiny > 0 && !c.key ? 0.5 : 1); c.big += (f - c.big) * e(9);
    if (T.focus && T.focus !== c) {                       // eyes follow whatever is going on
      var d = Math.atan2(T.focus.x - c.x, T.focus.z - c.z) - c.a, r = Math.hypot(T.focus.x - c.x, T.focus.z - c.z);
      c.look[0] += (sin(d) - c.look[0]) * e(8); c.look[1] += (clamp((T.focus.y - c.y) / (r + 0.3), -1, 1) - c.look[1]) * e(8);
    } else { c.look[0] += (sin(now * 0.7 + c.seed * 3) * 0.6 - c.look[0]) * e(3); c.look[1] += (sin(now * 0.5 + c.seed) * 0.4 - c.look[1]) * e(3); }
    if (hide) { c.held = c.pull = null; return; }
    if (c.pin) rooted(c, dt); else if (!(c.own && !c.held && c.own(c, dt))) steady(c, dt);
    if (T.party > 0 && !c.held && !c.key && !c.air) { if (!c.pin && c.vy === 0 && Math.random() < dt * 3) hop(c, rnd(0.9, 1.5)); if (c.mt <= 0) c.mood = 'happy'; c.a += c.pin ? 0 : dt * 2; }
    else if (c.held || c.mt > 0.6) { if (!c.fixed && !c.go && !c.leap && c.mood !== 'sleepy') face2(c, T.cam, dt, 5); }
    if (c.idle && !c.held && !c.pull) c.idle(c, dt);
  }
  function paint(c) {
    var s = c.show * c.z0 * c.big; if (c.none || s < 0.02) return;
    push(); move(c.x, c.y, c.z);
    if (c.air) { move(c.off[0], c.off[1], c.off[2]); K.skew(-c.off[0] * 0.35, -c.off[2] * 0.35); }
    else if (c.pin) { var h = Math.max(0.2, c.tall * c.z0); K.skew(clamp(c.off[0] / h, -1.6, 1.6), clamp(c.off[2] / h, -1.6, 1.6)); size(1, clamp(1 + c.off[1] / h, 0.45, 1.9), 1); }
    ry(c.a); size(s * (1 - c.sq * 0.6), s * (1 + c.sq), s * (1 - c.sq * 0.6));
    if (c.spun) { move(0, c.tall / 2, 0); rx(c.spun); move(0, -c.tall / 2, 0); }
    c.body(c, now + c.seed);
    if (c.hat || (T.fx.hats > 0 && !c.key && !c.plain)) { push(); move(0, c.top || c.tall, c.topz || 0); if (c.hat) { part(tube, 0, 0.02, 0, 0.075, 0.03, 0.075, C.gold, METAL); for (var i = 0; i < 5; i++) part(cone, sin(i * TAU / 5) * 0.06, 0.04, cos(i * TAU / 5) * 0.06, 0.022, 0.06, 0.022, C.gold, METAL); } else { part(cone, 0, -0.01, 0, 0.06, 0.15, 0.06, [C.pink, C.cobalt, C.lime][c.seed * 7 % 3 | 0]); part(dot, 0, 0.145, 0, 0.022, 0.022, 0.022, C.white); } pop(); }
    pop();
  }

  // ── The cast ───────────────────────────────────────────────────────────────
  function legs(n, w, d, h, col, swing, r) { for (var i = 0; i < n; i++) { var sx = i & 1 ? 1 : -1, sz = n > 2 ? (i & 2 ? 1 : -1) : 0; part(tube, sx * w, h, sz * d + sin(swing + i * PI * (n > 2 && i > 1 ? 1 : 1) + (i > 1 ? PI : 0)) * 0.025, r || 0.022, h, r || 0.022, col); } }
  function back(u, v) { return function (g) { return [g.w * u, T.back - v]; }; }

  // The street lamps change colour; bend them and they twang
  var GLASS = [C.sun, C.pink, C.lime, C.cobalt, C.tang, C.white, PURPLE];
  [['lampA', -1, 0, 'Ping!|Is it dark yet?|Watt a day|I am brilliant|Moths love me'], ['lampB', 1, 2, 'Click!|Lights, please|Feeling bright|Shine on|I never sleep']].forEach(function (l) {
    add(l[0], { pin: true, tall: 0.78, h: 0.72, r: 0.14, colour: l[2], give: 0.75, stiff: 130, damp: 3.2, plain: false, top: 0.83, home: function (g) { return [l[1] * (g.w - 1.1), 1.68]; },
      body: function (c, t) { part(tube, 0, 0.32, 0, 0.018, 0.32, 0.018, C.brown); part(tube, 0, 0.02, 0, 0.05, 0.02, 0.05, C.brown); part(ball, 0, 0.73, 0, 0.1, 0.1, 0.1, GLASS[c.colour], GLOW); push(); move(0, 0.74, 0.088); ry(0); face(c.mood, 0.028, 0.036, c.look, t, { seed: c.seed }); pop(); },
      tap: function (c) { c.colour = (c.colour + 1) % GLASS.length; tone([880 + c.colour * 70], 'sine', 0.2, { ring: 2 }); feel(c, 'happy'); say(c, from(c, 'tap', l[3])); puffOf(c, 'spark', 5); if (by.lampA.colour === by.lampB.colour) { find('disco'); T.party = 6; tone([262, 330, 392, 523, 392, 523, 659, 784], 'square', 0.13); } },
      idle: function (c, dt) { c.a = 0; face2(c, T.cam, 1, 9); }, twang: 'Boi-oi-oing|Doi-oi-oing|Wobble wobble|My neck!' });
  });
  // The hydrant sprays; anybody close gets wet
  add('hydrant', { pin: true, tall: 0.3, solid: 0.14, stiff: 160, spray: 0, home: function (g) { return [-g.w * 0.3, 1.6]; },
    body: function (c, t) { var w = c.spray > 0 ? 1 + 0.06 * sin(t * 40) : 1; size(w); part(tube, 0, 0.02, 0, 0.1, 0.02, 0.1, RED); part(tube, 0, 0.14, 0, 0.075, 0.12, 0.075, RED, GLOSS); part(ball, 0, 0.26, 0, 0.08, 0.06, 0.08, RED, GLOSS); part(tube, 0, 0.32, 0, 0.022, 0.02, 0.022, C.sun); for (var i = -1; i <= 1; i += 2) part(ball, i * 0.085, 0.15, 0, 0.032, 0.032, 0.032, C.sun); push(); move(0, 0.2, 0.072); face(c.mood, 0.026, 0.032, c.look, t, { seed: c.seed }); pop(); },
    tap: function (c) { if (c.spray > 0) { c.spray = 0; say(c, 'Hic!'); feel(c, 'wow'); return; } c.spray = 3.2; feel(c, 'strain', 3.2); say(c, from(c, 'tap', 'Ahhh-CHOO!|Psssssh|Make a wish|Shower time|I was bursting')); tone([[1800, 700]], 'triangle', 0.5); },
    idle: function (c, dt) {
      if (c.spray <= 0) return; c.spray -= dt;
      for (var i = 0; i < 2; i++) { var a = i ? 1 : -1; bits.length < 140 && bits.push({ kind: 'drop', k: KIND.drop, c: any(KIND.drop.c), x: c.x + a * 0.1 * Z, y: c.y + 0.16 * Z, z: c.z, vx: a * rnd(0.6, 1.3), vy: rnd(1, 2), vz: rnd(-0.1, 1.1), t: 0, life: 0.9, a: 0, s: 0.03 }); }
      around(c, 1.1 * Z, function (b) { if (b.wetAt && now - b.wetAt < 3) return; b.wetAt = now; if (b.car !== undefined) { find('wash'); b.clean = 6; feel(b, 'happy', 2); } else if (!b.pin && !b.key) { feel(b, b.swims ? 'love' : 'wow', 1.5); hop(b, 1.2); } });
    } });
  // The post box reads out letters for the others
  add('postbox', { pin: true, tall: 0.36, solid: 0.15, stiff: 150, mouth: 0, home: function (g) { return [g.w * 0.28, 1.58]; },
    body: function (c, t) { part(tube, 0, 0.08, 0, 0.03, 0.08, 0.03, C.brown); part(cube, 0, 0.25, 0, 0.1, 0.1, 0.08, C.cobalt, GLOSS); part(ball, 0, 0.34, 0, 0.1, 0.05, 0.08, C.cobalt, GLOSS); part(bar, 0, 0.22, 0.078, 0.06, 0.04 + c.mouth * 0.2, 0.05, INK); push(); move(0, 0.3, 0.085); face(c.mood, 0.026, 0.036, c.look, t, { mute: true, seed: c.seed }); pop(); push(); move(0.11, 0.3, 0); rz(-c.mouth * 1.3); part(bar, 0, 0.03, 0, 0.012, 0.25, 0.06, RED); pop(); if (c.mouth > 0.1) part(cube, 0, 0.22, 0.09 + c.mouth * 0.05, 0.05, 0.006, 0.05, C.white); },
    tap: function (c) {
      var who = any(all.filter(function (b) { return b.name && !b.none && b.show > 0.9 && b !== c; })); c.mouth = 1; feel(c, 'happy'); tone([392, 523], 'triangle', 0.1);
      if (!who) { say(c, 'No post today'); return; }
      say(c, 'Letter for ' + who.name + '!'); T.mail = { x: c.x, y: c.y + 0.25, z: c.z, fx: c.x, fz: c.z, t: 0, to: who, text: from(c, 'mail', 'You are doing great|You are braver than you think|Lunch at noon?|I like your face|Keep being weird|You have nice ears|Sorry about yesterday|You owe me a hug|Guess who?|You smell like sunshine|Meet me on the roof|Best neighbour ever|Happy not-birthday|I saw you dance|You win a hug|Sending you a high five') }; },
    idle: function (c, dt) { c.mouth *= Math.exp(-1.6 * dt); } });
  add('cat', { name: 'the cat', tall: 0.27, h: 0.16, calmly: true, bounce: 0.1, speed: 0.2, roadSay: 'I own this road|Fine. Moving', home: function (g) { return [g.w * 0.08 + 0.35, 1.6]; },
    body: function (c, t) {
      var sleep = c.mood === 'sleepy', low = sleep ? 0.045 : 0.1, fl = c.y > (c.under || 0) + 0.15 ? 1 : 0; if (!sleep) legs(4, 0.045, 0.07, 0.05, FUR, c.go ? c.phase : 0);
      part(ball, 0, low + 0.02, -0.02, 0.075, sleep ? 0.06 : 0.07, 0.125, FUR); for (var i = 0; i < 3; i++) part(dot, 0, low + 0.07, -0.08 + i * 0.05, 0.055, 0.025, 0.012, SPIKE, MATTE, true);
      push(); move(0, low + 0.03, -0.13); rx(-0.7 - fl * 0.5 + 0.25 * sin(t * 1.4)); rz(sin(t * 2) * 0.5 * (c.mood === 'mad' ? 2 : 1)); part(ball, 0, 0.08, 0, 0.018, 0.1, 0.018, FUR); pop();
      push(); move(0, low + 0.09, 0.1); size(0.085); part(ball, 0, 0, 0, 1, 0.88, 0.85, FUR); for (i = -1; i <= 1; i += 2) { push(); move(i * 0.55, 0.6, 0); rz(-i * 0.25); size(0.32, 0.55, 0.2); draw(cone, FUR, MATTE); pop(); } part(dot, 0, -0.25, 0.75, 0.4, 0.26, 0.2, C.white); part(dot, 0, -0.1, 0.95, 0.1, 0.08, 0.08, C.pink, MATTE, true); move(0, 0.14, 0.78); face(c.mood, 0.25, 0.36, c.look, t, { seed: c.seed, drop: 2 }); pop(); },
    tap: function (c) { c.idleFor = 0; var n = c.n % 5; if (n === 0) { feel(c, 'mad', 1.6); say(c, from(c, 'mad', 'Excuse me?|I was asleep|No.|Appointments only')); tone([[500, 340]], 'sawtooth', 0.25); } else if (n === 2) { say(c, 'Zoomies!'); c.zoom = 6; feel(c, 'wow', 3); } else { feel(c, 'happy'); hop(c, 1.7); say(c, from(c, 'tap', 'Meow|Mrrp?|Prrt|Feed me|Mew|Admire me')); tone([[620, 880], [880, 560]], 'triangle', 0.14); } },
    hug: function (c) { find('purr'); say(c, from(c, 'hug', 'Purrrrr|Do not stop|Acceptable|You may continue')); tone([70, 78, 70, 78, 70, 78], 'sawtooth', 0.12, { dull: 400, loud: 1.5 }); },
    land: function (c, v) { c.spun = 0; find('feet'); feel(c, v > 2 ? 'cool' : 'mad', 2); say(c, from(c, 'land', 'Landed it|Ten out of ten|Obviously|Never do that again|Nine lives. Eight left')); },
    idle: function (c, dt) { if (c.zoom > 0 && !c.go) { c.zoom--; for (var i = 0; i < 6; i++) { var x = c.hx + rnd(-1.2, 1.2), z = c.hz + rnd(-0.3, 0.3); if (open(x, z, c.y)) { walk(c, x, z, 1.5); break; } } } else wander(c, dt, 0.7); } });
  add('dog', { name: 'the dog', tall: 0.28, brave: true, speed: 0.4, lively: true, home: function (g) { return [-g.w * 0.55, 1.58]; }, drop: 'Again! Again!|Best flight ever|I can fly!|Woof',
    body: function (c, t) {
      var wag = c.mood === 'happy' || c.mood === 'love' || c.go ? 16 : 5; legs(4, 0.05, 0.07, 0.05, DOG, c.go ? c.phase : 0, 0.026); part(ball, 0, 0.13, -0.01, 0.08, 0.075, 0.13, DOG); part(dot, 0, 0.1, 0.06, 0.06, 0.06, 0.06, C.white);
      push(); move(0, 0.18, -0.12); rz(sin(t * wag) * 0.7); rx(-0.4); part(ball, 0, 0.05, 0, 0.018, 0.065, 0.018, DOG); pop();
      push(); move(0, 0.23, 0.11); rz(sin(t * 1.1) * 0.12); size(0.09); part(ball, 0, 0, 0, 0.95, 0.9, 0.85, DOG); for (var i = -1; i <= 1; i += 2) { push(); move(i * 0.8, 0.25, 0); rz(i * (0.5 + 0.2 * sin(t * 3))); part(ball, 0, -0.35, 0, 0.22, 0.55, 0.3, C.brown); pop(); } part(ball, 0, -0.28, 0.7, 0.42, 0.34, 0.42, C.white); part(dot, 0, -0.1, 1.1, 0.16, 0.12, 0.1, INK, GLOSS, true); if (c.mood === 'happy' || c.mood === 'calm') part(dot, 0.1, -0.62, 0.95, 0.15, 0.3, 0.08, C.pink, MATTE, true); move(0, 0.22, 0.76); face(c.mood, 0.22, 0.34, c.look, t, { mute: true, seed: c.seed }); pop();
      if (c.carry) part(ball, 0, 0.17, 0.25, 0.05, 0.05, 0.05, C.pink, GLOSS); },
    tap: function (c) { feel(c, 'happy', 2); tone([[300, 200], [320, 200]], 'square', 0.09); var n = c.n % 4; if (n === 1) { say(c, 'Spin!'); c.a += 0.1; c.twirl = 1; } else if (n === 3) { say(c, 'Play dead!'); c.spin = 0; feel(c, 'sleepy', 2); squash(c, -8); } else { hop(c, 1.8); say(c, from(c, 'tap', 'Woof!|Ball? BALL?|You came back!|Hi hi hi hi|Is that for me?|Best day ever')); } },
    hug: function (c) { say(c, from(c, 'hug', 'Belly. Rubs.|I love you too|Left ear, please')); },
    idle: function (c, dt) {
      var b = by.ball; if (c.carry && !c.go) { c.carry = c.fetch = false; b.gone = false; b.x = b.hx = c.x; b.z = b.hz = c.z; b.y = c.y + 0.1; } if (c.twirl > 0) { c.twirl -= dt * 1.2; c.a += dt * 14; return; }
      if (c.fetch && !c.carry) { if (b.held || Math.abs(b.y - c.y) > 0.3) { c.fetch = b.held ? false : c.fetch; } else if (near(c, b) < 0.17 * Z) { c.carry = true; b.gone = true; feel(c, 'love', 4); say(c, 'Got it!'); walk(c, c.bx, c.bz, 0.9, function () { c.carry = false; c.fetch = false; b.gone = false; b.x = c.x + 0.15; b.z = c.z; b.y = c.y + 0.1; b.vy = 1; find('fetch'); say(c, from(c, 'fetch', 'Again?|Throw it!|For you|Faster this time')); feel(c, 'happy', 3); }); } else if (!c.go || Math.hypot(c.go.x - b.x, c.go.z - b.z) > 0.15) walk(c, b.x, b.z, 1.1); return; }
      wander(c, dt, 0.8); } });
  add('ball', { tall: 0.16, h: 0.08, r: 0.13, bounce: 0.78, roll: true, brave: true, plain: true, gait: 'none', home: function (g) { return [-g.w * 0.55 + 0.4, 1.62]; },
    body: function (c, t) { if (c.gone) return; c.turn = (c.turn || 0) + Math.hypot(c.vx, c.vz) * 0.1; push(); move(0, 0.08, 0); rx(c.turn); size(0.08); draw(ball, C.pink, GLOSS); part(tube, 0, 0, 0, 1.012, 0.22, 1.012, C.white, GLOSS); pop(); push(); move(0, 0.1, 0.076); face(c.mood, 0.018, 0.026, c.look, t, { seed: c.seed }); pop(); },
    tap: function (c) { var up = c.y > c.under + 0.06; c.vy = 3.1; c.vx = rnd(-0.5, 0.5); c.vz = rnd(-0.25, 0.25); squash(c, 8); feel(c, 'happy'); tone([[240, 420]], 'sine', 0.1); c.keep = up ? (c.keep || 0) + 1 : 0; if (c.keep > 1) { find('keepup'); say(c, c.keep + 1 + ' in a row!'); } else say(c, from(c, 'tap', 'Boing|Up!|Kick me!|Yippee|Catch!')); },
    land: function (c, v) { feel(c, 'happy', 1); var d = by.dog; if (d && !d.held && !d.leap && Math.abs(c.y - d.y) < 0.3 && near(c, d) < 5 && !d.carry) { d.fetch = true; d.bx = d.x; d.bz = d.z; feel(d, 'wow', 1); say(d, 'BALL!'); } } });
  add('snail', { name: 'the snail', tall: 0.2, h: 0.09, speed: 0.02, home: function (g) { return [g.w * 0.45, 3.35]; }, drop: 'So… fast…|My shell!|Express delivery', bored: 'This is the fastest I have ever gone',
    body: function (c, t) { var hid = c.hide > 0 ? smooth(c.hide * 4) : 0; part(ball, 0, 0.025, 0.02, 0.045, 0.028, 0.13 * (1 - hid * 0.6), C.sun); push(); move(0, 0.09, -0.02); rx(0); part(ball, 0, 0, 0, 0.055, 0.08, 0.08, C.pink, GLOSS); for (var i = 0; i < 2; i++) part(ball, 0, 0.004, 0, 0.06 + i * 0.004, 0.055 - i * 0.025, 0.055 - i * 0.025, i ? C.pink : C.white, GLOSS); pop(); if (hid < 0.9) { push(); move(0, 0.06, 0.12 - hid * 0.12); size(1 - hid); part(ball, 0, 0, 0, 0.04, 0.045, 0.035, C.sun); for (i = -1; i <= 1; i += 2) part(tube, i * 0.024, 0.06, 0, 0.007, 0.03, 0.007, C.sun); push(); move(0, 0.1, 0); face(c.mood, 0.024, 0.027, c.look, t, { mute: true, seed: c.seed }); pop(); pop(); } if (c.turbo > 0) for (i = 0; i < 2; i++) part(cone, i ? 0.03 : -0.03, 0.08, -0.1, 0.02, 0.04 + 0.03 * sin(t * 50 + i), 0.02, C.tang, GLOW); },
    tap: function (c) { if (c.turbo > 0) return; if (c.n % 6 === 5) { c.turbo = 4; c.hide = 0; feel(c, 'cool', 4); say(c, 'TURBO!'); find('turbo'); tone([[90, 700]], 'sawtooth', 0.8); } else if (c.n % 2 === 0) { c.hide = 1.6; say(c, from(c, 'hide', 'Nobody home|Go away|Eep!|Come back later')); } else { feel(c, 'happy'); say(c, from(c, 'tap', 'Hel…|What is the rush?|Give me an hour|I run marathons. Slowly|Almost there')); } },
    idle: function (c, dt) { if (c.hide > 0) c.hide -= dt; if (c.turbo > 0) { c.turbo -= dt; burst('smoke', c.x, c.y + 0.05, c.z, 1, 0.2); if (!c.go) { var x = clamp(-c.x + rnd(-1, 1), -G.w + 0.2, G.w - 0.2); walk(c, x, c.hz, 2.4); } } else { if (c.go && c.go.s > 1) c.go = null; if (!(c.hide > 0)) wander(c, dt, 0.5); } } });
  // Two neighbours out for a walk
  [['sunny', C.sun, 2.98, 1, 'Hello!|Lovely day|Nice cars!|Have you seen my keys?|Off to choir|Good to see you'], ['olive', C.lime, 1.45, -1, 'Hi there!|Busy, busy|Which floor is mine?|I smell lunch|Walk with me|Morning! Or is it evening?']].forEach(function (p) {
    add(p[0], { name: p[0] === 'sunny' ? 'Sunny' : 'Olive', tall: 0.36, lively: true, brave: p[0] === 'sunny', speed: 0.3, home: function (g) { return [p[3] * g.w * -0.2, p[2] > 2 ? 3.2 : p[2]]; }, drop: 'My hair!|Can I go home now?|That was fun|I felt that|Solid landing', bored: 'I can see my house|You have strong hands|Do you do this often?',
      body: function (c, t) { var wave = c.held || c.dance > 0 ? 2.4 + sin(t * 14) * 0.5 : c.wave > 0 ? 2.3 + sin(t * 16) * 0.4 : 0.35; if (c.dance > 0) { rz(sin(t * 9) * 0.22); move(0, Math.abs(sin(t * 9)) * 0.04, 0); } legs(2, 0.03, 0, 0.035, C.brown, c.go ? c.phase : 0, 0.022); part(ball, 0, 0.14, 0, 0.07, 0.1, 0.062, p[1]); for (var i = -1; i <= 1; i += 2) { push(); move(i * 0.062, 0.19, 0); rz(i * (i > 0 || c.held || c.dance > 0 ? wave : 0.35)); part(ball, 0, -0.045, 0, 0.018, 0.055, 0.018, p[1]); pop(); } part(ball, 0, 0.275, 0, 0.072, 0.072, 0.068, K.SKIN); part(ball, 0, 0.31, -0.016, 0.076, 0.05, 0.07, p[3] > 0 ? C.brown : C.wine); push(); move(0, 0.275, 0.062); face(c.mood, 0.019, 0.028, c.look, t, { seed: c.seed, smiley: true }); pop(); },
      tap: function (c) { if (c.n % 5 === 4) { c.dance = 4; feel(c, 'happy', 4); say(c, 'This is my song!'); tone([392, 440, 494, 587, 494, 587, 659], 'triangle', 0.14); puffOf(c, 'note', 6); } else { c.wave = 1.6; feel(c, 'happy'); say(c, from(c, 'tap', p[4])); tone([p[3] > 0 ? 440 : 520, p[3] > 0 ? 550 : 660], 'triangle', 0.1); } },
      idle: function (c, dt) { c.wave -= dt; c.dance -= dt; if (c.dance > 0 || c.wave > 0) { c.go = null; return; } if (!c.go && (c.wait -= dt) < 0) { c.wait = rnd(0.4, 5); if (c.roof) wander(c, 9, 0.6); else { var x = rnd(-G.w + 0.2, G.w - 0.2); if (open(x, c.hz, c.y)) walk(c, x, c.hz); } } } });
  });

  // The lawn across the road
  add('mushroom', { name: 'the mushroom', pin: true, tall: 0.24, solid: 0.2, stiff: 120, home: function (g) { return [-g.w * 0.5, 3.42]; }, twang: 'Stretchy!|I am not a hat|Pull a bit more',
    body: function (c, t) { part(tube, 0, 0.07, 0, 0.065, 0.08, 0.065, C.cream); part(ball, 0, 0.16, 0, 0.17, 0.1, 0.17, RED, GLOSS); for (var i = 0; i < 5; i++) part(dot, sin(i * TAU / 5) * 0.1, 0.225, cos(i * TAU / 5) * 0.1, 0.032, 0.018, 0.032, C.white, MATTE, true); push(); move(0, 0.09, 0.066); face(c.mood, 0.022, 0.028, c.look, t, { seed: c.seed }); pop(); },
    tap: function (c) { squash(c, -12); feel(c, 'happy'); tone([[160, 480]], 'sine', 0.18); say(c, from(c, 'tap', 'Bouncy, right?|Drop a friend on me|I am a fun guy|Boing?|Who is next?')); } });
  add('sunflower', { name: 'the sunflower', pin: true, tall: 0.5, h: 0.45, r: 0.16, petals: 10, grow: 1, give: 0.5, home: function (g) { return [-g.w * 0.12, 3.45]; }, twang: 'Whoosh|Mind the petals|I bend, I do not break',
    body: function (c, t) { size(1, c.grow, 1); part(tube, 0, 0.2, 0, 0.014, 0.2, 0.014, LEAF); push(); move(0.05, 0.15, 0); rz(0.5); part(ball, 0, 0, 0, 0.06, 0.012, 0.03, LEAF); pop(); push(); move(0, 0.43, 0); rx(-c.look[1] * 0.4); ry(c.look[0] * 0.7); for (var i = 0; i < c.petals; i++) { push(); rz(i * TAU / 10 + sin(t) * 0.05); part(ball, 0, 0.1, 0, 0.032, 0.055, 0.014, C.sun); pop(); } part(ball, 0, 0, 0, 0.072, 0.072, 0.035, C.brown); part(ball, 0, 0, 0.012, 0.06, 0.06, 0.035, hex('e0a13c')); move(0, 0.012, 0.045); face(c.mood, 0.019, 0.027, c.look, t, { seed: c.seed }); pop(); },
    tap: function (c) { if (!c.petals) return; c.petals--; puffOf(c, 'petal', 2); tone([660 - c.petals * 22], 'sine', 0.15); var loves = (c.even = !c.even); if (!c.petals) { find('petals'); say(c, loves ? 'Loves me!' : 'Loves me not…'); feel(c, loves ? 'love' : 'sad', 3.5); if (loves) puffOf(c, 'heart', 10); c.regrow = 4; } else { feel(c, loves ? 'happy' : 'sad', 1.2); say(c, loves ? 'Loves me…' : 'Loves me not…'); } },
    idle: function (c, dt) { c.grow += ((c.rained > now ? 1.5 : 1) - c.grow) * (1 - Math.exp(-dt)); if (c.petals < 10 && (c.regrow = (c.regrow || 6) - dt) < 0) { c.petals++; c.regrow = c.petals === 10 ? (c.even = false, Math.random() < 0.5 && (c.even = true), 6) : 0.25; } } });
  add('cactus', { name: 'the cactus', pin: true, tall: 0.34, solid: 0.14, hugs: 0, home: function (g) { return [g.w * 0.16, 3.4]; }, twang: 'Careful, I prick|Hands off the arms',
    body: function (c, t) { var g2 = LEAF; part(tube, 0, 0.035, 0, 0.08, 0.04, 0.08, C.tang); part(ball, 0, 0.19, 0, 0.075, 0.14, 0.075, g2); for (var i = -1; i <= 1; i += 2) { push(); move(i * 0.075, 0.19, 0); rz(-i * (0.2 + (c.mood === 'happy' || c.mood === 'love' ? 0.5 : 0) + sin(t * 2 + i) * 0.08)); part(ball, i * 0.02, 0.045, 0, 0.026, 0.06, 0.026, g2); pop(); } for (i = 0; i < 8; i++) part(bar, sin(i * 2.4) * 0.07, 0.12 + i * 0.022, Math.abs(cos(i * 2.4)) * 0.05 + 0.02, 0.012, 0.015, 0.015, C.white, MATTE, true); if (c.hugs > 2) { part(shape.star, 0, 0.34, 0, 0.055, 0.055, 0.055, C.pink); part(dot, 0, 0.34, 0.02, 0.02, 0.02, 0.02, C.sun); } push(); move(0, 0.22, 0.073); face(c.mood, 0.023, 0.032, c.look, t, { seed: c.seed }); pop(); },
    tap: function (c) { feel(c, c.hugs > 2 ? 'happy' : 'mad'); say(c, from(c, 'tap' + (c.hugs > 2), c.hugs > 2 ? 'Hi, friend!|I bloomed for you|Look, a flower!|Soft today' : 'Ouch! You, I mean|Nobody hugs me|I am fine. Really|Try holding on|Prickly day')); tone([[700, 900]], 'square', 0.07); },
    hug: function (c) { c.hugs++; if (c.hugs === 3) { find('bloom'); say(c, 'I have never been this happy'); puffOf(c, 'heart', 12); tone([523, 659, 784], 'triangle', 0.16, { ring: 2 }); } else say(c, from(c, 'hug', 'Ow. But nice|Really? Me?|Again, please')); } });

  // The garden behind the building
  add('duck', { name: 'Mother Duck', tall: 0.27, swims: true, speed: 0.16, homing: true, home: function () { return T.pond && [T.pond.x, T.pond.z]; }, drop: 'Quack!|Feathers everywhere|Where are my babies?', bored: 'Who is watching the kids?', body: function (c, t) { bird(c, t, 1, C.white); },
    tap: function (c) { feel(c, 'happy'); say(c, from(c, 'tap', 'Quack|Quack quack|Line up, children|Lovely weather for me|One, two, three… yes')); tone([[420, 300], [400, 290]], 'sawtooth', 0.1, { dull: 1200 }); hop(c, 1); puffOf(c, 'feather', 3); },
    idle: function (c, dt) { var lost = [1, 2, 3].map(function (i) { return by['duck' + i]; }).filter(function (d) { return d.held || near(d, T.pond) > T.pond.w + 0.5 || d.y > 0.4; })[0]; if (lost && now - (c.cry || -9) > 3) { c.cry = now; feel(c, 'scared', 2.5); say(c, from(c, 'cry', 'MY BABY!|Put. That. Down.|QUAAACK!|Come back here!')); find('duckling'); } goHome(c, dt) || wander(c, dt, 0.35, true); } });
  [1, 2, 3].forEach(function (n) {
    add('duck' + n, { name: 'a duckling', tall: 0.17, h: 0.08, r: 0.1, swims: true, speed: 0.28, homing: true, brave: n === 2, home: function () { return T.pond && [T.pond.x + (n - 2) * 0.16, T.pond.z - 0.12]; }, drop: 'Peep!|Mum, look!|Do it again|I flew!', bored: 'Mum will be cross|You are tall',
      body: function (c, t) { bird(c, t, 0.58, C.sun); },
      tap: function (c) { feel(c, 'happy'); hop(c, 1.3); say(c, from(c, 'tap', ['Peep|Pip pip|I am the fast one|Race you', 'Peep peep|I am not scared|Watch this|Cannonball!', 'Pweep|Wait for me|Are we there yet?|I am hungry'][n - 1])); tone([[1300 + n * 150, 1700 + n * 150]], 'sine', 0.08); },
      idle: function (c, dt) { if (goHome(c, dt)) return; var d = n === 1 ? by.duck : by['duck' + (n - 1)]; if (!d.held && near(c, d) > 0.15 * Z) { if (!c.go) walk(c, d.x + rnd(-0.06, 0.06), d.z + rnd(-0.06, 0.06)); } else if (Math.random() < dt * 0.3) c.a += rnd(-1, 1); } });
  });
  function bird(c, t, k, col) {                           // a duck of any size
    var swim = c.y < 0.1 && T.pond && inPond(c.x, c.z); push(); size(k); if (swim) move(0, -0.03 + sin(t * 2.2) * 0.008, 0); else legs(2, 0.035, 0, 0.025, C.tang, c.go ? c.phase * 1.6 : 0, 0.012); rz(c.go && !swim ? sin(c.phase) * 0.16 : 0);
    part(ball, 0, 0.1, -0.01, 0.08, 0.07, 0.115, col); part(cone, 0, 0.11, -0.12, 0.04, 0.05, 0.03, col); for (var i = -1; i <= 1; i += 2) { push(); move(i * 0.075, 0.115, -0.01); rz(i * (c.held || c.vy ? 0.9 + 0.7 * sin(t * 30) : 0.1)); part(ball, i * 0.015, 0, 0, 0.022, 0.045, 0.075, col); pop(); }
    part(ball, 0, 0.21, 0.07, 0.062, 0.062, 0.06, col); push(); move(0, 0.195, 0.125); size(0.034, 0.013 + (c.mood === 'wow' || c.mood === 'scared' ? 0.014 : 0), 0.035); draw(ball, C.tang, GLOSS); pop(); push(); move(0, 0.232, 0.118); face(c.mood, 0.021, 0.03, c.look, t, { mute: true, seed: c.seed }); pop(); pop();
  }
  function goHome(c, dt) {                                // dropped far away: waits a moment, then comes home in long hops
    if (c.leap || c.vy) return true; var h = c.home(G); if (!h || Math.hypot(c.x - h[0], c.z - h[1]) < T.pond.w + 0.1) { c.away = 0; return false; }
    c.away = (c.away || 0) + dt; if (c.away < 3) return true; c.away = 1.8;
    var dx = h[0] - c.x, dz = h[1] - c.z, d = Math.hypot(dx, dz), s = Math.min(1, 1.3 / d), x = c.x + dx * s, z = c.z + dz * s, up = K.landing(V, x, z); if (up > c.y + 0.3 || up < -9) { x = h[0]; z = h[1]; } leap(c, x, z, up > c.y + 0.3 ? 3 : 0.7 + Math.max(0, (up - c.y)) * 0.5); say(c, from(c, 'way', 'Homeward!|This way|Coming, Mum|Hop|Nearly there')); return true;
  }
  add('frog', { name: 'the frog', tall: 0.18, h: 0.08, gait: 'hop', swims: true, bounce: 0.5, brave: true, speed: 0.5, home: function () { return T.pond && [T.pond.x + T.pond.w * 0.62, T.pond.z + T.pond.d * 0.35]; }, drop: 'Ribbit!|Nailed it|Higher than usual', bored: 'Any flies up here?',
    body: function (c, t) { var puff = c.puff > 0 ? Math.abs(sin(c.puff * 5)) : 0; part(ball, 0, 0.055, 0, 0.085, 0.055, 0.08, C.limeD, GLOSS); part(ball, 0, 0.05, 0.05, 0.05 + puff * 0.035, 0.035 + puff * 0.035, 0.04 + puff * 0.04, C.cream); for (var i = -1; i <= 1; i += 2) { part(ball, i * 0.08, 0.03, -0.02, 0.03, 0.03, 0.055, C.limeD); part(ball, i * 0.06, 0.012, 0.07, 0.025, 0.01, 0.03, C.limeD); part(ball, i * 0.042, 0.11, 0.02, 0.034, 0.034, 0.034, C.limeD); } push(); move(0, 0.115, 0.045); face(c.mood, 0.025, 0.042, c.look, t, { seed: c.seed, drop: 2.2 }); pop(); if (c.tongue > 0) { push(); move(0, 0.07, 0.08); rx(-0.6); var l = sin(clamp(c.tongue, 0, 1) * PI) * 0.35; part(tube, 0, 0, l / 2, 0.01, 0.01, 1, C.pink); size(1); part(dot, 0, 0, l, 0.02, 0.02, 0.02, C.pink); pop(); } else if (!c.ate) part(dot, sin(t * 2.3) * 0.16, 0.26 + sin(t * 3.7) * 0.05, cos(t * 2) * 0.14, 0.011, 0.011, 0.011, INK, MATTE, true); },
    tap: function (c) { if (c.n % 3 === 2 && !c.ate) { c.tongue = 1; c.ate = 9; find('fly'); say(c, 'Slurp. Delicious'); feel(c, 'love', 2); tone([[900, 200]], 'sine', 0.15); } else { c.puff = 1.2; feel(c, 'happy'); say(c, from(c, 'tap', 'Ribbit|Croooak|Did you see that fly?|I am not a prince|Hop to it')); tone([[160, 130], [190, 140]], 'sawtooth', 0.15, { dull: 900 }); hop(c, 2.2); } },
    idle: function (c, dt) { c.puff -= dt; c.tongue -= dt * 2.5; if (c.ate) c.ate = Math.max(0, c.ate - dt); if (c.go || (c.wait -= dt) > 0) return; c.wait = rnd(3, 8); if (!T.pond) return; var a = rnd(0, TAU); leap(c, T.pond.x + sin(a) * T.pond.w * 0.6, T.pond.z + cos(a) * T.pond.d * 0.5, 0.35); } });
  add('hen', { name: 'the hen', tall: 0.28, speed: 0.22, eggs: [], home: back(0.62, 0.55), drop: 'Bok!|My eggs!|Undignified', bored: 'I have never been this high. Bok',
    body: function (c, t) { legs(2, 0.035, 0, 0.03, C.tang, c.go ? c.phase * 1.4 : 0, 0.012); var peck = !c.go && c.mood === 'calm' && sin(t * 0.9) > 0.75 ? 0.8 * Math.abs(sin(t * 7)) : 0; part(ball, 0, 0.13, -0.01, 0.09, 0.085, 0.11, C.cream); part(ball, 0, 0.17, -0.11, 0.035, 0.07, 0.04, C.brown); for (var i = -1; i <= 1; i += 2) { push(); move(i * 0.085, 0.14, 0); rz(i * (c.held || c.vy ? 0.9 + 0.7 * sin(t * 34) : 0.08)); part(ball, 0, 0, -0.01, 0.02, 0.05, 0.07, C.brown); pop(); } push(); move(0, 0.16, 0.05); rx(peck); part(ball, 0, 0.07, 0.03, 0.05, 0.065, 0.05, C.cream); for (i = 0; i < 3; i++) part(dot, 0, 0.14 + (i === 1 ? 0.01 : 0), 0.005 + i * 0.026, 0.012, 0.024, 0.016, RED); push(); move(0, 0.07, 0.075); rx(PI / 2); part(cone, 0, 0, 0, 0.018, 0.045, 0.018, C.sun); pop(); part(dot, 0, 0.04, 0.078, 0.012, 0.02, 0.01, RED); move(0, 0.095, 0.072); face(c.mood, 0.017, 0.025, c.look, t, { mute: true, seed: c.seed }); pop(); },
    tap: function (c) { if (c.n % 2 === 0 && !eggy()) { say(c, 'BOK. Done!'); hop(c, 1.5); feel(c, 'strain', 0.8); var e = by.egg; e.none = false; e.gone = 0; e.x = c.x - sin(c.a) * 0.2; e.z = c.z - cos(c.a) * 0.2; e.y = c.y; e.hx = e.x; e.hz = e.z; e.roof = c.roof; e.show = 0; e.crack = 0; find('egg'); tone([[500, 700], 500, 500, [500, 950]], 'square', 0.1, { dull: 1500 }); } else { feel(c, c.n % 3 ? 'happy' : 'mad'); say(c, from(c, 'tap', 'Bok bok|Seed? Seed?|Do I know you?|Shoo|Bok-bok-BOK')); tone([[480, 420], [480, 420]], 'square', 0.08, { dull: 1500 }); } },
    idle: function (c, dt) { wander(c, dt, 0.7); } });
  function eggy() { return !by.egg.none; }
  add('egg', { tall: 0.13, h: 0.06, r: 0.1, bounce: 0.2, none: true, plain: true, calmly: true, home: function () { return false; }, crack: 0,
    body: function (c, t) { rz(c.crack ? sin(t * 22) * 0.12 * c.crack : 0); part(ball, 0, 0.062, 0, 0.048, 0.063, 0.048, C.cream, GLOSS); for (var i = 0; i < c.crack * 2; i++) stick(-0.03 + i * 0.016, 0.07, 0.046, 0.012, 0.015, i % 2 ? 0.8 : -0.8, C.brown); },
    tap: function (c) { c.crack++; tone([900 + c.crack * 200], 'square', 0.05); if (c.crack < 3) { say(c, from(c, 'tap', 'Tok tok|…peep?|Something moved')); squash(c, 5); return; } hatch(c); },
    land: function (c, v) { if (v > 2.9) hatch(c); } });
  function hatch(c) { var k = [1, 2, 3, 4].map(function (i) { return by['chick' + i]; }), free = k.filter(function (b) { return b.none; })[0]; c.none = true; burst('puff', c.x, c.y + 0.05, c.z, 5); find('hatch'); tone([[1200, 1900], [1400, 2100]], 'sine', 0.1); if (!free) { k.forEach(function (b) { puffOf(b, 'heart', 3); feel(b, 'love', 3); }); return; } free.none = false; free.x = free.hx = c.x; free.z = free.hz = c.z; free.y = c.y; free.roof = c.roof; free.show = 0; free.vy = 1.5; free.hop = 1; feel(free, 'wow', 2); say(free, from(by.hen, 'name', 'Mum?|Hello, world|It is bright out here|Ta-da!')); if (k.every(function (b) { return !b.none; })) { find('family'); say(by.hen, 'I need a bigger nest'); } }
  [1, 2, 3, 4].forEach(function (n) {
    add('chick' + n, { name: 'a chick', tall: 0.14, h: 0.06, r: 0.09, none: true, gait: 'hop', speed: 0.34, lively: true, home: function () { return false; }, drop: 'Cheep!|Wow|Wheee',
      body: function (c, t) { part(ball, 0, 0.055, 0, 0.052, 0.05, 0.052, [C.sun, C.gold, C.cream, C.rose][n - 1]); part(dot, 0, 0.11, 0, 0.008, 0.018, 0.008, C.tang); push(); move(0, 0.052, 0.048); rx(PI / 2); part(cone, 0, 0, 0, 0.012, 0.026, 0.012, C.tang); pop(); push(); move(0, 0.07, 0.046); face(c.mood, 0.014, 0.02, c.look, t, { mute: true, seed: c.seed }); pop(); },
      tap: function (c) { hop(c, 1.8); feel(c, 'happy'); say(c, from(c, 'tap', 'Cheep|Cheep cheep|I am big now|Where is Mum?|Seven! I can count')); tone([[1500 + n * 120, 2100]], 'sine', 0.07); },
      idle: function (c, dt) { if (!c.go && (c.wait -= dt) < 0) { c.wait = rnd(0.6, 2.5); var h = by.hen, x = h.x + rnd(-0.35, 0.35), z = h.z + rnd(-0.35, 0.35); if (Math.abs(h.y - c.y) < 0.1 && open(x, z, c.y)) walk(c, x, z); else { c.hx = c.x; c.hz = c.z; wander(c, 9, 0.3); } } } });
  });
  add('tree', { name: 'the apple tree', pin: true, tall: 0.85, h: 0.6, r: 0.3, solid: 0.2, give: 0.7, stiff: 70, damp: 3, apples: 5, home: back(-0.72, 1.15), twang: 'Wa-hoooo|Leaves everywhere|I am too old for this',
    body: function (c, t) { part(tube, 0, 0.18, 0, 0.05, 0.2, 0.05, C.brown); part(ball, 0, 0.6, 0, 0.27, 0.27, 0.27, LEAF); part(ball, 0.16, 0.5, 0.05, 0.17, 0.16, 0.17, LEAF); part(ball, -0.16, 0.5, -0.02, 0.18, 0.17, 0.18, GRASS); for (var i = 0; i < c.apples; i++) part(dot, sin(i * 2.4) * 0.23, 0.5 + (i % 3) * 0.11, cos(i * 2.4) * 0.23, 0.035, 0.035, 0.035, RED, GLOSS); push(); move(0, 0.57, 0.262); face(c.mood, 0.04, 0.06, c.look, t, { seed: c.seed }); pop(); },
    tap: function (c) { c.shiver = 1; c.ov[0] += rnd(-3, 3); puffOf(c, 'leaf', 5); feel(c, 'happy'); if (c.apples) apple(c); say(c, from(c, 'tap', 'That tickles|Have an apple|Ho ho ho|I remember when this was all fields|Knock on wood')); tone([[220, 180]], 'triangle', 0.18); },
    idle: function (c, dt) { if (c.apples < 5 && Math.random() < dt * 0.12) { c.apples++; } c.a = 0; face2(c, T.cam, 1, 9); } });
  var fruit = [];
  function apple(c) { c.apples--; var a = rnd(0, TAU); fruit.push({ x: c.x + sin(a) * 0.25 * Z, y: c.y + 0.45 * Z, z: c.z + cos(a) * 0.25 * Z, vx: sin(a) * 0.5, vz: cos(a) * 0.5, vy: 0.6, t: 0 }); }
  add('hog', { name: 'the hedgehog', tall: 0.16, h: 0.07, speed: 0.16, load: 0, home: back(-0.4, 1.2), drop: 'Ball mode!|Rolled it|Ouch. For you', bored: 'Careful, I am sharp',
    body: function (c, t) { if (c.curl > 0 || c.held) { push(); move(0, 0.07, 0); rx(c.held ? t * 2 : 0); part(ball, 0, 0, 0, 0.08, 0.08, 0.08, SPIKE); pop(); } else { legs(4, 0.04, 0.045, 0.015, C.cream, c.phase, 0.014); part(ball, 0, 0.06, 0.02, 0.06, 0.045, 0.09, C.cream); } for (var i = 0; i < 16; i++) { push(); move(0, 0.06, -0.01); ry(i * 2.4); rx(0.25 + (i % 4) * 0.33); part(cone, 0, 0.055, 0, 0.018, 0.05, 0.018, i % 2 ? SPIKE : C.brown); pop(); } for (i = 0; i < c.load; i++) part(dot, (i - 1) * 0.05, 0.135, -0.02 + (i % 2) * 0.03, 0.03, 0.03, 0.03, RED, GLOSS); push(); move(0, 0.055, 0.1); part(dot, 0, -0.008, 0.022, 0.012, 0.012, 0.012, INK, GLOSS, true); move(0, 0.02, 0); face(c.mood, 0.017, 0.024, c.look, t, { mute: true, seed: c.seed }); pop(); },
    tap: function (c) { if (c.load) { say(c, 'Sharing is caring'); for (var i = 0; i < c.load; i++) fruit.push({ x: c.x, y: c.y + 0.15, z: c.z, vx: rnd(-0.6, 0.6), vz: rnd(-0.6, 0.6), vy: 1.5, t: 0 }); c.load = 0; feel(c, 'love'); } else { c.curl = 1.5; feel(c, 'wow'); say(c, from(c, 'tap', 'Eek!|I am a pine cone|Not a hairbrush|Snuffle|You startled me')); } tone([[1000, 800]], 'triangle', 0.08); },
    idle: function (c, dt) { c.curl -= dt; if (c.curl > 0) { c.go = null; return; } var f = fruit.filter(function (a) { return a.t > 1 && a.y < c.y + 0.1 && Math.hypot(a.x - c.x, a.z - c.z) < 2.5; })[0]; if (f && c.load < 3) { if (Math.hypot(f.x - c.x, f.z - c.z) < 0.12) { fruit.splice(fruit.indexOf(f), 1); c.load++; feel(c, 'love', 2); say(c, from(c, 'eat', 'Mine!|Yum|For the winter')); find('hog'); c.go = null; } else if (!c.go) walk(c, f.x, f.z, 0.5); } else wander(c, dt, 0.5); } });
  add('rocket', { name: 'the rocket', pin: true, tall: 0.5, h: 0.25, r: 0.17, solid: 0.18, stiff: 140, fly: 0, home: back(0.86, 1.2), twang: 'Not the nose cone|Mission abort|Wobbly rocket',
    body: function (c, t) { var f = c.fly > 0 ? c.fly : 0, up = 0; if (f > 3 && f < 6) up = Math.pow((f - 3) / 3, 2) * 9; else if (f >= 6) up = Math.max(0, (11 - f) / 5 * 5); if (f && f < 3) move(sin(t * 60) * 0.006, 0, 0); move(0, up, 0); if (f >= 6) { part(shape.dome, 0, 0.72, 0, 0.28, 0.16, 0.28, C.pink); for (var i = 0; i < 4; i++) { push(); move(sin(i * 1.57) * 0.13, 0.6, cos(i * 1.57) * 0.13); part(tube, 0, 0, 0, 0.004, 0.13, 0.004, C.white); pop(); } rz(sin(t * 2) * 0.12); } part(ball, 0, 0.25, 0, 0.1, 0.23, 0.1, C.white, GLOSS); part(cone, 0, 0.37, 0, 0.078, 0.15, 0.078, RED, GLOSS); for (i = 0; i < 3; i++) { push(); ry(i * TAU / 3 + 0.5); part(cube, 0, 0.09, 0.1, 0.012, 0.07, 0.04, C.cobalt); pop(); } push(); move(0, 0.28, 0.092); face(f > 1 && f < 6 ? 'strain' : c.mood, 0.026, 0.034, c.look, t, { seed: c.seed }); pop(); if (f > 2.6 && f < 6) part(ball, 0, -0.03, 0, 0.06, 0.14 + 0.05 * sin(t * 50), 0.06, C.tang, GLOW, true); },
    tap: function (c) { if (c.fly > 0) return; c.fly = 0.01; c.told = 4; feel(c, 'wow', 2); },
    idle: function (c, dt) { if (!(c.fly > 0)) return; c.fly += dt; var n = 3 - Math.floor(c.fly); if (c.fly < 3 && n !== c.told) { c.told = n; say(c, n + '…'); tone([440], 'square', 0.1); } if (c.fly >= 3 && c.told !== 0) { c.told = 0; say(c, 'LIFT-OFF!'); find('liftoff'); tone([[60, 900]], 'sawtooth', 1.6, { dull: 900 }); startle(c.x, c.z, 1.6 * Z); } if (c.fly > 2.6 && c.fly < 4.4) burst('smoke', c.x, c.y + 0.05, c.z, 2, 1.3); if (c.fly > 11) { c.fly = 0; feel(c, 'cool', 3); say(c, from(c, 'back', 'The moon says hi|I brought no cheese|Space is big|One small hop')); squash(c, -6); } } });
  add('robot', { name: 'the robot', tall: 0.36, speed: 0.18, lively: true, brave: true, home: back(0.3, 1.15), drop: 'Rebooting|Impact. Logged|Bolts: 12 of 13', bored: 'Altitude: nice|Battery: ninety percent hug',
    body: function (c, t) { var d = c.dance > 0 ? c.step : 0, b = t * 9; if (d === 1) { rz(sin(b) * 0.25); } else if (d === 2) ry(Math.floor(t * 4) * PI / 2); else if (d === 3) move(0, Math.abs(sin(b)) * 0.09, 0); legs(2, 0.045, 0, 0.04, C.ink, c.go ? c.phase : d ? b : 0, 0.026); part(cube, 0, 0.15, 0, 0.085, 0.075, 0.06, C.sky, GLOSS); part(cube, 0, 0.15, 0.058, 0.04, 0.03, 0.008, c.dance > 0 ? GLASS[(t * 8 | 0) % 6] : C.lime, GLOW); for (var i = -1; i <= 1; i += 2) { push(); move(i * 0.1, 0.2, 0); rx(d ? sin(b + i) * 1.6 - 0.8 : sin(c.phase + i) * 0.3); part(tube, 0, -0.05, 0, 0.02, 0.055, 0.02, C.ink); pop(); } push(); move(0, 0.285, 0); ry(sin(t * 0.8) * 0.3); part(cube, 0, 0, 0, 0.08, 0.055, 0.06, C.white, GLOSS); part(tube, 0, 0.075, 0, 0.006, 0.03, 0.006, C.ink); part(dot, 0, 0.11, 0, 0.02, 0.02, 0.02, sin(t * 6) > 0 ? RED : C.sun, GLOW); move(0, 0.01, 0.062); face(c.mood, 0.022, 0.034, c.look, t, { seed: c.seed }); pop(); },
    tap: function (c) { var m = c.n % 4; if (m === 3) { say(c, from(c, 'tap', 'Beep. Boop|Hello, human|Joke not found|I counted the bricks|Love.exe started')); feel(c, 'love'); tone([880, 660, 990], 'square', 0.08); return; } c.step = m + 1; c.dance = 4.5; feel(c, 'cool', 4.5); say(c, ['The wobble', 'The box turn', 'The piston'][m]); find('robot'); tone([[220, 220], 330, 220, 440, 220, 330, 220, 550], 'square', 0.16); },
    idle: function (c, dt) { c.dance -= dt; if (c.dance > 0) { c.go = null; if (Math.random() < dt * 3) puffOf(c, 'note', 1); } else wander(c, dt, 0.5); } });
  add('mole', { name: 'the mole', pin: true, tall: 0.2, h: 0.08, r: 0.15, calmly: true, up: 0, hole: 0, home: back(-0.12, 1.35), twang: 'Let go!|My nose!',
    body: function (c, t) { part(ball, 0, 0.0, 0, 0.14, 0.035, 0.14, C.brown); part(tube, 0, 0.022, 0, 0.085, 0.014, 0.085, INK); if (c.up < 0.04) return; push(); move(0, -0.17 + c.up * 0.2, 0); part(ball, 0, 0.1, 0, 0.07, 0.1, 0.065, GREY); part(dot, 0, 0.13, 0.072, 0.02, 0.016, 0.016, C.pink, GLOSS, true); for (var i = -1; i <= 1; i += 2) part(ball, i * 0.062, 0.1, 0.045, 0.02, 0.026, 0.018, C.pink); move(0, 0.16, 0.055); face(c.mood, 0.018, 0.026, c.look, t, { mute: true, seed: c.seed }); pop(); },
    tap: function (c) { if (c.up < 0.35) { say(c, from(c, 'miss', 'Missed!|Too slow|Try again|Hee hee')); return; } c.hits = (c.hits || 0) + 1; find('mole'); if (c.hits === 5) find('mole5'); feel(c, 'dizzy', 0.9); say(c, from(c, 'tap', 'Bonk!|Ow!|You got me|Not fair|Who turned on the light?')); tone([[500, 160]], 'square', 0.12); c.wait = 0.25; puffOf(c, 'star', 4); },
    idle: function (c, dt) { c.wait -= dt; var out = c.out; if (c.wait < 0) { c.out = !out; c.wait = c.out ? rnd(1, 2.2) : rnd(0.8, 3); if (c.out) { var h = c.home(G), x = h[0] + [-0.45, 0, 0.45][Math.random() * 3 | 0] * Z; if (open(x, h[1], 0)) { c.x = x; } burst('dirt', c.x, c.y + 0.05, c.z, 6); if (Math.random() < 0.3) say(c, from(c, 'hi', 'Psst!|Over here|Cuckoo!|Is it spring?')); } } c.up += ((c.out ? 1 : 0) - c.up) * (1 - Math.exp(-13 * dt)); } });
  add('chest', { name: 'nobody', pin: true, tall: 0.2, h: 0.07, r: 0.17, plain: true, calmly: true, dig: 0, home: back(0.06, 0.45),
    body: function (c, t) { if (c.dig < 5) { part(ball, 0, 0, 0, 0.13 + c.dig * 0.012, 0.03 + c.dig * 0.008, 0.11, C.brown); if (!c.dig) { push(); move(0, 0.036, 0); rx(-PI / 2); stick(0, 0, 0, 0.09, 0.09, 0.8, RED); stick(0, 0, 0, 0.09, 0.09, -0.8, RED); pop(); } else part(cube, 0, 0.02 * c.dig - 0.04, 0, 0.1, 0.05, 0.065, SPIKE); return; } var o = smooth(c.open || 0); part(cube, 0, 0.055, 0, 0.11, 0.055, 0.075, SPIKE, GLOSS); part(bar, 0, 0.075, 0.072, 0.02, 0.15, 0.06, C.gold, METAL); push(); move(0, 0.11, -0.07); rx(-o * 1.7); part(cube, 0, 0.02, 0.07, 0.112, 0.028, 0.078, C.brown, GLOSS); pop(); if (o > 0.2) for (var i = 0; i < 6; i++) part(dot, sin(i * 2) * 0.06, 0.115 + (i % 2) * 0.015, cos(i * 2) * 0.04, 0.03, 0.015, 0.03, C.gold, METAL); push(); move(0, 0.06, 0.08); if (o > 0.5) face(c.mood, 0.02, 0.05, c.look, t, { mute: true }); pop(); },
    tap: function (c) { if (c.dig < 5) { c.dig++; burst('dirt', c.x, 0.05, c.z, 10, 0.9); squash(c, 6); tone([[200, 120]], 'triangle', 0.1); say(c, ['Dig…', 'Deeper…', 'Clonk?', 'Something is here', 'A chest!'][c.dig - 1]); return; } if (c.open) return; c.open = 0.01; find('treasure'); say(c, 'Treasure!'); feel(c, 'love', 4); burst('star', c.x, 0.2, c.z, 14, 1); burst('confetti', c.x, 0.2, c.z, 18, 1.2); tone([523, 659, 784, 1047, 1319], 'triangle', 0.12, { ring: 2.5 }); if (last && !last.none && last.tall && !last.pin) { all.forEach(function (b) { b.hat = null; }); last.hat = 'crown'; find('crown'); feel(last, 'cool', 4); say(last, from(c, 'king', 'Call me Majesty|Bow, please|It suits me')); } },
    idle: function (c, dt) { if (c.open) { c.open += dt; if (c.open > 40) { c.open = 0; c.dig = 0; place(c, true); } } } });
  add('sheep', { name: 'the sheep', tall: 0.3, speed: 0.14, wool: 1, counted: 0, home: back(-0.15, 0.6), drop: 'Baaa-d landing|Fluffy landing|Wool I never', bored: 'I can see all the grass',
    body: function (c, t) { legs(4, 0.05, 0.06, 0.045, INK, c.go ? c.phase : 0, 0.02); var w = 0.62 + 0.38 * c.wool; part(ball, 0, 0.15, -0.01, 0.1 * w, 0.085 * w, 0.125 * w, c.wool > 0.5 ? WOOL : C.rose); if (c.wool > 0.4) for (var i = 0; i < 9; i++) part(dot, sin(i * 2.4) * 0.08 * w, 0.15 + cos(i * 1.7) * 0.055 * w, -0.01 + cos(i * 2.4) * 0.1 * w, 0.052 * w, 0.052 * w, 0.052 * w, WOOL); push(); move(0, 0.2, 0.12); part(ball, 0, 0, 0, 0.052, 0.06, 0.055, INK); for (i = -1; i <= 1; i += 2) { push(); move(i * 0.055, 0.02, -0.01); rz(i * -0.4); part(ball, i * 0.015, 0, 0, 0.028, 0.013, 0.015, INK); pop(); } part(dot, 0, 0.055, -0.005, 0.04, 0.03, 0.04, WOOL); move(0, 0.01, 0.05); face(c.mood, 0.02, 0.027, c.look, t, { seed: c.seed, col: C.white }); pop(); },
    tap: function (c) { c.counted++; var n = c.counted; hop(c, 2.4); c.vx = sin(c.a) * 0.8; c.vz = cos(c.a) * 0.8; feel(c, 'happy'); say(c, n < 5 ? ['One…', 'Two…', 'Three…', 'Four…'][n - 1] : 'Five… zzz'); tone([[300, 260]], 'sawtooth', 0.3, { dull: 1100 }); if (n >= 5) { c.counted = 0; find('sheep'); all.forEach(function (b) { if (!b.key && !b.air) { feel(b, 'sleepy', 6); b.go = null; } }); } },
    shorn: function (c) { c.wool = 0; find('wool'); puffOf(c, 'wool', 14, 0.9); feel(c, 'wow', 2); say(c, from(c, 'shorn', 'It is chilly!|New look|Ooh, breezy')); },
    idle: function (c, dt) { c.wool = Math.min(1, c.wool + dt * 0.04); wander(c, dt, 0.6); } });
  // On the roof
  add('whale', { name: 'the whale', pin: true, tall: 0.5, h: 0.12, r: 0.34, plain: true, calmly: true, rise: 0, stiff: 150, give: 0.35, home: function () { var t = K.tank(); return t && [t.x, t.z, t.y]; }, twang: 'This tank is home|Not the tank!',
    body: function (c, t) { var k = 1 / (c.z0 || 1); size(k); if (c.rise < 0.02) { push(); move(0, 0.06, 0.305); face(c.mood, 0.05, 0.1, c.look, t, { seed: c.seed }); pop(); return; } push(); move(0, 0.1 + c.rise * 0.2, 0); part(ball, 0, 0, 0, 0.24, 0.2, 0.25, C.cobalt, GLOSS); part(ball, 0, -0.06, 0.05, 0.2, 0.15, 0.21, C.white); push(); move(0, 0.03, -0.22); rx(-0.6 + sin(t * 5) * 0.3); for (var i = -1; i <= 1; i += 2) { push(); rz(i * -0.6); part(ball, i * 0.08, 0.06, 0, 0.09, 0.03, 0.05, C.cobalt, GLOSS); pop(); } pop(); push(); move(0, 0.05, 0.235); face(c.mood, 0.045, 0.1, c.look, t, { seed: c.seed }); pop(); pop(); },
    tap: function (c) { if (c.rise > 0.5) { squash(c, 4); c.spout = 1.2; say(c, 'Pffffft!'); tone([[900, 300]], 'triangle', 0.4); return; } c.knock = (c.knock || 0) + 1; if (c.knock < 3) { say(c, ['Who is there?', 'Occupied!'][c.knock - 1]); feel(c, 'wow'); tone([140, 140], 'triangle', 0.12); c.sq -= 0.08; return; } c.knock = 0; c.stay = 8; c.spout = 1.4; find('whale'); feel(c, 'happy', 4); say(c, from(c, 'out', 'Surprise!|Wrong ocean|It is a long story|Room service?')); tone([[110, 330], [330, 160]], 'sine', 0.5, { ring: 1.5 }); },
    idle: function (c, dt) { var h = c.home(G); if (h) { c.y = h[2]; } c.stay = Math.max(0, (c.stay || 0) - dt); c.rise += ((c.stay > 0 ? 1 : 0) - c.rise) * (1 - Math.exp(-6 * dt)); if ((c.spout = (c.spout || 0) - dt) > 0 && c.rise > 0.5) { burst('drop', c.x, c.y + 0.55, c.z, 3, 0.7); } } });
  add('kite', { name: 'the kite', pin: true, air: true, tall: 0.2, h: 0, r: 0.2, give: 1.3, stiff: 22, damp: 1.6, loop: 0, plain: true, home: function () { var f = K.flag(); return f && [f.x + 0.9, f.z - 0.3, f.y + 0.75]; }, twang: 'Wheeeee!|Loop the loop!|I am free! No I am not',
    body: function (c, t) { rz(0.4 + sin(t * 1.3) * 0.2); var a = c.loop > 0 ? smooth(1 - c.loop / 1.6) * TAU * 2 : 0; move(sin(a) * 0.4, 0.4 - cos(a) * 0.4, 0); rz(a); push(); rz(PI / 4); part(cube, 0, 0, 0, 0.14, 0.14, 0.012, C.pink, GLOSS); part(cube, 0.07, 0.07, 0.008, 0.07, 0.07, 0.01, C.sun, GLOSS); part(cube, -0.07, -0.07, 0.008, 0.07, 0.07, 0.01, C.cobalt, GLOSS); pop(); for (var i = 1; i < 6; i++) { push(); move(sin(t * 5 - i) * 0.03 * i, -0.18 - i * 0.07, 0); rz(sin(t * 5 - i)); part(bar, 0, 0, 0, 0.035, 0.06, 0.03, [C.lime, C.white, C.sun][i % 3]); pop(); } move(0, 0.01, 0.03); face(c.mood, 0.035, 0.05, c.look, t, { seed: c.seed }); },
    tap: function (c) { c.ov[0] += rnd(-2, 2); c.ov[1] += 2.5; feel(c, 'happy'); say(c, from(c, 'tap', 'More wind!|I can see the sea|Hold on tight|Whoosh|Do not let go')); tone([[500, 900]], 'sine', 0.2); },
    idle: function (c, dt) { c.loop -= dt; c.a = 0; face2(c, T.cam, 1, 9); } });
  // Three birds that sit wherever they like, cars included
  var TUNE = [[988, 1319], [1175, 1568], [1397, 1760]];
  [['robin', RED, 0], ['bluebird', C.cobalt, 1], ['canary', C.sun, 2]].forEach(function (b) {
    add(b[0], { name: 'the ' + b[0], tall: 0.17, h: 0.07, r: 0.11, lively: true, calmly: false, home: function () { var p = perches()[b[2]]; return p && [p.x, p.z, p.y]; }, drop: 'I have wings, you know|Tweet!|Show-off moment', bored: 'I could fly off. I choose not to',
      placed: function (c) { c.sit = b[2]; c.fly = null; c.roof = false; },
      body: function (c, t) { var up = c.fly || c.held || c.vy; part(ball, 0, 0.06, 0, 0.05, 0.05, 0.065, b[1]); part(ball, 0, 0.05, 0.025, 0.04, 0.038, 0.048, C.white); part(ball, 0, 0.065, -0.075, 0.018, 0.01, 0.04, b[1]); for (var i = -1; i <= 1; i += 2) { push(); move(i * 0.042, 0.07, 0); rz(i * (up ? 0.2 + 1.1 * sin(t * 32) : -1.3)); part(ball, i * 0.045, 0, -0.01, up ? 0.065 : 0.035, 0.01, 0.035, b[1]); pop(); if (!up) part(tube, i * 0.018, 0.01, 0, 0.005, 0.014, 0.005, C.tang); } push(); move(0, 0.115, 0.03); if (!up && sin(t * 1.7) > 0.8) rx(0.5 * Math.abs(sin(t * 9))); part(ball, 0, 0, 0, 0.042, 0.04, 0.04, b[1]); push(); move(0, -0.006, 0.034); rx(PI / 2); part(cone, 0, 0, 0, 0.011, 0.032, 0.011, C.tang); pop(); move(0, 0.01, 0.034); face(c.mood, 0.015, 0.021, c.look, t, { mute: true, seed: c.seed }); pop(); },
      tap: function (c) { tone([TUNE[b[2]], TUNE[b[2]]], 'sine', 0.11, { gap: 1.2 }); puffOf(c, 'note', 3); feel(c, 'happy'); say(c, from(c, 'tap', [['Tweet!|Worm?|Good morning|I was here first'], ['Tu-whee!|Nice roof|Do you sing?|Blue is best'], ['Chirp chirp|Higher note!|La la laaa|Encore?']][b[2]][0])); var s = T.sung || (T.sung = []); if (now - (T.sungAt || -9) > 6) s.length = 0; T.sungAt = now; if (s.indexOf(b[2]) < 0) s.push(b[2]); if (s.length === 3) { s.length = 0; find('song'); T.party = 4; tone([988, 1175, 1319, 1568, 1319, 1568, 1760], 'sine', 0.15, { ring: 2 }); } },
      scare: function (c) { if (!c.fly && !c.held) { say(c, from(c, 'scare', 'Eep!|Fly!|Not again')); flyTo(c); } },
      land: function (c) { feel(c, 'mad', 1.5); flyTo(c); },
      own: function (c, dt) {
        if (c.fly) {
          var f = c.fly, to = perches()[f.to]; if (!to) { f.to = 0; to = perches()[0]; if (!to) return true; } f.t += dt / f.d; var k = Math.min(1, f.t), e = smooth(k), ox = c.x, oz = c.z;
          c.x = f.x + (to.x - f.x) * e + sin(k * PI) * f.wide * cos(now * 2); c.z = f.z + (to.z - f.z) * e + sin(k * PI) * f.wide * sin(now * 2); c.y = f.y + (to.y - f.y) * e + sin(k * PI) * f.high; if (Math.hypot(c.x - ox, c.z - oz) > 0.001) face2(c, Math.atan2(c.x - ox, c.z - oz), dt, 9);
          if (k === 1) { c.fly = null; c.sit = f.to; squash(c, -4); } return true;
        }
        if (c.thrown) return false;
        var p = perches()[c.sit]; if (!p) { flyTo(c); return true; } c.x = p.x; c.y = p.y; c.z = p.z; c.vy = 0;
        if ((c.wait -= dt) < 0) { c.wait = rnd(4, 13); if (Math.random() < 0.6) flyTo(c); else c.a += rnd(-2, 2); } return true;
      } });
  });
  function perches() {                                    // worked out once a frame
    if (T.perch) return T.perch; var l = [], at = +V.floor, b = K.roof();
    function p(x, y, z) { l.push({ x: x, y: y, z: z }); }
    if (!at && b) [[-0.3, 0.49], [0.1, 0.49], [0.42, 0.2], [-0.47, 0], [0.2, -0.4]].forEach(function (q) { var x = b.x + b.w * q[0], z = b.z + b.d * q[1]; p(x, K.landing(V, x, z) + (q[1] > 0.4 ? 0.14 : 0), z); });
    ['lampA', 'lampB', 'postbox', 'hydrant', 'tree', 'cactus'].forEach(function (n) { var c = by[n]; if (!c.none) p(c.x + c.off[0], c.y + (c.tall + 0.04) * c.z0 + c.off[1], c.z + c.off[2]); });
    K.cars.forEach(function (c) { p(c.x, c.y + 0.29 * c.big, c.z); l[l.length - 1].car = c; });
    return (T.perch = l);
  }
  function flyTo(c) { var l = perches(), n, i = 0; if (!l.length) return; do { n = Math.random() * l.length | 0; } while (i++ < 9 && (n === c.sit || all.some(function (b) { return b !== c && b.sit !== undefined && (b.fly ? b.fly.to : b.sit) === n; }))); var d = Math.hypot(l[n].x - c.x, l[n].z - c.z); c.thrown = false; c.go = c.leap = null; c.spun = c.spin = 0; c.fly = { x: c.x, y: c.y, z: c.z, to: n, t: 0, d: 0.9 + d * 0.32, high: 0.5 + Math.random() * 0.7, wide: Math.random() * 0.5 }; }
  // In the sky
  add('cloud', { name: 'the cloud', pin: true, air: true, tall: 0.3, h: 0.12, r: 0.36, give: 1.1, stiff: 26, damp: 2.6, rain: 0, anger: 0, lively: true, top: 0.36, home: function (g) { return [-g.w * 0.55, 0.3, 3.75]; }, twang: 'So stretchy|I am not cotton candy|Fluff!',
    body: function (c, t) { var col = [0, 1, 2].map(function (i) { return C.white[i] * (1 - c.anger * 0.55) + GREY[i] * 0.2 * c.anger; }), b = 1 + 0.03 * sin(t * 1.5); [[0, 0.12, 0, 0.2], [0.21, 0.07, 0, 0.14], [-0.21, 0.07, 0, 0.15], [0.09, 0.2, -0.03, 0.14], [-0.09, 0.19, -0.02, 0.13]].forEach(function (p) { part(ball, p[0] * b, p[1], p[2], p[3] * b, p[3] * 0.85, p[3], col); }); push(); move(0, 0.12, 0.185); face(c.mood, 0.038, 0.058, c.look, t, { seed: c.seed }); pop(); if (c.bolt > 0) { push(); move(0, -0.15, 0); for (var i = 0; i < 4; i++) { stick(i % 2 ? 0.03 : -0.03, -i * 0.12, 0, 0.075, 0.1, i % 2 ? -1 : 1.1, C.sun); } pop(); } },
    tap: function (c) { c.hit = (now - (c.lastHit || -9) < 4 ? c.hit || 0 : 0) + 1; c.lastHit = now; if (c.hit >= 4) { c.hit = 0; c.anger = 1; c.bolt = 0.5; feel(c, 'mad', 4); say(c, 'ENOUGH!'); find('thunder'); tone([[90, 40], [70, 35]], 'sawtooth', 0.5, { dull: 500, loud: 2.5 }); startle(c.x, c.z, 2.5 * Z); } else { c.rain = 4; find('rain'); feel(c, c.hit > 2 ? 'mad' : c.hit > 1 ? 'sad' : 'happy', 3); say(c, from(c, 'tap' + (c.hit > 1), c.hit > 1 ? 'Stop poking|I will cry|Last warning' : 'Hee hee, it tickles|Oops, I leaked|Drip drop|Umbrella time')); tone([1568, 1319, 1175], 'sine', 0.09); } },
    idle: function (c, dt) { c.a = 0; face2(c, T.cam, 1, 9); c.x = c.hx + sin(now * 0.12) * G.w * 0.5; c.z = c.hz + cos(now * 0.09) * 0.8; c.anger = Math.max(0, c.anger - dt * 0.2); c.bolt = (c.bolt || 0) - dt; if (c.rain > 0) { c.rain -= dt; T.wet = 7; if (bits.length < 140) for (var i = 0; i < 2; i++) bits.push({ kind: 'drop', k: KIND.drop, c: WATER, x: c.x + rnd(-0.35, 0.35) * Z, y: c.y, z: c.z + rnd(-0.2, 0.2), vx: 0, vy: -1, vz: 0, t: 0, life: 1.05, a: 0, s: 0.028 }); if (near(by.sunflower, c) < 2.5) by.sunflower.rained = now + 8; } } });
  add('sun', { name: 'the sun', pin: true, air: true, tall: 0.4, h: 0, r: 0.27, give: 0.9, stiff: 30, damp: 2.4, lively: true, plain: true, home: function (g) { return [g.w * 0.62, -0.6, 3.95]; }, twang: 'Sunrise! Sunset!|Hot hands|I am the centre here',
    body: function (c, t) { part(ball, 0, 0, 0, 0.17, 0.17, 0.12, C.sun, GLOW); push(); rz(t * (c.mood === 'cool' ? 2 : 0.3)); for (var i = 0; i < 10; i++) { push(); rz(i * TAU / 10); part(cone, 0, 0.19, 0, 0.035, 0.08 + 0.02 * sin(t * 4 + i * 2), 0.02, i % 2 ? C.tang : C.sun, GLOW); pop(); } pop(); push(); move(0, 0.02, 0.115); face(c.mood, 0.034, 0.052, c.look, t, { seed: c.seed }); pop(); },
    tap: function (c) { if (T.wet > 0) { T.rainbow = 12; T.wet = 0; find('rainbow'); say(c, 'Ta-daaa!'); feel(c, 'love', 4); tone([523, 587, 659, 698, 784, 880, 988, 1047], 'sine', 0.11, { ring: 3 }); } else if (c.n % 3 === 0) { feel(c, 'cool', 5); say(c, 'Too cool'); find('shades'); tone([330, 392, 494], 'triangle', 0.1); } else { feel(c, 'happy', 2); say(c, from(c, 'tap', 'Warm hug incoming|Rise and shine|Vitamin me|I never get a day off|You glow too')); tone([784, 988], 'triangle', 0.12); } },
    idle: function (c, dt) { c.a = 0; face2(c, T.cam, 1, 9); c.y = 3.95 + sin(now * 0.4) * 0.08; } });
  add('balloon', { name: 'Captain Bear', pin: true, air: true, tall: 0.75, h: 0.35, r: 0.3, give: 1, stiff: 14, damp: 1.8, lively: true, plain: true, home: function (g) { return [g.w * 0.2, 1.2, 2.9]; }, twang: 'Turbulence!|Hold your hats|Who is steering?',
    body: function (c, t) { rz(sin(t * 0.9) * 0.06); part(ball, 0, 0.5, 0, 0.22, 0.25, 0.22, C.lime, GLOSS); for (var i = 0; i < 4; i++) { push(); move(0, 0.5, 0); ry(i * PI / 4); part(ball, 0, 0, 0, 0.226, 0.253, 0.03, i % 2 ? C.cobalt : C.white, GLOSS); pop(); } for (i = -1; i <= 1; i += 2) part(tube, i * 0.06, 0.2, 0, 0.004, 0.09, 0.004, C.brown); part(cube, 0, 0.07, 0, 0.08, 0.05, 0.065, SPIKE); part(ball, 0, 0.16, 0, 0.055, 0.052, 0.05, C.brown); for (i = -1; i <= 1; i += 2) part(dot, i * 0.04, 0.205, 0, 0.018, 0.018, 0.012, C.brown); push(); move(0, 0.17, 0.047); face(c.mood, 0.015, 0.022, c.look, t, { seed: c.seed, col: C.white }); pop(); },
    tap: function (c) { var p = by.present; if (!p.none) { say(c, 'Open the first one!'); feel(c, 'wow'); return; } p.none = false; p.show = 1; p.x = c.x; p.z = c.z; p.y = c.y; p.drop = true; feel(c, 'happy', 2); say(c, from(c, 'tap', 'Bombs away! With ribbons|Delivery!|Heads up|Sign here|For you')); find('gift'); tone([[900, 300]], 'sine', 0.6); },
    idle: function (c, dt) { c.a = 0; face2(c, T.cam, 1, 9); var r = G.w + 0.5, a = now * 0.07 + 1; c.x = sin(a) * r; c.z = -0.6 + cos(a) * 2.3; c.y = 2.9 + sin(now * 0.5) * 0.15; } });
  var GIFTS = [
    ['Party hats!', function () { T.fx.hats = 25; }], ['Everybody is huge!', function () { T.fx.giant = 9; }], ['Everybody is tiny!', function () { T.fx.tiny = 9; }], ['No gravity!', function () { T.fx.float = 9; all.forEach(function (c) { if (!c.pin && !c.held && !c.key && c.sit === undefined) c.vy = rnd(1, 2.4); }); }],
    ['Confetti!', function (c) { for (var i = 0; i < 5; i++) burst('confetti', rnd(-G.w, G.w), 2.5, rnd(0, 3), 20, 1.4); }], ['Dance party!', function () { T.party = 8; tone([262, 392, 330, 494, 392, 587, 523, 784], 'square', 0.13); }], ['Hearts for all!', function () { all.forEach(function (c) { if (!c.none && !c.key) { feel(c, 'love', 5); puffOf(c, 'heart', 2); } }); }], ['A nap…', function () { all.forEach(function (c) { if (!c.key) feel(c, 'sleepy', 7); }); }]
  ];
  add('present', { tall: 0.2, h: 0.09, r: 0.14, none: true, plain: true, calmly: true, bounce: 0.3, roadSay: 'Shuffle shuffle', home: function () { return false; },
    body: function (c, t) { if (c.drop) { part(shape.dome, 0, 0.42, 0, 0.2, 0.12, 0.2, C.white); for (var i = -1; i <= 1; i += 2) { push(); move(i * 0.08, 0.3, 0); rz(-i * 0.5); part(tube, 0, 0, 0, 0.003, 0.13, 0.003, C.white); pop(); } rz(sin(t * 3) * 0.15); } else if (!c.held) rz(sin(t * 18) * 0.06 * (sin(t * 1.3) > 0.5 ? 1 : 0)); part(cube, 0, 0.075, 0, 0.085, 0.075, 0.085, C.pink, GLOSS); part(cube, 0, 0.075, 0, 0.02, 0.078, 0.088, C.white); part(cube, 0, 0.075, 0, 0.088, 0.078, 0.02, C.white); for (i = -1; i <= 1; i += 2) { push(); move(i * 0.03, 0.165, 0); rz(i * -0.5); part(ball, 0, 0, 0, 0.035, 0.018, 0.018, C.white); pop(); } },
    own: function (c, dt) { if (!c.drop) return false; c.y -= dt * 0.75; c.x += (clamp(c.x, -G.w + 0.4, G.w - 0.4) - c.x) * dt; c.z += (3.35 - c.z) * dt * 0.9; var u = K.landing(V, c.x, c.z); if (c.y <= Math.max(0, u)) { c.y = Math.max(0, u); c.drop = false; c.roof = c.y > 0.5; c.hx = c.x; c.hz = c.z; squash(c, -5); } return true; },
    tap: function (c) { var i = from(c, 'gift', GIFTS.map(function (_, k) { return k; })), g = GIFTS[i]; c.none = true; burst('confetti', c.x, c.y + 0.1, c.z, 14, 1); burst('star', c.x, c.y + 0.1, c.z, 6, 0.8); K.say(g[0], c.x, c.y + 0.35, c.z); g[1](c); T.opened = T.opened || {}; T.opened[i] = 1; if (Object.keys(T.opened).length >= 6) find('giftall'); tone([523, 784, 1047], 'triangle', 0.12, { ring: 2 }); } });
  add('butterfly', { name: 'the butterfly', air: true, pin: true, tall: 0.1, h: 0.03, r: 0.1, lively: true, plain: true, calmly: true, stiff: 60, home: function () { return [0.4, 3.3, 0.6]; }, twang: 'Gently!|Wings are delicate',
    body: function (c, t) { var f = c.rest > 0 ? 0.5 + 0.4 * sin(t * 4) : sin(t * 22); part(ball, 0, 0.03, 0, 0.01, 0.012, 0.04, INK); for (var i = -1; i <= 1; i += 2) { push(); move(0, 0.03, 0); rz(i * (0.3 + f * 0.8)); part(ball, i * 0.045, 0, 0.012, 0.045, 0.005, 0.034, PURPLE); part(ball, i * 0.035, 0, -0.03, 0.03, 0.005, 0.024, C.pink); part(dot, i * 0.05, 0.005, 0.014, 0.014, 0.004, 0.012, C.sun, MATTE, true); pop(); } push(); move(0, 0.04, 0.04); face(c.mood, 0.012, 0.014, c.look, t, { mute: true, seed: c.seed }); pop(); },
    tap: function (c) { feel(c, 'happy'); puffOf(c, 'star', 4); c.away = 2; say(c, from(c, 'tap', 'Flutter|Catch me|I was a caterpillar once|Tag!|So close')); tone([1760, 2093], 'sine', 0.08); },
    idle: function (c, dt) { c.away = (c.away || 0) - dt; var h = T.held, calm = h && h.still > 2.5 && h.tall, e = 1 - Math.exp(-(calm ? 3 : 1.4) * dt), x, y, z; if (calm) { x = h.x; z = h.z; y = h.y + h.tall * h.z0 * h.big; if (Math.hypot(x - c.x, y - c.y, z - c.z) < 0.12) { c.rest = 1; if (!c.met) { c.met = true; find('butterfly'); say(c, 'Hello, quiet one'); feel(h, 'love', 3); } } } else { c.rest = 0; c.met = false; var f = T.focus && c.away < 0 && T.focus.y < 2 ? T.focus : by.sunflower; x = f.x + sin(now * 0.9) * 0.6; z = f.z + cos(now * 1.1) * 0.5; y = Math.max(0.2, f.y) + 0.55 + sin(now * 2.3) * 0.15; } var ox = c.x, oz = c.z; c.x += (x - c.x) * e; c.y += (y - c.y) * e; c.z += (z - c.z) * e; if (!c.rest) face2(c, Math.atan2(c.x - ox, c.z - oz), dt, 5); } });
  add('ufo', { name: 'nobody', air: true, pin: true, tall: 0.25, h: 0.08, r: 0.3, none: true, lively: true, plain: true, calmly: true, give: 1, stiff: 30, home: function () { return false; }, twang: 'Unhand the craft|Zorp!',
    body: function (c, t) { rz(sin(t * 2) * 0.12); part(ball, 0, 0.05, 0, 0.24, 0.05, 0.24, GREY, METAL); part(ball, 0, 0.09, 0, 0.11, 0.1, 0.11, C.sky, GLOSS); for (var i = 0; i < 8; i++) part(dot, sin(i * TAU / 8 + t) * 0.2, 0.045, cos(i * TAU / 8 + t) * 0.2, 0.02, 0.02, 0.02, (i + (t * 4 | 0)) % 2 ? C.lime : C.pink, GLOW, true); part(ball, 0, 0.1, 0.06, 0.06, 0.065, 0.055, C.limeD); push(); move(0, 0.115, 0.112); face(c.mood, 0.022, 0.03, c.look, t, { seed: c.seed }); pop(); if (c.beam) part(cone, 0, -2.1, 0, 0.35, 2.15, 0.35, C.lime, [0.5, 0, 0.5, 0], true); },
    tap: function (c) { if (c.beam) return; var b = all.filter(function (b) { return b.name && !b.pin && !b.none && !b.held && b.sit === undefined && b.y < 0.5 && b.show > 0.9; }).sort(function (p, q) { return near(p, c) - near(q, c); })[0]; say(c, from(c, 'tap', 'Greetings|Take us to your snail|We like your cars')); feel(c, 'happy'); tone([[300, 1200], [1200, 300]], 'sine', 0.25); if (b) { c.beam = b; c.bt = 0; b.go = b.leap = null; } },
    idle: function (c, dt) { c.life -= dt; c.a = T.cam; var b = c.beam; if (b) { c.bt += dt; c.ux = b.x; c.uz = b.z; if (b.held) c.beam = null; else if (Math.hypot(c.x - b.x, c.z - b.z) < 0.1 || c.bt > 2) { b.y = Math.min(c.y - 0.35, b.y + dt * 0.9); b.vy = 0.12; b.a += dt * 5; feel(b, 'wow', 1); if (b.y > c.y - 0.4) { c.beam = null; find('beam'); b.vy = 0; b.thrown = true; say(b, from(c, 'taken', 'They asked about you|I saw my house|Nice people. Six arms')); c.life = Math.min(c.life, 2.5); } } } else { c.ux = sin(now * 0.5) * G.w * 0.7; c.uz = 1.6 + cos(now * 0.7) * 1.3; } var e = 1 - Math.exp(-1.8 * dt); c.x += (c.ux - c.x) * e; c.z += (c.uz - c.z) * e; c.y += ((c.life > 0 ? 2.35 : 9) - c.y) * e; if (c.life < -2.5) c.none = true; } });
  // The zebra crossing is a piano
  var KEYS = [523, 587, 659, 784, 880];
  KEYS.forEach(function (f, i) {
    add('key' + i, { key: true, pin: true, plain: true, calmly: true, tall: 0.01, h: 0.0, r: 0.09, fixed: true, home: function () { return [0, 2.32 + (i - 2) * 0.2, -0.028]; }, lit: 0,
      body: function (c) { push(); size(1 / c.z0); part(bar, 0, 0.004 - c.lit * 0.012, 0, 0.2, 0.03, 0.25, c.lit > 0.05 ? GLASS[i] : C.white, c.lit > 0.05 ? GLOW : MATTE); pop(); },
      tap: function (c) { play(c, i); find('piano'); T.run = i === 0 ? 1 : i === T.run ? T.run + 1 : 0; T.nur = i === 4 ? 1 : i === 4 - T.nur ? T.nur + 1 : 0; if (T.run > 4 || T.nur > 4) { find('tune'); T.run = T.nur = 0; T.party = 5; burst('confetti', 0, 0.3, 2.32, 30, 1.5); tone([523, 659, 784, 1047, 784, 1047, 1319], 'triangle', 0.13, { ring: 2 }); } },
      idle: function (c, dt) { c.lit *= Math.exp(-4 * dt); } });
  });
  function play(c, i) { c.lit = 1; tone([KEYS[i]], 'triangle', 0.35, { ring: 1.6 }); burst('note', c.x, 0.1, c.z, 1, 0.3); }

  // ── Every frame ────────────────────────────────────────────────────────────
  var was = '';
  T.run = T.nur = 0; T.thing = all; T.by = by; T.face = face; T.feel = feel; T.find = find; T.burst = burst; T.tone = tone; T.startle = startle; T.say = say; T.from = from; T.secrets = SECRETS; T.found = found; T.count = count;
  T.quiet = function (v) { if (v !== undefined) { quiet = v; keep('cl_quiet', v ? 1 : 0); } return quiet; };
  T.start = function (v, g) {                             // the plot: a garden behind, a lawn across the road
    V = v; G = g; T.back = g.z - g.front - g.d; var L = g.w + 0.5; Z = clamp(L / 3.4, 1, 1.5);
    T.pond = { x: -g.w * 0.36, z: T.back - 0.62, w: Math.min(0.75, g.w * 0.2), d: 0.36 };
  };
  T.draw = function (s, v, g) {
    var i, dt = Math.min(s.dt, 0.05), steps = 2; now = s.t; T.perch = null; T.start(v, g);
    var key = [g.w, g.d, g.front].join(), moved = key !== was.split('|')[0], view = key + '|' + v.floor;
    if (moved) { all.forEach(function (c) { c.z0 = Z; place(c, true); }); T.perch = null; }
    else if (view !== was) all.forEach(function (c) { if (c.sit !== undefined) { if (!c.held) flyTo(c); } else if (!c.pin && !c.roof && !c.held && !c.leap && !c.none) { var u = K.landing(v, c.x, c.z); if (Math.abs(u - c.y) > 0.3 && c.vy === 0 && c.home(g)) { place(c, true); } } });
    was = view;
    ['hats', 'giant', 'tiny', 'float'].forEach(function (k) { T.fx[k] = Math.max(0, (T.fx[k] || 0) - s.dt); }); T.party = Math.max(0, T.party - s.dt); T.wet = Math.max(0, (T.wet || 0) - s.dt); T.rainbow = Math.max(0, T.rainbow - s.dt);
    T.sky = (T.sky || 0) + s.dt; if (T.sky > 75 && by.ufo.none && !+v.floor) { T.sky = 0; var u = by.ufo; u.none = false; u.show = 1; u.x = -G.w - 3; u.z = 1; u.y = 5; u.ux = u.uz = 0; u.life = 16; u.beam = null; find('ufo'); K.say('Zzzorp…', 0, 2.8, 1); }
    all.forEach(function (c) { if (!c.none) for (i = 0; i < steps; i++) think(c, dt / steps); });
    // ground, pond and everything on it
    K.block(0, -0.05, T.back - 0.85, g.w, 0.05, 0.87, GRASS); K.block(0, -0.05, 3.42, g.w + 0.5, 0.05, 0.32, GRASS);
    part(tube, T.pond.x, -0.018, T.pond.z, T.pond.w + 0.05, 0.02, T.pond.d + 0.05, C.cream); part(tube, T.pond.x, -0.008, T.pond.z, T.pond.w, 0.014, T.pond.d, WATER, GLOSS);
    part(tube, T.pond.x + T.pond.w * 0.62, 0.006, T.pond.z + T.pond.d * 0.35, 0.12, 0.006, 0.1, LEAF);
    for (i = 0; i < 14; i++) { var fx = ((i * 0.618) % 1 * 2 - 1) * g.w * 0.94, fz = i % 2 ? T.back - 0.15 - (i * 0.37 % 1) * 1.4 : 3.2 + (i * 0.43 % 1) * 0.42; if (!inPond(fx, fz)) { push(); move(fx, 0, fz); rz(sin(now * 1.4 + i) * 0.12); part(tube, 0, 0.035, 0, 0.006, 0.035, 0.006, LEAF); part(dot, 0, 0.08, 0, 0.026, 0.02, 0.026, [C.white, C.pink, C.sun, C.sky][i % 4]); pop(); } }
    if (T.rainbow > 0) { var r = Math.min(1, (12 - T.rainbow) * 0.8, T.rainbow); push(); move(0, 0.1, -1.6); ry(T.cam); size((g.w + 0.4) / 1.3, 3.4 / 1.3 * r, 1); [[shape.arch1, RED, 1], [shape.arch1, C.tang, 0.91], [shape.arch1, C.sun, 0.82], [shape.arch1, C.lime, 0.73], [shape.arch1, C.cobalt, 0.64], [shape.arch1, PURPLE, 0.55]].forEach(function (a) { push(); size(a[2], a[2], 0.4); draw(a[0], a[1], [0.6, 0, 0.25, 0], true); pop(); }); pop(); }
    for (i = fruit.length - 1; i >= 0; i--) { var f = fruit[i], gr = K.landing(v, f.x, f.z); f.t += dt; if (f.t > 25 || f.y < -3) { fruit.splice(i, 1); continue; } f.vy -= 7 * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt; if (f.y < gr + 0.035 && f.y > gr - 0.5) { f.y = gr + 0.035; f.vy = f.vy < -0.5 ? -f.vy * 0.4 : 0; f.vx *= 0.9; f.vz *= 0.9; } part(dot, f.x, f.y, f.z, 0.035 * Z, 0.035 * Z, 0.035 * Z, RED, GLOSS); }
    if (T.mail) { var m = T.mail, to = m.to; m.t += dt * 0.7; var e = smooth(m.t); m.x = m.fx + (to.x - m.fx) * e; m.z = m.fz + (to.z - m.fz) * e; m.y = 0.3 + (to.y - 0.1) * e + sin(m.t * PI) * 1.2; push(); move(m.x, m.y, m.z); ry(now * 4); rz(sin(now * 9) * 0.4); part(cube, 0, 0, 0, 0.08 * Z, 0.05 * Z, 0.008, C.white); part(heart, 0, 0, 0.01, 0.02 * Z, 0.02 * Z, 0.02, RED); pop(); if (m.t >= 1) { T.mail = null; if (!to.none && to.show > 0.5) { feel(to, 'love', 3); puffOf(to, 'heart', 5); to.said = -9; say(to, '“' + m.text + '”'); find('letter'); } } }
    var str = by.kite, flag = K.flag(); if (!str.none && str.show > 0.5 && flag) line(flag.x, flag.y, flag.z, str.x + str.off[0], str.y + str.off[1], str.z + str.off[2]);
    all.forEach(paint); drawBits(dt);
  };
  function line(x, y, z, a, b, c) { var d = Math.hypot(a - x, b - y, c - z); push(); move((x + a) / 2, (y + b) / 2, (z + c) / 2); ry(Math.atan2(a - x, c - z)); rx(Math.acos(clamp((b - y) / d, -1, 1))); size(0.006, d / 2, 0.006); draw(tube, C.white, MATTE, true); pop(); }

  // ── What people do to them ─────────────────────────────────────────────────
  function touch(c) { T.touched = performance.now(); c.idleFor = 0; last = c.pin || c.key ? last : c; }
  T.tap = function (c) {
    touch(c); c.poke += 1; squash(c, 4);
    if (c.poke > 7 && !c.key && c.id !== 'sunflower' && c.id !== 'ball') { c.poke = 2; c.cross = true; feel(c, 'mad', 4); c.said = -9; say(c, from(c, 'cross', 'HEY!|Stop that!|I am telling|Personal space!|Rude')); find('mad'); tone([[200, 130]], 'sawtooth', 0.25); return; }
    c.tap(c); c.n++;
  };
  T.hug = function (c) {                                  // pressed and held still
    if (c.key) return; touch(c); puffOf(c, 'heart', 7, 0.4); find('hug');
    if (c.cross || c.mood === 'mad') { c.cross = false; c.poke = 0; find('sorry'); c.said = -9; say(c, from(c, 'sorry', 'Friends again|Okay. I forgive you|I was never really cross')); }
    else if (c.hug) c.hug(c); else say(c, from(c, 'hugs', 'Aww|Cosy|Best. Hug. Ever|Five more minutes|Right back at you'));
    feel(c, 'love', 2.6); squash(c, -3); if (!c.hug) tone([[392, 523], [523, 659]], 'sine', 0.14);
  };
  T.lift = function (c) { touch(c); c.go = c.leap = null; if (c.sit !== undefined) c.fly = null; c.spun = 0; T.held = c; squash(c, 7); if (!c.pin) { tone([[420, 760]], 'sine', 0.12); if (c.mood !== 'mad') feel(c, 'wow', 0.8); say(c, from(c, 'up', c.upSay || 'Whoa!|Up we go|Hey!|Where to?')); } };
  T.drop = function (c) {
    T.held = null; touch(c);
    if (c.pin) {
      var far = c.tense || 0; c.pull = null; c.tense = 0; tone([[160 + far * 120, 520], [480, 200]], 'sine', 0.16 + far * 0.1);
      if (far > 0.35) { feel(c, far > 0.8 ? 'dizzy' : 'happy', 2); c.said = -9; say(c, from(c, 'twang', c.twang || 'Boing')); if (c.id === 'kite' && far > 0.6) { c.loop = 1.6; find('kite'); } if (c.id === 'tree' && far > 0.45) { find('apples'); while (c.apples) apple(c); puffOf(c, 'leaf', 16, 1.2); } if (c.id === 'cloud') puffOf(c, 'wool', 4); }
      return;
    }
    var v = Math.hypot(c.vx, c.vz), k = v > 3.4 ? 3.4 / v : 1; c.held = null; c.vx *= k; c.vz *= k; v = Math.min(v, 3.4); c.vy = 0.4 + v * 0.5; c.thrown = true; c.still = 0;
    if (c.shorn && c.wool > 0.7 && (c.flung || 0) < v) { c.shorn(c); }
    if (v > 1.6) { c.spin = c.id === 'cat' ? 0 : v * 4; feel(c, c.brave ? 'happy' : 'scared', 2); c.said = -9; say(c, from(c, 'throw', 'Waaaah!|Wheeeee!|I can flyyy|Incoming!')); tone([[500, 1100]], 'sine', 0.3); thrown++; }
  };
  T.riders = function (car) { return all.filter(function (c) { return c.sit !== undefined && !c.fly && (perches()[c.sit] || {}).car === car; }); };
  T.invite = function (c) { if (!c || c.held || c.mood === 'mad') return; c.idleFor = 0; hop(c, 1.5); feel(c, 'happy', 1.6); c.sv += 5; say(c, from(c, 'psst', 'Psst!|Over here!|Pick me up!|Hold me still|Throw me!|Poke me|Bored. You?|Boo!|Catch me|Is that a thumb?')); };
  T.tone = tone; T.face = face;
  T.kit = { part: part, stick: stick, dot: dot, ball: ball, cone: cone, tube: tube, bar: bar, cube: cube, arc: arc, heart: heart, burst: burst, clear: function () { bits.length = 0; }, bits: function (dt, z) { var a = Z, b = T.cam; Z = z; T.cam = 0; drawBits(dt); Z = a; T.cam = b; } };
  T.inWay = function (car) { return all.some(function (c) { return !c.none && !c.pin && !c.held && !c.leap && !c.gone && c.sit === undefined && c.y < 0.25 && Math.abs(c.z - car.z) < 0.22 && (c.x - car.x) * car.way > 0 && (c.x - car.x) * car.way < 0.6 * car.big; }); };
  T.pressKeys = function (car) { KEYS.forEach(function (_, i) { var c = by['key' + i], on = Math.abs(car.x) < 0.22 && Math.abs(c.z - car.z) < 0.12 && car.y < 0.1; if (on && !car['k' + i]) c.lit = 0.8; car['k' + i] = on; }); };
  return T;
};
