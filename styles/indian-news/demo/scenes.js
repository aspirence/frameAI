// The templates. Each takes a scene from film.js and gives back:
//   texts  what the viewer must read: { id, text, at: seconds into the scene, box: [x0, y0, x1, y1], pass: fine print, carry: the next scene keeps it on screen }
//   ev     sound cues (mix.py), draw(g, t, L) with t = seconds into the scene and L = its length, and zoom: how the camera moves in
// cue(x) turns a scene's "at" into seconds: a number is seconds into the scene, 'v4:.5' is halfway through the spoken line v4.
import * as K from './ink.js';
const { W, H, V, u, mk, text, box, fit, width, clamp, lerp, two, sstep, outCubic } = K;

export const C = { paper: '#e6ddca', sheet: '#f9f6ee', print: '#ece4d3', ink: '#1b1815', white: '#f6f1e4', core: '#fbf8f0', red: '#c9241c', shade: '#2a2116' };
export const F = { big: s => `400 ${s}px Rozha`, x: s => `800 ${s}px Mukta`, b: s => `700 ${s}px Mukta`, s: s => `500 ${s}px Mukta` };
export const X = { img: {}, doc: {}, map: null, folio: ['', ''] };   // pictures, documents, the map and the page header: main.js fills it before any template runs
export const B = u(110);   // paper beyond each edge of the frame, for sheets that slide and turn
const Q = 1.06, M = mk(8, 8).getContext('2d'), RED = { dry: .26 };   // Q: pages and slips are drawn a little large, so the camera's push stays sharp
let NEWS, SHEET, SPECK;

// —— pages ——
function page(draw, { base = 'news', folio = true } = {}) {
  const tex = base === 'news' ? (NEWS ||= K.paper(W + 2 * B, H + 2 * B, C.paper, 13, 3)) : (SHEET ||= K.paper(W + 2 * B, H + 2 * B, C.sheet, 6, 8));
  const c = mk((W + 2 * B) * Q, (H + 2 * B) * Q), q = c.getContext('2d'); q.drawImage(tex, 0, 0, c.width, c.height); q.scale(Q, Q); q.translate(B, B);
  if (folio) {
    const m = u(70), y = V ? u(96) : u(44); q.fillStyle = C.ink; q.fillRect(m, y, W - 2 * m, u(6)); q.fillRect(m, y + u(11), W - 2 * m, u(1.6)); q.fillRect(m, y + u(64), W - 2 * m, u(1.6));
    text(q, X.folio[0], m, y + u(50), F.x(u(32)), C.ink); text(q, X.folio[1], W - m, y + u(50), F.s(u(30)), C.ink, 'right');
  }
  draw?.(q); return c;
}
const lay = (g, c) => g.drawImage(c, -B, -B, W + 2 * B, H + 2 * B);
// printed ink on a page: the paper shows through in specks
function inked(q, draw) {
  const c = mk(q.canvas.width, q.canvas.height), o = c.getContext('2d'); o.setTransform(q.getTransform()); draw(o); o.setTransform(1, 0, 0, 1, 0, 0);
  SPECK ||= K.specks((W + 2 * B) * Q, (H + 2 * B) * Q); o.globalCompositeOperation = 'destination-out'; o.globalAlpha = .75; o.drawImage(SPECK, 0, 0);
  q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'multiply'; q.drawImage(c, 0, 0); q.restore();
}
const note = (q, s, x, y, align = 'left', c = C.ink) => { q.save(); q.globalAlpha = .76; text(q, s, x, y, F.s(u(V ? 25 : 22)), c, align); q.restore(); };
const noteBox = (s, x, y, align = 'left') => { const w = width(M, s, F.s(u(V ? 25 : 22))), x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x; return [x0, y - u(24), x0 + w, y + u(8)]; };

// —— pieces of paper ——  drawn once, then dropped on the page; shape(d) = the outline, d px larger all round
function piece(w, h, paint, { seed = 1, amp = 6, edges = 'trbl', fill = C.white, shape } = {}) {
  const p = u(46), c = mk((w + 2 * p) * Q, (h + 2 * p) * Q), s = mk(c.width, c.height), g = c.getContext('2d'), q = s.getContext('2d');
  shape ||= d => K.torn(-d, -d * .8, w + 2 * d, h + 1.8 * d, { amp: u(amp) * (d ? 1.2 : 1), seed: seed + (d ? 5 : 0), edges });
  for (const k of [g, q]) { k.scale(Q, Q); k.translate(p, p); }
  K.path(g, shape(u(5))); g.fillStyle = C.core; g.fill(); K.path(g, shape(0)); g.fillStyle = fill; g.fill(); g.save(); g.clip(); paint?.(g); g.restore();
  q.filter = `blur(${u(8) * Q}px)`; q.fillStyle = C.shade; K.path(q, shape(u(3))); q.fill(); return { c, s, w, h, p };
}
// drop a piece so its centre is at (x, y): it falls the last bit of the way and settles
function put(g, p, x, y, rot, t, at = -9, o = 1) {
  const k = clamp((two(t) - at) / .33); if (two(t) < at - 1e-6) return; const up = 1 - outCubic(k), w = p.w + 2 * p.p, h = p.h + 2 * p.p;
  g.save(); g.translate(x, y); g.rotate(rot + .045 * up * (rot < 0 ? -1 : 1)); g.scale(1 + .2 * up, 1 + .2 * up); const a = (k < .01 ? .55 : 1) * o;
  g.globalAlpha = a * (.24 - .1 * up); g.drawImage(p.s, -w / 2 + u(4 + 26 * up), -h / 2 + u(7 + 36 * up), w, h); g.globalAlpha = a; g.drawImage(p.c, -w / 2, -h / 2, w, h); g.restore();
}
const around = (p, x, y) => [x - p.w / 2, y - p.h / 2, x + p.w / 2, y + p.h / 2];
const label = (s, z, seed = 15) => { const w = width(M, s, F.x(z)) + z * .96; return piece(w, z * 1.62, g => text(g, s, z * .48, z * 1.14, F.x(z), C.white), { fill: C.ink, seed, amp: 4 }); };   // white on black
const tag = (s, seed = 27) => { const z = u(V ? 24 : 21), w = width(M, s, F.s(z)) + z * 1.4; return piece(w, z * 1.75, g => text(g, s, z * .7, z * 1.2, F.s(z), C.ink), { seed, amp: 2 }); };           // a photo credit
function card(lines, z, seed = 9, foot = 62) {   // a headline on white paper; foot: room under it for the pen
  const b = lines.map(s => box(M, s, F.big(z))), a = Math.max(...b.map(k => k.a)), d = Math.max(...b.map(k => k.d)), w = Math.max(...b.map(k => k.w)) + u(92), n = lines.length - 1;
  const p = piece(w, u(34) + a + n * z * 1.06 + d + u(foot), g => lines.forEach((s, i) => text(g, s, u(46), u(34) + a + i * z * 1.06, F.big(z), C.ink)), { seed }); p.lines = lines; return p;
}
function photo(img, crop, w, h, seed = 4, o = {}) {   // a photo in dots on torn newsprint
  const c = K.halftone(img, crop, w * Q, h * Q, { cell: u(6.2) * Q, ink: C.ink, ...o }); return piece(w, h, g => { g.globalCompositeOperation = 'multiply'; g.drawImage(c, 0, 0, w, h); }, { seed, amp: 8, fill: C.print });
}
const cropOf = (s, img, w, h) => s.crop?.[V ? 'tall' : 'wide'] || K.cover(img, w, h, ...(s.focus || []));
const pen = (g, pts, t, at, d, w, o = {}) => two(t) >= at - 1e-6 && K.marker(g, pts, w, C.red, { ...RED, ...o, k: (two(t) - at + 1 / 12) / d });

// —— a word stamped in ink ——  (x, y) = its left end on the baseline
function type(s, font, color = C.ink, sp = 1) {
  const b = box(M, s, font), p = u(16), c = mk((b.w + 2 * p) * Q, (b.a + b.d + 2 * p) * Q), g = c.getContext('2d'); g.scale(Q, Q); text(g, s, p, p + b.a, font, color);
  if (sp) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = .75 * sp; g.drawImage(SPECK ||= K.specks((W + 2 * B) * Q, (H + 2 * B) * Q), -u(90), -u(140)); }
  return { c, p, w: b.w, a: b.a, d: b.d, W: b.w + 2 * p, H: b.a + b.d + 2 * p };
}
function stamp(g, k, x, y, t, at = -9, blend = 'multiply') {
  if (two(t) < at - 1e-6) return; const n = Math.round((two(t) - at) * 12), z = [1.14, 1.03, .99][n] ?? 1; g.save(); g.globalCompositeOperation = blend; g.globalAlpha = n < 1 ? .5 : 1;
  g.translate(x + k.w / 2, y - k.a / 2); g.scale(z, z); g.drawImage(k.c, -k.w / 2 - k.p, -k.a / 2 - k.p, k.W, k.H); g.restore();
}
const wordBox = (k, x, y) => [x, y - k.a, x + k.w, y + k.d];

export const MAKE = {
  // the front page: a photo, the title on torn paper, a date. { photo, crop | focus, title: 'word' or ['line', 'line'], slip, credit }
  title(s, cue) {
    const lines = [].concat(s.title), one = lines.length < 2, z = Math.min(...lines.map(l => fit(M, l, F.big, V ? W * .8 : W * .44, u(V ? (one ? 420 : 250) : (one ? 380 : 220)))));
    const c = card(lines, z), r = V ? [u(70), u(210), W - u(140), u(1030)] : [u(560), u(150), W - u(630), u(750)], im = X.img[s.photo], ph = photo(im, cropOf(s, im, r[2], r[3]), r[2], r[3], 4, { hi: .93, ...s.tone });
    const cx = V ? W / 2 : u(70) + c.w / 2, cy = (V ? u(1110) : u(536)) + c.h / 2, lb = label(s.slip, u(V ? 74 : 62)), lx = V ? W / 2 : cx - c.w / 2 + u(40) + lb.w / 2, ly = cy + c.h / 2 - u(4) + lb.h / 2;
    const x0 = cx - c.w / 2, y1 = cy + c.h / 2, line = [[x0 + u(28), y1 - u(34)], [x0 + c.w * .34, y1 - u(40)], [x0 + c.w * .68, y1 - u(30)], [x0 + c.w - u(23), y1 - u(38)]];
    const nx = W - u(70), ny = H - u(V ? 80 : 44), pg = page(q => note(q, s.credit, nx, ny, 'right')), a = cue(s.at ?? .12), b = a + .25, p = a + .56;
    return {
      zoom: { x: W * .5, y: H * .42, k: .034 }, ev: [{ t: a, type: 'land', v: 1 }, { t: b, type: 'land', v: .6 }, { t: p, type: 'pen', d: .34 }],
      texts: [...lines.map((l, i) => ({ id: 'title' + i, text: l, at: a, box: around(c, cx, cy) })), { id: 'slip', text: s.slip, at: b, box: around(lb, lx, ly) }, { id: 'credit', text: s.credit, at: 0, box: noteBox(s.credit, nx, ny, 'right'), pass: true }],
      draw(g, t) { lay(g, pg); put(g, ph, r[0] + r[2] / 2, r[1] + r[3] / 2, -.012, t); put(g, c, cx, cy, .012, t, a); put(g, lb, lx, ly, -.01, t, b); pen(g, line, t, p, .34, u(15), { seed: 3 }); },
    };
  },

  // India, one state inked in, one place ringed. { state, place, name, above: the line over the name, slip, ring: when the pen goes round }
  map(s, cue) {
    const m = X.map, v = V ? { x: 246, y: -23, s: u(.295), cx: W / 2, cy: u(1274) } : { x: 246, y: -23, s: u(.267), cx: W * .715, cy: u(601) }, P = m.places[s.place], [bx, by] = K.at(P, v), rx = u(V ? 176 : 166), ry = u(V ? 131 : 124);
    const zn = fit(M, s.name, F.big, V ? W * .74 : u(660), u(V ? 290 : 262)), x = u(V ? 68 : 66), yo = V ? u(300) : u(310), yn = V ? u(556) : u(548), lb = label(s.slip, fit(M, s.slip, F.x, V ? W * .8 : u(640), u(V ? 58 : 50)), 21), lx = u(72) + lb.w / 2, ly = V ? u(662) : u(686);
    const bare = page(null, { folio: false }), full = page(q => { inked(q, o => { text(o, s.name, x, yn, F.big(zn), C.ink); text(o, s.above, u(76), yo, F.x(u(60)), C.ink); }); note(q, m.credit, u(72), H - u(V ? 80 : 44)); });
    const sea = mk(W, H), q = sea.getContext('2d'); q.strokeStyle = C.ink; q.lineWidth = u(1.1); q.globalAlpha = .34; for (let y = V ? u(640) : u(124); y < H; y += u(7)) { q.beginPath(); q.moveTo(0, y); q.lineTo(W, y); q.stroke(); }
    q.globalAlpha = 1; q.globalCompositeOperation = 'destination-out'; for (const r of [m.land, m.india]) { K.rings(q, r, v); q.fill(); q.lineWidth = u(9); q.stroke(); }
    const f = V ? q.createLinearGradient(0, u(700), 0, u(1060)) : q.createLinearGradient(W * .36, 0, W * .47, 0); f.addColorStop(0, '#000'); f.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = f; q.fillRect(0, 0, V ? W : W * .47, V ? u(1060) : H);
    const tile = mk(40, 40), d = tile.getContext('2d'); d.fillStyle = C.ink; for (const [a, b] of [[10, 10], [30, 30]]) { d.beginPath(); d.arc(a, b, 7.6, 0, 7); d.fill(); }
    const dots = M.createPattern(tile, 'repeat'); dots.setTransform(new DOMMatrix().scale(u(9.2) / 40)); const a = cue(s.ring ?? .5), sl = cue(s.at ?? .42);
    const ex = x + width(M, s.name, F.big(zn)) + u(46), ey = yn - zn * .3, dx = ex - bx, dy = ey - by, far = Math.hypot(dx / rx, dy / ry), sx = bx + dx / far * 1.03, sy = by + dy / far * 1.03;   // straight from the ring to the name, wherever the place is
    const line = [[sx, sy], [(sx + ex) / 2 + u(6), (sy + ey) / 2 + u(10)], [ex, ey]];
    return {
      zoom: { x: W * .4, y: H * .5, k: .012 }, hole: (e, t, L) => { const z = (1 + .045 * t / L) * 18 ** (e ** 3), k = sstep(0, 1, e); return { x: lerp(bx, W / 2, k), y: lerp(by, H / 2, k), z, rx: rx * .94 * z, ry: ry * .94 * z }; },
      ev: [{ t: sl, type: 'land', v: .7 }, { t: a, type: 'pen', d: .46 }, ...(V ? [] : [{ t: a + .5, type: 'pen', d: .2 }])],
      texts: [{ id: 'name', text: s.name, at: .4, box: [x, yn - zn * .95, x + width(M, s.name, F.big(zn)), yn + zn * .1] }, { id: 'above', text: s.above, at: .4, box: [u(76), yo - u(58), u(76) + width(M, s.above, F.x(u(60))), yo + u(10)] }, { id: 'slip', text: s.slip, at: sl, box: around(lb, lx, ly) }, { id: 'credit', text: m.credit, at: 0, box: noteBox(m.credit, u(72), H - u(V ? 80 : 44)), pass: true }],
      draw(g, t, L, e = 0) {   // e: the dive through the ring, 0 to 1
        lay(g, bare); g.save(); g.globalAlpha = 1 - clamp(e * 4); lay(g, full); g.restore(); const h = this.hole(e, t, L), z = h.z;
        const move = () => { g.translate(h.x, h.y); g.scale(z, z); g.translate(-bx, -by); }; g.save(); if (!e) { g.beginPath(); V ? g.rect(-B, u(172), W + 2 * B, H + B) : g.rect(W * .36, u(112), W, H + B); g.clip(); }   // the sea and the neighbours stay below the header
        move(); g.drawImage(sea, 0, 0); g.strokeStyle = C.ink; g.lineWidth = u(1); g.globalAlpha = V ? .22 : .3; K.rings(g, m.land, v); g.stroke(); g.restore(); g.save(); move();
        K.rings(g, m.india, v); g.fillStyle = C.paper; g.fill(); g.fillStyle = dots; g.fill(); g.lineWidth = u(3); g.lineJoin = 'round'; g.strokeStyle = C.ink; g.stroke();
        g.save(); g.beginPath(); g.arc(bx, by, v.s * 560 * outCubic((two(t) - .16) / .42), 0, 7); g.clip(); K.rings(g, m.states[s.state], v); g.fillStyle = C.ink; g.fill(); g.restore();   // the ink spreads from the place
        g.fillStyle = C.white; g.beginPath(); g.arc(bx, by, u(8), 0, 7); g.fill(); pen(g, K.ring(bx, by, rx, ry, 1.1, 4), t, a, .46, u(13), { seed: 8, blend: 'source-over' }); g.restore();
        if (!V && e < .25) { g.save(); g.globalAlpha = 1 - e * 4; pen(g, line, t, a + .5, .2, u(11), { seed: 2, blend: 'source-over', dry: .3 }); g.restore(); } if (e < .25) put(g, lb, lx, ly, -.006, t, sl, 1 - e * 4);   // every word is gone before the map grows over it
      },
    };
  },

  // a photo that fills the frame, in newspaper dots. { photo, crop | focus, slip: what it shows (there from the start, or slipAt), big: the headline, at, credit }
  photo(s, cue) {
    const im = X.img[s.photo], [x, y, w, h] = cropOf(s, im, W, H), k = w / W * B, hw = (W + 2 * B) * Q, hh = (H + 2 * B) * Q, c = K.halftone(im, [x - k, y - k, w + 2 * k, h + 2 * k], hw, hh, { cell: u(6.6) * Q, ink: C.ink, hi: .92, ...s.tone });
    const pg = page(q => { q.save(); q.globalCompositeOperation = 'multiply'; q.drawImage(c, -B, -B, W + 2 * B, H + 2 * B); q.restore(); }, { folio: false }), lines = [].concat(s.big), one = lines.length < 2;
    const z = Math.min(...lines.map(l => fit(M, l, F.big, V ? W * .8 : W * .46, u(V ? (one ? 250 : 200) : (one ? 210 : 170))))), cd = card(lines, z, 33, 40), cx = V ? W / 2 : u(84) + cd.w / 2, cy = V ? u(1370) : H - u(104) - cd.h / 2;
    const lb = label(s.slip, u(V ? 64 : 58), 17), lx = u(84) + lb.w / 2, ly = V ? u(236) : u(124), tg = tag(s.credit), tx = V ? W / 2 : W - u(60) - tg.w / 2, ty = V ? cy + cd.h / 2 + u(64) : H - u(54), a = cue(s.slipAt ?? -1), b = cue(s.at ?? .6);
    return {
      zoom: { x: W * .5, y: H * .5, k: .04 }, ev: [{ t: a, type: 'land', v: .5 }, { t: b, type: 'land', v: 1 }].filter(e => e.t > 0),
      texts: [{ id: 'label', text: s.slip, at: a, box: around(lb, lx, ly) }, ...lines.map((l, i) => ({ id: 'big' + i, text: l, at: b, box: around(cd, cx, cy) })), { id: 'credit', text: s.credit, at: 0, box: around(tg, tx, ty), pass: true }],
      draw(g, t) { lay(g, pg); put(g, lb, lx, ly, -.012, t, a); put(g, cd, cx, cy, .01, t, b); put(g, tg, tx, ty, 0, t); },
    };
  },

  // a page of a real document; the camera moves in as the pen marks it, and a strip below says it in Hindi.
  // { doc, slip: what it is, marks: [{ on: a mark in docs.json, how: 'ring' | 'line', at }], strip: { before, value, after, at }, note }
  document(s, cue) {
    const D = X.doc[s.doc], mk0 = s.marks.map(m => ({ ...m, b: D.marks[m.on], at: cue(m.at) })), bb = [0, 1, 2, 3].map(i => Math[i < 2 ? 'min' : 'max'](...mk0.map(m => m.b[i]))), top = H - u(V ? 640 : 258);
    const s1 = Math.min(W * (V ? .86 : .78) / (bb[2] - bb[0]), top * .5 / (bb[3] - bb[1]), 2.1 * W / D.w), s0 = s1 * .78, X1 = (bb[0] + bb[2]) / 2, Y1 = (bb[1] + bb[3]) / 2, X0 = V ? X1 : lerp(X1, D.w * .55, .55), cy = top * .5 + (V ? 0 : u(48)), rot = -.02;
    const pad = 1.14, cw = W / s0 * pad, ch = (top + B) / s0 * pad * 1.1, ox = (X0 + X1) / 2 - cw / 2, oy = Y1 - ch / 2, part = mk(cw * s1, ch * s1), q = part.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(X.img[s.doc], -ox * s1, -oy * s1, D.w * s1, D.h * s1);
    const pg = page(null, { base: 'sheet', folio: false }), st = piece(W + 2 * B, H - top + B, null, { fill: C.ink, seed: 31, amp: 8, edges: 't' }), sh = s.strip, z = u(V ? 96 : 108), zv = u(V ? 220 : 186), yb = top + u(V ? 316 : 166);
    const A = type(sh.before, F.b(z), C.white, 0), N = type(sh.value, F.x(zv), C.white, 0), E = type(sh.after, F.b(z), C.white, 0), gap = u(34), xs = V ? [u(84), u(84), u(84) + N.w + gap] : [u(84), u(84) + A.w + gap, u(84) + A.w + N.w + gap * 2], ya = V ? top + u(126) : yb, sa = cue(sh.in ?? .16), na = cue(sh.at), lb = label(s.slip, u(V ? 64 : 58), 23), lx = u(84) + lb.w / 2, ly = V ? u(236) : u(124);
    const ny = V ? top + u(396) : top + u(228), tilt = (g, t, L) => { const k = K.inOut(clamp(t / (L * .86))), z = Math.exp(lerp(Math.log(s0), Math.log(s1), k)); g.translate(W / 2, cy); g.rotate(rot); g.scale(z, z); g.translate(-lerp(X0, X1, k), -Y1); };
    return {
      ev: [{ t: sa, type: 'land', v: .8 }, ...mk0.map(m => ({ t: m.at, type: 'pen', d: m.how === 'line' ? .3 : .42 })), { t: na, type: 'stamp', v: .7 }],
      texts: [{ id: 'label', text: s.slip, at: 0, box: around(lb, lx, ly) }, { id: 'before', text: sh.before, at: sa + .1, box: wordBox(A, xs[0], ya) }, { id: 'n:' + sh.value, text: sh.value, at: na, box: wordBox(N, xs[1], yb), carry: sh.carry }, { id: 'after', text: sh.after, at: sa + .1, box: wordBox(E, xs[2], yb) }, { id: 'note', text: s.note, at: sa, box: noteBox(s.note, u(88), ny), pass: true }],
      draw(g, t, L) {
        lay(g, pg); g.save(); tilt(g, t, L); g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(part, ox, oy, cw, ch); g.restore();
        for (const [i, m] of mk0.entries()) { const [x0, y0, x1, y1] = m.b, h = y1 - y0, w = u(11) / s1; m.how === 'line' ? pen(g, [[x0 - h * .1, y1 + h * .12], [(x0 + x1) / 2, y1 + h * .2], [x1 + h * .1, y1 + h * .08]], t, m.at, .3, w, { seed: i + 2, dry: .14, n: 10 }) : pen(g, K.ring((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) * .72, h * 1.02, 1.14, i + 2), t, m.at, .42, w, { seed: i + 5, dry: .12, n: 11 }); }
        g.restore(); put(g, lb, lx, ly, -.012, t); const up = 1 - outCubic((two(t) - sa) / .3); if (two(t) < sa - 1e-6) return; g.save(); g.translate(0, up * (H - top + u(40))); put(g, st, W / 2, top + st.h / 2, 0, 9);
        stamp(g, A, xs[0], ya, 9, 0, 'source-over'); stamp(g, E, xs[2], yb, 9, 0, 'source-over'); note(g, s.note, u(88), ny, 'left', C.white); if (two(t) < na) { g.fillStyle = C.white; g.fillRect(xs[1], yb + u(4), N.w, u(6)); } stamp(g, N, xs[1], yb, t, na, 'source-over'); g.restore();
      },
    };
  },

  // a figure that kept changing: each new one is stamped, the one before is struck out, the last is the biggest. { title, rows: [[year, value], …], at: [when each lands], note }
  count(s, cue) {
    const n = s.rows.length - 1, at = s.rows.map((_, i) => s.at?.[i] === undefined ? i * .4 - .1 : cue(s.at[i])), zt = fit(M, s.title, F.big, W - u(150), u(V ? 150 : 128)), zo = V ? u(205) : Math.min(u(190), ...s.rows.slice(0, n).map(r => fit(M, r[1], F.big, (W - u(140)) / n - u(90), u(190))));
    const col = (W - u(140) + u(52)) / n, zl = fit(M, s.rows[n][1], F.big, V ? W - u(170) : W * .62, u(V ? 400 : 430)), R = s.rows.map(([y, v], i) => ({ y, v, k: type(v, F.big(i < n ? zo : zl)), l: type(y, F.b(u(i < n ? (V ? 54 : 44) : (V ? 60 : 56)))) }));
    R.forEach((r, i) => { const L = i === n; if (V) { const Y = u(580 + i * 225); r.p = L ? [(W - r.k.w) / 2, u(1650)] : [W - u(100) - r.k.w, Y + u(22)]; r.q = [u(90), L ? u(1310) : Y]; } else { const x = u(76) + i * col; r.p = L ? [W / 2 + u(90) - r.k.w / 2, u(950)] : [x - u(4), u(528)]; r.q = [u(76) + (L ? 0 : i * col), L ? u(672) : u(372)]; } });
    const nx = V ? W / 2 : u(76), ny = H - u(V ? 80 : 40), al = V ? 'center' : 'left', pg = page(q => {
      inked(q, o => { V ? text(o, s.title, W / 2, u(330), F.big(zt), C.ink, 'center') : text(o, s.title, u(72), u(262), F.big(zt), C.ink); o.fillStyle = C.ink; if (V) for (let i = 0; i < n; i++) o.fillRect(u(80), u(646 + i * 225), W - u(160), u(1.6)); else { for (let i = 1; i < n; i++) o.fillRect(u(76) + i * col - u(52), u(330), u(1.8), u(220)); o.fillRect(u(70), u(588), W - u(140), u(1.8)); } });
      note(q, s.note, nx, ny, al);
    });
    const cut = R.slice(0, n).map((r, i) => ({ at: at[i + 1] - .17, pts: [[r.p[0] - u(24), r.p[1] - zo * .24], [r.p[0] + r.k.w * .5, r.p[1] - zo * .37], [r.p[0] + r.k.w + u(24), r.p[1] - zo * .44]] })), Lr = R[n], yu = Lr.p[1] + u(V ? 68 : 86), end = cue(s.line ?? at[n] + .9);
    const under = [[Lr.p[0] - u(16), yu], [Lr.p[0] + Lr.k.w * .45, yu - u(13)], [Lr.p[0] + Lr.k.w + u(12), yu + u(4)]];
    return {
      zoom: { x: W * .5, y: H * .6, k: .024 }, ev: [...R.map((r, i) => ({ t: at[i], type: i < n ? 'stamp' : 'hit', v: 1 })).filter(e => e.t > 0), ...cut.map(c => ({ t: c.at, type: 'pen', d: .2 })), { t: end, type: 'pen', d: .36 }],
      texts: [{ id: 'count', text: s.title, at: 0, box: V ? [(W - width(M, s.title, F.big(zt))) / 2, u(330) - zt, (W + width(M, s.title, F.big(zt))) / 2, u(360)] : [u(72), u(262) - zt, u(72) + width(M, s.title, F.big(zt)), u(290)] },
        ...R.flatMap((r, i) => [{ id: 'y:' + r.y, text: r.y, at: Math.max(0, at[i]), box: wordBox(r.l, ...r.q) }, { id: 'n:' + r.v, text: r.v, at: Math.max(0, at[i]), box: wordBox(r.k, ...r.p) }]), { id: 'note', text: s.note, at: 0, box: noteBox(s.note, nx, ny, al), pass: true }],
      draw(g, t) { lay(g, pg); R.forEach((r, i) => { stamp(g, r.l, ...r.q, t, at[i] <= 0 ? -9 : at[i]); stamp(g, r.k, ...r.p, t, at[i] <= 0 ? -9 : at[i]); }); cut.forEach((c, i) => pen(g, c.pts, t, c.at, .2, u(16), { seed: i + 3 })); pen(g, under, t, end, .36, u(18), { seed: 12 }); },
    };
  },

  // the last page: a figure cut out of its photo, two lines, who says so, the sources. { photo, cut: its outline in the photo's pixels, slip, big: ['line', 'line'], at: [when each lands], line: when the pen underlines, notes: [...] }
  end(s, cue) {
    const im = X.img[s.photo], bb = [0, 1].map(i => [Math.min(...s.cut.map(p => p[i])), Math.max(...s.cut.map(p => p[i]))]), hgt = V ? u(1050) : u(930), k = hgt / (bb[1][1] - bb[1][0]), w = (bb[0][1] - bb[0][0]) * k, pts = s.cut.map(([x, y]) => [(x - bb[0][0]) * k, (y - bb[1][0]) * k]);
    const dots = K.halftone(im, [bb[0][0], bb[1][0], bb[0][1] - bb[0][0], bb[1][1] - bb[1][0]], w * Q, hgt * Q, { cell: u(6.2) * Q, ink: C.ink, ...s.tone });
    const fig = piece(w, hgt, g => { g.globalCompositeOperation = 'multiply'; g.drawImage(dots, 0, 0, w, hgt); }, { fill: C.print, shape: d => d ? grow(pts, d * 2) : pts }), fx = V ? W - u(40) - w / 2 : u(1500), fy = H - hgt / 2 + u(10);
    const big = s.big, lb = label(s.slip, fit(M, s.slip, F.x, V ? W * .76 : W * .4, u(V ? 60 : 54)), 19), lx = u(72) + lb.w / 2, ly = V ? u(262) : u(226), T = big.map((l, i) => type(l, F.big(fit(M, l, F.big, V ? W - u(150) : W * .55, u(V ? [170, 210][i] ?? 190 : [176, 224][i] ?? 190))))), ys = V ? [u(500), u(740)] : [u(476), u(722)], at = big.map((_, i) => cue(s.at?.[i] ?? .5 + i * .4)), a = cue(s.slipAt ?? .3);
    const zn = u(V ? 25 : 22), n0 = V ? H - u(130) - (s.notes.length - 1) * zn * 1.5 : H - u(44) - (s.notes.length - 1) * zn * 1.5, pg = page(q => s.notes.forEach((l, i) => note(q, l, u(76), n0 + i * zn * 1.5))), end = cue(s.line), l1 = T.at(-1), y1 = ys[T.length - 1];
    return {
      zoom: { x: W * .42, y: H * .6, k: .03 }, ev: [{ t: a, type: 'land', v: .7 }, ...at.map(t => ({ t, type: 'stamp', v: 1 })), { t: end, type: 'pen', d: .4 }],
      texts: [{ id: 'who', text: s.slip, at: a, box: around(lb, lx, ly) }, ...big.map((l, i) => ({ id: 'end' + i, text: l, at: at[i], box: wordBox(T[i], u(72), ys[i]) })), ...s.notes.map((l, i) => ({ id: 'src' + i, text: l, at: 0, box: noteBox(l, u(76), n0 + i * zn * 1.5), pass: true }))],
      draw(g, t) { lay(g, pg); put(g, fig, fx, fy, 0, t); put(g, lb, lx, ly, -.01, t, a); T.forEach((k, i) => stamp(g, k, u(72), ys[i], t, at[i])); pen(g, [[u(70), y1 + u(66)], [u(72) + l1.w * .5, y1 + u(56)], [u(72) + l1.w + u(10), y1 + u(70)]], t, end, .4, u(17), { seed: 6 }); },
    };
  },
};
// a shape grown by d: scissors leave a white edge round a cut-out (the bottom stays where it is: it runs off the page)
function grow(p, d) {
  const n = p.length, a = p.reduce((s, [x, y], i) => { const [x2, y2] = p[(i + 1) % n]; return s + x * y2 - x2 * y; }, 0) > 0 ? 1 : -1;
  return p.map(([x, y], i) => { const [x0, y0] = p[(i + n - 1) % n], [x2, y2] = p[(i + 1) % n], l = Math.hypot(x2 - x0, y2 - y0) || 1; return [x + a * (y2 - y0) / l * d, y - a * (x2 - x0) / l * d]; });
}
