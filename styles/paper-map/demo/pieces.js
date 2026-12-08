// The pieces that land on the map. Each maker takes a piece from film.js and gives back { w, h, draw(g, t, at), texts, ev }:
//   draw paints it around (0, 0), t = seconds since the beat began; texts = what the viewer must read; ev = sound cues for mix.py
import * as K from './ink.js';
const { u, C, V, mk, clamp, lerp, two, hash, noise1, outCubic, snip } = K, M = mk(8, 8).getContext('2d');
export const X = { img: {}, cuts: {} };   // main.js fills it before any piece is made
const Q = 1.35, pick = v => v && typeof v === 'object' && !Array.isArray(v) ? v[V ? 'tall' : 'wide'] : v;   // Q: pieces are drawn larger than shown, so the camera can push in
const parts = s => [...new Intl.Segmenter('hi', { granularity: 'grapheme' }).segment(s)].map(p => p.segment).filter(c => c.trim());   // a Hindi letter keeps its vowel signs
const width = (s, font) => { M.font = font; return M.measureText(s).width; };

// a piece dropped on the map: it falls the last bit of the way, overshoots a hair and settles
function drop(g, p, t, at, turn = 0, z = 1) {
  const n = Math.round((two(t) - at) * 12); if (two(t) < at - 1e-6) return; const up = [1, .34, -.06, .03][n] ?? 0, k = (1 + .17 * up) * z / Q;
  g.save(); g.rotate(turn + .05 * up * (turn < 0 ? -1 : 1) + (hash(Math.floor(t * 1.5) + p.w) - .5) * .006); g.scale(k, k); const a = g.globalAlpha;
  g.globalAlpha = a * (.34 - .14 * up); g.drawImage(p.s, -p.c.width / 2 + u(7 + 30 * up) * Q, -p.c.height / 2 + u(10 + 40 * up) * Q); g.globalAlpha = a; g.drawImage(p.c, -p.c.width / 2, -p.c.height / 2); g.restore();
}
const art = (w, h, paint) => { const c = mk(w * Q, h * Q), g = c.getContext('2d'); g.scale(Q, Q); g.lineJoin = g.lineCap = 'round'; paint(g, w, h); return c; };
const scrap = (g, w, h, seed, fill, amp = u(5)) => { const j = i => (hash(seed * 3.7 + i) - .5) * 2 * amp; K.path(g, [[amp + j(1), amp + j(2)], [w - amp + j(3), amp + j(4)], [w - amp + j(5), h - amp + j(6)], [amp + j(7), h - amp + j(8)]]); g.fillStyle = fill; g.fill(); };
const still = (p, o, at, extra = {}) => ({ w: p.w / Q, h: p.h / Q, draw: (g, t) => drop(g, p, t, at, o.turn || 0), ev: [{ t: at, type: 'land', v: extra.v || 1 }], texts: [], ...extra });
const hatch = (g, x0, y0, x1, y1, gap, slant = .5) => { g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); g.beginPath(); for (let x = x0 - (y1 - y0) * slant; x < x1; x += gap) { g.moveTo(x, y1); g.lineTo(x + (y1 - y0) * slant, y0); } g.stroke(); g.restore(); };

export const own = o => { const h = u(pick(o.size)); return snip(art(h * o.wide, h, (g, w, h) => o.paint(g, w, h, { u, C, hatch, path: K.path })), u(8) * Q); };

export const MAKE = {
  // a picture cut out along its traced outline (assets/cuts.json)
  cut(o, cue) { const c = X.cuts[o.name]; if (!c) throw new Error('no outline called ' + o.name + ' in assets/cuts.json'); const h = u(pick(o.size)) * Q; return still(snip(K.print(X.img[c.picture], c.outline, h, c), u(9) * Q), o, cue(o.at), { v: 1.5 }); },
  // something the film draws itself: paint(g, w, h, { u, C, hatch, path }) in film.js; size = its height, wide = its width for a height of 1
  drawn(o, cue) { return still(own(o), o, cue(o.at), { v: o.v || 1.3 }); },
  // a word in letters cut from different papers, one after another
  letters(o, cue) {
    const z = u(pick(o.size)), at = cue(o.at), gap = o.gap ?? .07, F = [['Abril', .98], ['Anton', 1], ['Slab', .84], ['Anton', 1], ['Abril', 1], ['Slab', .86]], P = [[C.white, C.ink], [C.ink, C.white], [C.yellow, C.ink], [C.white, C.ink], [C.grey, C.ink], [C.ink, C.yellow]], spaced = new Set(o.text.split(/\s+/).reduce((a, s) => [...a, a.at(-1) + parts(s).length], [0]).slice(1)); let x = 0;
    const L = parts(o.text).map((ch, i) => { if (spaced.has(i)) x += z * .14; const k = i + o.text.length + ch.charCodeAt(0), [f, m] = F[k % F.length], [bg, fg] = o.hit ? [[C.white, C.ink], [C.ink, C.white]][i % 2] : P[(i * 5 + o.text.length) % P.length], s = z * m, font = `${s}px ${f}`, w = width(ch, font) + z * .26, ink = M.measureText(ch), h = Math.max(z * (1.12 + hash(k) * .12), ink.actualBoundingBoxAscent + ink.actualBoundingBoxDescent + z * .3); const c = art(w, h, g => { scrap(g, w, h, k, bg, z * .03); g.font = font; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const b = g.measureText(ch); g.fillText(ch, w / 2, h / 2 + (b.actualBoundingBoxAscent - b.actualBoundingBoxDescent) / 2); }); const l = { p: snip(c, u(1), bg), x: x + w / 2, y: (hash(k * 1.7) - .5) * z * .12, turn: (hash(k * 2.3) - .5) * .13, at: at + i * gap }; x += w - z * .035; return l; });
    return { w: x, h: z * 1.25, draw: (g, t) => { for (const l of L) { g.save(); g.translate(l.x - x / 2, l.y); drop(g, l.p, t, l.at, l.turn); g.restore(); } }, ev: L.map((l, i) => ({ t: l.at, type: o.hit && i === L.length - 1 ? 'hit' : 'land', v: .7 })), texts: [{ text: o.text, at: L.at(-1).at }] };
  },
  // a strip of yellow paper with typewriter letters
  tag(o, cue) { const z = u(pick(o.size) || 48), font = `700 ${z}px Courier`, w = width(o.text, font) + z * 1.1, h = z * 1.62, at = cue(o.at), p = snip(art(w, h, g => { scrap(g, w, h, o.text.length, C.yellow, u(3)); g.font = font; g.fillStyle = C.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.text, w / 2, h * .55); }), u(1), C.yellow); return still(p, { turn: o.turn ?? -.018 }, at, { v: .6, texts: [{ text: o.text, at }] }); },
  // handwriting, written on from left to right, with a line under it if asked
  note(o, cue) {
    const z = u(pick(o.size)), font = `${z}px Brush`, w = width(o.text, font), h = z * 1.1, at = cue(o.at), d = Math.max(.4, o.text.length * .045), pad = z * .3, c = art(w + 2 * pad, h + pad, g => { g.font = font; g.textBaseline = 'middle'; g.lineWidth = z * .26; g.strokeStyle = C.white; g.strokeText(o.text, pad, (h + pad) / 2); g.fillStyle = C.ink; g.fillText(o.text, pad, (h + pad) / 2); }), line = o.line && cue(o.line);
    return { w, h, texts: [{ text: o.text, at: at + d * .9 }], ev: [{ t: at, type: 'pen', d }, ...(o.line ? [{ t: line, type: 'pen', d: .3 }] : [])], draw: (g, t) => { const k = clamp((two(t) - at + 1 / 12) / d); if (two(t) < at - 1e-6) return; g.save(); g.rotate(o.turn || 0); g.drawImage(c, 0, 0, c.width * k, c.height, -w / 2 - pad, -(h + pad) / 2, (w + 2 * pad) * k, h + pad); if (o.line && two(t) >= line - 1e-6) K.brush(g, [[-w * .48, h * .5], [-w * .1, h * .46], [w * .2, h * .52], [w * .49, h * .44]], u(17), C.yellow, { k: (two(t) - line + 1 / 12) / .3 }); g.restore(); } };
  },
  fine(o, cue) { const z = u(V ? 25 : 23), font = `${z}px Fell`, w = width(o.text, font), at = cue(o.at); return { w, h: z * 1.4, ev: [], texts: [{ text: o.text, at, pass: true }], draw: (g, t) => { if (t < at) return; g.globalAlpha *= clamp((t - at) * 4); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = z * .4; g.lineJoin = 'round'; g.strokeStyle = C.sea; g.strokeText(o.text, 0, 0); g.fillStyle = C.ink; g.fillText(o.text, 0, 0); } }; },
  // a pen ring round a place on the map (on: [longitude, latitude])
  ring(o, cue) { const r = u(o.r), at = cue(o.at), d = .42, pts = K.ring(0, 0, r, r * .9, 1.16, r); return { w: 2 * r, h: 2 * r, texts: [], ev: [{ t: at, type: 'pen', d }], draw: (g, t) => { const k = (two(t) - at + 1 / 12) / d; if (k <= 0) return; if (!o.heavy) { g.fillStyle = C.ink; g.beginPath(); g.arc(0, 0, u(9), 0, 7); g.fill(); } K.brush(g, pts, u(o.heavy ? 17 : 10), C.ink, { k, seed: 4 }); } }; },
  // yellow paint thrown down behind something
  splash(o, cue) { const r = u(pick(o.size)) / 2, at = cue(o.at), d = o.d || .4, pts = Array.from({ length: 9 }, (_, i) => [(i % 2 ? 1 : -1) * r * (.96 - .1 * Math.abs(i - 4) / 4 + .05 * noise1(i * 3)), lerp(-r * .5, r * .5, i / 8)]); return { w: 2 * r, h: r, texts: [], ev: [{ t: at, type: 'paint', d }], draw: (g, t) => { const k = (two(t) - at + 1 / 12) / d; if (k > 0) { g.rotate(-.06); K.brush(g, pts, r * .3, C.yellow, { k, dry: .13, n: 34 }); } } }; },
  // a paper page with two bars drawn in brush: bars = [[word, length 0 to 1, when], …]
  ledger(o, cue) {
    const w = u(pick(o.size)), h = w * .74, at = cue(o.at), B = o.bars.map(([s, k, b]) => ({ s, k, at: cue(b) })), row = i => h * (.3 + i * .42), p = snip(art(w, h, g => { scrap(g, w, h, 5, C.white, u(5)); g.strokeStyle = C.ink; g.globalAlpha = .16; g.lineWidth = u(1.6); for (let y = h * .1; y < h * .95; y += h * .07) { g.beginPath(); g.moveTo(w * .05, y); g.lineTo(w * .95, y); g.stroke(); } g.globalAlpha = 1; g.fillStyle = C.ink; g.font = `${h * .15}px Fell`; g.textBaseline = 'alphabetic'; B.forEach((b, i) => g.fillText(b.s, w * .08, row(i) - h * .05)); }), u(2));
    const r = still(p, { turn: .03 }, at, { v: 1.1, texts: B.map(b => ({ text: b.s, at })) }); r.ev.push(...B.map(b => ({ t: b.at, type: 'pen', d: .36 * b.k + .1 }))); return { ...r, draw: (g, t) => { drop(g, p, t, at, .03); g.rotate(.03); B.forEach((b, i) => K.brush(g, [[-w * .42, row(i) + h * .06 - h / 2], [lerp(-w * .42, w * .4, b.k * .5), row(i) + h * .052 - h / 2], [lerp(-w * .42, w * .4, b.k), row(i) + h * .064 - h / 2]], h * .115, i ? C.yellow : C.ink, { k: (two(t) - b.at + 1 / 12) / (.36 * b.k + .1), seed: 3 + i, dry: .16 })); } };
  },
  // a heap of coins
  coins(o, cue) {
    const w = u(pick(o.size)), h = w * .72, p = snip(art(w, h, g => {
      g.strokeStyle = C.ink; g.lineWidth = u(2.6); const rx = w * .135, ry = rx * .36, th = h * .078;
      const coin = (x, y, top) => { g.fillStyle = C.white; g.beginPath(); g.ellipse(x, y + th, rx, ry, 0, 0, Math.PI); g.lineTo(x - rx, y); g.ellipse(x, y, rx, ry, 0, Math.PI, 0, true); g.closePath(); g.fill(); g.stroke(); g.lineWidth = u(1.4); for (let k = 1; k < 13; k++) { const a = k / 13 * Math.PI; g.beginPath(); g.moveTo(x + Math.cos(a) * rx, y + Math.sin(a) * ry); g.lineTo(x + Math.cos(a) * rx, y + Math.sin(a) * ry + th); g.stroke(); } g.lineWidth = u(2.6); g.fillStyle = top ? C.yellow : C.white; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); g.stroke(); if (top) { g.lineWidth = u(1.8); g.beginPath(); g.ellipse(x, y, rx * .76, ry * .76, 0, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x - rx * .34, y + ry * .24); g.lineTo(x - rx * .4, y - ry * .3); g.lineTo(x - rx * .14, y - ry * .02); g.lineTo(x, y - ry * .42); g.lineTo(x + rx * .14, y - ry * .02); g.lineTo(x + rx * .4, y - ry * .3); g.lineTo(x + rx * .34, y + ry * .24); g.closePath(); g.fillStyle = C.ink; g.fill(); g.lineWidth = u(2.6); } };
      for (const [x, y, n] of [[.3, .62, 6], [.7, .64, 5], [.5, .68, 8], [.16, .8, 3], [.84, .81, 2], [.36, .86, 4], [.64, .87, 3]]) for (let i = 0; i < n; i++) coin(w * x + (hash(i + x * 90) - .5) * w * .022, h * y - i * th, i === n - 1);
    }), u(8) * Q); return still(p, o, cue(o.at), { v: 1.3 });
  },
  // the seven islands Bombay was: a sketch from old charts, not a survey
  islands(o, cue) {
    const h = u(pick(o.size)), w = h * .835, at = cue(o.at), k = h / 100, I = [['Mahim', [[26, 13], [31, 11], [34, 15], [33, 21], [28, 24], [24, 20]], 37, 17], ['Worli', [[15, 33], [19, 30], [22, 35], [21, 43], [18, 49], [14, 45], [13, 39]], 4, 28], ['Parel', [[33, 27], [39, 23], [46, 26], [49, 34], [47, 43], [41, 48], [35, 45], [32, 37]], 51, 35], ['Mazagaon', [[45, 52], [49, 50], [52, 55], [50, 61], [46, 60]], 54, 57], ['Bombay', [[21, 56], [27, 52], [33, 53], [38, 51], [42, 56], [41, 64], [44, 70], [41, 76], [36, 72], [32, 66], [27, 67], [22, 72], [18, 69], [19, 62]], 2, 64], ['Old Woman’s Island', [[33, 79], [36, 78], [37, 82], [34, 83]], 39, 82], ['Colaba', [[30, 85], [33, 85.5], [32, 90], [28, 95], [25.5, 94], [28, 89]], 35, 91.5]];
    const p = snip(art(w, h, g => {
      scrap(g, w, h, 8, C.land, u(6)); g.save(); g.beginPath(); g.rect(u(12), u(12), w - u(24), h - u(24)); g.clip(); const all = new Path2D(); for (const [, pts] of I) { const q = K.smooth([...pts, pts[0], pts[1]], 8).slice(0, -8); q.forEach(([x, y], i) => i ? all.lineTo((x + 5) * k, y * k) : all.moveTo((x + 5) * k, y * k)); all.closePath(); }
      for (let d = 4; d > 0; d--) { g.strokeStyle = `rgba(26,24,27,${.62 - d * .12})`; g.lineWidth = 2 * d * u(8) + u(1.8); g.stroke(all); g.strokeStyle = C.land; g.lineWidth = 2 * d * u(8) - u(1.8); g.stroke(all); }
      g.fillStyle = C.yellow; g.fill(all); g.strokeStyle = C.ink; g.lineWidth = u(3.4); g.stroke(all); g.restore();
      g.fillStyle = C.ink; g.textBaseline = 'middle'; g.lineWidth = u(7); g.strokeStyle = C.land; for (const [n, , x, y] of I) { g.font = `italic ${h * (n.length > 10 ? .036 : .044)}px Fell`; g.strokeText(n, (x + 5) * k, y * k); g.fillText(n, (x + 5) * k, y * k); } g.font = `italic ${h * .03}px Fell`; g.globalAlpha = .7; g.fillText('a sketch', 5 * k, 94.5 * k); g.globalAlpha = 1; g.strokeStyle = C.ink; g.lineWidth = u(2.4); g.strokeRect(u(16), u(16), w - u(32), h - u(32));
    }), u(2)); return still(p, { turn: -.035 }, at, { v: 1.4, texts: I.map(([n]) => ({ text: n, at, pass: true })) });
  },
  // a lease with a seal: a prop, not a copy of the real charter
  lease(o, cue) {
    const h = u(pick(o.size)), w = h * .78, at = cue(o.at), p = snip(art(w, h, g => {
      scrap(g, w, h, 11, C.white, u(7)); g.strokeStyle = C.ink; g.lineWidth = u(3); g.strokeRect(w * .06, h * .05, w * .88, h * .9); g.lineWidth = u(1.2); g.strokeRect(w * .075, h * .062, w * .85, h * .876); g.fillStyle = C.ink; g.textAlign = 'center';
      const T = (s, y, z, f = 'Fell') => { g.font = f.replace('#', z * h); if (!f.includes('#')) g.font = `${z * h}px ${f}`; g.fillText(s, w / 2, y * h); }; T('LEASE', .2, .135, 'Abril'); T('the islands of', .29, .052, 'italic #px Fell'); T('Bombay', .395, .12, 'Fell'); T('from the King', .475, .046, 'italic #px Fell'); T('27 March 1668', .545, .054, 'Fell');
      g.globalAlpha = .75; g.lineWidth = u(2); for (let r = 0; r < 5; r++) { g.beginPath(); for (let x = .14; x < (r > 2 ? .56 : .86); x += .006) { const y = .62 + r * .048 + noise1(x * 60 + r * 40) * .0095 + Math.sin(x * 230 + r) * .0035; g[x === .14 ? 'moveTo' : 'lineTo'](x * w, y * h); } g.stroke(); } g.globalAlpha = 1;
      const sx = w * .74, sy = h * .815, r = h * .085; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.2832, q = r * (1 + .07 * noise1(i % 40 * .9 + 2)); g.lineTo(sx + Math.cos(a) * q, sy + Math.sin(a) * q); } g.fillStyle = C.yellow; g.fill(); g.lineWidth = u(3); g.stroke(); g.beginPath(); g.arc(sx, sy, r * .7, 0, 7); g.lineWidth = u(2); g.stroke(); g.fillStyle = C.ink; const c = r * .42; g.beginPath(); for (const [x, y] of [[-1, .7], [-1.1, -.5], [-.5, .05], [0, -.85], [.5, .05], [1.1, -.5], [1, .7]]) g.lineTo(sx + x * c, sy + y * c); g.closePath(); g.fill();
    }), u(2)); return still(p, o, at, { v: 1.6, texts: [{ text: 'LEASE Bombay', at }] });
  },
  // Mumbai today, drawn like the engravings
  skyline(o, cue) {
    const w = u(pick(o.size)), h = w * .46, base = h * .97, p = snip(art(w, h, g => {
      g.strokeStyle = C.ink; const tower = (x, bw, bh, kind = 0) => { const X0 = x * w, W0 = bw * w, Y0 = base - bh * h; g.fillStyle = kind === 3 ? C.yellow : C.white; g.lineWidth = u(3); g.beginPath(); if (kind === 1) { g.moveTo(X0, base); g.lineTo(X0, Y0 + W0 * .5); g.lineTo(X0 + W0, Y0); g.lineTo(X0 + W0, base); } else if (kind === 2) { g.moveTo(X0, base); g.lineTo(X0, Y0 + h * .06); g.lineTo(X0 + W0 * .2, Y0 + h * .06); g.lineTo(X0 + W0 * .2, Y0); g.lineTo(X0 + W0 * .8, Y0); g.lineTo(X0 + W0 * .8, Y0 + h * .06); g.lineTo(X0 + W0, Y0 + h * .06); g.lineTo(X0 + W0, base); } else g.rect(X0, Y0, W0, base - Y0); g.closePath(); g.fill(); g.stroke(); const top = Y0 + (kind === 1 ? W0 * .62 : h * .085); g.lineWidth = u(1.5); for (let y = top; y < base - h * .03; y += h * .032) { g.beginPath(); g.moveTo(X0 + W0 * .12, y); g.lineTo(X0 + W0 * .58, y); g.stroke(); } hatch(g, X0 + W0 * .66, top - h * .02, X0 + W0 - u(2), base, u(5)); };
      for (const a of [[.3, .045, .6], [.365, .04, .78, 1], [.42, .05, .55, 2], [.5, .038, .92], [.552, .05, .7, 2], [.62, .036, .84, 1], [.668, .055, .58], [.742, .04, .74, 3], [.8, .05, .5, 2], [.865, .04, .64, 1], [.92, .05, .42]]) tower(...a); for (const a of [[.335, .05, .36], [.46, .052, .42, 3], [.58, .05, .33], [.7, .052, .4], [.83, .05, .3, 3]]) tower(...a);
      // the sea link: one pylon and its cables
      g.lineWidth = u(6); g.beginPath(); g.moveTo(w * .02, base - h * .13); g.lineTo(w * .31, base - h * .13); g.stroke(); g.lineWidth = u(7); g.beginPath(); g.moveTo(w * .135, base); g.lineTo(w * .16, base - h * .66); g.lineTo(w * .185, base); g.stroke(); g.lineWidth = u(1.8); for (let i = 1; i < 10; i++) for (const d of [-1, 1]) { g.beginPath(); g.moveTo(w * .16, base - h * (.64 - i * .012)); g.lineTo(w * (.16 + d * i * .0148), base - h * .13); g.stroke(); }
      // the Gateway of India, in front
      const gx = w * .22, gw = w * .2, gy = base - h * .4, gh = h * .4; g.fillStyle = C.white; g.lineWidth = u(3.4); g.fillRect(gx, gy, gw, gh); g.strokeRect(gx, gy, gw, gh); g.fillRect(gx - w * .006, gy - h * .035, gw + w * .012, h * .05); g.strokeRect(gx - w * .006, gy - h * .035, gw + w * .012, h * .05);
      for (const x of [0, .27, .63, .9]) { g.fillRect(gx + gw * x, gy - h * .115, gw * .1, h * .08); g.strokeRect(gx + gw * x, gy - h * .115, gw * .1, h * .08); g.beginPath(); g.arc(gx + gw * (x + .05), gy - h * .115, gw * .055, Math.PI, 0); g.fill(); g.stroke(); } const arch = (x, aw, ah) => { const a = gx + gw * x, b = gw * aw, t = base - gh * ah; g.beginPath(); g.moveTo(a, base); g.lineTo(a, t + b * .5); g.quadraticCurveTo(a + b * .06, t + b * .12, a + b / 2, t); g.quadraticCurveTo(a + b * .94, t + b * .12, a + b, t + b * .5); g.lineTo(a + b, base); g.closePath(); g.fillStyle = C.ink; g.fill(); }; arch(.33, .34, .78); arch(.08, .17, .5); arch(.75, .17, .5); g.lineWidth = u(1.4); hatch(g, gx + gw * .68, gy + h * .03, gx + gw * .74, base, u(5)); g.beginPath(); g.moveTo(gx, gy + h * .045); g.lineTo(gx + gw, gy + h * .045); g.stroke();
      g.lineWidth = u(4); g.beginPath(); g.moveTo(w * .01, base); g.lineTo(w * .985, base); g.stroke();
    }), u(9) * Q); return still(p, o, cue(o.at), { v: 1.8 });
  },
};
export { drop, pick, Q };
