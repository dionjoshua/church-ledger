/**
 * CHURCH LEDGER: 3D SCENES
 * Purely visual. Real 3D models, lit and shadowed, drawn with plain WebGL (no
 * library). It never reads or writes ledger data. If a device has no WebGL 2,
 * or asks for reduced motion, the flat header artwork stays instead.
 *
 *  Overview    rings turning around a gold coin
 *  Ledger      an abacus that keeps counting
 *  Building    the three-floor building: shops below, windows lighting up
 *  Hotel       moon, stars and a service bell
 *  Governance  church arches, one inside the other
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
    'void main(){if(shade>.5){float d=length(w.xz)/2.6;float a=(1.-lit())*.34*smoothstep(1.,.35,d);o=vec4(0.,0.,0.,a);return;}' +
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

  // ── The models ─────────────────────────────────────────────────────────────
  // s.t seconds, s.tap seconds since the last tap (large when idle)
  function goldCoin(r) { push(); size(r); draw(shape.coin, C.gold, METAL); push(); rx(PI / 2); move(0, 0, 0.14); draw(shape.thin, C.amber, METAL); move(0, 0, -0.28); draw(shape.thin, C.amber, METAL); pop(); pop(); }
  var SCENES = {
    dashboard: { field: C.lime, tilt: 0.2, floor: -1.75, bits: [C.limeD, C.white, C.sun], draw: function (s) {
      var t = s.t, k = 1 + 0.12 * Math.exp(-s.tap * 3) * sin(s.tap * 16), fast = 5 * Math.exp(-s.tap * 1.4);
      s.extra = (s.extra || 0) + fast * s.dt;
      var a = t * 0.55 + s.extra;
      size(k);
      push(); rx(a * 0.9); ry(0.5); draw(shape.ring1, C.green, GLOSS); push(); move(1.42, 0, 0); size(0.15); draw(shape.ball, C.tang); pop(); pop();
      push(); ry(a * 1.15); rx(0.7); draw(shape.ring2, C.white, GLOSS); push(); move(0, 1.1, 0); size(0.14); draw(shape.ball, C.cobalt); pop(); pop();
      push(); rx(-a * 1.4 + 0.8); rz(0.6); draw(shape.ring3, C.limeD, GLOSS); push(); move(-0.8, 0, 0); size(0.12); draw(shape.ball, C.rose); pop(); pop();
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

    tenants: { field: C.tang, tilt: 0.27, floor: -1.42, turn: 0.32, bits: [C.sun, C.cream, C.rose], draw: function (s) {
      // Every few seconds (or on a tap) the floors lift apart and drop back one by one
      var cyc = s.tap < 2.6 ? s.tap : (s.t + 3) % 9, lift = function (i) { return smooth(cyc / 0.45) * (1 - bounce((cyc - 0.5 - i * 0.22) / 0.75)); };
      var on = s.windows || (s.windows = []), now = s.t * 1.6 | 0;
      if (now !== s.tick) { s.tick = now; on[Math.random() * 48 | 0] = Math.random() < 0.65; on[Math.random() * 48 | 0] = true; }
      var glow = s.glow || (s.glow = []);
      move(0, -1.38, 0);
      push(); draw(box(1.42, 0.06, 1.12, 0.05), C.brown, MATTE); pop();
      for (var f = 0; f < 3; f++) {
        push();
        move(0, 0.44 + f * 0.8 + (f ? lift(f) * 0.34 * f : 0), 0);
        draw(box(1.1, 0.36, 0.82, 0.07), f === 1 ? C.cream : f ? C.white : C.cream, MATTE);
        push(); move(0, 0.38, 0); draw(box(1.16, 0.045, 0.88, 0.04), C.brown, MATTE); pop();
        for (var side = 0; side < 4; side++) {
          var wide = side % 2 === 0, out = wide ? 0.82 : 1.1, cells = wide ? 3 : 2;
          push(); ry(side * PI / 2); move(0, 0, out);
          if (!f && wide) {                               // shops: door in the middle, striped awnings
            for (var d = -1; d <= 1; d += 2) {
              push(); move(d * 0.6, -0.07, 0); draw(box(0.34, 0.2, 0.03, 0.03), C.sun, GLOW); pop();
              for (var k = 0; k < 5; k++) { push(); move(d * 0.6 + (k - 2) * 0.16, 0.2, 0.13); rx(0.6); draw(box(0.08, 0.03, 0.2, 0.028), k % 2 ? C.white : C.pink); pop(); }
            }
            push(); move(0, -0.08, 0); draw(box(0.14, 0.26, 0.04, 0.04), C.cobalt); move(0.08, 0, 0.05); size(0.025); draw(shape.ball, C.sun, METAL); pop();
          } else for (var c = 0; c < cells; c++) {
            var id = f * 16 + side * 4 + c, g = glow[id] === undefined ? (glow[id] = id % 3 ? 1 : 0) : glow[id];
            glow[id] = g += ((on[id] === undefined ? id % 3 > 0 : on[id]) - g) * Math.min(1, s.dt * 7);
            push(); move((c - (cells - 1) / 2) * 0.66, 0, 0);
            draw(box(0.2, 0.22, 0.02, 0.02), C.brown, MATTE);
            move(0, 0, 0.012);
            draw(box(0.165, 0.185, 0.02, 0.02), [C.cobalt[0] + (C.sun[0] - C.cobalt[0]) * g, C.cobalt[1] * 0.8 + (C.sun[1] - C.cobalt[1] * 0.8) * g, C.cobalt[2] * 0.5 + (C.sun[2] - C.cobalt[2] * 0.5) * g], [0.2, 0, g * 0.7, 0]);
            pop();
          }
          pop();
        }
        if (f === 2) {                                    // roof: water tank and a little flag
          push(); move(-0.55, 0.64, -0.2); draw(box(0.24, 0.2, 0.24, 0.1), C.cobalt); pop();
          push(); move(0.65, 0.72, 0.3); size(0.6, 0.32, 0.6); draw(shape.rod, C.brown); pop();
          for (var w = 0; w < 5; w++) { push(); move(0.72 + w * 0.085, 0.93 + sin(s.t * 5 - w * 0.9) * 0.022 * w, 0.3 + sin(s.t * 4 - w) * 0.02 * w); draw(box(0.05, 0.1, 0.015, 0.012), C.lime); pop(); }
        }
        pop();
      }
    } },

    hotel: { field: C.rose, tilt: 0.1, floor: -1.65, sway: 0.42, bits: [C.cream, C.white, C.moon], draw: function (s) {
      var t = s.t;
      push(); move(-0.1, 0.1 + sin(t * 0.9) * 0.07, 0); rz(0.35 + sin(t * 0.7) * 0.09 + 0.5 * Math.exp(-s.tap * 2.2) * sin(s.tap * 9)); size(1.22); draw(shape.moon, C.moon, [0.55, 0, 0.06, 0]); pop();
      [[0.55, 0.75, 0.2, 0.3, C.white], [1.25, 0.15, -0.5, 0.2, C.sun], [0.2, 0.05, 0.35, 0.17, C.pink], [-1.55, 0.95, -0.4, 0.2, C.white], [1.05, 1.25, -0.6, 0.15, C.moon]].forEach(function (a, i) {
        push(); move(a[0], a[1] + sin(t * 1.3 + i * 1.7) * 0.1, a[2]); ry(t * (0.8 + i * 0.13) + 4 * smooth(s.tap / 1.2) * PI); rz(sin(t + i) * 0.25); size(a[3] * (1 + 0.14 * sin(t * 2.6 + i * 2))); draw(shape.star, a[4], [0.2, 0, 0.12, 0]); pop();
      });
      // The bell rings by itself now and then, and when tapped
      var d = s.tap < 1.8 ? s.tap : (t + 2) % 6, hit = d < 0.16 ? sin(d / 0.16 * PI) : 0, shake = 0.1 * Math.exp(-d * 4) * sin(d * 46);
      push(); move(0.82, -1.18, 0.75); rz(shake);
      push(); size(0.6, 0.22, 0.6); draw(shape.button, C.wine); pop();
      push(); move(0, 0.07, 0); size(0.5, 0.44, 0.5); draw(shape.dome, C.gold, METAL); pop();
      push(); move(0, 0.56 - hit * 0.07, 0); size(0.1, 0.16, 0.1); draw(shape.button, C.wine); pop();
      for (var i = 0; i < 2; i++) { var e = d - i * 0.22; if (e > 0.02 && e < 0.9) { push(); move(0, 0.35, 0); rx(PI / 2); size(0.5 + e * 0.95, 0.5 + e * 0.95, 1.1 * (1 - e / 0.9)); draw(shape.wave, C.white, GLOW, true); pop(); } }
      pop();
    } },

    governance: { field: C.sun, tilt: 0.14, floor: -1.5, sway: 0.62, bits: [C.cream, C.white, C.lime], draw: function (s) {
      var t = s.t, open = 0.5 + 0.5 * sin(t * 0.75 - 0.6), kick = Math.exp(-s.tap * 2) * sin(s.tap * 8) * 0.5;
      [[shape.arch1, C.ink], [shape.arch2, C.tang], [shape.arch3, C.white], [shape.arch4, C.cobalt]].forEach(function (a, i) {
        push(); move(0, -0.2 + 0.07 * sin(t * 1.4 - i * 0.8), (i - 1.5) * (0.14 + 0.4 * open + kick)); draw(a[0], a[1]); pop();
      });
      push(); move(0, 0.05 + sin(t * 1.4) * 0.12, 1.15 * open + 0.35 + kick); ry(t * 1.5); rx(PI / 2); goldCoin(0.24); pop();
      push(); move(0, -1.45, 0); draw(box(1.5, 0.05, 1.1, 0.04), C.amber, MATTE); pop();
    } },

    // Small models for the three Overview figures
    coins: { field: C.sun, tilt: 0.42, small: true, turn: 0.5, draw: function (s) {
      var t = s.t, d = s.tap < 2 ? s.tap : (t + 1) % 4.2, up = d < 1.1 ? 4 * (d / 1.1) * (1 - d / 1.1) : 0;
      size(0.86); move(0, -0.42, 0);
      for (var i = 0; i < 4; i++) { push(); move(sin(i * 2.4) * 0.1, -0.95 + i * 0.36, cos(i * 1.9) * 0.1); ry(i); goldCoin(1); pop(); }
      push(); move(0, 0.5 + up * 0.85, 0); rx(d < 1.1 ? smooth(d / 1.1) * TAU : 0); goldCoin(1); pop();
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
        push(); move(0, 0.72, -0.12); draw(box(0.45, 0.22, 0.08, 0.05), C.white, MATTE); pop();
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
  function measure(s) { var b = s.ctx ? s.out : s.host; s.w = b.clientWidth; s.h = b.clientHeight; wake(); }

  var heads = {}, active = null;
  Array.prototype.forEach.call(document.querySelectorAll('.view-pane'), function (pane) {
    var name = pane.id.replace('view-', ''), band = pane.querySelector('.band');
    if (!band || !SCENES[name]) return;
    var s = heads[pane.id] = stage(name, band, canvas), drag = null;
    band.addEventListener('pointerdown', function (e) { if (!e.target.closest('button, select, input, label, a')) drag = { x: e.clientX, far: 0 }; });
    window.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x; drag.x = e.clientX; drag.far += Math.abs(dx);
      s.yaw += dx * 0.011; s.vel = dx * 0.6;
    }, { passive: true });
    ['pointerup', 'pointercancel'].forEach(function (n) { window.addEventListener(n, function () { drag = null; }); });
    band.addEventListener('pointermove', function (e) { var r = band.getBoundingClientRect(); s.aim = [(e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1]; }, { passive: true });
    band.addEventListener('pointerleave', function () { s.aim = [0, 0]; });
    band.addEventListener('click', function (e) { if (!e.target.closest('button, select, input, label, a')) poke(s); });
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
  function poke(s) { s.tap = 0; s.tapped = true; }
  root.classList.add('has-3d');

  window.addEventListener('cl:view', function (e) {
    active = heads[e.detail.pane.id] || null;
    if (active) { active.host.insertBefore(canvas, active.host.firstChild); active.born = -e.detail.delay; active.vel = 0; active.yaw = 0; measure(active); }
    stages.forEach(function (s) { if (s.ctx) { s.born = -e.detail.delay - 0.5; measure(s); } });
    wake();
  });
  ['cl:save', 'cl:building-save'].forEach(function (n) { window.addEventListener(n, function () { if (active) poke(active); }); });

  // ── Frames ─────────────────────────────────────────────────────────────────
  var Lx = [-0.46, 0.74, 0.49], LP = null;
  (function () {                                          // light: looks at the middle from upper left
    var z = Lx, x = [z[2], 0, -z[0]], l = Math.hypot(x[0], x[2]); x = [x[0] / l, 0, x[2] / l];
    var y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], k = 1 / 3.1, f = -1 / 6;
    LP = new Float32Array([x[0] * k, y[0] * k, z[0] * f, 0, x[1] * k, y[1] * k, z[1] * f, 0, x[2] * k, y[2] * k, z[2] * f, 0, 0, 0, 0, 1]);
  })();
  function render(s, W, H) {
    var d = s.def, near = 1, far = 30, dist = 9, half = Math.tan(14 * PI / 180), asp = W / H, phone = s.w < 560;
    var grow = s.born < 0 ? 0 : 1 + Math.pow(2, -7 * s.born) * -cos(s.born * 7.5);        // springs up on arrival
    var fit = d.small ? 1.22 : clamp(s.w / 620, 0.74, 1) * (s.name === 'dashboard' ? (phone ? 0.8 : 0.98) : phone ? (s.name === 'tenants' ? 0.92 : 1.02) : 1.16);
    var cx = d.small ? 0 : phone ? 0.54 : 1 - Math.min(0.6, (s.name === 'dashboard' ? 1.05 : 1.5) / asp), cy = d.small ? 0 : phone ? { dashboard: 0.28, tenants: -0.06 }[s.name] || 0.16 : s.name === 'dashboard' ? 0.14 : -0.06;
    var P = new Float32Array([1 / (half * asp), 0, 0, 0, 0, 1 / half, 0, 0, -cx, -cy, -(far + near) / (far - near), -1, 0, 0, -2 * far * near / (far - near), 0]);

    // camera looks slightly down; the model itself turns
    var lean = (d.tilt || 0) + s.lean[1] * 0.22, c = cos(lean), n = sin(lean), eye = [0, n * dist, c * dist];
    var V = new Float32Array([1, 0, 0, 0, 0, c, n, 0, 0, -n, c, 0, 0, 0, -dist, 1]), VP = mul(P, V);

    list.length = 0; reset();
    var sway = d.sway ? sin(s.t * 0.55) * d.sway : (d.turn ? s.t * d.turn + 0.6 : 0);
    push(); size(Math.max(0.001, fit * grow)); move(0, d.small ? 0 : sin(s.t * 0.8) * 0.04, 0); ry(sway + s.yaw + s.lean[0] * 0.35 + (1 - Math.min(1, grow)) * 3);
    d.draw(s); pop();
    var solid = list.length, wide = half * dist * asp;
    s.bits.forEach(function (b, i) {                      // little shapes drifting across the whole header
      var x = ((b.x + s.t * 0.012 * b.v) % 1) * 2 - 1, up = ((b.y + s.t * 0.018 * b.v) % 1) * 2 - 1, z = -1.5 - b.z * 2.5;
      push(); move((x - cx) * wide * 1.15 + s.lean[0] * (b.z - 0.6) * 0.5, (up * 1.15 - cy) * half * dist * 1.1 + sin(s.t * b.v + b.a) * 0.08, z);
      rx(s.t * b.v * 0.7 + b.a); ry(s.t * b.v * 0.5); size(b.s * (phone ? 0.6 : 1) * (1 - 0.75 * smooth((0.15 - x) * 4) * smooth((up - 0.05) * 4)) * Math.max(0, Math.min(1, grow)) * (1 + 0.6 * Math.exp(-s.tap * 3) * sin(s.tap * 12 - i))); draw(b.m, b.c, GLOSS, true); pop();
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
    if (d.floor) {                                        // soft shadow on the ground beneath
      reset(); move(0, d.floor * fit, 0);
      gl.uniform1f(main.u.shade, 1); gl.uniformMatrix4fv(main.u.M, false, M);
      gl.depthMask(false); gl.bindVertexArray(shape.floor.vao); gl.drawElements(gl.TRIANGLES, shape.floor.n, gl.UNSIGNED_SHORT, 0); gl.depthMask(true);
    }
    s.tapped = false;
  }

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
      s.yaw += s.vel * dt; s.vel *= Math.exp(-2.2 * dt);
      if (s.def.sway || s.def.small) s.yaw += (Math.round(s.yaw / TAU) * TAU - s.yaw) * (1 - Math.exp(-1.2 * dt));    // turns back to face you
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
  window.clScene = { stats: function () { return { scale: scale, parts: list.length, running: !!raf, size: [canvas.width, canvas.height], error: gl.getError() }; }, poke: function () { if (active) poke(active); } };
})();
