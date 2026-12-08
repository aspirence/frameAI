// The player: one map, one camera. It times every beat by its voice and its reading time, and draws any moment of the film.
// ?film=other.js plays another film file; without vo/dur.json (no voice made yet) the spoken lines are timed by their length.
import * as K from './ink.js';
import { MAKE, X, drop, own, pick, Q } from './pieces.js';
const { W, H, V, u, C, clamp, lerp, sstep, ease, merc, at: spot, two } = K;
const { FILM } = await import('./' + (new URLSearchParams(location.search).get('film') || 'film.js'));
const cv = document.getElementById('c'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
const json = (f, or) => fetch(f).then(r => r.ok ? r.json() : or).catch(() => or), FPS = 24, snap = t => Math.ceil(t * FPS - 1e-6) / FPS, dir = FILM.vo || 'vo', B = FILM.beats, HINDI = /[\u0900-\u097f]/.test(JSON.stringify(FILM));
const [lines, durs, map, cuts] = await Promise.all([json(dir + '/lines.json', []), json(dir + '/dur.json', {}), json(FILM.map || 'assets/map.json'), json('assets/cuts.json', {}), ...['Fell', 'italic Fell', 'FellSC', 'Abril', 'Anton', 'Slab', 'Brush', '700 Courier'].map(f => document.fonts.load(f.replace(/(\S+)$/, '40px $1'), 'Aa1£' + (HINDI ? 'अ' : '')))]);
const all = B.flatMap(b => b.put), named = new Set([...all.filter(p => p.kind === 'cut').map(p => p.name), ...all.map(p => p.rider).filter(r => typeof r === 'string')]); X.cuts = cuts;
await Promise.all([...new Set([...named].map(n => cuts[n]?.picture).filter(Boolean))].map(async n => { X.img[n] = await K.load(`pictures/${n}.jpg`); }));
const draw = K.chart(map, FILM.labels || []), GRAIN = g.createPattern(K.grain(), 'repeat');

// —— timing ——
const GAP = .1, read = s => Math.max(1.5, [...s].filter(c => !/\s/.test(c)).length / 15 + 1.5), VO = {}, EV = [], P = [], PAINT = []; let t0 = 0, free = FILM.lead ?? .3;   // read(): the seconds core/render/readcheck.mjs asks for
B.forEach((b, i) => {
  b.t0 = t0; b.fly = i ? b.fly ?? 1.1 : 0; b.pre = b.fly * .45; const [lon, lat, w] = pick(b.cam), [x, y] = merc(lon, lat); b.v = { x, y, s: W / w };   // the flight starts b.pre before the beat
  const say = [].concat(b.say || []); say.forEach((id, n) => { const L = lines.find(l => l.id === id); if (!L) throw new Error(`no line ${id} in ${dir}/lines.json`); VO[id] = { t: Math.max(free + (n ? b.gap || 0 : 0), t0 + (b.wait ?? .05)), d: durs[id] || L.text.length / 14 }; free = VO[id].t + VO[id].d + GAP; EV.push({ t: VO[id].t, type: 'vo', id }); });
  const cue = c => { if (typeof c !== 'string') return Math.max(c, 0); const [id, k] = c.split(':'), v = VO[id]; if (!v) throw new Error(`beat ${i + 1}: "${c}" names a line that hasn't been spoken yet`); return Math.round(Math.max(b.fly * .5, v.t + v.d * (+k || 0) - t0) * 12) / 12; };
  const next = B[i + 1], lost = next ? (next.fly ?? 1.1) * .45 + .08 : 0; let words = 0;
  b.put.forEach((o, n) => {
    if (o.kind === 'paint') { const a = cue(o.at); PAINT.push({ region: o.region, t: t0 + a, d: o.d || .6 }); EV.push({ t: t0 + a, type: 'paint', d: o.d || .6 }); return; }
    if (o.kind === 'arrow') { const a = cue(o.at); P.push({ arrow: o.pts.map(p => merc(...p)), b, t: t0 + a, d: o.d || .5, until: o.until }); EV.push({ t: t0 + a, type: 'pen', d: o.d || .5 }); return; }
    if (o.kind === 'route') { const a = cue(o.at), c = cuts[o.rider], ship = c ? K.snip(K.print(X.img[c.picture], c.outline, u(pick(o.size)) * Q, c), u(7) * Q) : o.rider?.paint && own({ ...o.rider, size: o.size }); P.push({ route: K.smooth(pick(o.pts).map(p => merc(...p)), 20), ship, lift: o.lift ?? 95, pen: o.pen || 7, b, t: t0 + a, d: o.d, until: o.until }); EV.push({ t: t0 + a, type: 'sail', d: o.d }); words = Math.max(words, a + o.d + .25 + lost); return; }
    if (!MAKE[o.kind]) throw new Error('no piece called ' + o.kind); const m = MAKE[o.kind](o, cue), pos = pick(o.pos), w = o.on ? merc(...o.on) : [b.v.x + (pos[0] - .5) * W / b.v.s, b.v.y + (pos[1] - .5) * H / b.v.s];
    P.push({ m, b, i, n, w, until: o.until }); for (const e of m.ev) EV.push({ ...e, t: t0 + e.t }); for (const x of m.texts) if (!x.pass) words = Math.max(words, x.at + 1 / 12 + read(x.text) + lost);
  });
  const v = VO[say.at(-1)], voice = v ? v.t + v.d + GAP + (b.hold || 0) - t0 : 0; b.len = snap(b.len ?? Math.max(voice + (next ? lost * .6 : FILM.tail ?? .8), words)); b.slow = Math.max(0, words - voice - lost * .6); t0 += b.len; EV.push({ t: b.t0, type: 'beat', d: b.len }); if (i) EV.push({ t: b.t0 - b.pre, type: 'fly', d: b.fly });
});
for (const p of P) { const n = pick(p.until); p.end = n ? B[n - 1]?.t0 ?? 1e9 : 1e9; }
window.DUR = snap(t0); window.EV = EV.sort((a, b) => a.t - b.t); window.VO = VO; window.BEATS = B.map(b => ({ say: b.say, t: +b.t0.toFixed(2), len: +b.len.toFixed(2), waits: +b.slow.toFixed(2) }));

// —— the camera ——  it drifts in slowly at each place, and rises over the map between two of them
const hold = (b, t) => ({ ...b.v, s: b.v.s * (1 + .011 * (t - b.t0)) });
function view(t) {
  let i = B.length - 1; while (i && t < B[i].t0 - B[i].pre) i--; const b = B[i], a = B[i - 1], q = hold(b, t); let v = q;
  if (a && t < b.t0 - b.pre + b.fly) {
    const k = ease((t - b.t0 + b.pre) / b.fly), p = hold(a, t), far = Math.hypot(q.x - p.x, q.y - p.y) * Math.min(p.s, q.s) / W, up = Math.min(1.9, Math.max(0, Math.log(1 + far * .85)));   // how high it rises: more for a longer way
    const s = Math.exp(lerp(Math.log(p.s), Math.log(q.s), k) - up * Math.sin(Math.PI * k) ** 1.4), z = Math.abs(Math.log(q.s / p.s)) > .05 ? (p.s / s - 1) / (p.s / q.s - 1) : k, m = lerp(k, clamp(z), up > .2 ? 0 : .6); v = { x: lerp(p.x, q.x, m), y: lerp(p.y, q.y, m), s };
  }
  let dy = 0; for (const e of EV) if ((e.type === 'land' || e.type === 'hit') && t > e.t + .04 && t < e.t + .5) dy += u(e.type === 'hit' ? 11 : 3 * e.v) * Math.exp(-(t - e.t - .04) / .05);   // a small knock when something lands
  return { ...v, y: v.y - dy / v.s };
}
const LIGHT = K.mk(W, H), lq = LIGHT.getContext('2d'), G = lq.createRadialGradient(W * .48, H * .44, Math.min(W, H) * .5, W / 2, H / 2, Math.hypot(W, H) * .58); G.addColorStop(0, 'rgba(80,58,28,0)'); G.addColorStop(1, 'rgba(80,58,28,.17)'); lq.fillStyle = G; lq.fillRect(0, 0, W, H);

function route(p, t, v) {   // a dashed pen line that grows, with its ship at the head
  const k = clamp((t - p.t) / p.d), e = k < .5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2, R = p.route, n = e * (R.length - 1), i = Math.floor(n), z = v.s / p.b.v.s, head = R[i + 1] ? [0, 1].map(j => lerp(R[i][j], R[i + 1][j], n - i)) : R.at(-1); if (t < p.t || z > 3.5) return;
  g.save(); g.strokeStyle = C.ink; g.lineWidth = u(p.pen) * clamp(z, .5, 1.5); g.lineCap = 'round'; g.lineJoin = 'round'; g.globalAlpha = 1 - sstep(2, 3.5, z); g.setLineDash([u(13 + p.pen) * z, u(10 + p.pen) * z]); g.beginPath(); R.slice(0, i + 1).concat([head]).forEach((q, j) => { const [x, y] = spot(q, v); j ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.restore();
  if (p.ship && z < 5) { const [x, y] = spot(head, v), b = two(t); g.save(); g.translate(x, y - u(p.lift) * z); g.scale(z, z); drop(g, p.ship, t - p.t + .1, 0, Math.sin(b * 4.2) * .05); g.restore(); }
}
function arrow(p, t, v) {   // a brush arrow from one place to another
  const k = (two(t) - p.t + 1 / 12) / p.d, z = v.s / p.b.v.s; if (k <= 0 || z > 4 || z < .3) return; const q = p.arrow.map(a => spot(a, v)), w = u(15) * z, [x, y] = q.at(-1), [a, b] = K.smooth(q).at(-9), r = Math.atan2(y - b, x - a), L = u(50) * z; K.brush(g, q, w, C.ink, { k, seed: 2, n: 14 });
  if (k >= 1) for (const s of [-1, 1]) K.brush(g, [[x - Math.cos(r + s * .6) * L, y - Math.sin(r + s * .6) * L], [x, y]], w, C.ink, { seed: 5 + s, n: 14 });
}
window.render = t => {
  t = clamp(t, 0, window.DUR - 1e-4); const v = view(t); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  draw(g, v, PAINT.map(p => ({ region: p.region, k: (two(t) - p.t + 1 / 12) / p.d })), B.filter(b => t >= b.t0).length);
  for (const p of P) {
    if (t < p.b.t0 - 1e-6 || t >= p.end) continue; if (p.route) { route(p, t, v); continue; } if (p.arrow) { arrow(p, t, v); continue; }
    const z = v.s / p.b.v.s, [x, y] = spot(p.w, v), up = clamp((t - p.end + .25) / .25) ** 2, r = Math.hypot(p.m.w, p.m.h) * z * .75 + u(60); if (z < .05 || z > 6 || x < -r || y < -r || x > W + r || y > H + r) continue; g.save(); g.translate(x, y - up * u(130) * z); g.scale(z * (1 + .3 * up), z * (1 + .3 * up)); g.globalAlpha = 1 - clamp((up - .6) / .4); p.m.draw(g, t - p.b.t0); g.restore();   // a piece that goes is lifted off the map
  }
  g.save(); g.globalCompositeOperation = 'multiply'; const ox = ((W / 2 - v.x * v.s) % 512 + 512) % 512, oy = ((H / 2 - v.y * v.s) % 512 + 512) % 512; g.translate(ox - 512, oy - 512); g.fillStyle = GRAIN; g.fillRect(0, 0, W + 1024, H + 1024); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(LIGHT, 0, 0); g.restore();
};
// what can be read at t, and where (core/render/readcheck.mjs): only in a piece's own beat, once the camera is nearly there
window.TEXTS = t => {
  const v = view(t), o = []; for (const p of P) { if (!p.m || t >= p.end) continue; const b = p.b, n = B[B.indexOf(b) + 1], z = v.s / b.v.s; if (t < b.t0 || (n && t > n.t0 - n.pre + .08)) continue; const [x, y] = spot(p.w, v); p.m.texts.forEach((s, j) => { if (t - b.t0 >= s.at + 1 / 24) o.push({ id: `${p.i}-${p.n}-${j}`, text: s.text, pass: s.pass, x0: x - p.m.w * z / 2, y0: y - p.m.h * z / 2, x1: x + p.m.w * z / 2, y1: y + p.m.h * z / 2 }); }); }
  return o;
};
window.render(0); window.READY = true;
