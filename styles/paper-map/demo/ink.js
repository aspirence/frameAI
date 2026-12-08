// What this style is drawn with: paper, a brush pen, scissors, and an engraved map. Plain canvas, no libraries.
export const W = innerWidth, H = innerHeight, V = H > W, U = Math.min(W, H) / 1080, u = x => x * U;   // u(1) = 1 px in 1920x1080 and 1080x1920
export const C = { sea: '#ece5d5', land: '#fcf9f1', ink: '#1a181b', white: '#fffdf7', yellow: '#ffc61a', grey: '#d3ccbd', shade: '#2a2116' };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const outCubic = k => 1 - (1 - clamp(k)) ** 3, ease = k => { k = clamp(k); return k < .5 ? 8 * k ** 4 : 1 - 8 * (1 - k) ** 4; };
const HINDI = /[\u0900-\u097f]/;   // its letters hang from one line: never spaced out
export const two = t => Math.floor(t * 12 + 1e-4) / 12;   // paper and pen move on twos, like stop motion; the camera moves on every frame
export const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export const noise1 = x => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return lerp(hash(i), hash(i + 1), k) * 2 - 1; };
function noise2(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h); return lerp(lerp(hash2(i, j), hash2(i + 1, j), a), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), a), b); }
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, k) => { const [p, q] = [hex(a), hex(b)]; return `rgb(${p.map((v, i) => Math.round(lerp(v, q[i], k)))})`; };
export const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
export const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('no picture: ' + src)); i.src = src; });
export const path = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };

// —— paper ——  a tile of grain and fibres to lay over everything with multiply; it wraps round, so it can follow the map
export function grain(n = 512) {
  const c = mk(n, n), g = c.getContext('2d'), d = g.createImageData(n, n), p = d.data, w = (f, s) => (x, y) => { const a = x / n, b = y / n, q = (i, j) => noise2((a + i) * f + s, (b + j) * f + s); return lerp(lerp(q(0, 0), q(-1, 0), a), lerp(q(0, -1), q(-1, -1), a), b); }, broad = w(5, 3), mid = w(60, 9);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) { const v = 247 + (broad(x, y) - .5) * 14 + (mid(x, y) - .5) * 12 + (hash2(x, y) - .5) * 13; p[i] = v; p[i + 1] = v - 1; p[i + 2] = v - 4; p[i + 3] = 255; }
  g.putImageData(d, 0, 0); g.globalAlpha = .16; g.strokeStyle = '#6b5c44';
  for (let k = 0; k < 46; k++) { const x = 20 + hash(k * 3.1) * (n - 40), y = 20 + hash(k * 5.7) * (n - 40), a = hash(k * 7.3) * 6.28, l = 5 + hash(k) * 13; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5 + 2, y + Math.sin(a) * l * .5, x + Math.cos(a + .5) * l, y + Math.sin(a + .5) * l); g.stroke(); }
  return c;
}

// —— brush pen ——  many bristles, each with its own dry gaps; k = how much of the stroke is drawn
export function smooth(pts, n = 24) {
  const o = [], P = i => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)]; o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); }
  o.push(pts.at(-1)); return o;
}
export function brush(g, pts, w, color, { seed = 1, dry = .24, k = 1, n = Math.max(6, Math.round(w * .9)) } = {}) {
  if (k <= 0) return; const q = smooth(pts), end = Math.max(2, Math.floor(q.length * clamp(k))); g.save(); g.strokeStyle = color; g.lineCap = g.lineJoin = 'round';
  for (let b = 0; b < n; b++) {
    const o = (b / (n - 1) - .5) * w, edge = Math.abs(b / (n - 1) - .5) * 2; g.lineWidth = w / n * 2; let on = false; g.beginPath();
    for (let i = 0; i < end; i++) {
      const [x, y] = q[i], [x2, y2] = q[Math.min(i + 1, q.length - 1)], [x1, y1] = q[Math.max(i - 1, 0)], a = Math.atan2(y2 - y1, x2 - x1), j = o + noise1(i * .12 + b * 3 + seed) * w * .05, pen = noise2(b * .55 + seed, i * .16) + (1 - edge) * .24 > dry + edge * .1;
      if (pen) on ? g.lineTo(x - Math.sin(a) * j, y + Math.cos(a) * j) : g.moveTo(x - Math.sin(a) * j, y + Math.cos(a) * j); on = pen;
    }
    g.stroke();
  }
  g.restore();
}
export const ring = (cx, cy, rx, ry, turn = 1.14, seed = 1, a0 = -2.4) => Array.from({ length: 15 }, (_, i) => { const k = i / 14, a = a0 + k * turn * 6.2832, r = 1 + (k - .5) * .12 + noise1(i * .9 + seed) * .035; return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]; });

// —— scissors ——  art on a clear canvas -> the same with a white paper edge, and its shadow. A piece is drawn from its centre
export function snip(art, edge = u(9), border = C.white) {
  const p = Math.ceil(edge + u(40)), c = mk(art.width + 2 * p, art.height + 2 * p), g = c.getContext('2d'), m = mk(art.width, art.height), q = m.getContext('2d');
  q.drawImage(art, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = border; q.fillRect(0, 0, m.width, m.height);
  for (let i = 0; i < 28; i++) { const a = i / 28 * 6.2832, r = edge * (1 + .16 * noise1(i * .8 + art.width)); g.drawImage(m, p + Math.cos(a) * r, p + Math.sin(a) * r); }
  g.drawImage(m, p, p); const s = mk(c.width, c.height), o = s.getContext('2d'); o.filter = `blur(${u(9)}px)`; o.drawImage(c, 0, 0); o.filter = 'none'; o.globalCompositeOperation = 'source-in'; o.fillStyle = C.shade; o.fillRect(0, 0, s.width, s.height);
  g.drawImage(art, p, p); return { c, s, w: art.width + 2 * edge, h: art.height + 2 * edge };
}
// an old print: its paper goes white and its lines black, inside the traced outline (in the picture's own pixels)
export function print(img, outline, h, { lo = .2, hi = .8, flip } = {}) {
  const xs = outline.map(p => p[0]), ys = outline.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), k = h / (Math.max(...ys) - y0), c = mk((Math.max(...xs) - x0) * k, h), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.save(); path(g, outline.map(([x, y]) => [(x - x0) * k, (y - y0) * k])); g.clip(); g.drawImage(img, -x0 * k, -y0 * k, img.width * k, img.height * k); g.restore();
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data, [a, b] = [hex(C.ink), hex(C.white)];
  for (let i = 0; i < p.length; i += 4) { const v = sstep(lo, hi, p[i] / 255); for (let j = 0; j < 3; j++) p[i + j] = lerp(a[j], b[j], v); }
  g.putImageData(d, 0, 0); if (!flip) return c; const m = mk(c.width, c.height), q = m.getContext('2d'); q.scale(-1, 1); q.drawImage(c, -c.width, 0); return m;
}

// —— the engraved map ——  view = { x, y: the map point in the middle of the frame (degrees, Mercator), s: pixels per degree }
export const merc = (lon, lat) => [lon, -Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 180 / Math.PI];
export const at = (p, v) => [W / 2 + (p[0] - v.x) * v.s, H / 2 + (p[1] - v.y) * v.s];
const trace = rs => { const p = new Path2D(); for (const r of rs) { p.moveTo(r[0] / 100, r[1] / 100); for (let i = 2; i < r.length; i += 2) p.lineTo(r[i] / 100, r[i + 1] / 100); p.closePath(); } return p; };
export function chart(json, labels) {
  const land = json.land.map(l => ({ tol: l.tol, p: trace(l.rings) })), paint = Object.fromEntries(Object.entries(json.paint).map(([k, rs]) => { const xs = rs.flatMap(r => r.filter((_, i) => i % 2 < 1)), ys = rs.flatMap(r => r.filter((_, i) => i % 2)), b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(v => v / 100); return [k, { p: trace(rs), b }]; }));
  const A = mk(W, H), q = A.getContext('2d'), G = grain();
  // Lines keep their weight and spacing on screen at any zoom, yet stay put on the map: each time the zoom doubles, a new line has faded in between every two
  return function draw(g, v, painted = [], beat = 1) {
    const s = v.s, f0 = Math.log2(s), f = f0 - Math.floor(f0), lod = (land.find(l => l.tol * s < .9) || land.at(-1)).p, world = c => { c.setTransform(s, 0, 0, s, W / 2 - v.x * s, H / 2 - v.y * s); }, b = u(11), L = u(1.7);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = C.sea; g.fillRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round';
    // the sea: lines that follow the coast, fainter as they go out
    world(g); const off = []; for (let k = 1; k <= 5; k++) off.push([k * b * 2 ** f, 1], [(k - .5) * b * 2 ** f, f]);
    for (const [d, a] of off.sort((m, n) => n[0] - m[0])) { const fade = a * clamp(1.12 - d / (b * 5)); if (fade < .02) continue; g.lineWidth = (2 * d + L) / s; g.strokeStyle = mix(C.sea, C.ink, fade * .62); g.stroke(lod); g.lineWidth = (2 * d - L) / s; g.strokeStyle = C.sea; g.stroke(lod); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.strokeStyle = C.ink; g.globalAlpha = .26; g.lineWidth = u(1.6); g.setLineDash([u(1.6), u(9)]); const x0 = v.x - W / 2 / s, x1 = v.x + W / 2 / s, gap = s > u(60) ? 5 : s > u(22) ? 10 : 20;
    for (let l = Math.ceil(x0 / gap) * gap; l < x1; l += gap) { const [x] = at([l, 0], v); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let l = -60; l <= 70; l += gap) { const [, y] = at(merc(0, l), v); if (y > 0 && y < H) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } }
    g.setLineDash([]); g.globalAlpha = 1; world(g); g.fillStyle = C.land; g.fill(lod);
    for (const { region, k } of painted) if (k > 0) {   // a country painted in with a wide brush, kept inside its coast
      const r = paint[region]; if (!r) throw new Error('no painted country called ' + region + ' in the map: run tools/map.py with it'); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, W, H); world(q); q.fillStyle = q.strokeStyle = C.yellow; q.lineWidth = .03; q.lineJoin = 'round'; q.fill(r.p); q.stroke(r.p); q.globalCompositeOperation = 'destination-in'; q.fill(lod);
      if (k < 1) { const [bx, by, cx, cy] = r.b, n = 7, pts = Array.from({ length: n + 1 }, (_, i) => [i % 2 ? cx + .4 : bx - .4, lerp(cy, by, i / n)]), m = (n) * k; q.lineWidth = (cy - by) / n * 2.1; q.beginPath(); q.moveTo(...pts[0]); for (let i = 1; i <= n; i++) { const t = clamp(m - i + 1); if (t > 0) q.lineTo(lerp(pts[i - 1][0], pts[i][0], t), lerp(pts[i - 1][1], pts[i][1], t)); } q.stroke(); }
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(A, 0, 0); world(g);
    }
    g.save(); g.clip(lod); g.setTransform(1, 0, 0, 1, 0, 0); g.strokeStyle = C.ink; g.lineWidth = u(1.3); const hb = u(9) * 2 ** f, t = -.42, co = Math.cos(t), si = Math.sin(t), p0 = (-v.x * si + v.y * co) * s, R = Math.hypot(W, H) / 2;   // the land: fine slanting lines
    for (const [o, a] of [[0, 1], [.5, f]]) { g.globalAlpha = .2 * a; g.beginPath(); for (let n = Math.ceil((p0 - R) / hb - o); (n + o) * hb < p0 + R; n++) { const d = (n + o) * hb - p0; g.moveTo(W / 2 - si * d - co * R, H / 2 + co * d - si * R); g.lineTo(W / 2 - si * d + co * R, H / 2 + co * d + si * R); } g.stroke(); }
    g.restore(); world(g); g.strokeStyle = C.ink; g.lineWidth = u(3.2) / s; g.stroke(lod); g.setTransform(1, 0, 0, 1, 0, 0);
    for (const [w, lon, lat, size, sp, turn, how, last] of labels) {
      if (last && beat > last) continue; const px = size * s, a = sstep(u(17), u(25), px) * (1 - sstep(u(74), u(108), px)); if (a < .02) continue; const [x, y] = at(merc(lon, lat), v); if (x < -W * .5 || x > W * 1.5 || y < -H * .3 || y > H * 1.3) continue;
      g.save(); g.translate(x, y); g.rotate(turn || 0); const side = sp < 0 ? -.5 : .5; g.globalAlpha = a * (how === 's' ? .72 : .9); g.font = how === 's' ? `italic ${px}px Fell` : how === 'c' ? `${px}px Fell` : `${px}px FellSC`; const gap = HINDI.test(w) ? 0 : px * Math.max(0, sp || 0); g.letterSpacing = gap + 'px'; g.textAlign = how === 'c' ? (sp < 0 ? 'right' : 'left') : 'center'; g.textBaseline = 'middle'; g.lineWidth = px * .3; g.strokeStyle = how === 's' ? C.sea : C.land; g.fillStyle = C.ink;
      if (how === 'c') { g.beginPath(); g.arc(0, 0, u(6), 0, 7); g.fill(); g.strokeText(w, px * side, 0); g.fillText(w, px * side, 0); } else { g.strokeText(w, gap / 2, 0); g.fillText(w, gap / 2, 0); } g.restore();
    }
    g.restore();
  };
}
