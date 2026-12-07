// What this style is drawn with: type, newsprint, halftone dots, torn edges, a red marker pen and the map. Plain canvas, no libraries.
export const W = innerWidth, H = innerHeight, V = H > W, U = Math.min(W, H) / 1080, u = x => x * U;   // u(1) = 1 px in 1920x1080 and 1080x1920
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const outCubic = k => 1 - (1 - clamp(k)) ** 3, inCubic = k => clamp(k) ** 3, inOut = k => sstep(0, 1, k);
export const two = t => Math.floor(t * 12 + 1e-4) / 12;   // paper and pen move on twos (12 drawings a second, like stop motion); the camera moves on every frame
export const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export const noise1 = x => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return lerp(hash(i), hash(i + 1), k) * 2 - 1; };
export function noise2(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h);
  return lerp(lerp(hash2(i, j), hash2(i + 1, j), a), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), a), b);
}
export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
export const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('no picture: ' + src)); i.src = src; });

// —— type ——  letter spacing stays 0 and a word is never split: Devanagari's top line and its conjuncts break otherwise
export function text(g, s, x, y, font, color, align = 'left') { g.font = font; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); }
export const width = (g, s, font) => { g.font = font; return g.measureText(s).width; };
export function box(g, s, font) { g.font = font; g.textAlign = 'left'; const m = g.measureText(s); return { w: m.width, l: m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent }; }
export const fit = (g, s, font, max, size) => { const w = width(g, s, font(size)); return w > max ? size * max / w : size; };

// —— newsprint ——  broad stains, grain and fibres around one colour
export function paper(w, h, base, amp = 13, seed = 3) {
  const c = mk(w, h), g = c.getContext('2d'), d = g.createImageData(c.width, c.height), p = d.data, [r, gr, b] = hex(base);
  for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) {
    const n = (noise2(x / 260 + seed, y / 210) - .5) * amp * 1.5 + (noise2(x / 34, y / 30 + seed) - .5) * amp * .7 + (noise2(x / 7 + seed, y / 1.6) - .5) * amp * .5 + (hash2(x + seed * 7, y) - .5) * amp;
    p[i] = r + n; p[i + 1] = gr + n; p[i + 2] = b + n * .9; p[i + 3] = 255;
  }
  g.putImageData(d, 0, 0); g.globalAlpha = .13; g.lineWidth = 1;
  for (let k = 0; k < w * h / 9000; k++) {
    const x = hash(k * 3.1 + seed) * w, y = hash(k * 5.7 + seed) * h, a = hash(k * 7.3) * 6.28, l = 5 + hash(k) * 16; g.strokeStyle = hash(k * 1.7) > .5 ? '#5b4d38' : '#fffdf5';
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5 + 2, y + Math.sin(a) * l * .5, x + Math.cos(a + .5) * l, y + Math.sin(a + .5) * l); g.stroke();
  }
  return c;
}
// the tiny gaps in printed ink where the paper shows through
export function specks(w, h, seed = 5) {
  const c = mk(w, h), q = c.getContext('2d'); q.fillStyle = '#000';
  for (let i = 0; i < w * h / 260; i++) { const r = hash(i * 2.3 + seed); q.globalAlpha = .25 + r * .5; q.beginPath(); q.arc(hash(i + seed) * w, hash(i * 1.9 + seed) * h, .35 + r * r * 1.15, 0, 7); q.fill(); }
  return c;
}

// —— photos ——  printed in newspaper dots: ink on nothing, to lay over paper with multiply. crop = [x, y, w, h] in the photo's pixels
export function halftone(img, crop, w, h, { cell = 6, ink = '#1b1815', lo = .04, hi = .96, gamma = 1, soft = .16 } = {}) {
  const c = mk(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, ...crop, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data, [r, gr, b] = hex(ink), k = Math.SQRT1_2 / cell * 6.2832;   // rows of dots at 45 degrees
  for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) {
    const L = Math.pow(clamp(((.299 * p[i] + .587 * p[i + 1] + .114 * p[i + 2]) / 255 - lo) / (hi - lo)), gamma), t = .5 + .25 * (Math.cos((x + y) * k) + Math.cos((y - x) * k));
    p[i] = r; p[i + 1] = gr; p[i + 2] = b; p[i + 3] = 255 * sstep(-soft, soft, (1 - L) - t);
  }
  g.putImageData(d, 0, 0); return c;
}
// the part of a photo that fills w x h, around the point (fx, fy) given as fractions of the photo
export function cover(img, w, h, fx = .5, fy = .5, zoom = 1) { const s = Math.max(w / img.width, h / img.height) * zoom, cw = w / s, ch = h / s; return [clamp(img.width * fx - cw / 2, 0, img.width - cw), clamp(img.height * fy - ch / 2, 0, img.height - ch), cw, ch]; }

// —— torn paper ——  the outline of a torn rectangle; edges says which sides are torn (t r b l)
const rag = (i, s, amp) => amp * (noise1(i * .045 + s) * .9 + noise1(i * .21 + s * 2) * .4 + (hash(i + s) - .5) * .35);
export function torn(x, y, w, h, { amp = 7, seed = 1, edges = 'trbl', step = 5 } = {}) {
  const o = [], has = e => edges.includes(e);
  for (let i = 0; i < w; i += step) o.push([x + i, y + (has('t') ? rag(i, seed, amp) : 0)]);
  for (let i = 0; i < h; i += step) o.push([x + w + (has('r') ? rag(i, seed + 11, amp) : 0), y + i]);
  for (let i = w; i > 0; i -= step) o.push([x + i, y + h + (has('b') ? rag(i, seed + 23, amp) : 0)]);
  for (let i = h; i > 0; i -= step) o.push([x + (has('l') ? rag(i, seed + 37, amp) : 0), y + i]);
  return o;
}
// a rip from (x0, y0) to (x1, y1): a wandering, ragged line
export function rip(x0, y0, x1, y1, amp, seed = 1, step = 7) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step), a = Math.atan2(y1 - y0, x1 - x0), o = [];
  for (let i = 0; i <= n; i++) { const k = i / n, d = amp * noise1(k * 5 + seed) * 5 * Math.sin(Math.PI * clamp(k, .06, .94)) + rag(i * step, seed, amp); o.push([lerp(x0, x1, k) - Math.sin(a) * d, lerp(y0, y1, k) + Math.cos(a) * d]); }
  return o;
}
export const path = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };

// —— marker pen ——  many bristles, each with its own dry gaps; k = how much of the stroke is drawn
function smooth(pts, n = 26) {
  const o = [], P = i => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) {
    const t = k / n, [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
  }
  o.push(pts[pts.length - 1]); return o;
}
export function marker(g, pts, w, color, { seed = 1, dry = .3, k = 1, blend = 'multiply', n = Math.max(7, Math.round(w * .95)) } = {}) {
  if (k <= 0) return; const q = smooth(pts), end = Math.max(2, Math.floor(q.length * clamp(k)));
  g.save(); g.globalCompositeOperation = blend; g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let b = 0; b < n; b++) {
    const o = (b / (n - 1) - .5) * w, edge = Math.abs(b / (n - 1) - .5) * 2; g.lineWidth = w / n * 1.9; g.globalAlpha = .62 + hash(b + seed) * .3; let on = false; g.beginPath();
    for (let i = 0; i < end; i++) {
      const [x, y] = q[i], [x2, y2] = q[Math.min(i + 1, q.length - 1)], [x1, y1] = q[Math.max(i - 1, 0)], a = Math.atan2(y2 - y1, x2 - x1), j = noise1(i * .12 + b * 3 + seed) * w * .05;
      const pen = noise2(b * .55 + seed, i * .16) + (1 - edge) * .22 > dry + edge * .12, px = x - Math.sin(a) * (o + j), py = y + Math.cos(a) * (o + j);
      if (pen) { on ? g.lineTo(px, py) : g.moveTo(px, py); } on = pen;
    }
    g.stroke();
  }
  g.restore();
}
// a hand-drawn ring around a point, for marker(): turn = how many times round
export const ring = (cx, cy, rx, ry, turn = 1.12, seed = 1, a0 = -2.5) => Array.from({ length: 15 }, (_, i) => { const k = i / 14, a = a0 + k * turn * 6.2832, r = 1 + (k - .5) * .1 + noise1(i * .9 + seed) * .035; return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]; });

// —— map ——  rings in km; view = { x, y: the km point that sits at (cx, cy) on screen, s: pixels per km }
export function rings(g, rs, v) { g.beginPath(); for (const r of rs) { r.forEach(([x, y], i) => { const X = v.cx + (x - v.x) * v.s, Y = v.cy + (y - v.y) * v.s; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); } }
export const at = (p, v) => [v.cx + (p[0] - v.x) * v.s, v.cy + (p[1] - v.y) * v.s];
export function inside([x, y], rs) { let c = false; for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
