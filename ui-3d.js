/**
 * CHURCH LEDGER: 3D SCENES
 * Purely visual. Real 3D models, lit and shadowed, drawn with plain WebGL (no
 * library). It never reads or writes ledger data. If a device has no WebGL 2,
 * or asks for reduced motion, the flat header artwork stays instead.
 *
 *  Overview    rings turning around a gold coin
 *  Ledger      an abacus that keeps counting
 *  Rents       a ring of keys
 *  Building    the real building: open a floor, look into its shops and rooms
 *  Hotel       moon, stars and a service bell
 *  Governance  church arches, one inside the other
 *  Page end    a small town with the church and the building
 *  Figures     coins, a house and a receipt on the three Overview tiles
 *
 * Drag sideways on a header to spin its model; tap to set it off. Drawing stops
 * while a model is off screen or the app is in the background.
 */
(function () {
  'use strict';

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var root = document.documentElement, viewport = document.querySelector('.app-main-viewport');
  var canvas = document.createElement('canvas');
  var gl = null;
  try { gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' }); } catch (e) {}
  if (!gl || !viewport) return;
  canvas.className = 'scene-3d';
  canvas.setAttribute('aria-hidden', 'true');

  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos;
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function smooth(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function bounce(x) {                                   // falls, lands, settles
    if (x <= 0) return 0; if (x >= 1) return 1;
    if (x < 0.45) return Math.pow(x / 0.45, 2);
    if (x < 0.78) { x = (x - 0.615) / 0.165; return 1 - 0.14 * (1 - x * x); }
    x = (x - 0.89) / 0.11; return 1 - 0.035 * (1 - x * x);
  }
  function rgb(hex) { var n = parseInt(hex, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (c) { return Math.pow(c / 255, 2.2); }); }
  var C = { lime: rgb('b8f15f'), limeD: rgb('8fd032'), green: rgb('10301c'), cobalt: rgb('2f54ff'), sky: rgb('9db0ff'), tang: rgb('ff6b3a'), rust: rgb('b93d14'), brown: rgb('3a1005'), rose: rgb('ff9fc6'), pink: rgb('f5669f'), wine: rgb('3d0a22'), sun: rgb('ffd034'), amber: rgb('f0a800'), gold: rgb('ffc22e'), cream: rgb('fff1dc'), white: rgb('ffffff'), ink: rgb('2a2000'), moon: rgb('fff0b8') };

  // ── Matrices (column-major) ────────────────────────────────────────────────
  function mul(a, b) {
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  }
  var M = new Float32Array(16), stack = [];
  function reset() { M = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); stack.length = 0; }
  function push() { stack.push(M.slice()); }
  function pop() { M = stack.pop(); }
  function move(x, y, z) { for (var i = 0; i < 3; i++) M[12 + i] += M[i] * x + M[4 + i] * y + M[8 + i] * z; }
  function size(x, y, z) { if (y === undefined) y = z = x; for (var i = 0; i < 3; i++) { M[i] *= x; M[4 + i] *= y; M[8 + i] *= z; } }
  function spin(a, b, t) { var c = cos(t), s = sin(t); for (var i = 0; i < 3; i++) { var p = M[a * 4 + i], q = M[b * 4 + i]; M[a * 4 + i] = p * c + q * s; M[b * 4 + i] = q * c - p * s; } }
  function basis(a, b, c) { var m = M.slice(); for (var i = 0; i < 3; i++) { M[i] = m[i] * a[0] + m[4 + i] * a[1] + m[8 + i] * a[2]; M[4 + i] = m[i] * b[0] + m[4 + i] * b[1] + m[8 + i] * b[2]; M[8 + i] = m[i] * c[0] + m[4 + i] * c[1] + m[8 + i] * c[2]; } }
  function skew(x, z) { for (var i = 0; i < 3; i++) M[4 + i] += M[i] * x + M[8 + i] * z; }        // leans without tipping over
  function upright() { var s = Math.hypot(M[0], M[1], M[2]); for (var i = 0; i < 11; i++) if (i % 4 !== 3) M[i] = i % 5 ? 0 : s; }   // turns to face you
  function rx(t) { spin(1, 2, t); }
  function ry(t) { spin(2, 0, t); }
  function rz(t) { spin(0, 1, t); }

  // ── Shapes ─────────────────────────────────────────────────────────────────
  function upload(pos, nor, idx) {
    var vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    [pos, nor].forEach(function (d, i) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao: vao, n: idx.length };
  }
  function surface(nu, nv, fn) {                          // fn(u, v) -> [x,y,z, nx,ny,nz]
    var pos = [], nor = [], idx = [];
    for (var j = 0; j <= nv; j++) for (var i = 0; i <= nu; i++) {
      var p = fn(i / nu, j / nv), l = Math.hypot(p[3], p[4], p[5]) || 1;
      pos.push(p[0], p[1], p[2]); nor.push(p[3] / l, p[4] / l, p[5] / l);
      if (i < nu && j < nv) { var a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    }
    return upload(pos, nor, idx);
  }
  function byHand(fn) {                                   // normals measured from the surface itself
    return function (u, v) {
      var e = 0.002, v0 = clamp(v, 0.004, 0.996), p = fn(u, v), a = fn(u + e, v0), b = fn(u - e, v0), c = fn(u, v0 + e), d = fn(u, v0 - e);
      var x = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], y = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      return [p[0], p[1], p[2], x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    };
  }
  function pw(x, e) { return (x < 0 ? -1 : 1) * Math.pow(Math.abs(x), e); }
  function round(r, h, e, nu) {                           // ball (e=1) to cylinder with soft rims (e small)
    return surface(nu || 40, e < 0.6 ? 28 : 20, function (u, v) {
      var t = u * TAU, f = (v - 0.5) * PI;
      var s = pw(cos(f), e), k = pw(cos(f), 2 - e) / r, y = pw(sin(f), e), ky = pw(sin(f), 2 - e) / h;
      return [r * s * cos(t), h * y, r * s * sin(t), k * cos(t), ky, k * sin(t)];
    });
  }
  var boxes = {};
  function box(w, h, d, r) {                              // rounded box, half sizes
    var key = [w, h, d, r].join();
    if (boxes[key]) return boxes[key];
    var pos = [], nor = [], idx = [], n = 5, cut = [-1, -0.55, 0, 0, 0.55, 1];
    r = Math.min(r, w, h, d);
    [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]].forEach(function (f) {
      var base = pos.length / 3, half = [w, h, d];
      for (var j = 0; j <= n; j++) for (var i = 0; i <= n; i++) {
        var dir = [0, 0, 0], p = [];
        dir[f[0]] = cut[i]; dir[f[1]] = cut[j]; dir[f[2]] = f[3];
        var l = Math.hypot(dir[0], dir[1], dir[2]);
        for (var k = 0; k < 3; k++) {
          var side = k === f[0] ? (i < 3 ? -1 : 1) : k === f[1] ? (j < 3 ? -1 : 1) : f[3];
          p[k] = side * (half[k] - r) + dir[k] / l * r;
        }
        pos.push(p[0], p[1], p[2]); nor.push(dir[0] / l, dir[1] / l, dir[2] / l);
        if (i < n && j < n) { var a = base + j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      }
    });
    return (boxes[key] = upload(pos, nor, idx));
  }
  function ring(R, r, e) {                                // e < 1 gives a band with soft corners
    return surface(72, 20, function (u, v) {
      var t = u * TAU, a = v * TAU, x = pw(cos(a), e) * r, z = pw(sin(a), e) * r * (e < 1 ? 2.1 : 1), nx = pw(cos(a), 2 - e), nz = pw(sin(a), 2 - e) / (e < 1 ? 2.1 : 1);
      return [(R + x) * cos(t), (R + x) * sin(t), z, nx * cos(t), nx * sin(t), nz];
    });
  }
  function arch(R, leg, r) {                              // two legs joined by a half circle
    var total = leg * 2 + PI * R;
    return surface(64, 20, function (u, v) {
      var s = u * total, x, y, ox, oy, a = v * TAU, e = 0.45;
      if (s < leg) { x = -R; y = s - leg; ox = -1; oy = 0; }
      else if (s > leg + PI * R) { x = R; y = leg + PI * R - s; ox = 1; oy = 0; }
      else { var t = PI - (s - leg) / R; ox = cos(t); oy = sin(t); x = R * ox; y = R * oy; }
      var i = pw(cos(a), e) * r, z = pw(sin(a), e) * r * 1.5, n = pw(cos(a), 2 - e), nz = pw(sin(a), 2 - e) / 1.5;
      return [x + ox * i, y + oy * i, z, ox * n, oy * n, nz];
    });
  }
  var shape = {
    ball: round(1, 1, 1), coin: round(1, 0.16, 0.22, 56), rod: round(0.045, 1, 0.12, 14), bead: round(0.2, 0.15, 0.75, 28),
    button: round(1, 0.3, 0.3), dome: surface(44, 22, function (u, v) { var t = u * TAU, f = v * PI / 2, c = Math.pow(cos(f), 0.8), s = sin(f); return [c * cos(t), s, c * sin(t), cos(f) * cos(t), s + 0.05, cos(f) * sin(t)]; }),
    ring1: ring(1.42, 0.085, 0.4), ring2: ring(1.1, 0.085, 0.4), ring3: ring(0.8, 0.085, 0.4), thin: ring(0.72, 0.045, 1), wave: ring(1, 0.03, 1),
    arch1: arch(1.2, 1.25, 0.13), arch2: arch(0.9, 1.25, 0.12), arch3: arch(0.62, 1.25, 0.11), arch4: arch(0.37, 1.25, 0.1),
    moon: surface(72, 24, byHand(function (u, v) {
      var t = (u - 0.5) * 2, g = t * 2.35 + PI, r = 0.5 * Math.pow(Math.max(0, 1 - t * t), 0.62) + 0.004, a = v * TAU, R = 0.86;
      return [(R + r * cos(a)) * cos(g), (R + r * cos(a)) * sin(g), r * sin(a) * 0.95];
    })),
    star: surface(80, 16, byHand(function (u, v) {
      var t = u * TAU, f = (v - 0.5) * PI, r = 0.74 + 0.26 * cos(t * 5), c = Math.pow(Math.max(0, cos(f)), 0.75);
      return [r * c * sin(t), r * c * cos(t), 0.34 * sin(f)];
    })),
    paper: surface(8, 44, byHand(function (u, v) { var y = (v - 0.5) * 2.3; return [(u - 0.5) * 1.35, y, 0.16 * sin(y * 2.4)]; })),
    floor: surface(1, 1, function (u, v) { return [(u - 0.5) * 9, 0, (v - 0.5) * 9, 0, 1, 0]; })
  };

  // ── Shaders ────────────────────────────────────────────────────────────────
  var VERT = '#version 300 es\nlayout(location=0) in vec3 p;layout(location=1) in vec3 n;uniform mat4 M,VP,LP;out vec3 w,vn,lp;void main(){vec4 q=M*vec4(p,1.);w=q.xyz;vn=transpose(inverse(mat3(M)))*n;vec4 l=LP*q;lp=l.xyz*.5+.5;gl_Position=VP*q;}';
  var FRAG = '#version 300 es\nprecision highp float;precision highp sampler2DShadow;in vec3 w,vn,lp;uniform vec3 eye,col,field,L;uniform vec4 mat;uniform float shade;uniform sampler2DShadow sh;out vec4 o;' +
    'float lit(){if(lp.x<0.||lp.x>1.||lp.y<0.||lp.y>1.)return 1.;float s=0.,b=.0035;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)s+=texture(sh,vec3(lp.xy+vec2(x,y)*.0016,lp.z-b));return s/9.;}' +
    'void main(){if(shade>.1){float d=length(w.xz)/shade;float a=(1.-lit())*.34*smoothstep(1.,.35,d);o=vec4(0.,0.,0.,a);return;}' +
    'vec3 N=normalize(vn),V=normalize(eye-w);if(dot(N,V)<0.)N=-N;float nv=max(dot(N,V),0.),nl=max(dot(N,L),0.);float s=nl>0.?lit():0.;' +
    'vec3 amb=mix(field*.5,vec3(.82,.86,.95),N.y*.5+.5);vec3 c=col*(1.-mat.y*.75)*(nl*s*1.25+amb*.62);' +
    'vec3 R=reflect(-V,N);float blur=mat.x;' +                                                 // two soft studio lights reflected in the surface
    'float e1=smoothstep(.80-blur*.5,.97,dot(R,normalize(vec3(-.45,.72,.55))));float e2=smoothstep(.86-blur*.4,.97,dot(R,normalize(vec3(.95,.25,.25))))*.6;float sky=smoothstep(-.5,1.,R.y)*.35;' +
    'float f=.05+.95*pow(1.-nv,5.);vec3 tint=mix(vec3(1.),col,mat.y);vec3 env=(vec3(e1*1.5+e2)+sky+field*.18);c+=env*tint*mix(f*.8+e1*.16*(1.-blur),1.,mat.y*.85);' +
    'c+=col*mat.z;c=c/(1.+max(max(c.r,c.g),c.b)*.12);o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}';
  var SHADE = '#version 300 es\nprecision highp float;out vec4 o;void main(){o=vec4(1.);}';
  function program(v, f) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (s) { var x = gl.createShader(s[0]); gl.shaderSource(x, s[1]); gl.compileShader(x); gl.attachShader(p, x); });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader');
    var u = {};
    ['M', 'VP', 'LP', 'eye', 'col', 'field', 'L', 'mat', 'shade', 'sh'].forEach(function (n) { u[n] = gl.getUniformLocation(p, n); });
    return { p: p, u: u };
  }
  var main, depth, map, fbo, MAP = 1024;
  try {
    main = program(VERT, FRAG); depth = program(VERT, SHADE);
    map = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, MAP, MAP, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]].forEach(function (a) { gl.texParameteri(gl.TEXTURE_2D, a[0], a[1]); });
    fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  } catch (e) { console.warn('3D not available:', e); return; }
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // ── Drawing list: each scene fills it, then it is drawn twice (shadow, colour)
  var list = [];
  var MATTE = [0.8, 0, 0, 0], GLOSS = [0.15, 0, 0, 0], METAL = [0.35, 0.85, 0, 0], GLOW = [0.5, 0, 0.75, 0];
  function draw(mesh, colour, mat, quiet) { list.push({ m: mesh, M: M.slice(), c: colour, k: mat || GLOSS, quiet: quiet }); }

  // ── The building you can walk through ──────────────────────────────────────
  // building.js says which rooms exist and what is selected (window.clRooms);
  // this only draws them and reports taps. Each floor is 3.6 wide, 2.4 deep, 0.8 high.
  var HALF_W = 1.8, HALF_D = 1.2, TALL = 0.8, SKIN = rgb('c98a5b'), LEAF = rgb('5aa83a');
  var STATE = { ok: rgb('8fd032'), part: rgb('ffd034'), owe: rgb('ff5a4a'), empty: rgb('e9e2d6'), free: rgb('8fc4ff'), church: rgb('6f86ff') };
  var PEOPLE = [C.cobalt, C.pink, C.green, C.tang, C.sun, C.wine];
  var NO_ROOMS = { on: true, floor: '', room: '', floors: [{ id: '1', name: 'Ground floor', rooms: [] }, { id: '2', name: '1st floor', rooms: [] }, { id: '3', name: '2nd floor', rooms: [] }] };
  function rooms() { return window.clRooms || NO_ROOMS; }
  // The floor plan (building-core.js) turned into walls, floors and rooms to draw. Worked out
  // once for every change: building.js hands over new objects whenever something moves.
  var GX = (HALF_W * 2 - 0.12) / 36, GZ = (HALF_D * 2 - 0.12) / 24;
  function real(r) { return { x: (r.x + r.w / 2 - 18) * GX, z: (r.y + r.h / 2 - 12) * GZ, w: r.w * GX, d: r.h * GZ }; }
  function wall(e, off, outer, inner) {                   // one straight piece; its ends reach round the corners
    var flat = e.side % 2 === 0, L = e.len * (flat ? GX : GZ), a = e.a > 0 ? outer : e.a < 0 ? inner : 0, b = e.b > 0 ? outer : e.b < 0 ? inner : 0;
    var mid = L / 2 + (b - a) / 2, x = (e.x - 18) * GX, z = (e.y - 12) * GZ, out = (e.side < 2 ? 1 : -1) * off;
    return { x: flat ? x + mid : x + out, z: flat ? z + out : z + mid, half: (L + a + b) / 2, L: L, len: e.len, side: e.side, flat: flat, tag: e.tag };
  }
  function plan(f) {
    if (f._plan) return f._plan;
    var K = window.BuildingCalc, places = {}, deck = {}, all = f.rooms.concat(f.areas || []).filter(function (r) { return r.box; });
    all.forEach(function (r) { places[r.id] = r.box; if (r.kind === 'balcony') deck[r.id] = 1; });
    var g = K.ground(f.shape, places, function (id) { return deck[id]; }), rects = K.rectsOf(g.floor);
    function at(grid) { return function (x, y) { return grid[K.square(x, y)] ? 1 : 0; }; }
    var cells = all.map(function (r) {
      var tiles = K.parts(r.box), m = real(K.mainRect(r.box)), rail = !!deck[r.id], back = m.z < 0, walls = [];
      var sides = K.edges(K.squares(tiles), at(g.floor)).filter(function (e) { return e.tag === (rail ? 0 : 1); }).map(function (e) { return wall(e, -0.035, -0.015, 0.055); });
      if (rail) walls = sides;
      else if (r.kind !== 'corridor') {
        var door = sides.slice().sort(function (a, b) { return (b.side === (back ? 0 : 2) ? 100 : 0) + b.len - (a.side === (back ? 0 : 2) ? 100 : 0) - a.len; })[0];
        sides.forEach(function (w) {
          if (w !== door) { walls.push(w); return; }
          var h = (w.half - 0.13) / 2;                    // the doorway
          if (h > 0.03) [-1, 1].forEach(function (d) { walls.push({ x: w.x + (w.flat ? d * (0.13 + h) : 0), z: w.z + (w.flat ? 0 : d * (0.13 + h)), half: h, flat: w.flat }); });
        });
      }
      return { room: r, x: m.x, z: m.z, w: m.w, d: m.d, back: back, tiles: tiles.map(real), walls: walls };
    });
    var slabs = rects.map(real), outer = K.edges(g.floor, at(g.balcony));
    return (f._plan = {
      rooms: cells.filter(function (c) { return c.room.state; }), areas: cells.filter(function (c) { return !c.room.state && !deck[c.room.id]; }), decks: cells.filter(function (c) { return deck[c.room.id]; }),
      slabs: slabs, outer: outer.map(function (e) { return wall(e, 0.03, 0.07, 0); }), top: outer.map(function (e) { return wall(e, 0.1, 0.14, -0.06); }),
      big: rects.length ? real(K.mainRect(Object.assign({}, K.around(rects), { shape: rects }))) : { x: 0, z: 0, w: 1, d: 1 },
      plain: slabs.length === 1 && rects[0].w === 36 && rects[0].h === 24,
      x0: Math.min.apply(null, slabs.map(function (r) { return r.x - r.w / 2; })), x1: Math.max.apply(null, slabs.map(function (r) { return r.x + r.w / 2; })), z0: Math.min.apply(null, slabs.map(function (r) { return r.z - r.d / 2; })), z1: Math.max.apply(null, slabs.map(function (r) { return r.z + r.d / 2; }))
    });
  }
  // The whole plot: how far the building reaches on any floor, and where the road goes
  function site(v) {
    if (v._site) return v._site;
    var x0 = -HALF_W, x1 = HALF_W, z0 = -HALF_D, z1 = HALF_D;
    v.floors.forEach(function (f) { var p = plan(f); p.slabs.concat(p.decks.reduce(function (a, c) { return a.concat(c.tiles); }, [])).forEach(function (r) { x0 = Math.min(x0, r.x - r.w / 2); x1 = Math.max(x1, r.x + r.w / 2); z0 = Math.min(z0, r.z - r.d / 2); z1 = Math.max(z1, r.z + r.d / 2); }); });
    return (v._site = { x: (x0 + x1) / 2, w: (x1 - x0) / 2 + 0.6, z: (z0 + z1) / 2, d: (z1 - z0) / 2 + 0.56, front: z1 - HALF_D });
  }
  var tint = {};
  function colour(hex) { return tint[hex] || (tint[hex] = rgb(hex)); }
  // Sizes given to block() must not change from frame to frame: every size is kept as its own mesh
  function block(x, y, z, w, h, d, colour, mat, r) { push(); move(x, y, z); draw(box(w, h, d, r || 0.025), colour, mat || MATTE); pop(); }
  function plant(x, z, s) { push(); move(x, 0, z); size(s); block(0, 0.1, 0, 0.09, 0.1, 0.09, C.brown); move(0, 0.3, 0); size(0.17); draw(shape.ball, LEAF, MATTE); pop(); }
  function person(x, z, colour, t, tall) {
    push(); move(x, Math.abs(sin(t * 3)) * 0.018, z); size(tall || 1);
    push(); move(0, 0.12, 0); size(0.07, 0.12, 0.07); draw(shape.ball, colour); pop();
    push(); move(0, 0.27, 0); size(0.062); draw(shape.ball, SKIN); pop(); pop();
  }
  function furnish(c, t, i) {
    var kind = c.room.kind, busy = c.room.state !== 'empty' && c.room.state !== 'free', k = Math.min(1, c.w / 0.9), out = c.back ? -1 : 1, w = c.w / 2, j, folk = c.room.people || [];
    push(); size(1, 1, Math.min(1, c.d / 0.95));
    if (kind === 'shop') {
      block(0, 0.1, out * 0.2, 0.28 * k, 0.1, 0.06, C.cream); block(0, 0.21, out * 0.2, 0.3 * k, 0.014, 0.08, C.brown, GLOSS, 0.012);
      for (var d = -1; d <= 1; d += 2) {
        block(d * (w - 0.1), 0.14, -out * 0.1, 0.05, 0.14, 0.2, C.white);
        if (busy) for (j = 0; j < 3; j++) { push(); move(d * (w - 0.1), 0.32, -out * 0.1 + (j - 1) * 0.13); size(0.05); draw(shape.ball, [C.tang, C.lime, C.pink][(j + i) % 3]); pop(); }
      }
    } else if (kind === 'church') {
      for (j = 0; j < 3; j++) block(0, 0.06, out * (j * 0.18 - 0.02), Math.min(0.36, w - 0.1), 0.05, 0.04, C.brown);
      push(); move(0, 0.16, -out * 0.3); size(0.22); draw(shape.arch4, C.sun); pop();
    } else {
      var hotel = kind === 'hotel', beds = hotel ? 1 : clamp(folk.length, 1, Math.max(1, Math.floor(c.w / 0.42)));
      if (beds > 1) k = Math.min(k, 0.62);
      for (var bed = 0; bed < beds; bed++) {
      var bx = beds > 1 ? -w + c.w / beds * (bed + 0.5) : -w + 0.28 * k + 0.07;
      block(bx, 0.07, out * 0.14, 0.24 * k, 0.06, 0.28, C.white, MATTE, 0.04);
      block(bx, 0.125, out * 0.06, 0.25 * k, 0.045, 0.2, hotel ? C.pink : folk[bed] ? colour(folk[bed].colour) : C.cobalt, MATTE, 0.04);
      for (j = 0; j < (hotel ? 2 : 1); j++) block(bx + (hotel ? (j - 0.5) * 0.22 * k : 0), 0.16, out * 0.34, 0.085 * k, 0.03, 0.05, C.cream, MATTE, 0.028);
      }
      if (beds < 2 && c.w > 0.6) block(w - 0.14, 0.08, out * 0.32, 0.07, 0.08, 0.07, C.brown);
      if (beds < 2 && c.w > 0.6) { push(); move(w - 0.14, 0.23, out * 0.32); size(0.06); draw(shape.ball, busy ? C.sun : C.white, busy ? GLOW : MATTE); pop(); }
    }
    pop();
    if (kind === 'church') for (j = -1; j <= 1; j++) person(j * Math.min(0.22, w * 0.4), out * (0.24 + 0.05 * j), PEOPLE[j + 2], t + j, 0.85);
    else if (busy && !folk.length) person(w * 0.25 + sin(t * 0.5 + i * 2) * w * 0.25, -out * 0.22 + cos(t * 0.37 + i) * 0.05, PEOPLE[i % PEOPLE.length], t + i);
    else if (!busy && kind !== 'hotel') block(w * 0.25, 0.08, -out * 0.2, 0.09, 0.08, 0.08, rgb('c79a63'));          // a box left behind
  }
  var GROUND = { hall: rgb('f3d3ae'), kitchen: rgb('ffe9a8'), bathroom: rgb('b9e6f5'), corridor: rgb('f6eadb'), stairs: rgb('e6dccf'), store: rgb('e2d3c0'), balcony: rgb('d99a63') }, ROAD = rgb('4a4340');
  // Kitchens, halls and the rest, furnished to fit. Drawn for a space 0.9 wide and 0.7 deep
  function fit(c, w, d) { size(Math.min(1.25, c.w / w, c.d / d)); }
  function decorate(c, t) {
    var kind = c.room.kind, i, k;
    if (kind === 'corridor') { var wide = c.w > c.d; block(0, 0.004, 0, wide ? c.w / 2 - 0.1 : Math.min(0.12, c.w / 4), 0.008, wide ? Math.min(0.12, c.d / 4) : c.d / 2 - 0.1, C.tang, MATTE, 0.006); return; }
    push();
    if (kind === 'stairs') { size(c.w / 0.9, 1, c.d / 0.7); for (i = 0; i < 6; i++) block(0, 0.03 + i * 0.03, 0.24 - i * 0.095, 0.36, 0.03 + i * 0.03, 0.048, i % 2 ? C.white : C.sky, MATTE, 0.012); pop(); return; }
    fit(c, 0.94, 0.76);
    if (kind === 'kitchen') {
      block(-0.06, 0.1, -0.25, 0.32, 0.1, 0.08, C.white); block(-0.06, 0.21, -0.25, 0.33, 0.014, 0.09, C.brown, GLOSS, 0.012); block(0.36, 0.19, -0.25, 0.075, 0.19, 0.085, C.sky, GLOSS);
      for (i = 0; i < 2; i++) { push(); move(-0.24 + i * 0.15, 0.232, -0.25); size(0.05, 0.06, 0.05); draw(shape.coin, C.ink); pop(); }
      push(); move(-0.24, 0.27, -0.25); size(0.055, 0.04, 0.055); draw(shape.button, C.tang); pop();
      for (i = 0; i < 2; i++) { k = (t * 0.5 + i / 2) % 1; push(); move(-0.24 + sin(t * 2 + i) * 0.02, 0.31 + k * 0.26, -0.25); size(0.015 + 0.03 * sin(k * PI)); draw(shape.ball, C.white, MATTE, true); pop(); }
      block(0.05, 0.1, 0.14, 0.2, 0.014, 0.11, C.tang, GLOSS, 0.012); block(0.05, 0.045, 0.14, 0.03, 0.045, 0.03, C.brown);
      for (i = -1; i <= 1; i += 2) block(0.05 + i * 0.28, 0.05, 0.14, 0.045, 0.05, 0.045, C.brown);
    } else if (kind === 'hall') {
      block(0, 0.004, 0.06, 0.36, 0.008, 0.23, C.rose, MATTE, 0.006);
      block(0, 0.06, -0.22, 0.3, 0.05, 0.1, C.cobalt, MATTE, 0.03); block(0, 0.14, -0.3, 0.3, 0.1, 0.035, C.cobalt, MATTE, 0.03);
      for (i = -1; i <= 1; i += 2) { block(i * 0.31, 0.09, -0.22, 0.035, 0.08, 0.11, C.cobalt, MATTE, 0.03); block(i * 0.13, 0.13, -0.24, 0.08, 0.05, 0.03, i < 0 ? C.sun : C.white, MATTE, 0.028); }
      block(0, 0.07, 0.08, 0.16, 0.014, 0.09, C.white, GLOSS, 0.012); block(0, 0.03, 0.08, 0.03, 0.03, 0.03, C.brown);
      plant(0.4, 0.22, 0.7);
    } else if (kind === 'bathroom') {
      block(-0.18, 0.07, -0.16, 0.22, 0.07, 0.13, C.white, GLOSS, 0.05); block(-0.18, 0.135, -0.16, 0.18, 0.012, 0.09, C.sky, GLOSS, 0.01);
      block(0.24, 0.05, -0.16, 0.06, 0.05, 0.08, C.white, GLOSS, 0.04); block(0.24, 0.12, -0.27, 0.08, 0.1, 0.03, C.white, GLOSS);
      block(0.32, 0.09, 0.2, 0.08, 0.09, 0.06, C.white); block(-0.15, 0.004, 0.16, 0.14, 0.008, 0.08, C.pink, MATTE, 0.006);
    } else if (kind === 'store') {
      [[-0.26, 0.1, -0.2, 0.11], [0, 0.08, -0.22, 0.09], [-0.2, 0.27, -0.2, 0.07], [0.27, 0.12, -0.16, 0.12], [0.18, 0.06, 0.16, 0.07]].forEach(function (b, n) { block(b[0], b[1], b[2], b[3], b[1] < 0.2 ? b[1] : 0.07, b[3] * 0.85, n % 2 ? rgb('c79a63') : rgb('d9b27c')); });
    }
    pop();
  }
  function balcony(c) {
    c.tiles.forEach(function (r) { block(r.x, 0.03, r.z, r.w / 2, 0.045, r.d / 2, C.brown, MATTE, 0.01); block(r.x, 0.08, r.z, r.w / 2 - 0.01, 0.012, r.d / 2 - 0.01, GROUND.balcony, MATTE, 0.01); });
    c.walls.forEach(function (w) {
      block(w.x, 0.33, w.z, w.flat ? w.half : 0.022, 0.018, w.flat ? 0.022 : w.half, C.white, GLOSS, 0.014);
      for (var n = Math.max(2, Math.round(w.half * 2 / 0.15)), i = 0; i < n; i++) { var o = (i + 0.5) / n * 2 - 1; block(w.x + (w.flat ? o * w.half : 0), 0.2, w.z + (w.flat ? 0 : o * w.half), 0.011, 0.12, 0.011, C.white, MATTE, 0.01); }
    });
    push(); move(c.x, 0.09, c.z);
    var long = c.w > c.d, e = (long ? c.w : c.d) / 2 - 0.13;
    if (e > 0.12) { plant(long ? -e : 0, long ? 0 : -e, 0.55); push(); move(long ? e - 0.05 : 0, 0, long ? 0 : e - 0.05); block(0, 0.06, 0, 0.07, 0.015, 0.07, C.lime); block(0, 0.13, -0.065, 0.07, 0.07, 0.012, C.lime); pop(); }
    pop();
  }
  // The road in front. Everybody who lives around the building is in ui-3d-toys.js
  // Two cars that really drive: tap one and it honks, hops and races off; pick one up and
  // drop or throw it anywhere. It lands, bounces and jumps back to the road by itself.
  // Positions are measured from the street: x along the road, z towards you, y up.
  var cars = [0, 1].map(function (i) { return { i: i, way: i ? -1 : 1, x: i ? 0.4 : -2, y: 0, z: 2.32 + (i ? -0.26 : 0.26), vx: 0, vy: 0, vz: 0, a: i ? PI : 0, roll: 0, rollTo: 0, tip: 0, big: 1, boost: 0, rest: 0, taps: 0, held: null, jump: null, wind: null, stuck: 0, car: true, mood: 'calm', mt: 0, seed: i * 2.3, look: [0, 0], deck: {}, tall: 0.36, z0: 1, off: [0, 0, 0], h: 0.14, r: 0.2, shake: 0 }; });
  var toys = null;                                        // everybody else who lives here (ui-3d-toys.js)
  // How high something lies at this spot: a roof, the open floor, the pavement or the road. Very low: nothing there
  var raised = [0, 0, 0];                                 // how far the floors are lifted apart right now
  function landing(v, x, z) {
    var g = site(v), at = v.on ? +v.floor : 0, wx = x + g.x, wz = z + g.front;
    for (var f = at ? at - 1 : 2; f >= 0; f--) if (plan(v.floors[f]).slabs.some(function (r) { return Math.abs(wx - r.x) < r.w / 2 && Math.abs(wz - r.z) < r.d / 2; })) return at === f + 1 ? f * TALL + 0.13 : (f + 1) * TALL + (f === 2 ? 0.08 : 0) + raised[Math.min(f + 1, 2)] * (f + 1);
    if (Math.abs(x) <= g.w + 0.5 && z > 1.78 && z < 3.1) return -0.02;
    if ((Math.abs(x) <= g.w + 0.5 && z >= 3.1 && z < 3.74) || (Math.abs(x) <= g.w && wz <= g.z - g.d && wz > g.z - g.d - 1.72)) return 0;       // the lawn and the garden
    return Math.abs(x) <= g.w && Math.abs(wz - g.z) <= g.d ? 0 : -99;
  }
  function onRoad(c, L) { return Math.abs(c.x) < L && Math.abs(c.z - 2.32) < 0.5; }
  function turnTo(a, to, k) { return a + Math.atan2(sin(to - a), cos(to - a)) * k; }
  function drive(c, v, dt, L) {
    var e = function (k) { return 1 - Math.exp(-k * dt); }, under, k;
    c.roll += (c.rollTo - c.roll) * e(7); c.boost *= Math.exp(-0.9 * dt);
    c.big += ((c.held ? 1.25 : 1) * clamp(L / 3.4, 1, 1.5) - c.big) * e(10);       // larger beside a larger building, so they stay easy to catch
    if (c.wind) {                                         // pulled back like a wind-up toy
      c.x += (clamp(c.wind.x - c.way * c.wind.pull, 0.25 - L, L - 0.25) - c.x) * e(14); c.tip += (c.wind.pull * 0.1 - c.tip) * e(8); c.vx = 0;
      return;
    }
    if (c.held) {
      var ox = c.x, oz = c.z;
      c.x += (c.held[0] - c.x) * e(16); c.y += (c.held[1] + 0.3 - c.y) * e(14); c.z += (c.held[2] - c.z) * e(16);
      if (dt > 0) { c.vx += ((c.x - ox) / dt - c.vx) * e(14); c.vz += ((c.z - oz) / dt - c.vz) * e(14); }
      var fast = Math.hypot(c.vx, c.vz);
      if (fast > 0.5) c.a = turnTo(c.a, Math.atan2(-c.vz, c.vx), e(8));
      c.tip += (clamp(fast * 0.1, 0, 0.5) - c.tip) * e(8); c.vy = 0; c.rest = 0;
      return;
    }
    if (c.jump) {                                         // back to the road in one leap
      var j = c.jump; j.t += dt / 0.9; k = Math.min(1, j.t);
      c.x = j.x + (j.to[0] - j.x) * k; c.z = j.z + (j.to[1] - j.z) * k; c.y = j.y * (1 - k) - 0.02 * k + sin(k * PI) * 0.95;
      c.a = turnTo(c.a, c.way > 0 ? 0 : PI, e(6)); c.tip = 0;
      if (k === 1) { c.jump = null; c.vx = c.vz = 0; c.vy = 1; }
      return;
    }
    under = landing(v, c.x, c.z);
    var down = c.y <= under + 0.004 && c.vy <= 0, road = down && onRoad(c, L);
    if (road) {
      var other = cars[1 - c.i], gap = (other.x - c.x) * c.way, stuck = !other.held && !other.jump && other.y < 0.3 && Math.abs(other.z - c.z) < 0.22 && gap > 0 && gap < 0.75 * c.big || !!(toys && toys.inWay(c)); c.stuck = stuck ? c.stuck + dt : 0;
      var want = stuck ? 0 : c.way * (0.49 + c.i * 0.1) * (1 + c.boost);
      c.vx += (want - c.vx) * e(4); c.vz = 0; c.z += (2.32 + c.way * 0.26 - c.z) * e(4);
      c.a = turnTo(c.a, c.way > 0 ? 0 : PI, e(6)); c.tip += (c.boost * 0.035 - c.tip) * e(8); c.rest = 0;
      c.x += c.vx * dt;
      if (c.x * c.way > L - 0.1) { c.x = -c.way * (L - 0.1); c.boost *= 0.3; }
    } else {
      var nx = c.x + c.vx * dt, nz = c.z + c.vz * dt, next = landing(v, nx, nz);
      if (next > c.y + 0.12) { c.vx *= -0.5; c.vz *= -0.5; }          // ran into a wall
      else { c.x = nx; c.z = nz; under = next; }
      c.tip += (0 - c.tip) * e(5);
      if (down) {
        c.vx *= Math.exp(-5 * dt); c.vz *= Math.exp(-5 * dt); c.rest += dt;
        if (c.rest > 0.45) { c.rest = 0; c.way = c.z < 2.32 ? -1 : 1; c.rollTo += TAU; c.jump = { t: 0, x: c.x, y: c.y, z: c.z, to: [clamp(c.x, 0.7 - L, L - 0.7), 2.32 + c.way * 0.26] }; }
      }
    }
    c.vy -= 7 * dt; c.y += c.vy * dt;
    if (c.y < under && c.y > under - 0.9) {
      if (c.vy < -0.7) { if (c.vy < -2.9) { c.mood = 'dizzy'; c.mt = 2; } c.vy *= -0.42; if (onRoad(c, L)) c.way = c.z < 2.32 ? -1 : 1; } else c.vy = 0;
      c.y = under;
    }
    if (c.y < -4) { c.x = (Math.random() - 0.5) * L; c.z = 2.32 + c.way * 0.26; c.y = 3.4; c.vx = c.vz = c.vy = 0; c.rollTo += TAU; }      // fell off the edge: drops back in from above
  }
  var CAR_SAY = [
    ['Beep beep!|Hop in!|Race you!|Vroom|Where to, boss?|Full tank, full heart', 'Too easy!|Higher!|I was born for this|Best seat in town', 'Wooohooo!|Catch me!|Speeeed!', 'Wind me up!|More! MORE!|Ready when you are', 'Honk honk!|Any day now|Green light, friend'],
    ['Honk?|Oh! Hello|Seatbelts, please|Beep… sorry|Drive safely|I had a wash today', 'Put me down!|I am afraid of heights|My wheels!|Is this legal?', 'Aaaaah!|Too fast!|Brakes! BRAKES!', 'Oh no oh no|Do not let go|My springs!|I regret this', 'Take your time, really|Hello? Anybody?|Excuse me, small one']
  ];
  function carLine(c, n) { if (toys) toys.say(c, toys.from(c, n, CAR_SAY[c.i][n])); }
  function carFeel(c, dt) {                               // blue is brave, green is nervous
    if (!toys) return;
    var t = explore.t, fast = Math.hypot(c.vx, c.vz), f = toys.focus, e = 1 - Math.exp(-8 * dt); c.mt -= dt;
    if (c.wind) { c.mood = c.wind.pull > 1.05 ? 'strain' : c.wind.pull > 0.5 ? 'scared' : 'wow'; c.mt = 0.1; }
    else if (c.held) {
      var turn = c.was !== undefined && c.was * c.vx < -0.3 ? 1 : 0; c.was = c.vx; c.shake = c.shake * Math.exp(-1.1 * dt) + turn; c.still = fast < 0.25 ? (c.still || 0) + dt : 0;
      if (c.shake > 3) { toys.find('dizzy'); c.mood = 'dizzy'; c.mt = 2; }
      else if (c.mt <= 0 || c.mood !== 'dizzy') { c.mood = fast > 2.4 ? (c.i ? 'scared' : 'happy') : c.still > 4 ? (c.i ? 'sad' : 'cool') : c.i ? 'scared' : 'wow'; c.mt = 0.1; }
    } else if (c.jump || c.y > 0.5) {
      if (c.mood !== 'dizzy') { c.mood = c.jump ? 'happy' : 'wow'; c.mt = 0.3; }
      if (!c.jump && c.y > 2.2 && c.vy === 0) toys.find('carroof');
    } else if (c.boost > 2.4) { c.mood = c.i ? 'scared' : 'happy'; c.mt = 0.3; }
    else if (c.stuck > 1.2) { if (c.mood !== 'mad') carLine(c, 4); c.mood = 'mad'; c.mt = 0.4; }
    else if (c.mt <= 0) c.mood = 'calm';
    if (f && f !== c) { c.look[0] += (clamp((f.x - c.x) * 0.8, -1, 1) - c.look[0]) * e; c.look[1] += (clamp((f.y - c.y) * 0.6 - (f.z - c.z) * 0.3, -1, 1) - c.look[1]) * e; }
    else { c.look[0] += (c.way * 0.7 - c.look[0]) * e; c.look[1] += (sin(t * 0.6 + c.i) * 0.3 - c.look[1]) * e; }
    c.clean = Math.max(0, (c.clean || 0) - dt); if (c.clean > 0 && Math.random() < dt * 5) toys.burst('star', c.x, c.y + 0.3, c.z, 1, 0.4);
    toys.pressKeys(c);
    if (toys.party > 0 && c.vy === 0 && c.y < 0.1 && !c.held && !c.wind && Math.random() < dt * 2) c.vy = 1.1;
  }
  function drawCar(c, L) {
    var ends = onRoad(c, L) && !c.held && !c.jump ? smooth((L - 0.1 - Math.abs(c.x)) / 0.6) : 1, k, b = c.boost > 0.4 || c.held || c.wind, rattle = c.wind ? Math.min(0.02, c.wind.pull * 0.014) * sin(explore.t * 70 + c.i) : 0;
    push(); move(c.x, c.y, c.z + rattle); size(Math.max(0.001, ends * c.big)); ry(c.a); move(0, 0.12, 0); rz(c.tip); rx(c.roll); move(0, -0.12, 0);
    block(0, 0.12, 0, 0.25, 0.065, 0.125, c.i ? C.lime : C.cobalt, GLOSS, 0.05); block(-0.03, 0.22, 0, 0.14, 0.055, 0.105, C.white, GLOSS, 0.045); block(0.245, 0.12, 0, 0.012, 0.025, 0.09, C.sun, GLOW, 0.01);
    if (toys) {                                           // eyes on the roof that always turn to you
      push(); move(-0.02, 0.325, 0); ry(toys.cam - c.a);
      for (k = -1; k <= 1; k += 2) { push(); move(k * 0.062, -0.028, -0.012); size(0.05); draw(shape.ball, c.i ? C.lime : C.cobalt, GLOSS); pop(); }
      move(0, 0, 0.03); toys.face(c.mood, 0.052, 0.062, c.look, explore.t, { mute: true, seed: c.seed }); pop();
    }
    if (b) block(-0.245, 0.12, 0, 0.012, 0.02, 0.09, C.pink, GLOW, 0.01);
    for (k = 0; k < 4; k++) { push(); move(k & 1 ? 0.14 : -0.14, 0.055, k & 2 ? 0.115 : -0.115); rx(PI / 2); size(0.055, 0.14, 0.055); draw(shape.coin, C.ink); pop(); }
    pop();
    if (c.boost > 0.5 && c.y < 0.1) for (k = 0; k < 3; k++) {          // a puff behind a car that races off
      var p = (explore.t * 2.2 + k / 3) % 1;
      push(); move(c.x - c.way * (0.3 + p * 0.35), 0.06 + p * 0.14, c.z); size((0.03 + 0.05 * p) * Math.min(1, c.boost - 0.5) * (1 - p * p)); draw(shape.ball, C.cream, MATTE, true); pop();
    }
  }
  function street(s) {
    var i, k, g = site(rooms()), W = g.w, L = W + 0.5, n = Math.floor((L - 0.3) / 0.62);
    push(); move(g.x, 0, g.front);
    block(0, -0.05, g.z - g.front + 0.02, W, 0.05, g.d, C.rust);       // pavement around the building
    block(0, -0.07, 2.32, L, 0.04, 0.54, ROAD, MATTE, 0.03); block(0, -0.05, 2.98, L, 0.05, 0.12, C.rust);
    for (i = -n; i <= n; i++) if (i) block(i * 0.62, -0.028, 2.32, 0.15, 0.004, 0.022, C.sun, MATTE, 0.003);
    for (i = -2; i <= 2; i++) block(0, -0.028, 2.32 + i * 0.2, 0.2, 0.004, 0.05, C.white, MATTE, 0.003);       // crossing
    if (toys) { toys.cam = -(s.look.yaw + s.yaw); toys.draw(s, rooms(), g); }
    cars.forEach(function (c) { if (s.dt) { for (k = 0; k < 4; k++) drive(c, rooms(), s.dt / 4, L); carFeel(c, s.dt); } drawCar(c, L); });
    for (i = -1; i <= 1; i += 2) plant(i * (W - 0.16), 1.6, 0.9);
    pop();
  }
  // Somebody who lives here: their own hair, skin and clothes, always the same for the same person
  var SKINS = [rgb('f3c9a5'), rgb('d9a074'), rgb('b87a4e'), rgb('8d5a3a')], HAIR = [rgb('2a1a14'), rgb('1d1512'), rgb('5a3420'), rgb('3a2a26'), rgb('7a4a2a')], lookOf = {};
  function resident(p, t, o) {
    var l = lookOf[p.id], i, n = 7; if (!l) { for (i = 0; i < p.id.length; i++) n = (n * 31 + p.id.charCodeAt(i)) >>> 0; l = lookOf[p.id] = { skin: SKINS[n % 4], hair: HAIR[(n >>> 3) % 5], cut: (n >>> 6) % 5, legs: [C.cobalt, C.ink, C.wine, C.brown][(n >>> 9) % 4], seed: n % 97 / 9, wear: (n >>> 12) % 4 }; }
    var step = t * 4 + l.seed, sw = o.held ? sin(t * 16) : sin(step) * o.walk, bob = Math.abs(sin(step)) * 0.01 * (0.3 + o.walk), col = colour(p.colour);
    push(); move(0, bob, 0);
    for (i = -1; i <= 1; i += 2) { push(); move(i * 0.026, 0.075, 0); rx(sw * i * 0.5); part3(shape.ball, 0, -0.035, 0, 0.021, 0.045, 0.021, l.legs); part3(shape.ball, 0, -0.07, 0.01, 0.022, 0.012, 0.032, C.ink); pop(); }
    part3(shape.ball, 0, 0.135, 0, 0.058, 0.074, 0.046, col, MATTE);
    if (l.wear === 1) part3(shape.ball, 0, 0.125, 0, 0.0595, 0.018, 0.0475, C.white); else if (l.wear === 2) part3(shape.ball, 0, 0.135, 0.03, 0.026, 0.05, 0.02, C.white); else if (l.wear === 3) part3(shape.ball, 0, 0.19, 0, 0.042, 0.016, 0.04, C.sun);
    for (i = -1; i <= 1; i += 2) { push(); move(i * 0.056, 0.175, 0); rz(i * (o.held ? 2.5 + sin(t * 18) * 0.3 : o.wave && i > 0 ? 2.5 + sin(t * 13) * 0.4 : 0.35)); rx(-sw * i * 0.5); part3(shape.ball, 0, -0.035, 0, 0.017, 0.045, 0.017, col, MATTE); part3(shape.ball, 0, -0.078, 0, 0.018, 0.018, 0.018, l.skin, MATTE); pop(); }
    move(0, 0.255, 0); rz(sin(t * 1.3 + l.seed) * 0.05); part3(shape.ball, 0, 0, 0, 0.07, 0.07, 0.066, l.skin, MATTE);
    part3(shape.ball, 0, 0.02, -0.014, 0.074, 0.066, 0.064, l.hair, MATTE);
    if (l.cut === 1) part3(shape.ball, 0, -0.03, -0.04, 0.066, 0.085, 0.036, l.hair, MATTE); else if (l.cut === 2) part3(shape.ball, 0, 0.09, -0.01, 0.032, 0.032, 0.032, l.hair, MATTE); else if (l.cut === 3) for (i = -1; i <= 1; i += 2) part3(shape.ball, i * 0.076, 0.01, -0.02, 0.028, 0.034, 0.028, l.hair, MATTE); else if (l.cut === 4) part3(shape.ball, 0.02, 0.07, 0.028, 0.05, 0.024, 0.036, l.hair, MATTE);
    if (toys) { push(); move(0, -0.004, 0.063); toys.face(o.mood, 0.0155, 0.026, o.look, t, { seed: l.seed, drop: 2 }); pop(); }
    pop();
  }
  function part3(m, x, y, z, a, b, c, col, mat) { push(); move(x, y, z); size(a, b, c); draw(m, col, mat || GLOSS); pop(); }
  // Everybody in a room walks about in front of the beds; each has their own spot
  function drawFolk(s, c, t, x, e, lift) {
    var list = c.room.people || [], n = list.length, per = Math.max(1, Math.min(n, Math.floor(c.w / 0.24))), rows = Math.ceil(n / per), out = c.back ? -1 : 1;
    list.forEach(function (p, i) {
      var row = Math.floor(i / per), across = Math.min(per, n - row * per), roam = Math.min(0.14, c.w / across * 0.22);
      var to = [c.x + ((i % per + 0.5) / across - 0.5) * (c.w - 0.12) + sin(t * 0.5 + i * 2) * roam, c.z - out * c.d * (0.26 - row * Math.min(0.2, 0.42 / rows)) + cos(t * 0.37 + i) * 0.03];
      var held = carry && carry.id === p.id, at = x.at[p.id] || (x.at[p.id] = to.slice());
      if (held && carry.p) to = carry.p;
      for (var q = 0; q < 2; q++) at[q] += (to[q] - at[q]) * Math.min(1, e * (held ? 3 : 1));
      var up = x.held[p.id] = (x.held[p.id] || 0) + ((held ? 0.34 : 0) - (x.held[p.id] || 0)) * Math.min(1, e * 2);
      // big enough to see on any screen, but never wider than their own share of the room
      var one = s.ray.k / 8.98 * s.h, big = clamp(Math.min((s.w < 560 ? 56 : 66) / (0.33 * one), c.w / across / 0.17, c.d / rows / 0.2), 1.15, 3.2), joy = (hello[p.id] || 0) - s.dt; hello[p.id] = Math.max(0, joy);
      var jump = joy > 0 ? Math.abs(sin(joy * 7)) * 0.09 : 0, me = turnOf[p.id] = turnTo(turnOf[p.id] || 0, held || joy > 0 || Math.sin(t * 0.3 + i * 2.2) > -0.2 ? -(s.look.yaw + s.yaw) : sin(t * 0.5 + i * 2) > 0 ? 1.3 : -1.3, Math.min(1, e));
      push(); move(at[0], 0.13 + lift + up + jump, at[1]); ry(me); if (held) rz(sin(t * 11) * 0.16); size(big);
      resident(p, t + i, { held: held, walk: held ? 0 : 0.6, wave: joy > 0, mood: held ? (carry.over && carry.over !== carry.room ? 'happy' : 'wow') : joy > 0 ? 'happy' : 'calm', look: [s.aim[0], -s.aim[1]] }); pop();
      s.folk.push({ id: p.id, name: p.name, colour: p.colour, state: p.state, room: c.room.id, slot: c.w / across, tall: 0.33 * big, p: [at[0], 0.13 + lift + up, at[1]], held: held });
    });
  }
  var hello = {}, turnOf = {};                            // who is waving, and which way everybody looks
  var carry = null;                                       // somebody being dragged: { id, room, p: [x, z], over }
  function drawBuilding(s) {
    var v = rooms(), t = s.t, at = +v.floor, on = v.on && at > 0, e = 1 - Math.exp(-6.5 * s.dt), f, i, k;
    var x = s.x || (s.x = { up: [0, 0, 0, 0], open: [0, 0, 0], hot: [0, 0, 0], rise: {}, at: {}, held: {} });
    for (i = 0; i < 4; i++) x.up[i] += ((on && i + 1 > at ? 1 : 0) - x.up[i]) * e;
    for (i = 0; i < 3; i++) { x.open[i] += ((on && i + 1 === at ? 1 : 0) - x.open[i]) * e; x.hot[i] += ((!on && s.over && s.over.floor === String(i + 1) ? 1 : 0) - x.hot[i]) * e; }
    // every few seconds (or on a save) the floors lift apart and drop back
    var cyc = s.tap < 2.6 ? s.tap : (t + 3) % 11, calm = 1 - Math.max.apply(null, x.open.concat(x.hot));
    function lift(n) { return calm * smooth(cyc / 0.45) * (1 - bounce((cyc - 0.5 - n * 0.22) / 0.75)); }
    function piece(n) {                                   // floors above the open one fly off; false once gone
      var u = x.up[n], z = 1 - smooth(u);
      if (z < 0.02) return false;
      move(0, n * TALL + lift(Math.min(n, 2)) * 0.24 * n + u * u * 2.4, 0); size(z);
      return true;
    }
    for (i = 0; i < 3; i++) raised[i] = lift(i) * 0.24;
    s.cells = null; s.folk = [];
    street(s);

    for (f = 0; f < 3; f++) {
      push();
      if (!piece(f)) { pop(); continue; }
      var o = x.open[f], pl = plan(v.floors[f]), cells = pl.rooms, h = (TALL - 0.06) * (1 - 0.78 * smooth(o)), paint = f === 1 ? C.white : C.cream;
      move(0, 0, x.hot[f] * 0.2);
      pl.slabs.forEach(function (r) {
        block(r.x, 0.03, r.z, r.w / 2 + 0.12, 0.045, r.d / 2 + 0.12, x.hot[f] > 0.4 ? C.sun : C.brown, MATTE, 0.04);
        if (o < 0.1) block(r.x, TALL - 0.025, r.z, r.w / 2 + 0.06, 0.02, r.d / 2 + 0.06, paint, MATTE, 0.015);       // seen where the floor above is smaller
      });
      pl.outer.forEach(function (w) { push(); move(w.x, 0.07 + h / 2, w.z); size(1, h / TALL, 1); draw(w.flat ? box(w.half, TALL / 2, 0.04, 0.025) : box(0.04, TALL / 2, w.half, 0.025), paint, MATTE); pop(); });
      pl.decks.forEach(balcony);
      var shut = 1 - smooth(o * 2.2);
      if (shut > 0.02) pl.outer.forEach(function (w, side) {    // windows, shop fronts and awnings along every outer wall
        var fronts = !f && !w.side && !w.tag && w.len > 8 ? Math.round(w.len / 12) : 0, many = Math.round(w.len / 8.5), gap = w.L / (fronts || many || 1);
        if (!w.tag && !many) return;
        push(); move(w.x, 0.42, w.z); ry(w.side * PI / 2); move(0, 0, 0.04); size(1, shut, 1);
        if (w.tag) { if (w.len > 2) { draw(box(0.15, 0.29, 0.02, 0.02), C.brown, MATTE); move(0, 0, 0.012); draw(box(0.12, 0.26, 0.02, 0.02), C.sun, GLOW); } }       // the door to a balcony
        else if (fronts) {
          for (i = 0; i < fronts; i++) {
            var sx = (i - (fronts - 1) / 2) * gap;
            block(sx, -0.06, 0, 0.44, 0.2, 0.025, C.sun, GLOW);
            for (k = 0; k < 5; k++) { push(); move(sx + (k - 2) * 0.19, 0.22, 0.14); rx(0.6); draw(box(0.095, 0.03, 0.21, 0.028), k % 2 ? C.white : C.pink); pop(); }
            if (i) block(sx - gap / 2, -0.09, 0.005, 0.09, 0.25, 0.03, C.cobalt, GLOSS);
          }
        } else for (i = 0; i < many; i++) {               // lit where somebody is in
          var who = cells.length ? cells[(i + side * 2) % cells.length].room.state : '', lit = who ? who !== 'empty' && who !== 'free' : sin(t * 0.5 + i * 2.3 + side + f * 1.7) > 0, g = lit ? 1 : 0.08;
          push(); move((i - (many - 1) / 2) * gap, 0, 0);
          draw(box(0.2, 0.22, 0.02, 0.02), C.brown, MATTE); move(0, 0, 0.012);
          draw(box(0.165, 0.185, 0.02, 0.02), [0, 1, 2].map(function (c) { return C.cobalt[c] * 0.6 * (1 - g) + C.sun[c] * g; }), [0.2, 0, g * 0.6, 0]);
          pop();
        }
        pop();
      });
      if (o > 0.02) {                                     // inside: rooms, people and furniture
        if (on && f + 1 === at) s.cells = cells;
        pl.slabs.forEach(function (r) { block(r.x, 0.075, r.z, r.w / 2, 0.012, r.d / 2, C.cream, MATTE, 0.01); });
        cells.concat(pl.areas).forEach(function (c, i) {
          var id = c.room.id, pick = v.room === id, hot = (s.over && s.over.room === id) || (carry && carry.over === id), was = x.rise[id] || 0, out = c.back ? -1 : 1;
          was = x.rise[id] = was + ((pick ? 0.16 : hot ? 0.07 : 0) - was) * e;
          push(); move(0, 0.1 + was, 0); size(1, Math.max(0.01, bounce(clamp(o * 1.25 - i * 0.03, 0, 1))), 1);
          c.tiles.forEach(function (r) { push(); move(r.x, 0, r.z); draw(c.tiles.length > 1 ? box(r.w / 2, 0.03, r.d / 2, 0.004) : box(r.w / 2 - 0.03, 0.03, r.d / 2 - 0.03, 0.028), c.room.state ? STATE[c.room.state] : GROUND[c.room.kind], pick ? [0.4, 0, 0.3 + 0.15 * sin(t * 5), 0] : MATTE); pop(); });
          c.walls.forEach(function (w) { block(w.x, 0.15, w.z, w.flat ? w.half : 0.02, 0.14, w.flat ? 0.02 : w.half, C.white, MATTE, 0.018); });
          move(c.x, 0, c.z);
          move(0, 0.03, 0);
          if (c.room.state) furnish(c, t, i); else decorate(c, t);
          if (pick) { push(); move(0, 0.6 + sin(t * 3.5) * 0.05, 0); ry(t * 2); size(0.12); draw(shape.star, C.sun, GLOW); pop(); }
          pop();
          if (s.cells && c.room.state) drawFolk(s, c, t, x, e, was);
        });
        if (pl.plain && !pl.areas.length && !cells.some(function (c) { return c.z - c.d / 2 < -0.1; })) {                          // the back is a landing until more rooms are added
          push(); move(0, 0.08, 0); size(1, Math.max(0.01, smooth(o)), 1);
          for (i = 0; i < 5; i++) block(-1.35 + i * 0.16, 0.04 + i * 0.035, -0.75, 0.08, 0.04 + i * 0.035, 0.28, C.sky);
          plant(1.4, -0.8, 1); plant(0.2, -0.85, 0.8);
          if (!cells.length) {
            push(); move(0, 0.03, 0.4); draw(box(1.2, 0.03, 0.5, 0.03), C.white, MATTE);
            move(0, 0.32 + sin(t * 2.5) * 0.05, 0); ry(t * 0.8); block(0, 0, 0, 0.19, 0.05, 0.05, C.tang, GLOSS, 0.04); block(0, 0, 0, 0.05, 0.19, 0.05, C.tang, GLOSS, 0.04); pop();
          }
          pop();
        }
      }
      pop();
    }
    push();
    if (piece(3)) {                                       // roof with a water tank and a flag
      var under = plan(v.floors[2]), big = under.big, tx = Math.min(1.2, big.w / 2 - 0.2), tz = Math.min(0.4, big.d / 2 - 0.2);
      under.slabs.forEach(function (r) { block(r.x, 0.03, r.z, r.w / 2 + 0.16, 0.05, r.d / 2 + 0.16, C.brown, MATTE, 0.04); });
      under.top.forEach(function (w) { block(w.x, 0.14, w.z, w.flat ? w.half : 0.04, 0.07, w.flat ? 0.04 : w.half, C.cream); });
      push(); move(big.x, 0, big.z);
      if (big.w > 1.3 && big.d > 0.9) block(-tx + 0.1, 0.32, -tz, 0.34, 0.24, 0.3, C.cobalt, GLOSS, 0.12);
      push(); move(tx, 0.45, tz); size(0.7, 0.4, 0.7); draw(shape.rod, C.brown); pop();
      for (i = 0; i < 6; i++) block(tx + 0.08 + i * 0.085, 0.74 + sin(t * 5 - i * 0.9) * 0.02 * i, tz + sin(t * 4 - i) * 0.018 * i, 0.05, 0.1, 0.015, C.lime, GLOSS, 0.012);
      pop();
    }
    pop();
  }
  function tank() {                                       // where the water tank stands, for whoever lives in it
    var g = site(rooms()), big = plan(rooms().floors[2]).big; if (big.w <= 1.3 || big.d <= 0.9) return null;
    return { x: big.x - Math.min(1.2, big.w / 2 - 0.2) + 0.1 - g.x, z: big.z - Math.min(0.4, big.d / 2 - 0.2) - g.front, y: 3 * TALL + 0.3 + raised[2] * 3 };
  }
  function flagTop() { var g = site(rooms()), big = plan(rooms().floors[2]).big; return { x: big.x + Math.min(1.2, big.w / 2 - 0.2) - g.x, z: big.z + Math.min(0.4, big.d / 2 - 0.2) - g.front, y: 3 * TALL + 0.85 + raised[2] * 3 }; }
  // Where to look: the whole building, one floor, or one room
  function aimAt(s) {
    var v = rooms(), r = s.rect, at = v.on ? +v.floor : 0, e = 1 - Math.exp(-5 * s.dt), phone = s.w < 560, px = 4.49 / Math.max(1, s.h);
    var look = s.look || (s.look = { yaw: -0.5 }), room = v.room && s.cells && s.cells.filter(function (c) { return c.room.id === v.room; })[0];
    var b = v.on && r && r.w > 40 ? r : { x: s.w * (phone ? 0.52 : 0.6), y: s.h * 0.1, w: s.w * (phone ? 0.46 : 0.36), h: s.h * 0.8 };
    var g = site(v), open = at && plan(v.floors[at - 1]), over = open ? Math.max(1, (open.x1 - open.x0) / 3.6, (open.z1 - open.z0) / 2.6) : Math.max(1.06, Math.hypot(g.w, g.d) / 2.78);       // a larger building needs a wider view
    var mx = open ? (open.x0 + open.x1) / 2 : 0, mz = open ? (open.z0 + open.z1) / 2 : 0;
    var want = at ? { x: room ? mx + (room.x - mx) * 0.7 : mx, y: (at - 1) * TALL + 0.15, z: room ? mz + (room.z - mz) * 0.5 : mz, tilt: 0.86, fit: Math.min(b.w / 4.4, b.h / 4) * px * (room ? 1.3 : 1) / over }
      : { x: g.x, y: 1.2, z: g.z + 0.35, tilt: 0.38, fit: Math.min(b.w / 5, b.h / 4.7) * px / over };
    if ((at || v.planning) && s.close && s.leave) s.leave();
    if (s.close) {                                        // down among the neighbours: dragging walks along
      var yard = s.close === 'garden', wide = Math.max(0, g.w - 1.2); s.walk = clamp(s.walk || 0, -wide, wide);
      want.x = g.x + s.walk; want.y = 0.42; want.z = yard ? g.z - g.d - 0.8 : g.front + 2.5; want.tilt = 0.44; want.fit = Math.min(b.w / 2.3, b.h / 2.2) * px;
    }
    if (v.planning) want.fit = 0;                         // makes way for the drawing board
    want.cx = (b.x + b.w / 2) / s.w * 2 - 1; want.cy = 1 - (b.y + b.h / 2) / s.h * 2;
    Object.keys(want).forEach(function (k) { look[k] = look[k] === undefined || s.born < 0 ? want[k] : look[k] + (want[k] - look[k]) * e; });
    if (s.close) { var face = yard ? PI : 0; look.yaw += s.yaw; s.yaw = s.vel = 0; look.yaw += Math.atan2(sin(face - look.yaw), cos(face - look.yaw)) * e; s.mode = at; return look; }
    if (at) {                                             // an open floor faces you and only sways
      if (s.mode !== at) { look.yaw = Math.atan2(sin(look.yaw + s.yaw), cos(look.yaw + s.yaw)); s.yaw = s.vel = 0; }
      look.yaw += (sin(s.t * 0.6) * 0.07 - 0.3 - look.yaw) * e;
    } else if (!s.over && !grab && !(toys && toys.focus)) look.yaw += s.dt * 0.22;          // the whole building turns slowly
    s.mode = at;
    return look;
  }

  // ── The models ─────────────────────────────────────────────────────────────
  // s.t seconds, s.tap seconds since the last tap (large when idle)
  function goldCoin(r) { push(); size(r); draw(shape.coin, C.gold, METAL); push(); rx(PI / 2); move(0, 0, 0.14); draw(shape.thin, C.amber, METAL); move(0, 0, -0.28); draw(shape.thin, C.amber, METAL); pop(); pop(); }
  // ground, grass and hill colours of the town, by page
  var TOWN = { dashboard: ['b8f15f', '8fd032', '6fb32a'], grid: ['2f54ff', '5f7bff', '3d5cf0'], rents: ['3fd8c6', '26c2b0', '17a594'], account: ['a98bff', '9273f5', '7a58e0'], tenants: ['ff6b3a', 'ff8a5e', 'e0521f'], hotel: ['ff9fc6', 'fb85b4', 'e8629a'], governance: ['ffd034', 'f3bb0c', 'dd9f00'] };
  Object.keys(TOWN).forEach(function (k) { TOWN[k] = TOWN[k].map(rgb); });
  // The models on the other pages have feelings too
  function moodOf(s) {
    var v = Math.abs(s.vel), aim = s.aim.join();
    if (aim !== s.aimed) { s.aimed = aim; s.seen = s.t; }
    if (v > 11) { s.giddy = s.t + 2.4; if (v > 15 && toys) toys.find('coin'); }
    if (s.giddy > s.t) return 'dizzy';
    if (s.tugging) return Math.abs(s.tug || 0) > 0.28 ? 'strain' : 'wow';
    if (s.tap < 1.9) return ['wow', 'happy', 'love', 'cool', 'mad'][(s.pokes || 0) % 5];
    return v > 2.5 ? 'wow' : s.t - (s.seen || 0) > 25 ? 'sleepy' : 'calm';
  }
  function gaze(s) { return [s.aim[0], -s.aim[1]]; }
  function smile(s, r, gap, z, o) { if (!toys) return; push(); upright(); move(0, 0, z); toys.face(moodOf(s), r, gap, gaze(s), s.t, o); pop(); }
  var SCENES = {
    dashboard: { field: C.lime, tilt: 0.2, floor: -1.75, bits: [C.limeD, C.white, C.sun], draw: function (s) {
      var t = s.t, k = 1 + 0.12 * Math.exp(-s.tap * 3) * sin(s.tap * 16), fast = 5 * Math.exp(-s.tap * 1.4);
      s.extra = (s.extra || 0) + fast * s.dt;
      var a = t * 0.55 + s.extra;
      size(k);
      push(); rx(a * 0.9); ry(0.5); draw(shape.ring1, C.green, GLOSS); push(); move(1.42, 0, 0); size(0.21); draw(shape.ball, C.tang); smile(s, 0.27, 0.36, 0.95, { seed: 1 }); pop(); pop();
      push(); ry(a * 1.15); rx(0.7); draw(shape.ring2, C.white, GLOSS); push(); move(0, 1.1, 0); size(0.2); draw(shape.ball, C.cobalt); smile(s, 0.27, 0.36, 0.95, { seed: 2, col: C.white }); pop(); pop();
      push(); rx(-a * 1.4 + 0.8); rz(0.6); draw(shape.ring3, C.limeD, GLOSS); push(); move(-0.8, 0, 0); size(0.17); draw(shape.ball, C.rose); smile(s, 0.27, 0.36, 0.95, { seed: 3 }); pop(); pop();
      ry(a * 1.8); rz(0.2); rx(PI / 2); goldCoin(0.5);
    } },

    grid: { field: C.cobalt, tilt: 0.16, floor: -1.5, sway: 0.5, bits: [C.sky, C.white, C.lime], draw: function (s) {
      var rods = 5, per = 7, cols = [C.lime, C.tang, C.sun, C.rose, C.white], b = s.beads || (s.beads = { n: [5, 2, 6, 3, 4], x: [], v: [], next: 1 });
      if (s.t > b.next || s.tapped) {                     // it keeps counting; a tap shuffles every rod
        b.next = s.t + 0.7 + Math.random() * 0.7;
        b.last = ((b.last || 0) + 1 + (Math.random() * 3 | 0)) % rods;
        for (var q = 0; q < rods; q++) if (s.tapped || q === b.last) b.n[q] = Math.random() * (per + 1) | 0;
      }
      push(); move(0, 1.2, 0); draw(box(1.62, 0.1, 0.16, 0.09), C.white); move(0, -2.4, 0); draw(box(1.62, 0.1, 0.16, 0.09), C.white); pop();
      push(); move(-1.55, 0, 0); draw(box(0.1, 1.3, 0.16, 0.09), C.white); move(3.1, 0, 0); draw(box(0.1, 1.3, 0.16, 0.09), C.white); pop();
      if (toys) { push(); move(0, 1.3, 0.17); toys.face(moodOf(s), 0.12, 0.17, gaze(s), s.t, { mute: true }); pop(); }
      for (var r = 0; r < rods; r++) {
        var y = 0.88 - r * 0.44;
        push(); move(0, y, 0); rz(PI / 2); size(1, 1.5, 1); draw(shape.rod, C.sky, METAL); pop();
        for (var i = 0; i < per; i++) {
          var id = r * per + i, to = i < b.n[r] ? -1.27 + i * 0.29 : 1.27 - (per - 1 - i) * 0.29;
          if (b.x[id] === undefined) { b.x[id] = to; b.v[id] = 0; }
          var late = 1 - 0.07 * (i < b.n[r] ? i : per - i);
          for (var st = Math.ceil(s.dt / 0.017), h = s.dt / st; st-- > 0;) { b.v[id] += (to - b.x[id]) * 130 * late * h; b.v[id] *= Math.exp(-13 * h); b.x[id] += b.v[id] * h; }
          push(); move(b.x[id], y, 0); rz(PI / 2); ry(b.x[id] * 4); draw(shape.bead, cols[r]); pop();
        }
      }
    } },

    tenants: { field: C.tang, explore: true, bits: [C.sun, C.cream, C.rose], draw: drawBuilding },

    hotel: { field: C.rose, tilt: 0.1, floor: -1.65, sway: 0.42, bits: [C.cream, C.white, C.moon], draw: function (s) {
      var t = s.t;
      push(); move(-0.1, 0.1 + sin(t * 0.9) * 0.07, 0); rz(0.35 + sin(t * 0.7) * 0.09 + 0.5 * Math.exp(-s.tap * 2.2) * sin(s.tap * 9)); size(1.22); draw(shape.moon, C.moon, [0.55, 0, 0.06, 0]); push(); move(-0.86, 0.04, 0); smile(s, 0.1, 0.14, 0.52, { seed: 1 }); pop(); pop();
      [[0.55, 0.75, 0.2, 0.3, C.white], [1.25, 0.15, -0.5, 0.2, C.sun], [0.2, 0.05, 0.35, 0.17, C.pink], [-1.55, 0.95, -0.4, 0.2, C.white], [1.05, 1.25, -0.6, 0.15, C.moon]].forEach(function (a, i) {
        push(); move(a[0], a[1] + sin(t * 1.3 + i * 1.7) * 0.1, a[2]); ry(t * (0.8 + i * 0.13) + 4 * smooth(s.tap / 1.2) * PI); rz(sin(t + i) * 0.25); size(a[3] * (1 + 0.14 * sin(t * 2.6 + i * 2))); draw(shape.star, a[4], [0.2, 0, 0.12, 0]); pop();
      });
      // The bell rings by itself now and then, and when tapped
      var d = s.tap < 1.8 ? s.tap : (t + 2) % 6, hit = d < 0.16 ? sin(d / 0.16 * PI) : 0, shake = 0.1 * Math.exp(-d * 4) * sin(d * 46);
      push(); move(0.82, -1.18, 0.75); rz(shake);
      push(); size(0.6, 0.22, 0.6); draw(shape.button, C.wine); pop();
      push(); move(0, 0.07, 0); size(0.5, 0.44, 0.5); draw(shape.dome, C.gold, METAL); pop();
      push(); move(0, 0.27, 0); smile(s, 0.075, 0.12, 0.48, { seed: 4 }); pop();
      push(); move(0, 0.56 - hit * 0.07, 0); size(0.1, 0.16, 0.1); draw(shape.button, C.wine); pop();
      for (var i = 0; i < 2; i++) { var e = d - i * 0.22; if (e > 0.02 && e < 0.9) { push(); move(0, 0.35, 0); rx(PI / 2); size(0.5 + e * 0.95, 0.5 + e * 0.95, 1.1 * (1 - e / 0.9)); draw(shape.wave, C.white, GLOW, true); pop(); } }
      pop();
    } },

    governance: { field: C.sun, tilt: 0.14, floor: -1.5, sway: 0.62, bits: [C.cream, C.white, C.lime], draw: function (s) {
      var t = s.t, open = 0.5 + 0.5 * sin(t * 0.75 - 0.6), kick = Math.exp(-s.tap * 2) * sin(s.tap * 8) * 0.5;
      [[shape.arch1, C.ink], [shape.arch2, C.tang], [shape.arch3, C.white], [shape.arch4, C.cobalt]].forEach(function (a, i) {
        push(); move(0, -0.2 + 0.07 * sin(t * 1.4 - i * 0.8), (i - 1.5) * (0.14 + 0.4 * open + kick)); draw(a[0], a[1]);
        if (toys) { move(0, [1.2, 0.9, 0.62, 0.37][i], 0.2); toys.face(i === Math.floor(t / 3) % 4 && moodOf(s) === 'calm' ? 'happy' : moodOf(s), 0.085 - i * 0.008, 0.12 - i * 0.014, gaze(s), t, { mute: true, seed: i * 1.3 }); }
        pop();
      });
      push(); move(0, 0.05 + sin(t * 1.4) * 0.12, 1.15 * open + 0.35 + kick); ry(t * 1.5); rx(PI / 2); goldCoin(0.24); pop();
      push(); move(0, -1.45, 0); draw(box(1.5, 0.05, 1.1, 0.04), C.amber, MATTE); pop();
    } },

    rents: { field: rgb('3fd8c6'), tilt: 0.12, floor: -1.7, sway: 0.5, bits: [rgb('a8f2e8'), C.white, C.sun], draw: function (s) {
      var t = s.t, jingle = Math.exp(-s.tap * 1.5) * sin(s.tap * 13) * 0.5;
      move(0, 0.2, 0);
      push(); move(0, 0.95, 0); rz(jingle * 0.4); size(0.62); draw(shape.ring2, C.white, METAL); pop();
      [[C.sun, -0.52, 0.95], [C.tang, 0.04, 1.12], [C.cobalt, 0.56, 0.9]].forEach(function (k, i) {
        push(); move(k[1] * 0.35, 0.36, (i - 1) * 0.2); size(k[2]);
        rz(k[1] * 0.75 + sin(t * 1.5 + i * 1.3) * 0.1 + jingle * (i - 1.4)); ry(sin(t * 0.9 + i * 2) * 0.55 + jingle);
        push(); move(0, -0.34, 0); size(0.46); draw(shape.ring3, k[0]); size(0.72); draw(shape.ball, C.white); smile(s, 0.24, 0.33, 0.95, { seed: i * 2 }); pop();
        push(); move(0, -1.2, 0); draw(box(0.085, 0.52, 0.07, 0.05), k[0]); pop();
        push(); move(0.15, -1.6, 0); draw(box(0.15, 0.06, 0.06, 0.04), k[0]); move(-0.03, 0.22, 0); draw(box(0.12, 0.06, 0.06, 0.04), k[0]); pop();
        pop();
      });
      push(); move(0.95, -0.9 + sin(t * 1.4) * 0.09, 0.5); ry(t * 1.6); rx(PI / 2); goldCoin(0.27); pop();
    } },

    // A pig that eats the building's money: every tap feeds it, and a full pig shakes it all out
    account: { field: rgb('a98bff'), tilt: 0.14, floor: -1.6, sway: 0.5, bits: [rgb('d9ccff'), C.white, C.sun], draw: function (s) {
      var t = s.t, i, f, fed = s.fed || 0;
      if (s.tapped) { if (fed >= 7) { s.spill = t; s.fed = 0; } else s.fed = fed + 1; }
      s.fat = (s.fat || 0) + ((s.fed || 0) - (s.fat || 0)) * Math.min(1, s.dt * 5);
      var out = s.spill === undefined ? 99 : t - s.spill, fat = 1 + s.fat * 0.035, hop = out < 1.6 ? Math.abs(sin(out * 12)) * 0.3 : Math.exp(-s.tap * 3) * Math.abs(sin(s.tap * 9)) * 0.22;
      move(0, -0.1 + hop + sin(t * 1.5) * 0.03, 0); ry(-0.75 + sin(t * 0.5) * 0.18); rz(out < 1.6 ? sin(out * 30) * 0.16 : 0);
      push(); size(1.12 * fat, 0.95 * fat, 0.95 * fat); draw(shape.ball, C.pink); pop();
      for (i = -1; i <= 1; i += 2) {
        for (f = -1; f <= 1; f += 2) { push(); move(i * 0.55, -0.9 * fat, f * 0.42); draw(box(0.17, 0.26, 0.17, 0.12), C.rose); pop(); }
        push(); move(0.62 * fat, 0.8 * fat, i * 0.46); rx(i * 0.35 + sin(t * 2 + i) * 0.08); rz(-0.35); draw(box(0.2, 0.2, 0.07, 0.06), C.rose); pop();
      }
      push(); move(1.12 * fat, -0.05, 0); ry(PI / 2); draw(box(0.34, 0.26, 0.14, 0.13), C.rose); for (i = -1; i <= 1; i += 2) { push(); move(i * 0.13, 0, 0.13); size(0.055, 0.085, 0.04); draw(shape.ball, C.wine); pop(); } pop();
      push(); move(0.97 * fat, 0.4 * fat, 0); ry(PI / 2); rx(-0.35); if (toys) toys.face(moodOf(s), 0.15, 0.24, gaze(s), t, { mute: true }); pop();
      push(); move(-1.12 * fat, 0.12, 0); rz(sin(t * 5) * 0.25); for (i = 0; i < 3; i++) { push(); move(-0.07 * i, 0.09 * i, sin(i * 2) * 0.06); size(0.085); draw(shape.ball, C.rose); pop(); } pop();
      push(); move(0, 0.94 * fat, 0); draw(box(0.34, 0.03, 0.06, 0.025), C.wine, MATTE); pop();
      var drop = s.tap < 0.55 && out > 1.6 ? s.tap / 0.55 : t % 5 < 0.8 && out > 2.4 ? t % 5 / 0.8 : -1;
      if (drop >= 0) { push(); move(0, 0.95 * fat + (1 - drop * drop) * 1.1, 0); size(1 - 0.5 * drop); goldCoin(0.24); pop(); }
      if (out < 1.8) for (i = 0; i < 9; i++) { var a = i * 0.7, r = out * (1 + (i % 3) * 0.4); push(); move(cos(a) * r, 0.95 + out * 3.4 - out * out * 3.4, sin(a) * r * 0.7); rx(out * 7 + i); size(Math.max(0.01, 1 - out / 1.8)); goldCoin(0.2); pop(); }
    } },

    // The town at the end of every page. It takes the colour of the page it is on
    world: { field: C.lime, tilt: 0.16, small: true, town: true, draw: function (s) {
      var t = s.t, dark = root.classList.contains('dark-theme'), tone = TOWN[active ? active.name : 'dashboard'] || TOWN.dashboard, i, hop = Math.exp(-s.tap * 1.6) * Math.abs(sin(s.tap * 8)), wide = s.wide || 8;
      s.def.field = tone[0];
      move(0, -1.5, 0);
      push(); move(0, -1.02, 0); size(1, 1, 0.62); draw(box(11, 1, 3.2, 0.5), tone[1], MATTE); pop();
      push(); move(-5.4, -1.25, -1.6); size(3.6, 2.3, 1.5); draw(shape.ball, tone[2], MATTE); pop();
      push(); move(4.9, -1.45, -1.7); size(4.4, 2.8, 1.5); draw(shape.ball, tone[2], MATTE); pop();
      push(); move(0, 0.001, 1.0); draw(box(11, 0.02, 0.3, 0.018), C.cream, MATTE); pop();                    // road
      // sky: sun by day, moon by night, and clouds
      push(); move(-wide * 0.42, 2.75 + sin(t * 0.5) * 0.08, -2.2); if (dark) { rz(0.4); size(0.52); draw(shape.moon, C.moon, [0.5, 0, 0.35, 0], true); } else { size(0.5); draw(shape.ball, C.sun, GLOW, true); smile(s, 0.17, 0.26, 0.97); } pop();
      for (i = 0; i < 4; i++) {
        var cx = ((i * 0.27 + t * 0.011 * (1 + i * 0.22)) % 1) * wide * 2.5 - wide * 1.25;
        push(); move(cx, 2.35 + (i % 3) * 0.34, -1.9); size(0.8 + (i % 2) * 0.25);
        [[0, 0, 0.26], [0.27, -0.04, 0.19], [-0.27, -0.05, 0.2], [0.08, 0.14, 0.2]].forEach(function (c) { push(); move(c[0], c[1], 0); size(c[2], c[2] * 0.8, c[2]); draw(shape.ball, dark ? C.sky : C.white, MATTE, true); pop(); }); smile(s, 0.045, 0.07, 0.27, { seed: i * 1.9 }); pop();
      }
      // the church, with a bell that swings
      push(); move(-1.55, hop * 0.3, 0); ry(0.32 + sin(t * 0.4) * 0.06);
      block(0.35, 0.5, 0, 0.75, 0.5, 0.48, C.white, MATTE, 0.04);
      for (i = -1; i <= 1; i += 2) { push(); move(0.4, 1.17, i * 0.28); rx(i * 0.75); draw(box(0.84, 0.05, 0.44, 0.04), C.cobalt); pop(); block(0.35, 0.5, i * 0.49, 0.1, 0.2, 0.02, C.sun, GLOW, 0.018); block(0.8, 0.5, i * 0.49, 0.1, 0.2, 0.02, C.sun, GLOW, 0.018); }
      block(-0.55, 0.85, 0, 0.32, 0.85, 0.32, C.cream, MATTE, 0.04);
      block(-0.55, 0.28, 0.33, 0.13, 0.26, 0.02, C.tang, GLOSS, 0.018); block(-0.55, 1.32, 0.32, 0.17, 0.2, 0.015, C.ink, MATTE, 0.014);
      push(); move(-0.55, 1.42, 0.36); rz(sin(t * 2.4) * 0.3 + hop * sin(s.tap * 14)); move(0, -0.2, 0); size(0.12, 0.15, 0.12); draw(shape.dome, C.gold, METAL); pop();
      block(-0.55, 1.75, 0, 0.38, 0.05, 0.38, C.cobalt); block(-0.55, 1.88, 0, 0.24, 0.1, 0.24, C.cobalt); block(-0.55, 2.02, 0, 0.12, 0.08, 0.12, C.cobalt);
      block(-0.55, 2.28, 0, 0.03, 0.2, 0.03, C.gold, METAL, 0.02); block(-0.55, 2.33, 0, 0.11, 0.03, 0.03, C.gold, METAL, 0.02);
      pop();
      // the building: ground floor of shops and two floors above
      push(); move(1.7, 0, -0.1); ry(-0.3 + sin(t * 0.4 + 1) * 0.05);
      for (var f = 0; f < 3; f++) {
        push(); move(0, hop * 0.25 * (f + 1), 0);
        block(0, 0.3 + f * 0.6, 0, 0.95, 0.27, 0.55, f === 1 ? C.white : C.cream, MATTE, 0.03); block(0, 0.585 + f * 0.6, 0, 1, 0.035, 0.6, C.brown, MATTE, 0.03);
        for (i = 0; i < 4; i++) { var lit = sin(t * 0.6 + i * 2.1 + f * 1.4) > -0.2; if (f) block(-0.66 + i * 0.44, 0.3 + f * 0.6, 0.55, 0.12, 0.14, 0.02, lit ? C.sun : C.cobalt, lit ? GLOW : GLOSS, 0.018); else { push(); move(-0.66 + i * 0.44, 0.44, 0.65); rx(0.6); draw(box(0.2, 0.025, 0.15, 0.02), i % 2 ? C.white : C.pink); pop(); } }
        pop();
      }
      pop();
      // trees and small houses further along
      [[-3.1, 0.35, 1], [-0.05, -0.5, 0.85], [0.35, 0.45, 0.7], [3.15, 0.35, 1.05], [-4.3, -0.2, 1.3], [4.25, -0.35, 1.25], [-6.6, 0.2, 1.1], [6.9, 0.3, 1.2], [-8.1, -0.2, 1.3], [8.4, -0.2, 1.1]].forEach(function (p, n) {
        if (Math.abs(p[0]) > wide + 1) return;
        push(); move(p[0], 0, p[1]); rz(sin(t * 1.1 + n) * 0.04); size(p[2] * (1 + hop * 0.2));
        block(0, 0.2, 0, 0.05, 0.22, 0.05, C.brown); move(0, 0.62, 0); size(0.3, 0.38, 0.3); draw(shape.ball, n % 3 ? LEAF : C.limeD, MATTE); pop();
      });
      [[-5.4, C.pink], [5.6, C.sky], [7.7, C.tang], [-7.3, C.sun]].forEach(function (p) {
        if (Math.abs(p[0]) > wide + 1) return;
        push(); move(p[0], 0, 0); block(0, 0.3, 0, 0.4, 0.3, 0.35, C.white, MATTE, 0.03);
        for (i = -1; i <= 1; i += 2) { push(); move(i * 0.22, 0.72, 0); rz(-i * 0.72); draw(box(0.34, 0.045, 0.45, 0.035), p[1]); pop(); }
        block(0, 0.2, 0.36, 0.09, 0.19, 0.015, p[1], GLOSS, 0.014); pop();
      });
      // people on the road and a little van
      for (i = 0; i < 6; i++) {
        var way = i % 2 ? 1 : -1, px = (((i * 0.171 + t * 0.016 * (1 + (i % 3) * 0.3)) % 1) * 2 - 1) * (wide + 0.8) * way;
        push(); move(px, 0.03 + hop * 0.3, 1.0 + way * 0.14); size(1.15); person(0, 0, PEOPLE[i], t * 1.6 + i); pop();
      }
      push(); move(((t * 0.05 + 0.3) % 1 * 2 - 1) * (wide + 1.6), 0.03 + Math.abs(sin(t * 9)) * 0.008, 1.0);
      block(0, 0.24, 0, 0.36, 0.17, 0.17, C.tang, GLOSS, 0.06); block(0.22, 0.29, 0, 0.15, 0.08, 0.175, C.sky, GLOSS, 0.03);
      for (i = -1; i <= 1; i += 2) for (f = -1; f <= 1; f += 2) { push(); move(i * 0.21, 0.08, f * 0.16); rx(PI / 2); size(0.08, 0.2, 0.08); draw(shape.coin, C.ink); pop(); }
      pop();
    } },

    // Small models for the three Overview figures
    coins: { field: C.sun, tilt: 0.42, small: true, turn: 0.5, draw: function (s) {
      var t = s.t, d = s.tap < 2 ? s.tap : (t + 1) % 4.2, up = d < 1.1 ? 4 * (d / 1.1) * (1 - d / 1.1) : 0;
      size(0.86); move(0, -0.42, 0);
      for (var i = 0; i < 4; i++) { push(); move(sin(i * 2.4) * 0.1, -0.95 + i * 0.36, cos(i * 1.9) * 0.1); ry(i); goldCoin(1); pop(); }
      push(); move(0, 0.5 + up * 0.85, 0); rx(d < 1.1 ? smooth(d / 1.1) * TAU : 0); goldCoin(1); pop();
      push(); move(0, 0.86 + up * 0.85, 0); smile(s, 0.2, 0.26, 0.5); pop();
    } },
    house: { field: C.sky, tilt: 0.28, small: true, turn: 0.7, draw: function (s) {
      var hop = Math.abs(sin(clamp(s.tap < 2 ? s.tap * 3 : ((s.t + 2) % 5) * 3, 0, PI))) * 0.25;
      move(0, -0.35 + hop, 0);
      draw(box(0.85, 0.62, 0.75, 0.1), C.white, MATTE);
      for (var d = -1; d <= 1; d += 2) {
        push(); move(d * 0.5, 0.88, 0); rz(-d * 0.72); draw(box(0.74, 0.1, 0.95, 0.07), C.cobalt); pop();
        push(); ry(d > 0 ? 0 : PI); move(0, 0, 0.75);
        push(); move(0.3, -0.2, 0); draw(box(0.19, 0.4, 0.04, 0.04), C.tang); pop();
        push(); move(-0.35, 0.05, 0); draw(box(0.22, 0.22, 0.04, 0.04), C.sun, [0.2, 0, 0.35 + 0.3 * sin(s.t * 2), 0]); pop();
        push(); move(0, 0.72, -0.12); draw(box(0.45, 0.22, 0.08, 0.05), C.white, MATTE); if (toys) { move(0, 0.08, 0.09); toys.face(moodOf(s), 0.1, 0.14, gaze(s), s.t, { drop: 1.6 }); } pop();
        pop();
      }
      push(); move(0.5, 1.15, -0.35); draw(box(0.13, 0.34, 0.13, 0.04), C.pink); pop();
      for (var i = 0; i < 3; i++) { var e = (s.t * 0.45 + i / 3) % 1; push(); move(0.5 + e * 0.25, 1.55 + e * 0.75, -0.35); size(0.05 + 0.13 * sin(e * PI)); draw(shape.ball, C.white, MATTE, true); pop(); }
    } },
    bill: { field: C.tang, tilt: 0.12, small: true, sway: 0.55, draw: function (s) {
      var t = s.t;
      rz(0.12 + sin(t * 0.9) * 0.08); move(0, sin(t * 1.5) * 0.08, 0);
      draw(shape.paper, C.white, MATTE);
      for (var i = 0; i < 5; i++) {
        var y = 0.8 - i * 0.36, long = [0.42, 0.3, 0.46, 0.34, 0.25][i] * (0.35 + 0.65 * smooth(((t * 0.5 - i * 0.12) % 2.6 + 2.6) % 2.6 * 1.6));
        push(); move(-0.46 + long, y, 0.16 * sin(y * 2.4) + 0.05); rx(-0.34 * cos(y * 2.4)); draw(box(1, 0.06, 0.03, 0.03), i === 4 ? C.tang : C.brown); var m = list[list.length - 1].M; m[0] *= long; m[1] *= long; m[2] *= long; pop();
      }
      if (toys) { push(); move(-0.1, -0.86, 0.16 * sin(-0.86 * 2.4) + 0.06); toys.face(moodOf(s), 0.11, 0.17, gaze(s), t); pop(); }
      push(); move(0.62, -0.75 - 0.14 * Math.abs(sin(t * 2.2)), 0.55); ry(sin(t) * 0.5); push(); move(0, 0.18, 0); draw(box(0.11, 0.34, 0.11, 0.06), C.tang); pop();
      for (var d = -1; d <= 1; d += 2) { push(); move(d * 0.14, -0.08, 0); rz(-d * 0.78); draw(box(0.1, 0.28, 0.11, 0.06), C.tang); pop(); }
      pop();
    } }
  };

  // ── Where models stand ─────────────────────────────────────────────────────
  var stages = [], scale = Math.min(window.devicePixelRatio || 1, 2.5), full = scale;
  function stage(name, host, target) {
    var s = { name: name, def: SCENES[name], host: host, out: target, ctx: target === canvas ? null : target.getContext('2d'), t: Math.random() * 3, dt: 0, tap: 99, yaw: 0, vel: 0, lean: [0, 0], aim: [0, 0], born: 0, on: false, w: 0, h: 0 };
    s.bits = [];
    if (s.def.bits) for (var i = 0; i < 16; i++) s.bits.push({ x: Math.random(), y: Math.random(), z: Math.random(), s: 0.05 + Math.random() * 0.11, a: Math.random() * 9, v: 0.4 + Math.random(), c: s.def.bits[i % s.def.bits.length], m: [shape.ball, shape.coin, shape.star][i % 3] });
    measure(s);
    if (window.ResizeObserver) new ResizeObserver(function () { measure(s); }).observe(s.ctx ? target : host);
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { s.on = e[e.length - 1].isIntersecting; wake(); }, { root: viewport, rootMargin: '40px' }).observe(s.ctx ? target : host); else s.on = true;
    stages.push(s);
    return s;
  }
  function measure(s) {
    var b = s.ctx ? s.out : s.host, v = s.def.explore && b.querySelector('.bx-view');
    s.w = b.clientWidth; s.h = b.clientHeight;
    if (v) { var a = b.getBoundingClientRect(), c = v.getBoundingClientRect(), k = a.width / (b.offsetWidth || 1) || 1; s.rect = { x: (c.left - a.left) / k, y: (c.top - a.top) / k, w: c.width / k, h: c.height / k }; }
    wake();
  }

  var heads = {}, active = null;
  Array.prototype.forEach.call(document.querySelectorAll('.view-pane'), function (pane) {
    var name = pane.id.replace('view-', ''), band = pane.querySelector('.band');
    if (!band || !SCENES[name]) return;
    var s = heads[pane.id] = stage(name, band, canvas), drag = null;
    band.addEventListener('pointerdown', function (e) { if (!s.def.play && !e.target.closest('button, select, input, label, a, .bx-plan, .bx-card')) { drag = { x: e.clientX, from: e.clientX, far: 0 }; s.far = 0; s.tugging = !s.def.explore; } });
    window.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x; drag.x = e.clientX; drag.far += Math.abs(dx); s.far = drag.far;
      if (s.close) { s.walk = (s.walk || 0) - dx / (s.ray.k / 8.98 * s.h) * (s.close === 'garden' ? -1 : 1); return; }
      s.yaw += dx * 0.011; s.vel = dx * 0.6; s.tugTo = clamp((e.clientX - drag.from) / 420, -1, 1);
    }, { passive: true });
    ['pointerup', 'pointercancel'].forEach(function (n) { window.addEventListener(n, function () { if (drag) { s.tugging = false; s.tugTo = 0; } drag = null; }); });
    band.addEventListener('pointermove', function (e) { var r = band.getBoundingClientRect(); s.aim = [(e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1]; }, { passive: true });
    band.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') s.aim = [0, 0]; });
    band.addEventListener('click', function (e) {
      if (s.def.play) return;
      if (e.target.closest('button, select, input, label, a, .bx-plan, .bx-card')) return;
      if (toys) toys.touched = performance.now();
      var at = band.getBoundingClientRect();
      if ((s.far || 0) < 9 && popBit(s, e.clientX - at.left, e.clientY - at.top)) return;
      if (s.def.explore && rooms().on) {                  // a drag turns the building, a tap opens what is under it
        if (s.far > 8) return;
        var r = band.getBoundingClientRect(), h = hit(s, e.clientX - r.left, e.clientY - r.top);
        if (h) { choose(h); return; }
      }
      poke(s);
    });
  });
  [['metric-sunday-collections', 'coins'], ['metric-estate-yield', 'house'], ['metric-operating-losses', 'bill']].forEach(function (a) {
    var el = document.getElementById(a[0]), card = el && el.closest('.telemetry-card');
    if (!card) return;
    var c = document.createElement('canvas');
    c.className = 'mini-3d'; c.setAttribute('aria-hidden', 'true');
    card.appendChild(c);
    var s = stage(a[1], card, c);
    card.addEventListener('pointerenter', function () { poke(s); s.vel += 5; });
    card.addEventListener('click', function () { poke(s); s.vel += 9; });
  });
  var town = document.getElementById('world');
  if (town) { var townStage = stage('world', town, town.querySelector('canvas')); town.addEventListener('click', function () { if (toys) { toys.touched = performance.now(); toys.find('town'); } poke(townStage); }); }
  function poke(s) { s.tap = 0; s.tapped = true; s.pokes = (s.pokes || 0) + 1; }
  var popped = 0;
  function popBit(s, x, y) {                              // the little drifting shapes burst when tapped
    var b = s.bits.filter(function (b) { return !(b.pop < 3) && Math.hypot(b.sx - x, b.sy - y) < b.sr + 12; })[0];
    if (!b) return false;
    b.pop = 0; popped++;
    if (toys) { toys.tone([[500 + popped % 10 * 90, 1100 + popped % 10 * 90]], 'sine', 0.09); if (popped === 10) toys.find('pop'); }
    return true;
  }
  root.classList.add('has-3d');

  window.addEventListener('cl:view', function (e) {
    shutToy();
    active = heads[e.detail.pane.id] || null;
    if (active) { active.host.insertBefore(canvas, active.host.firstChild); active.born = -e.detail.delay; active.vel = 0; active.yaw = 0; measure(active); }
    stages.forEach(function (s) { if (s.ctx) { s.born = -e.detail.delay - 0.5; measure(s); } });
    wake();
  });
  ['cl:save', 'cl:building-save'].forEach(function (n) { window.addEventListener(n, function () { if (active) poke(active); }); });

  // ── The toy on each page: what can be touched, and where ───────────────────
  var play = null, view = null, spots = [];
  function spot(id, r, first) {
    var v = view, w = v.VP[3] * M[12] + v.VP[7] * M[13] + v.VP[11] * M[14] + v.VP[15], k = Math.hypot(M[0], M[1], M[2]);
    spots.push({ id: id, x: ((v.VP[0] * M[12] + v.VP[4] * M[13] + v.VP[8] * M[14] + v.VP[12]) / w * 0.5 + 0.5) * v.s.w, y: (0.5 - (v.VP[1] * M[12] + v.VP[5] * M[13] + v.VP[9] * M[14] + v.VP[13]) / w * 0.5) * v.s.h, r: r * k * v.s.h / 2 / (v.half * w), first: first || 0 });
  }
  function spotNear(s, x, y, coarse) {
    var best = null; (s.spots || []).forEach(function (p) { var d = Math.hypot(p.x - x, p.y - y), r = Math.max(p.r, coarse ? 22 : 12); if (d < r && (!best || p.first > best.first || (p.first === best.first && d / r < best.off))) best = { id: p.id, off: d / r, first: p.first }; });
    return best && best.id;
  }
  function spotBy(id) { var l = view && view.s.spots || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function flat(x, y) { return [(x - view.o[0]) / view.u, (view.o[1] - y) / view.u]; }
  function onBall(x, y, id) {                             // which way the touched side of a ball faces
    var p = spotBy(id); if (!p) return [0, 0, 1]; var a = (x - p.x) / p.r, b = (p.y - y) / p.r, l = Math.hypot(a, b); if (l > 0.98) { a *= 0.98 / l; b *= 0.98 / l; }
    var z = Math.sqrt(Math.max(0, 1 - a * a - b * b)); return [a, view.c * b + view.n * z, -view.n * b + view.c * z];
  }
  function speak(id, text) { var p = spotBy(id); if (p && active && active.def.play) bubbleAt(active, text, p.x, p.y - p.r * 0.75); }
  function shutToy() {
    stages.forEach(function (s) { if (!s.def.play) return; s.def = SCENES[s.name]; s.host.classList.remove('is-play'); s.spots = null; s.aim = [0, 0]; s.yaw = s.vel = 0; s.born = 0; s.hand = null; if (s.setPlay) s.setPlay(false); });
    if (play) play.close();
  }
  function openToy(s) {
    shutToy(); s.def = Object.assign({ play: true }, play.defs[s.name]); s.host.classList.add('is-play'); s.yaw = s.vel = 0; s.born = -0.1;
    var card = play.open(s.name, s.host), size = function () { s.card = [card.offsetWidth, card.offsetHeight]; }; size(); if (window.ResizeObserver) new ResizeObserver(size).observe(card);
    s.setPlay(true); measure(s); viewport.scrollTo({ top: 0, behavior: 'smooth' });
    if (touchy && window.clMotion && window.clMotion.needs()) {     // iPhones and iPads only share movement after a tap on a button
      var b = document.createElement('button'); b.type = 'button'; b.className = 'play-move'; b.textContent = 'Use tilting and shaking'; card.appendChild(b);
      b.addEventListener('click', function () { window.clMotion.ask().then(function (ok) { if (ok) b.remove(); else b.textContent = 'Not allowed in this browser'; }); });
    }
  }
  function hands(s) {                                     // tap, hold still, drag and throw, the same for every toy
    var band = s.host, g = null;
    function at(e) { var r = band.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function end(e, gone) {
      if (!g || (e && e.pointerId !== g.pointer)) return;
      var h = g, d = s.def; g = null; s.hand = null; clearTimeout(h.timer); band.classList.remove('is-carrying'); if (!d.play) return; toys.touched = performance.now();
      if (performance.now() - h.last > 90) h.vx = h.vy = 0;        // it was held still before letting go
      if (h.mode) d.drop && d.drop(h.id, h); else if (!gone && !h.hug && h.id !== null) { buzz(10); d.tap(h.id, h); }
      if (d.release) d.release(h.id);
    }
    band.addEventListener('pointerdown', function (e) {
      if (!s.def.play || g || (e.pointerType === 'mouse' && e.button) || e.target.closest('button, .play-card, select, a, input')) return;
      var p = at(e), id = spotNear(s, p[0], p[1], e.pointerType !== 'mouse'); if (id === null && !s.def.spread) return;
      toys.touched = performance.now(); g = s.hand = { id: id, pointer: e.pointerId, x: p[0], y: p[1], x0: p[0], y0: p[1], fx: 0, fy: 0, far: 0, vx: 0, vy: 0, last: performance.now(), mode: false };
      if (s.def.down) s.def.down(id); var mine = g; g.timer = setTimeout(function () { if (g === mine && !g.mode && g.id !== null && s.def.play && s.def.hold) { g.hug = true; buzz([8, 40, 8]); toys.touched = performance.now(); s.def.hold(g.id, g); } }, 520);
    });
    band.addEventListener('touchstart', function (e) {     // dragging somebody does not scroll the page
      if (!s.def.play || e.touches.length !== 1 || e.target.closest('button, .play-card')) return; var p = at(e.touches[0]), id = spotNear(s, p[0], p[1], true);
      if (id !== null && !(s.def.soft && s.def.soft(id)) && e.cancelable) e.preventDefault();
    }, { passive: false });
    window.addEventListener('pointermove', function (e) {
      if (!g || e.pointerId !== g.pointer || !s.def.play || !view) return;
      var p = at(e), u = view.u, t = performance.now(), dx = (p[0] - g.x) / u, dy = (g.y - p[1]) / u, dt = Math.max(0.004, (t - g.last) / 1000);
      if (!g.mode && Math.hypot(p[0] - g.x0, p[1] - g.y0) < 8) return;
      if (!g.mode) { g.mode = true; clearTimeout(g.timer); band.classList.add('is-carrying'); try { band.setPointerCapture(e.pointerId); } catch (x) {} if (s.def.grab) s.def.grab(g.id, g); }
      var k = Math.min(1, dt * 14), vx = dx / dt; g.turned = Math.abs(vx) > 1 && vx * g.vx < 0; g.vx += (vx - g.vx) * k; g.vy += (dy / dt - g.vy) * k; g.x = p[0]; g.y = p[1]; g.fx = (p[0] - g.x0) / u; g.fy = (g.y0 - p[1]) / u; g.far = Math.hypot(g.fx, g.fy); g.last = t;
      toys.touched = t; if (s.def.drag && (g.id !== null || s.def.spread)) s.def.drag(g.id, dx, dy, g);
    });
    window.addEventListener('pointerup', function (e) { end(e); }); window.addEventListener('pointercancel', function (e) { end(e, true); });
    band.addEventListener('pointermove', function (e) { if (s.def.play && e.pointerType === 'mouse' && !g) { var p = at(e); band.style.cursor = !e.target.closest('button, .play-card') && spotNear(s, p[0], p[1]) !== null ? 'grab' : ''; } });
  }

  // ── Frames ─────────────────────────────────────────────────────────────────
  var Lx = [-0.46, 0.74, 0.49], light = null;
  (function () {                                          // light: looks at the middle from upper left
    var z = Lx, x = [z[2], 0, -z[0]], l = Math.hypot(x[0], x[2]); x = [x[0] / l, 0, x[2] / l];
    var y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], cache = {};
    light = function (span) { var k = 1 / span, f = -0.52 / span; return cache[span] || (cache[span] = new Float32Array([x[0] * k, y[0] * k, z[0] * f, 0, x[1] * k, y[1] * k, z[1] * f, 0, x[2] * k, y[2] * k, z[2] * f, 0, 0, 0, 0, 1])); };
  })();
  function render(s, W, H) {
    var d = s.def, near = 1, far = 30, dist = 9, half = Math.tan(14 * PI / 180), asp = W / H, phone = s.w < 560;
    var grow = s.born < 0 ? 0 : 1 + Math.pow(2, -7 * s.born) * -cos(s.born * 7.5);        // springs up on arrival
    var fit = d.town ? (s.wide = half * dist * asp / 0.98, 0.98) : d.small ? 1.22 : clamp(s.w / 620, 0.74, 1) * (s.name === 'dashboard' ? (phone ? 0.8 : 0.98) : phone ? (s.name === 'tenants' ? 0.92 : 1.02) : 1.16);
    var look = d.explore ? aimAt(s) : null, frame = null;
    if (d.play) {                                         // a toy fills the header beside (or above) its card
      var u = s.h / (2 * half * dist), side = window.innerWidth >= 1000, card = s.card || [0, 0], fw = side ? s.w - card[0] - 30 : s.w, fh = s.h - 74 - (side ? 12 : card[1] + 18);
      fit = Math.min(fw * 0.95 / (d.wide * u), fh / (d.high * u)); frame = { cx: side ? (card[0] + 30) / s.w : 0, cy: 1 - 2 * (74 + fh / 2) / s.h }; s.span = s.w / (u * fit) / 2 + Math.abs(frame.cx) * s.w / (u * fit) / 2;
    }
    var cx = look ? look.cx : d.small ? 0 : phone ? 0.54 : 1 - Math.min(0.6, (s.name === 'dashboard' ? 1.05 : 1.5) / asp), cy = look ? look.cy : d.small ? 0 : phone ? { dashboard: 0.28, tenants: -0.06 }[s.name] || 0.16 : s.name === 'dashboard' ? 0.14 : -0.06;
    if (frame) { cx = frame.cx; cy = frame.cy; }
    var P = new Float32Array([1 / (half * asp), 0, 0, 0, 0, 1 / half, 0, 0, -cx, -cy, -(far + near) / (far - near), -1, 0, 0, -2 * far * near / (far - near), 0]);

    // camera looks slightly down; the model itself turns
    var LP = light(d.town || d.play ? 4.6 : look && look.fit > 0.9 ? 4.2 : 3.1), lean = (look ? look.tilt : d.tilt || 0) + s.lean[1] * (look ? 0.06 : 0.22), c = cos(lean), n = sin(lean), eye = [0, n * dist, c * dist];
    var V = new Float32Array([1, 0, 0, 0, 0, c, n, 0, 0, -n, c, 0, 0, 0, -dist, 1]), VP = mul(P, V);

    list.length = 0; reset();
    var sway = d.sway ? sin(s.t * 0.55) * d.sway : (d.turn ? s.t * d.turn + 0.6 : 0);
    var ground = null, big = look ? Math.max(0.001, look.fit * grow) : 0;
    push();
    if (look) {
      size(big); ry(look.yaw + s.yaw + (1 - Math.min(1, grow)) * 3); move(-look.x, -look.y, -look.z);
      s.ray = { M: M.slice(), k: big, eye: eye, c: c, n: n, half: half, asp: asp, cx: cx, cy: cy, VP: VP };
      push(); move(0, -0.1, 0); ground = M; pop();
    } else if (d.play) { size(Math.max(0.001, fit * grow)); view = { s: s, VP: VP, half: half, dist: dist, c: c, n: n, u: s.h / (2 * half * dist) * fit, o: [(0.5 + cx / 2) * s.w, (0.5 - cy / 2) * s.h] }; spots = [];
    } else {
      var td = Math.min(0.03, s.dt); s.tugV = (s.tugV || 0) + (((s.tugTo || 0) * 0.6 - (s.tug || 0)) * 110 - (s.tugV || 0) * 7) * td; s.tug = (s.tug || 0) + s.tugV * td;
      move(s.tug, 0, 0); skew(-s.tug * 0.5, 0); size(Math.max(0.001, fit * grow)); move(0, d.small ? 0 : sin(s.t * 0.8) * 0.04, 0); ry(sway + s.yaw + s.lean[0] * 0.35 + (1 - Math.min(1, grow)) * 3); }
    if (d.play) { play.draw(s); s.spots = spots; } else d.draw(s); pop();
    var solid = list.length, wide = half * dist * asp;
    s.bits.forEach(function (b, i) {                      // little shapes drifting across the whole header
      var x = ((b.x + s.t * 0.012 * b.v) % 1) * 2 - 1, up = ((b.y + s.t * 0.018 * b.v) % 1) * 2 - 1, z = -1.5 - b.z * 2.5;
      var ax = (s.aim[0] + 1) / 2 * s.w - (b.sx || 0), ay = (s.aim[1] + 1) / 2 * s.h - (b.sy || 0), al = Math.hypot(ax, ay) || 1, shy = s.aim[0] || s.aim[1] ? Math.max(0, 1 - al / 90) : 0, ease = Math.min(1, s.dt * 5);
      b.ox = (b.ox || 0) + (-ax / al * shy * 0.35 - (b.ox || 0)) * ease; b.oy = (b.oy || 0) + (ay / al * shy * 0.35 - (b.oy || 0)) * ease;        // they shy away from the pointer
      b.pop = (b.pop === undefined ? 9 : b.pop) + s.dt; var gone = b.pop < 0.18 ? 1 + b.pop * 6 : b.pop < 3 ? 0.001 : Math.min(1, (b.pop - 3) * 2 + 0.001);
      push(); move(b.ox, b.oy, 0); move((x - cx) * wide * 1.15 + s.lean[0] * (b.z - 0.6) * 0.5, (up * 1.15 - cy) * half * dist * 1.1 + sin(s.t * b.v + b.a) * 0.08, z);
      var bw = VP[3] * M[12] + VP[7] * M[13] + VP[11] * M[14] + VP[15];
      b.sx = ((VP[0] * M[12] + VP[4] * M[13] + VP[8] * M[14] + VP[12]) / bw * 0.5 + 0.5) * s.w; b.sy = (0.5 - (VP[1] * M[12] + VP[5] * M[13] + VP[9] * M[14] + VP[13]) / bw * 0.5) * s.h; b.sr = b.s / (half * dist) * s.h / 2;
      rx(s.t * b.v * 0.7 + b.a); ry(s.t * b.v * 0.5); size(gone * b.s * (phone ? 0.6 : 1) * (1 - 0.75 * smooth((0.15 - x) * 4) * smooth((up - 0.05) * 4)) * Math.max(0, Math.min(1, grow)) * (1 + 0.6 * Math.exp(-s.tap * 3) * sin(s.tap * 12 - i))); draw(b.m, b.c, GLOSS, true); pop();
    });

    function pass(prog, skip) {
      var last = null;
      for (var i = 0; i < list.length; i++) {
        var o = list[i];
        if (skip && (o.quiet || i >= solid)) continue;
        gl.uniformMatrix4fv(prog.u.M, false, o.M);
        if (!skip) { gl.uniform3fv(prog.u.col, o.c); gl.uniform4fv(prog.u.mat, o.k); }
        if (last !== o.m) { gl.bindVertexArray(o.m.vao); last = o.m; }
        gl.drawElements(gl.TRIANGLES, o.m.n, gl.UNSIGNED_SHORT, 0);
      }
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, MAP, MAP);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depth.p);
    gl.uniformMatrix4fv(depth.u.VP, false, LP);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
    pass(depth, true);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(main.p);
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.uniform1i(main.u.sh, 0);
    gl.uniformMatrix4fv(main.u.VP, false, VP); gl.uniformMatrix4fv(main.u.LP, false, LP);
    gl.uniform3fv(main.u.eye, eye); gl.uniform3fv(main.u.L, Lx); gl.uniform3fv(main.u.field, d.field);
    gl.uniform1f(main.u.shade, 0);
    pass(main, false);
    if (d.floor || ground) {                                        // soft shadow on the ground beneath
      reset(); if (ground) M = ground; else move(0, d.floor * fit, 0);
      gl.uniform1f(main.u.shade, ground ? Math.max(0.2, 3.4 * look.fit) : 2.6); gl.uniformMatrix4fv(main.u.M, false, M);
      gl.depthMask(false); gl.bindVertexArray(shape.floor.vao); gl.drawElements(gl.TRIANGLES, shape.floor.n, gl.UNSIGNED_SHORT, 0); gl.depthMask(true);
    }
    s.tapped = false;
    if (look) { placeLabels(s); placeFolk(s); }
  }

  // ── Tapping the building, and the name tags that follow it ─────────────────
  var explore = heads['view-tenants'], tags = document.createElement('div'), tagList = [], tagKey = '';
  tags.className = 'bx-tags';
  explore.host.appendChild(tags);
  function ray(s, px, py) {                               // from the eye through a point of the header, in the building's own measures
    var q = s.ray;
    if (!q || q.k < 0.01) return null;
    var a = (px / s.w * 2 - 1 - q.cx) * q.half * q.asp, b = (1 - py / s.h * 2 - q.cy) * q.half;
    var dir = [a, b * q.c - q.n, -b * q.n - q.c], from = [q.eye[0] - q.M[12], q.eye[1] - q.M[13], q.eye[2] - q.M[14]], k2 = q.k * q.k, o = [], d = [];
    for (var i = 0; i < 3; i++) {
      o[i] = (q.M[i * 4] * from[0] + q.M[i * 4 + 1] * from[1] + q.M[i * 4 + 2] * from[2]) / k2;
      d[i] = (q.M[i * 4] * dir[0] + q.M[i * 4 + 1] * dir[1] + q.M[i * 4 + 2] * dir[2]) / k2;
    }
    return { o: o, d: d };
  }
  function hit(s, px, py) {                               // what is under this point of the header?
    var v = rooms(), r = v.on && !v.planning && !s.close ? ray(s, px, py) : null;
    if (!r) return null;
    var o = r.o, d = r.d;
    function slab(lo, hi) {
      var n = -1e9, f = 1e9;
      for (var i = 0; i < 3; i++) { var p = (lo[i] - o[i]) / d[i], r = (hi[i] - o[i]) / d[i]; n = Math.max(n, Math.min(p, r)); f = Math.min(f, Math.max(p, r)); }
      return n <= f && f > 0 ? n : 1e9;
    }
    function whole(f, pad, y0, y1) { var p = plan(v.floors[f]); return Math.min.apply(null, [1e9].concat(p.slabs.concat(p.decks).map(function (r) { return slab([r.x - r.w / 2 - pad, y0, r.z - r.d / 2 - pad], [r.x + r.w / 2 + pad, y1, r.z + r.d / 2 + pad]); }))); }
    var best = 1e9, res = null, n;
    if (+v.floor) {
      var y = (v.floor - 1) * TALL;
      (s.cells || []).forEach(function (c) { c.tiles.forEach(function (r) { n = slab([r.x - r.w / 2, y + 0.05, r.z - r.d / 2], [r.x + r.w / 2, y + 0.36, r.z + r.d / 2]); if (n < best) { best = n; res = { floor: v.floor, room: c.room.id }; } }); });
      if (res) return res;
      if (whole(v.floor - 1, 0, y - 0.02, y + 0.2) < 1e9) return { floor: v.floor, room: '' };
      for (var g = v.floor - 2; g >= 0; g--) if (whole(g, 0, g * TALL, (g + 1) * TALL) < 1e9) return { floor: String(g + 1), room: '' };
      return { floor: '', room: '' };                     // beside the building: step back out
    }
    for (var f = 0; f < 3; f++) { n = whole(f, 0.12, f * TALL, (f + 1) * TALL + (f === 2 ? 0.35 : 0)); if (n < best) { best = n; res = { floor: String(f + 1), room: '' }; } }
    return res;
  }
  // ── Playing with the cars ──
  function reach(s, px, py) {                             // where this point of the header lands: on a roof, the ground, or the side of the building
    var r = ray(s, px, py), v = rooms();
    if (!r || r.d[1] > -1e-4) return null;
    var g = site(v), a = (2.9 - r.o[1]) / r.d[1], b = -r.o[1] / r.d[1], p = null;
    for (var i = 0; i <= 70 && !p; i++) {
      var k = a + (b - a) * i / 70, x = r.o[0] + r.d[0] * k - g.x, y = r.o[1] + r.d[1] * k, z = r.o[2] + r.d[2] * k - g.front, h = landing(v, x, z);
      if (h >= y - 0.001 || i === 70) p = { x: x, z: z, y: Math.max(0, h), k: k };
    }
    return p;
  }
  function middle(c) { var h = (c.h === undefined ? c.tall / 2 : c.h) * (c.z0 || 1), o = c.pin ? c.off : [0, 0, 0]; return [c.x + o[0], c.y + h + o[1], c.z + o[2]]; }
  function thingAt(s, px, py, coarse) {                   // which car or character is under this point?
    var v = rooms(), r = v.on && !v.planning ? ray(s, px, py) : null, best = null;
    if (!r) return null;
    var g = site(v), one = s.ray.k / (4.49 * 2) * s.h, wall = reach(s, px, py), dd = r.d[0] * r.d[0] + r.d[1] * r.d[1] + r.d[2] * r.d[2];
    cars.concat(toys ? toys.thing : []).forEach(function (c) {       // how near the line through this point passes the middle of it
      if (c.none || c.gone || c.show < 0.6) return;
      var m = middle(c), to = [m[0] + g.x - r.o[0], m[1] - r.o[1], m[2] + g.front - r.o[2]], k = (to[0] * r.d[0] + to[1] * r.d[1] + to[2] * r.d[2]) / dd;
      var off = Math.hypot(to[0] - r.d[0] * k, to[1] - r.d[1] * k, to[2] - r.d[2] * k), wide = c.r * (c.z0 || 1) * c.big;
      if (off < Math.max(wide, (coarse && !c.key ? 21 : 7) / one) && (!best || off / wide < best.off) && !(wall && (k - wall.k) * Math.sqrt(dd) > wide + 0.45)) best = { off: off / wide, it: c };
    });
    return best && best.it;
  }
  function pixels(x, y, z) {
    var q = explore.ray, g = site(rooms()); if (!q) return null;
    var m = mul(q.VP, q.M); x += g.x; z += g.front; var w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * explore.w, (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * explore.h];
  }
  function bubble(text, x, y, z) {                        // what somebody says
    var p = pixels(x, y, z); if (!p || active !== explore || explore.born < 1 || p[1] < 30 || p[1] > explore.h - 10) return;
    bubbleAt(explore, text, p[0], p[1]);
  }
  function bubbleAt(s, text, x, y) {
    var old = s.host.querySelectorAll('.bx-beep'), long = 1200 + Math.min(2200, text.length * 48), p = [x, y];
    if (old.length > 4) old[0].remove();
    var b = document.createElement('span');
    b.className = 'bx-beep'; b.textContent = text; b.setAttribute('aria-hidden', 'true'); s.host.appendChild(b);
    var half = b.offsetWidth / 2 + 8; b.style.left = clamp(p[0], half, Math.max(half, s.w - half)) + 'px'; b.style.top = Math.max(s.def.play ? 96 : 46, p[1]) + 'px'; b.style.animationDuration = long + 'ms'; b._at = [parseFloat(b.style.left), parseFloat(b.style.top), half * 2];
    old.forEach(function (o) { if (o._at && Math.abs(o._at[0] - b._at[0]) < (o._at[2] + b._at[2]) / 2 - 12 && Math.abs(o._at[1] - b._at[1]) < 34) o.remove(); });      // never two on top of each other
    setTimeout(function () { b.remove(); }, long);
  }
  toys = window.ClToys ? window.ClToys({
    C: C, rgb: rgb, SKIN: SKIN, clamp: clamp, smooth: smooth, shape: shape, surface: surface, round: round, box: box, byHand: byHand, block: block, draw: draw, push: push, pop: pop, move: move, size: size, rx: rx, ry: ry, rz: rz, skew: skew,
    MATTE: MATTE, GLOSS: GLOSS, METAL: METAL, GLOW: GLOW, cars: cars, landing: landing, say: bubble, tank: tank, flag: flagTop, found: foundOne,
    roof: function () { var g = site(rooms()), b = plan(rooms().floors[2]).big; return { x: b.x - g.x, z: b.z - g.front, w: b.w, d: b.d }; }
  }) : null;

  // ── The list of secrets: only a game, kept on this device ──
  var badge = null, badges = [], note = null, noteTimer = 0;
  function foundOne(name, n, all) {
    badges.forEach(function (b) { b.querySelector('b').textContent = n + '/' + all; b.classList.remove('is-new'); void b.offsetWidth; b.classList.add('is-new'); });
    if (!note) { note = document.createElement('div'); note.className = 'secret-note'; note.setAttribute('role', 'status'); document.body.appendChild(note); void note.offsetWidth; }
    note.textContent = '';
    var k = document.createElement('span'), w = document.createElement('b'); k.textContent = 'Secret ' + n + ' of ' + all; w.textContent = name; note.appendChild(k); note.appendChild(w);
    note.classList.add('is-on'); clearTimeout(noteTimer); noteTimer = setTimeout(function () { note.classList.remove('is-on'); }, 3000);
  }
  if (toys) (function () {
    var top = explore.host.querySelector('.band-top'), back = document.createElement('div');
    badge = document.createElement('button'); badge.type = 'button'; badge.className = 'bx-secrets';
    badge.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.9 6.600 7.100.7-5.400 4.700 1.600 7-6.200-3.700-6.200 3.700 1.600-7L2 9.300l7.100-.7z"/></svg><span>Secrets</span><b></b>';
    badge.querySelector('b').textContent = toys.count() + '/' + toys.secrets.length;
    var nav = document.createElement('div'), go = document.createElement('button'); nav.className = 'bx-visit'; go.type = 'button'; go.className = 'bx-secrets bx-closer';
    function walkTo(to) { if ((explore.close || '') === to) return; explore.close = to; explore.walk = 0; label(); measure(explore); }
    function label() { explore.host.classList.toggle('is-close', !!explore.close); go.textContent = explore.close === 'street' ? 'See the garden' : explore.close === 'garden' ? 'Step back' : 'Get closer'; }
    go.addEventListener('click', function () {
      if (!explore.close && +rooms().floor) choose({ floor: '', room: '' });
      setTimeout(function () { walkTo(explore.close === 'street' ? 'garden' : explore.close ? '' : 'street'); }, 0);
    });
    explore.host.addEventListener('click', function (e) { if (e.target.closest('.bx-floor, [data-act]')) walkTo(''); });
    explore.leave = function () { walkTo(''); };
    explore.zoom = function (near) { if (near && !explore.close) go.click(); else if (!near && explore.close) walkTo(''); };
    label(); nav.appendChild(go); nav.appendChild(badge); top.appendChild(nav);
    badges.push(badge);
    play = window.ClPlay ? window.ClPlay({
      C: C, rgb: rgb, clamp: clamp, smooth: smooth, bounce: bounce, shape: shape, box: box, draw: draw, push: push, pop: pop, move: move, size: size, rx: rx, ry: ry, rz: rz, skew: skew, basis: basis, MATTE: MATTE, GLOSS: GLOSS, METAL: METAL, GLOW: GLOW,
      spot: spot, speak: speak, flat: flat, onBall: onBall, at: function (id) { var p = spotBy(id); return p && flat(p.x, p.y); }
    }, toys) : null;
    if (play) Object.keys(play.defs).forEach(function (n) {
      var s = heads['view-' + n]; if (!s) return;
      var bar = document.createElement('div'), b = document.createElement('button'), q = badge.cloneNode(true); bar.className = 'bx-visit play-bar'; b.type = 'button'; b.className = 'play-open'; b.textContent = play.defs[n].open; q.classList.add('play-secrets'); badges.push(q);
      bar.appendChild(b); bar.appendChild(q); s.host.querySelector('.band-top').appendChild(bar); hands(s);
      s.setPlay = function (on) { b.textContent = on ? 'Put it away' : play.defs[n].open; b.setAttribute('aria-expanded', on ? 'true' : 'false'); };
      s.setPlay(false); b.addEventListener('click', function () { if (s.def.play) { shutToy(); measure(s); } else openToy(s); });
    });
    back.className = 'modal-backdrop'; back.id = 'modal-secrets';
    back.innerHTML = '<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-secrets-title"><div class="modal-header"><h3 class="modal-title" id="modal-secrets-title">Secrets</h3><button class="modal-close-btn" type="button" aria-label="Close">&times;</button></div><div class="modal-body"><p class="secret-lead"></p><button type="button" class="btn btn-quiet btn-sm secret-sound"></button><ul class="secret-list" data-lenis-prevent></ul></div></div>';
    document.body.appendChild(back);
    var sound = back.querySelector('.secret-sound'), list = back.querySelector('.secret-list');
    function mute() { sound.textContent = toys.quiet() ? 'Turn sounds on' : 'Turn sounds off'; }
    var from = badge;
    function shut() { back.classList.remove('active'); from.focus({ preventScroll: true }); }
    badges.forEach(function (one) { one.addEventListener('click', function () {
      from = one;
      var n = toys.count(), all = toys.secrets.length; mute(); list.textContent = '';
      back.querySelector('.secret-lead').textContent = n === all ? 'You found every one of them. Wow.' : 'Every tab has something to play with. Tap, pull, throw, shake and cuddle everything. ' + n + ' of ' + all + ' found on this device.';
      toys.secrets.forEach(function (s) {
        var li = document.createElement('li'), b = document.createElement('b'), p = document.createElement('span'), got = toys.found[s[0]];
        if (got) li.className = 'is-found'; b.textContent = got ? s[1] : '???'; p.textContent = s[2]; li.appendChild(b); li.appendChild(p); list.appendChild(li);
      });
      back.classList.add('active'); back.querySelector('.modal-close-btn').focus({ preventScroll: true });
    }); });
    sound.addEventListener('click', function () { toys.quiet(!toys.quiet()); mute(); });
    back.addEventListener('click', function (e) { if (e.target === back || e.target.closest('.modal-close-btn')) shut(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && back.classList.contains('active')) shut(); });
  })();

  // ── Hands: tap, hold still to cuddle, drag to lift, bend or wind up ──
  var grab = null;                                        // { it, pointer, x, y, at, mode: '' | lift | pull | wind, hug }
  function freeSpot(e) { return !e.target.closest('button, select, input, label, a, .bx-plan, .bx-card'); }
  function spotOf(e) { var r = explore.host.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function buzz(n) { try { if (navigator.vibrate) navigator.vibrate(n); } catch (x) {} }
  function cuddle(c) {
    toys.touched = performance.now(); buzz([8, 40, 8]);
    if (!c.car) { toys.hug(c); return; }
    toys.find('hug'); c.mood = 'love'; c.mt = 3; toys.burst('heart', c.x, c.y + 0.35, c.z, 8, 0.4);
    toys.say(c, toys.from(c, 'hug', c.i ? 'Oh! Thank you|I feel brave now|You are warm' : 'Polish me more|Right there, the hood|Best driver ever')); toys.tone([[200, 260], [260, 330]], 'triangle', 0.16);
  }
  explore.host.addEventListener('pointerdown', function (e) {
    if (grab || (e.pointerType === 'mouse' && e.button) || !freeSpot(e)) return;
    var p = spotOf(e), c = thingAt(explore, p[0], p[1], e.pointerType !== 'mouse');
    if (!c) return;
    e.stopImmediatePropagation();                         // the building stays still
    var g = grab = { it: c, pointer: e.pointerId, x: e.clientX, y: e.clientY, at: reach(explore, p[0], p[1]), mode: '', hug: false };
    explore.over = { toy: c };
    if (!toys) return;
    toys.touched = performance.now(); toys.focus = null;
    if (c.key) { toys.tap(c); buzz(6); } else setTimeout(function () { if (grab === g && !g.mode) { g.hug = true; cuddle(c); } }, 520);
  }, true);
  explore.host.addEventListener('touchstart', function (e) { if (grab && e.cancelable) e.preventDefault(); }, { passive: false });      // a friend is dragged, not the page
  window.addEventListener('pointermove', function (e) {
    if (!grab || e.pointerId !== grab.pointer) return;
    var c = grab.it, p = spotOf(e), g = site(rooms()), to, r;
    if (c.key) { r = thingAt(explore, p[0], p[1]); if (r && r.key && r !== c) { grab.it = r; toys.tap(r); } return; }       // slide along the keys
    to = reach(explore, p[0], p[1]);
    if (!grab.mode) {
      if (Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 7) return;
      explore.host.classList.add('is-carrying');
      try { explore.host.setPointerCapture(e.pointerId); } catch (x) {}
      var dx = to && grab.at ? (to.x - grab.at.x) * c.way : 0, dz = to && grab.at ? Math.abs(to.z - grab.at.z) : 9;
      if (c.car && c.y < 0.1 && onRoad(c, g.w + 0.5) && dx < 0 && dz < -dx) { grab.mode = 'wind'; c.wind = { x: c.x, pull: 0 }; }
      else { grab.mode = c.pin ? 'pull' : 'lift'; if (c.car) { c.jump = null; c.mt = 0; carLine(c, 1); } else toys.lift(c); }
    }
    if (toys) toys.focus = c;
    if (grab.mode === 'wind') {
      if (!to || Math.abs(to.z - grab.at.z) > 0.8 || to.y > 0.3) { c.wind = null; grab.mode = 'lift'; carLine(c, 1); }
      else {
        var d = Math.max(0, (grab.at.x - to.x) * c.way), was = c.wind.pull; c.wind.pull = 1.5 * (1 - Math.exp(-d / 1.1));
        if (Math.floor(was * 6) !== Math.floor(c.wind.pull * 6)) { buzz(5); if (toys) { toys.touched = performance.now(); toys.tone([160 + c.wind.pull * 220], 'square', 0.04); } }
        if (was < 0.5 && c.wind.pull >= 0.5) carLine(c, 3);
        return;
      }
    }
    if (grab.mode === 'pull') {                           // how far the finger is from where it stands, at the same distance from you
      r = ray(explore, p[0], p[1]); if (!r) return;
      var h = (c.h === undefined ? c.tall / 2 : c.h) * c.z0, b = [c.x + g.x, c.y + h, c.z + g.front], dd = 0, k = 0;
      for (var i = 0; i < 3; i++) { dd += r.d[i] * r.d[i]; k += (b[i] - r.o[i]) * r.d[i]; }
      c.pull = b.map(function (n, i) { return r.o[i] + r.d[i] * k / dd - n; });
    } else if (to) c.held = [clamp(to.x, -g.w - 1.4, g.w + 1.4), to.y, clamp(to.z, g.z - g.front - g.d - 2.6, 4.6)];
  });
  ['pointerup', 'pointercancel'].forEach(function (n) {
    window.addEventListener(n, function (e) {
      if (!grab || e.pointerId !== grab.pointer) return;
      var h = grab, c = h.it; grab = null;
      explore.far = 99; explore.over = null;              // the click that follows does not open a floor
      explore.host.classList.remove('is-carrying');
      if (toys) { toys.focus = null; toys.touched = performance.now(); }
      if (h.mode === 'wind') {                            // let go: off it shoots
        var pull = c.wind ? c.wind.pull : 0; c.wind = null; c.boost = Math.min(9, pull * 6.5); c.vx = c.way * 0.5 * (1 + c.boost); c.vy = 0.3 + pull * 0.5; c.tip = pull * 0.25; carLine(c, 2); buzz(20);
        if (toys) { toys.tone([[120, 300 + pull * 500]], 'sawtooth', 0.4, { dull: 1200 }); if (pull > 1.1) { toys.find('windup'); toys.startle(c.x, c.z, 0.9); } }
      } else if (h.mode && !c.car) toys.drop(c);
      else if (h.mode) {                                  // let go: it flies on the way it was moving
        c.held = null; c.rest = 0;
        var v = Math.hypot(c.vx, c.vz), most = v > 3.2 ? 3.2 / v : 1;
        c.vx *= most; c.vz *= most; c.vy = 0.5 + Math.min(v, 3.2) * 0.45;
        if (v > 2) { c.rollTo += TAU; carLine(c, 2); }
      } else if (n === 'pointerup' && !h.hug && !c.key) {
        buzz(12);
        if (!c.car) { toys.tap(c); return; }
        c.taps++; c.boost = Math.min(5, c.boost + 2.6);
        if (c.y < 0.5) c.vy = 1.7;
        if (c.taps % 3 === 0) { c.rollTo += TAU; c.vy = 2.6; if (toys) toys.find('flip'); }        // every third tap a somersault
        if (!toys) return;
        toys.find('beep'); carLine(c, 0);
        toys.tone(c.i ? [466, 466] : [349, 349], 'square', 0.12, { gap: 1.2, dull: 1500 }); toys.tone(c.i ? [587, 587] : [440, 440], 'square', 0.12, { gap: 1.2, dull: 1500 });
        if (toys.riders(c).length) toys.find('ride');
        toys.startle(c.x, c.z, 0.5);
      }
    });
  });
  var stroke = 0, petted = 0;
  function choose(p) { window.dispatchEvent(new CustomEvent('cl:pick', { detail: p })); }
  function placeLabels(s) {
    var v = rooms(), items = [], open = +v.floor, q = s.ray;
    if (v.on && !v.planning && !s.close && s.born > 0.8) {
      if (open) (s.cells || []).forEach(function (c) { var on = v.room === c.room.id; items.push({ id: c.room.id, text: c.room.name, st: c.room.state, word: c.room.word, on: on, p: [c.x, (open - 1) * TALL + (on ? 1.3 : c.back ? ((c.room.people || []).length ? 0.95 : 0.42) : 0.1), c.z + (on ? 0 : (c.back ? -1 : 1) * c.d * 0.44)], go: { floor: v.floor, room: c.room.id } }); });
      else v.floors.forEach(function (f, i) { items.push({ id: 'f' + f.id, text: f.name, st: '', word: f.rooms.length ? f.rooms.length + (f.rooms.every(function (u) { return u.kind === 'shop'; }) ? ' shop' : ' room') + (f.rooms.length === 1 ? '' : 's') : '', y: (i + 0.5) * TALL, on4: plan(f), go: { floor: f.id, room: '' } }); });
    }
    var key = JSON.stringify(items.map(function (i) { return [i.id, i.text, i.st, i.word, i.on]; }));
    if (key !== tagKey) {
      tagKey = key; tags.textContent = '';
      tagList = items.map(function (it) {
        var b = document.createElement('button'), n = document.createElement('b');
        b.type = 'button'; b.className = 'bx-tag' + (it.on ? ' is-on' : '') + (it.st ? '' : ' is-floor'); n.textContent = it.text;
        b.tabIndex = -1; b.setAttribute('aria-hidden', 'true');        // the floor buttons and the card already offer the same choices
        if (it.st) { var d = document.createElement('i'); d.className = 'bx-dot is-' + it.st; b.appendChild(d); }
        b.appendChild(n);
        if (!it.st && it.word) { var w = document.createElement('span'); w.textContent = it.word; b.appendChild(w); }
        b.addEventListener('click', function () { choose(it.go); });
        tags.appendChild(b);
        return b;
      });
      tagList.forEach(function (b) { b._w = b.offsetWidth; });
    }
    var m = mul(q.VP, q.M), edge = Math.min(s.w - 8, s.rect ? s.rect.x + s.rect.w + 40 : s.w);
    function seen(x, y, z) { var w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w]; }
    items.forEach(function (it, i) {
      var at = it.p ? seen(it.p[0], it.p[1], it.p[2]) : [-9, 0], el = tagList[i], wide = el._w;
      if (!it.p) for (var c = 0; c < 4; c++) { var a = seen(c & 1 ? it.on4.x1 : it.on4.x0, it.y, c & 2 ? it.on4.z1 : it.on4.z0); if (a[0] > at[0]) at = a; }   // floor tags hang at the right-hand corner
      var x = (at[0] * 0.5 + 0.5) * s.w - (it.p ? wide / 2 : 14), y = (0.5 - at[1] * 0.5) * s.h;
      el.style.visibility = it.p && Math.abs(at[0]) > 0.97 ? 'hidden' : '';       // the room is out of the picture
      el.style.transform = 'translate(' + clamp(x, 8, edge - wide).toFixed(1) + 'px,' + (y - el.offsetHeight / 2).toFixed(1) + 'px)';
    });
  }
  // ── People: a name tag over each one, which is also the handle to drag them by ──
  var folkTags = document.createElement('div'), folkList = [], folkKey = '', press = null, hover = null;
  folkTags.className = 'bx-tags bx-folk';
  explore.host.appendChild(folkTags);
  function placeFolk(s) {
    var v = rooms(), list = v.on && !v.planning && +v.floor && s.born > 0.8 && s.folk || [], open = v.floor - 1, key = JSON.stringify(list.map(function (p) { return [p.id, p.name, p.state]; }));
    if (key !== folkKey && !carry) {
      folkKey = key; folkTags.textContent = '';
      folkList = list.map(function (p) {
        var b = document.createElement('button'), f = document.createElement('i'), n = document.createElement('span');
        b.type = 'button'; b.className = 'bx-person is-' + p.state; b.dataset.id = p.id; b.title = p.name; b.setAttribute('aria-label', p.name);
        f.className = 'bx-face'; f.style.background = '#' + p.colour; f.textContent = p.name.charAt(0).toUpperCase(); n.textContent = p.name;
        b.appendChild(f); b.appendChild(n); folkTags.appendChild(b);
        return b;
      });
      folkList.forEach(function (b) { b._w = b.offsetWidth; b._h = b.offsetHeight; });
    }
    var m = mul(s.ray.VP, s.ray.M), size = s.ray.k / (4.49 * 2) * s.h;       // pixels for one measure of the building
    list.forEach(function (p) {
      var el = folkList.filter(function (b) { return b.dataset.id === p.id; })[0], x = p.p[0], y = p.p[1] + open * TALL, z = p.p[2], w = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (!el) return;
      var tight = p.slot * size < 64, high = Math.round(p.tall * size + 6), room = Math.round(clamp(p.slot * size + (tight ? 0 : 14), 44, 150));      // side by side in a small room: only a letter under the feet
      if (el._tight !== tight || Math.abs((el._high || 0) - high) > 3 || Math.abs((el._room || 0) - room) > 5) { el._tight = tight; el._high = high; el._room = room; el.classList.toggle('is-tight', tight); el.style.setProperty('--tall', high + 'px'); el.style.setProperty('--room', room + 'px'); el._w = el.offsetWidth; }
      var sx = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * s.w, sy = (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * s.h;
      if (p.held && carry.s) { sx = carry.s[0]; sy = carry.s[1] + 20; }
      el.classList.toggle('is-held', p.held);
      el.style.transform = 'translate(' + (sx - el._w / 2).toFixed(1) + 'px,' + (sy - el._high).toFixed(1) + 'px)';
    });
  }
  folkTags.addEventListener('pointerdown', function (e) {
    var b = e.target.closest('.bx-person');
    if (!b || press || (e.pointerType === 'mouse' && e.button)) return;
    press = { id: b.dataset.id, x: e.clientX, y: e.clientY, pointer: e.pointerId };
  });
  folkTags.addEventListener('click', function (e) { var b = e.target.closest('.bx-person'); if (b) { hello[b.dataset.id] = 2.2; buzz(8); if (toys) { toys.touched = performance.now(); toys.tone([[420, 640], [520, 780]], 'sine', 0.1); } } if (b) window.dispatchEvent(new CustomEvent('cl:person', { detail: { person: b.dataset.id } })); });
  window.addEventListener('pointermove', function (e) {
    if (!press || e.pointerId !== press.pointer) return;
    if (!carry) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 7) return;
      var me = (explore.folk || []).filter(function (p) { return p.id === press.id; })[0];
      if (!me) { press = null; return; }
      carry = { id: me.id, room: me.room, p: null, over: '' };
      try { explore.host.setPointerCapture(e.pointerId); } catch (x) {}      // keeps following when the tags are redrawn
      explore.host.classList.add('is-carrying');
    }
    var r = explore.host.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, v = rooms(), under = document.elementFromPoint(e.clientX, e.clientY);
    carry.s = [x, y]; carry.over = '';
    var chip = under && under.closest('[data-act="room"]'), floor = under && under.closest('.bx-floor');
    if (chip) carry.over = chip.dataset.id;
    else if (!(under && under.closest('.bx-card'))) {
      var q = +v.floor && ray(explore, x, y), k = q && ((v.floor - 1) * TALL + 0.13 - q.o[1]) / q.d[1];
      if (q && k > 0) {
        var g = site(v); carry.p = [clamp(q.o[0] + q.d[0] * k, g.x - g.w, g.x + g.w), clamp(q.o[2] + q.d[2] * k, g.z - g.d, g.z + g.d)];
        (explore.cells || []).forEach(function (c) { if (c.tiles.some(function (r) { return Math.abs(carry.p[0] - r.x) < r.w / 2 && Math.abs(carry.p[1] - r.z) < r.d / 2; })) carry.over = c.room.id; });
      }
    }
    // resting on a floor button opens that floor
    if (hover && (!floor || hover.el !== floor)) { clearTimeout(hover.t); hover = null; }
    if (floor && !hover && floor.dataset.floor && floor.dataset.floor !== String(v.floor)) hover = { el: floor, t: setTimeout(function () { hover = null; if (carry) choose({ floor: floor.dataset.floor, room: '' }); }, 380) };
  });
  ['pointerup', 'pointercancel'].forEach(function (n) {
    window.addEventListener(n, function (e) {
      if (!press || e.pointerId !== press.pointer) return;
      var c = carry; press = null; carry = null;
      if (hover) { clearTimeout(hover.t); hover = null; }
      if (!c) return;
      explore.far = 99;                                   // the click that follows is not a tap on the building
      explore.host.classList.remove('is-carrying');
      folkKey = '';
      if (n === 'pointerup' && c.over && c.over !== c.room) window.dispatchEvent(new CustomEvent('cl:move', { detail: { person: c.id, room: c.over } }));
    });
  });
  explore.host.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' || carry || grab) return;
    var b = explore.host.getBoundingClientRect(), free = !e.target.closest('button, .bx-card, .bx-plan'), c = free && thingAt(explore, e.clientX - b.left, e.clientY - b.top), h = c ? { toy: c } : free ? hit(explore, e.clientX - b.left, e.clientY - b.top) : null;
    if (toys) {                                           // eyes follow the pointer; stroking somebody counts as a cuddle
      toys.focus = free ? reach(explore, e.clientX - b.left, e.clientY - b.top) : null; if (c !== toys.over) stroke = 0; toys.over = c || null;
      if (c && !c.key) { stroke += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0); if (stroke > 420 && performance.now() - petted > 2500) { stroke = 0; petted = performance.now(); cuddle(c); } }
    }
    explore.over = h; explore.host.style.cursor = c ? 'grab' : h && (h.floor || h.room) ? 'pointer' : '';
  });
  explore.host.addEventListener('pointerleave', function () { if (!grab) { explore.over = null; if (toys) toys.focus = toys.over = null; } });
  window.addEventListener('cl:rooms', function () { measure(explore); });

  // ── Fingers: everything a mouse does by hovering, a touch, a scroll or the phone itself does too ──
  var rested = 0, touchy = window.matchMedia('(hover: none), (pointer: coarse)').matches, lastTop = viewport.scrollTop, lastPinch = 0;
  function follow(e) {                                    // everybody looks at the finger, wherever on the page it is
    var t = e.touches && e.touches[0], s = active; if (!t || !s) return; touchy = true;
    var r = s.host.getBoundingClientRect(); s.aim = [clamp((t.clientX - r.left) / r.width * 2 - 1, -1.2, 1.2), clamp((t.clientY - r.top) / r.height * 2 - 1, -1.2, 1.5)];
    if (s === explore && toys && !grab) toys.focus = t.clientY < r.bottom ? reach(explore, t.clientX - r.left, t.clientY - r.top) : null;
    clearTimeout(rested); rested = setTimeout(function () { if (active) active.aim = [0, 0]; if (toys && !grab) toys.focus = null; }, 3200);
  }
  ['touchstart', 'touchmove'].forEach(function (n) { window.addEventListener(n, follow, { passive: true, capture: true }); });
  viewport.addEventListener('scroll', function () {       // models swing along when the page is pushed
    var y = viewport.scrollTop, d = y - lastTop; lastTop = y; if (!touchy || !active || Math.abs(d) > 400) return;
    if (!active.def.explore && !active.def.play && y < active.h) active.vel = clamp(active.vel + d * 0.035, -9, 9);
    stages.forEach(function (s) { if (s.ctx && s.on && !s.def.town) s.vel = clamp(s.vel + d * 0.03, -7, 7); });
  }, { passive: true });
  explore.host.addEventListener('touchmove', function (e) {          // two fingers apart: closer. Together: back
    if (e.touches.length !== 2) { lastPinch = 0; return; } var a = e.touches[0], b = e.touches[1], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (!lastPinch) lastPinch = d; else if (rooms().on && !rooms().planning && explore.zoom && (d > lastPinch * 1.35 || d < lastPinch * 0.7)) { explore.zoom(d > lastPinch); lastPinch = d; buzz(12); }
  }, { passive: true });
  explore.host.addEventListener('touchend', function () { lastPinch = 0; });
  window.addEventListener('cl:shake', function () {       // the whole phone was shaken
    if (!active || !toys) return; toys.touched = performance.now(); buzz([20, 40, 20]);
    if (active.def.play) { active.def.shake(); return; }
    if (active === explore) { toys.startle(0, 0, 99); cars.forEach(function (c) { if (!c.held && !c.jump && c.y < 0.1) { c.vy = 2.4; c.rollTo += TAU; c.mood = 'dizzy'; c.mt = 2; } }); (explore.folk || []).forEach(function (p) { hello[p.id] = 1.6; }); } else { active.vel = 16; poke(active); }
  });
  setInterval(function () {                               // with no mouse to hint at it, somebody calls out now and then
    if (!touchy || !toys || document.hidden || active !== explore || !explore.on || grab || carry || !rooms().on || rooms().planning || performance.now() - toys.touched < 7000 || viewport.scrollTop > explore.h * 0.6 || document.querySelector('.modal-backdrop.active')) return;
    var seen = toys.thing.filter(function (c) { if (c.none || c.gone || c.key || c.plain) return false; var m = middle(c), p = pixels(m[0], m[1], m[2]); return p && p[0] > 20 && p[0] < explore.w - 20 && p[1] > 60 && p[1] < explore.h && thingAt(explore, p[0], p[1]) === c; });
    if (seen.length) toys.invite(seen[Math.random() * seen.length | 0]);
  }, 6500);

  var raf = 0, then = 0, dead = false;
  function showing(s) { return s.on && s.w > 0 && s.h > 0 && (s.ctx || s === active); }
  function wake() { if (!raf && !dead && !document.hidden && stages.some(showing)) { then = performance.now(); raf = requestAnimationFrame(frame); } }
  document.addEventListener('visibilitychange', wake);
  function frame(now) {
    raf = 0;
    var todo = stages.filter(showing);
    if (dead || document.hidden || !todo.length) return;
    raf = requestAnimationFrame(frame);
    var gap = now - then, dt = clamp(gap / 1000, 0, 0.15); then = now;
    pace(gap);
    // one drawing surface serves them all: small ones are copied out first, the header is drawn last
    todo.sort(function (a, b) { return (b.ctx ? 1 : 0) - (a.ctx ? 1 : 0); });
    var head = active && showing(active) ? active : null, gw = 2, gh = 2;
    todo.forEach(function (s) { s.W = Math.max(2, Math.round(s.w * scale)); s.H = Math.max(2, Math.round(s.h * scale)); if (!head) { gw = Math.max(gw, s.W); gh = Math.max(gh, s.H); } });
    if (head) { gw = head.W; gh = head.H; }
    if (canvas.width !== gw || canvas.height !== gh) { canvas.width = gw; canvas.height = gh; }
    var tilt = window.clTilt;
    todo.forEach(function (s) {
      s.dt = dt; s.t += dt; s.tap += dt; s.born += dt;
      if (grab && s === explore) s.vel = 0;               // holds still while a car is in your hand
      s.yaw += s.vel * dt; s.vel *= Math.exp(-2.2 * dt);
      if (s.def.sway || s.def.small || (s.def.explore && +rooms().floor)) s.yaw += (Math.round(s.yaw / TAU) * TAU - s.yaw) * (1 - Math.exp(-1.2 * dt));    // turns back to face you
      var ax = s.aim[0] + (tilt ? tilt.x / 20 : 0), ay = s.aim[1] + (tilt ? tilt.y / 20 : 0), e = 1 - Math.exp(-4 * dt);
      s.lean[0] += (ax - s.lean[0]) * e; s.lean[1] += (ay - s.lean[1]) * e;
      if (s.ctx) {
        var w = Math.min(s.W, gw), h = Math.min(s.H, gh);
        render(s, w, h);
        if (s.out.width !== w || s.out.height !== h) { s.out.width = w; s.out.height = h; } else s.ctx.clearRect(0, 0, w, h);
        s.ctx.drawImage(canvas, 0, gh - h, w, h, 0, 0, w, h);
      } else render(s, s.W, s.H);
    });
  }
  // Slower devices get a slightly softer picture instead of a slower one
  var sum = 0, count = 0, before = 0, settled = false;
  function pace(gap) {
    if (settled || gap > 200) return;
    sum += gap; count++;
    if (count < 50) return;
    var avg = sum / count; sum = count = 0;
    if (before && avg > before * 0.88) { scale = Math.min(full, scale / 0.7); settled = true; return; }   // it did not help: the screen itself is the limit
    if (avg > 22 && scale > 0.8) { before = avg; scale *= 0.7; } else if (avg <= 22) before = 0;
  }

  canvas.addEventListener('webglcontextlost', function () { dead = true; canvas.remove(); root.classList.remove('has-3d'); });
  window.clScene = { stats: function () { return { scale: scale, parts: list.length, running: !!raf, size: [canvas.width, canvas.height], error: gl.getError() }; }, poke: function () { if (active) poke(active); },
    toys: toys, play: play, spotBy: spotBy, pixels: pixels, middle: middle, stages: stages, under: function (x, y, coarse) { return thingAt(explore, x, y, coarse); },
    cars: function () {                                   // where the cars are on the header, for checking
      var q = explore.ray, g = site(rooms()); if (!q) return [];
      var m = mul(q.VP, q.M);
      return cars.map(function (c) { var x = c.x + g.x, y = c.y + 0.14, z = c.z + g.front, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return { x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * explore.w, y: (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * explore.h, at: [c.x, c.y, c.z].map(function (n) { return +n.toFixed(2); }), boost: +c.boost.toFixed(2), mood: c.mood, held: !!c.held, away: !!c.jump }; });
    } };
})();
