/**
 * FLOOR PLAN DRAWING BOARD
 * One floor seen from above: drag rooms, pull their corners, draw new ones and
 * drag people from room to room. It keeps no records. building.js tells it what
 * to show, and it reports what the user did. The rules about boxes (no overlaps,
 * smallest size) are in building-core.js.
 */
(function () {
  'use strict';

  var C = window.BuildingCalc, P = C && C.PLAN;
  if (!P) return;

  window.createFloorPlan = function (host, on) {
    if (!host) return null;
    host.innerHTML = '<div class="pl-sheet"><div class="pl-rooms"></div><div class="pl-ghost"></div><span class="pl-street">Street</span></div>';
    var sheet = host.firstChild, layer = sheet.firstChild, ghost = layer.nextSibling;
    var now = null, nodes = {}, drag = null, waiting = false;

    function place(el, b) {
      el.style.left = b.x / P.w * 100 + '%'; el.style.top = b.y / P.h * 100 + '%';
      el.style.width = b.w / P.w * 100 + '%'; el.style.height = b.h / P.h * 100 + '%';
    }
    function text(tag, cls, value) { var n = document.createElement(tag); n.className = cls; n.textContent = value; return n; }
    function fill(el, r) {
      el.textContent = '';
      el.appendChild(text('b', 'pl-name', r.name));
      el.appendChild(text('small', 'pl-kind', r.kind));
      var people = text('div', 'pl-people', '');
      r.people.forEach(function (p) {
        var t = text('button', 'pl-person', ''), face = text('i', 'bx-face', p.name.charAt(0).toUpperCase());
        t.type = 'button'; t.dataset.person = p.id; t.setAttribute('aria-label', p.name); face.style.background = '#' + p.colour;
        t.appendChild(face); t.appendChild(text('span', '', p.name));
        people.appendChild(t);
      });
      el.appendChild(people);
      ['nw', 'ne', 'sw', 'se'].forEach(function (g) { var n = text('i', 'pl-grip is-' + g, ''); n.dataset.grip = g; el.appendChild(n); });
    }
    function render(next) {
      now = next;
      if (drag) { waiting = true; return; }                  // not while something is held
      host.classList.toggle('is-on', !!now);
      if (!now) { layer.textContent = ''; nodes = {}; return; }
      var seen = {};
      now.rooms.forEach(function (r) {
        var b = now.boxes[r.id], el = nodes[r.id], key = JSON.stringify([r.name, r.kind, r.people.map(function (p) { return [p.id, p.name]; })]);
        if (!b) return;
        seen[r.id] = 1;
        if (!el) { el = nodes[r.id] = document.createElement('div'); el.dataset.room = r.id; layer.appendChild(el); }
        if (el._key !== key) { el._key = key; fill(el, r); }
        el.className = 'pl-room is-' + r.state + (r.id === now.selected ? ' is-picked' : '') + (b.w < 8 || b.h < 7 ? ' is-small' : '');
        place(el, b);
      });
      Object.keys(nodes).forEach(function (id) { if (!seen[id]) { nodes[id].remove(); delete nodes[id]; } });
    }

    function cell(e) { var r = sheet.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * P.w, y: (e.clientY - r.top) / r.height * P.h }; }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function roomAt(e) {
      var el = document.elementsFromPoint(e.clientX, e.clientY).filter(function (n) { return n.classList && n.classList.contains('pl-room'); })[0];
      return el ? el.dataset.room : '';
    }
    function show(boxes) { Object.keys(nodes).forEach(function (id) { place(nodes[id], boxes[id] || now.boxes[id]); }); }

    sheet.addEventListener('pointerdown', function (e) {
      if (!now || drag || (e.pointerType === 'mouse' && e.button)) return;
      var person = e.target.closest('.pl-person'), grip = e.target.closest('.pl-grip'), el = e.target.closest('.pl-room'), at = cell(e), id = el && el.dataset.room;
      drag = { id: id, pointer: e.pointerId, at: at, x: e.clientX, y: e.clientY, far: false, out: null };
      if (person) { drag.kind = 'person'; drag.person = person.dataset.person; drag.el = person; }
      else if (grip) { drag.kind = 'size'; drag.grip = grip.dataset.grip; }
      else if (el) drag.kind = 'room';
      else drag.kind = 'draw';
      if (id) drag.box = now.boxes[id];
    });
    window.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.pointer) return;
      if (!drag.far) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
        drag.far = true;
        try { sheet.setPointerCapture(e.pointerId); } catch (x) {}
        if (drag.kind !== 'person' && drag.id) { nodes[drag.id].classList.add('is-held'); }
        if (drag.kind === 'person') drag.el.classList.add('is-held');
      }
      var p = cell(e), b = drag.box, o = null, to;
      if (drag.kind === 'person') {
        drag.el.style.transform = 'translate(' + (e.clientX - drag.x) + 'px,' + (e.clientY - drag.y) + 'px) scale(1.15)';
        to = roomAt(e);
        Object.keys(nodes).forEach(function (k) { nodes[k].classList.toggle('is-target', k === to && to !== drag.id); });
        drag.to = to;
      } else if (drag.kind === 'room') {
        var raw = { x: clamp(b.x + p.x - drag.at.x, 0, P.w - b.w), y: clamp(b.y + p.y - drag.at.y, 0, P.h - b.h), w: b.w, h: b.h };
        o = C.moveBox(now.boxes, drag.id, { x: Math.round(raw.x), y: Math.round(raw.y), w: b.w, h: b.h });
        if (o) drag.out = o;
        place(nodes[drag.id], raw);
        ghost.className = 'pl-ghost is-on'; place(ghost, (drag.out || now.boxes)[drag.id]);
        var swap = drag.out && Object.keys(drag.out).filter(function (k) { return k !== drag.id; })[0];
        Object.keys(nodes).forEach(function (k) { nodes[k].classList.toggle('is-target', k === swap); });
      } else if (drag.kind === 'size') {
        var l = b.x, t = b.y, r = b.x + b.w, d = b.y + b.h, dx = Math.round(p.x - drag.at.x), dy = Math.round(p.y - drag.at.y);
        if (/w/.test(drag.grip)) l = clamp(l + dx, 0, r - P.min); else r = clamp(r + dx, l + P.min, P.w);
        if (/n/.test(drag.grip)) t = clamp(t + dy, 0, d - P.min); else d = clamp(d + dy, t + P.min, P.h);
        o = C.resizeBox(now.boxes, drag.id, { x: l, y: t, w: r - l, h: d - t });
        if (o) { drag.out = o; show(o); }
      } else {
        var x0 = Math.floor(Math.min(p.x, drag.at.x)), y0 = Math.floor(Math.min(p.y, drag.at.y)), x1 = Math.ceil(Math.max(p.x, drag.at.x)), y1 = Math.ceil(Math.max(p.y, drag.at.y));
        x0 = clamp(x0, 0, P.w); y0 = clamp(y0, 0, P.h); x1 = clamp(x1, 0, P.w); y1 = clamp(y1, 0, P.h);
        to = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
        if (C.isFree(now.boxes, to)) { drag.out = C.onPlan(to) ? to : null; ghost.className = 'pl-ghost is-on is-new' + (drag.out ? '' : ' is-tiny'); place(ghost, to); }
      }
    });
    function end(e, cancelled) {
      if (!drag || e.pointerId !== drag.pointer) return;
      var d = drag; drag = null;
      ghost.className = 'pl-ghost';
      Object.keys(nodes).forEach(function (k) { nodes[k].classList.remove('is-held', 'is-target'); });
      if (d.el) { d.el.classList.remove('is-held'); d.el.style.transform = ''; }
      if (now) {
        if (!d.far && !cancelled) {                          // a tap
          if (d.kind === 'person') on.person(d.person); else on.select(d.id || '');
        } else if (!cancelled) {
          if (d.kind === 'person') { if (d.to && d.to !== d.id) on.move(d.person, d.to); }
          else if (d.kind === 'draw') { if (d.out) on.draw(d.out); }
          else if (d.out && JSON.stringify(d.out[d.id]) !== JSON.stringify(d.box)) on.change(d.id, d.out, d.kind === 'size' ? 'Resized' : 'Moved');
          if (d.kind === 'room' || d.kind === 'size') on.select(d.id);
        }
      }
      if (waiting || now) { waiting = false; render(now); }
    }
    window.addEventListener('pointerup', function (e) { end(e, false); });
    window.addEventListener('pointercancel', function (e) { end(e, true); });
    // The keyboard reaches people as buttons; the pointer is handled above
    sheet.addEventListener('keydown', function (e) { var p = e.target.closest('.pl-person'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); on.person(p.dataset.person); } });

    return { render: render };
  };
})();
