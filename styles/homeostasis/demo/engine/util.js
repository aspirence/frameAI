// Small helpers shared by the Homeostasis engine: easing, seeded randomness, smooth paths.
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = k => { k = clamp(k); return k * k * (3 - 2 * k); };
export const ease = {
  out: k => 1 - Math.pow(1 - clamp(k), 3),
  in: k => Math.pow(clamp(k), 3),
  inOut: k => { k = clamp(k); return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; },
  back: k => { k = clamp(k); const c = 1.70158 * 1.4; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
  // a springy settle: overshoots and wobbles once, used for pops and landings
  spring: k => { k = clamp(k); return 1 - Math.cos(k * Math.PI * 2.5) * Math.exp(-k * 6); },
};
// ramp from 0 to 1 between a and b (in seconds), eased
export const ramp = (t, a, b, f = ease.inOut) => f(clamp((t - a) / Math.max(1e-6, b - a)));

// deterministic random numbers (mulberry32): the same seed draws the same picture in every frame and every worker
export function rng(seed) {
  let s = typeof seed === 'string' ? [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 1779033703) : seed >>> 0;
  return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let x = Math.imul(s ^ s >>> 15, 1 | s); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
}
// cheap smooth 1D noise in [-1, 1]
export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i, h = n => { const s = Math.sin((n + seed * 57.13) * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const u = f * f * (3 - 2 * f); return lerp(h(i), h(i + 1), u);
}

// a closed smooth path through points (Catmull-Rom turned into Béziers)
export function closedCurve(pts, tension = 1) {
  const p = new Path2D(), n = pts.length;
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n];
    p.bezierCurveTo(b[0] + (c[0] - a[0]) / 6 * tension, b[1] + (c[1] - a[1]) / 6 * tension,
      c[0] - (d[0] - b[0]) / 6 * tension, c[1] - (d[1] - b[1]) / 6 * tension, c[0], c[1]);
  }
  p.closePath(); return p;
}
// an open smooth path through points
export function openCurve(pts, p = new Path2D()) {
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
    p.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
  return p;
}
// points around an outline given by a radius function r(θ) (θ = 0 points right, y grows downward)
export function polar(n, rx, ry, f = () => 1, cx = 0, cy = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU; const k = f(a); pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
  return pts;
}
export const hex = (h, a = 1) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
export function mix(h1, h2, k) {
  const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16);
  const c = s => Math.round(lerp(a >> s & 255, b >> s & 255, k));
  return `#${((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1)}`;
}
