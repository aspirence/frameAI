// The edit page: draws <project>/edit.json over the cut (frames/), one frame at a time (window.render(t), for core/render/video.mjs,
// still.mjs and events.mjs). The template (core/edit/templates.json) sets the grade, the type and how everything moves; edit.json says
// what happens when (plugin/skills/edit/edit-format.md). ?edit=other.json draws another edit of the same cut.
import { drawBroll, prepareBroll, MEDICAL_KINDS } from './broll.js';

const BASE = new URL('.', location.href), Q = new URLSearchParams(location.search);
const get = async (u, opt) => { const r = await fetch(u); if (!r.ok) { if (opt) return null; throw new Error(`${u}: ${r.status}`); } return r.json(); };
const json = (f, opt) => get(new URL(f, BASE), opt);
const SRC = await json('source.json'), E = await json(Q.get('edit') || 'edit.json');
const LOOK = await json('look.json', true), MASKS = await json('masks/index.json', true);
const TPLS = await get('/core/edit/templates.json'), SKINS = (await get('/core/edit/skins.json', true)) || {};
const TID = TPLS[E.template] ? E.template : 'kinetic', TP = TPLS[TID];
const C = { ...TP.colors, ...(E.colors || {}) }, G = { ...TP.grade, ...(E.grade || {}) };
const W = innerWidth, H = innerHeight, U = Math.min(W, H) / 1080 * (E.size || 1), TALL = H > W;
const canvas = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const [CV, g] = canvas(); document.body.appendChild(CV);
const [PC, pg] = canvas();   // the speaker, cut out
const [BC, bg] = canvas();   // B-roll
const [TC, tg] = canvas();   // scratch

// —— fonts: the captions' (core/captions/fonts.sh) and the templates' own (core/edit/fonts.sh) ——
const FONTS = [['InterTight', 'edit', 'inter-tight-latin-800-normal', 800], ['InterTight', 'edit', 'inter-tight-latin-900-normal', 900],
  ['DMSans', 'edit', 'dm-sans-latin-500-normal', 500], ['DMSans', 'edit', 'dm-sans-latin-700-normal', 700],
  ['Fraunces', 'edit', 'fraunces-latin-600-italic', 600, 'italic'], ['Fraunces', 'edit', 'fraunces-latin-800-italic', 800, 'italic'],
  ['SpaceGrotesk', 'edit', 'space-grotesk-latin-500-normal', 500], ['SpaceGrotesk', 'edit', 'space-grotesk-latin-700-normal', 700],
  ['Bodoni', 'edit', 'bodoni-moda-latin-600-normal', 600], ['Bodoni', 'edit', 'bodoni-moda-latin-800-normal', 800], ['Bodoni', 'edit', 'bodoni-moda-latin-600-italic', 600, 'italic'],
  ['Jakarta', 'edit', 'plus-jakarta-sans-latin-700-normal', 700], ['Jakarta', 'edit', 'plus-jakarta-sans-latin-800-normal', 800],
  ['JetMono', 'edit', 'jetbrains-mono-latin-600-normal', 600], ['JetMono', 'edit', 'jetbrains-mono-latin-800-normal', 800],
  ['Mont', 'captions', 'montserrat-latin-800-normal', 800], ['Mont', 'captions', 'montserrat-latin-900-normal', 900], ['Mont', 'edit', 'montserrat-latin-900-italic', 900, 'italic'],
  ['Anton', 'captions', 'anton-latin-400-normal', 400], ['Hand', 'captions', 'caveat-latin-700-normal', 700],
  ['Inter', 'captions', 'inter-latin-600-normal', 600], ['Inter', 'captions', 'inter-latin-800-normal', 800],
  ['Deva', 'captions', 'mukta-devanagari-700-normal', 700], ['Deva', 'captions', 'mukta-devanagari-800-normal', 800]];
await Promise.all(FONTS.map(async ([fam, dir, file, wt, st]) => {
  const f = new FontFace(fam, `url(/core/${dir}/fonts/${file}.woff2)`, { weight: String(wt), style: st || 'normal' });
  try { await f.load(); document.fonts.add(f); } catch { console.warn(`font ${file} is missing: run sh core/edit/fonts.sh`); }
}));
const font = (ctx, [fam, wt, st], px) => { ctx.font = `${st || 'normal'} ${wt} ${px}px ${fam}, Deva, Inter, sans-serif`; };

// —— easing ——
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
const out3 = k => 1 - (1 - clamp(k)) ** 3, in3 = k => clamp(k) ** 3, outExpo = k => (k = clamp(k)) >= 1 ? 1 : 1 - 2 ** (-10 * k);
const inOut = k => (k = clamp(k)) < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
const back = (k, s = 1.7) => { k = clamp(k) - 1; return 1 + (s + 1) * k ** 3 + s * k ** 2; };
const rgba = (hex, a) => { const n = parseInt(hex.slice(1, 7), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const caseOf = (s, c) => c === 'upper' ? s.toUpperCase() : c === 'lower' ? s.toLowerCase() : s;

// —— frames and masks ——
const N = SRC.n, FPS = SRC.fps, DUR = N / FPS;
const CUTS = (SRC.joins || []).map(j => j.t).sort((a, b) => a - b);   // where the footage itself jumps (not a new framing on a beat)
const cutAt = t => CUTS.findLast(c => c <= t + 1e-6) ?? 0;
const cache = new Map();
function image(url) {
  if (cache.has(url)) return cache.get(url);
  const p = fetch(new URL(url, BASE)).then(r => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.blob(); }).then(createImageBitmap);
  cache.set(url, p);
  if (cache.size > 24) { const k = cache.keys().next().value; cache.get(k).then(b => b.close?.(), () => {}); cache.delete(k); }
  return p;
}
const frameAt = t => image(`frames/${String(clamp(Math.round(t * FPS), 0, N - 1)).padStart(5, '0')}.jpg`);
async function maskAt(t) {
  if (!MASKS?.frames?.length) return null;
  const i = t * FPS, F = MASKS.frames; let lo = 0, hi = F.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (F[m] <= i) lo = m; else hi = m - 1; }
  const a = F[lo], b = F[Math.min(F.length - 1, lo + 1)];
  if (i < a - MASKS.step * 1.5 || i > b + MASKS.step * 1.5) return null;
  const k = b > a ? clamp((i - a) / (b - a)) : 0;
  const [A, B] = await Promise.all([image(`masks/${a}.png`), k > .02 ? image(`masks/${b}.png`) : null]);
  return { A, B, k };
}

// —— following the speaker (track.json, from person.py --track: their face on every frame, steadied, and how it tilts) ——
const TRACK = (await json('track.json', true)) || null;
function trackAt(t) {
  const F = TRACK?.face; if (!F?.length) return null;
  const x = clamp(t / TRACK.dt, 0, F.length - 1), i = Math.floor(x), j = Math.min(F.length - 1, i + 1), k = x - i;
  const L = A => A[i].map((v, q) => lerp(v, A[j][q], k)), [cx, cy, w, h] = L(F);
  return { cx, cy, w, h, roll: lerp(TRACK.roll[i], TRACK.roll[j], k), eyes: L(TRACK.eyes), mouth: L(TRACK.mouth), body: TRACK.body ? L(TRACK.body) : null };
}
// where something that follows the head is: where the head has been over the last moment, now weighing most, so it trails a little
// and settles instead of sticking to every move (lag in seconds; never from before `from`: the start of what follows, or of the shot)
function follow(t, lag = .12, from = 0) {
  if (!TRACK) return null;
  let cx = 0, cy = 0, w = 0, h = 0, roll = 0, n = 0;
  for (let q = 0; q <= 8; q++) { const u = q / 8, wt = Math.exp(-3 * u), f = trackAt(Math.max(from, t - lag * 2.5 * u));
    cx += f.cx * wt; cy += f.cy * wt; w += f.w * wt; h += f.h * wt; roll += f.roll * wt; n += wt; }
  return { cx: cx / n, cy: cy / n, w: w / n, h: h / n, roll: roll / n };
}
// the head from the track: its top from the cut-out's (hair, not a raised hand: at most most of a face above the brow), the chin,
// and the eyes and mouth with the room around them that text keeps off
function trackHead(t) {
  const f = trackAt(t), y0 = f.cy - f.h / 2, top = Math.min(y0, Math.max(f.body ? f.body[1] : y0 - .35 * f.h, y0 - .9 * f.h));
  const [ex1, ey1, ex2, ey2] = f.eyes, [mx, my] = f.mouth, d = Math.abs(ex2 - ex1), ey = (ey1 + ey2) / 2, m = Math.max(.01, my - ey);
  return { cx: f.cx, top, w: f.w, chin: f.cy + f.h / 2,
    feat: [Math.min(ex1, ex2, mx, f.cx - f.w * .32) - d * .35, ey - m * .5, Math.max(ex1, ex2, mx, f.cx + f.w * .32) + d * .35, my + m * .35] };
}

// —— where the speaker's head is (look.json, or the track where there is one), in the frame's own fractions ——
const SAMPLES = (LOOK?.samples || []).filter(s => !s.none);
function headAt(t) {
  if (TRACK) return trackHead(t);
  if (!SAMPLES.length) return null;
  let i = SAMPLES.findIndex(s => s.t > t); if (i < 0) i = SAMPLES.length; const a = SAMPLES[Math.max(0, i - 1)], b = SAMPLES[Math.min(SAMPLES.length - 1, i)];
  const k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t)) : 0, m = f => lerp(f(a), f(b), k);
  const hd = { cx: m(s => s.head.cx), top: m(s => s.head.top), w: m(s => s.head.w), chin: m(s => s.head.chin) };
  const fa = a.face && featOf(a.face), fb = b.face && featOf(b.face);   // the eyes, nose and mouth, where the face was found
  if (fa || fb) { const p = fa || fb, q = fb || fa; hd.feat = p.map((v, j) => lerp(v, q[j], k)); }
  return hd;
}
// what text and panels keep off: from the brows to just under the mouth, a little wider than the eyes (the frame's fractions)
function featOf(f) {
  const xs = [f.eyes[0][0], f.eyes[1][0], f.nose[0], f.mouth[0][0], f.mouth[1][0]], d = Math.abs(f.eyes[1][0] - f.eyes[0][0]);
  const ey = (f.eyes[0][1] + f.eyes[1][1]) / 2, my = (f.mouth[0][1] + f.mouth[1][1]) / 2, m = Math.max(.01, my - ey);
  return [Math.min(...xs) - d * .35, ey - m * .5, Math.max(...xs) + d * .35, my + m * .35];
}
// over a stretch of time: the most room the face takes (the frame's fractions), so what's placed for that stretch stays clear of it
function faceSpan(t0, t1) {
  let r = null;
  for (let i = 0; i <= 6; i++) { const hd = headAt(lerp(t0, t1, i / 6)); if (!hd) continue;
    const box = [hd.cx - hd.w / 2, hd.top, hd.cx + hd.w / 2, hd.chin], f = hd.feat || null;
    r = r ? { box: r.box.map((v, j) => j < 2 ? Math.min(v, box[j]) : Math.max(v, box[j])), feat: f && r.feat ? r.feat.map((v, j) => j < 2 ? Math.min(v, f[j]) : Math.max(v, f[j])) : f || r.feat }
          : { box, feat: f }; }
  return r;
}
// a face (or a span of one) on screen for a picture placed at P: { x, y, w, h } from the top of the head to the chin, feat inside it
function faceOn(hd, P) {
  if (!hd) return null;
  const box = hd.box || [hd.cx - hd.w / 2, hd.top, hd.cx + hd.w / 2, hd.chin], rect = q => { const [a, b] = toScreen(P, q[0], q[1]), [c, d] = toScreen(P, q[2], q[3]); return { x: a, y: b, w: c - a, h: d - b }; };
  const r = rect(box); if (hd.feat) r.feat = rect(hd.feat);
  return r;
}

// —— the picture: shots (zoom towards the face), joins (punch, whip, flash, focus, glitch), shake ——
const SHOTS = (E.shots || []).slice().sort((a, b) => a.t0 - b.t0), JOINS = (E.joins || []).filter(j => j.dress && j.dress !== 'none');
const ST = TP.shots || {};
function shotAt(t) {
  const i = SHOTS.findIndex(s => t >= s.t0 && t < s.t1); const s = SHOTS[i] || { z: 1, at: [.5, .4], t0: 0, t1: DUR };
  let z = s.z ?? 1, at = s.at || [.5, .4];
  if (ST.ease && i > 0) {   // a soft change of framing instead of a jump
    const p = SHOTS[i - 1], k = inOut((t - s.t0) / ST.ease);
    // from where the last shot ended, its push included, so a new framing on a beat doesn't jolt (the templates that follow the speaker)
    const pz = (p.z ?? 1) * (ST.follow && ST.push ? 1 + ST.push * clamp((p.t1 - p.t0) / Math.max(.5, p.t1 - p.t0)) : 1);
    if (k < 1) { z = lerp(pz, z, k); at = [lerp(p.at?.[0] ?? .5, at[0], k), lerp(p.at?.[1] ?? .4, at[1], k)]; }
  }
  if (ST.push) z *= 1 + ST.push * clamp((t - s.t0) / Math.max(.5, s.t1 - s.t0));
  return { z, at, follow: TRACK ? ((f => f === true ? 1 : clamp(+f || 0))(s.follow ?? ST.follow)) : 0, t0: s.t0, cut: cutAt(t) };
}
let SHOWN = null;   // where the last frame drew the speaker
const IMPACTS = [];   // moments that shake the picture (overdrive): slams, the hook, words marked hi
function shakeAt(t) {
  if (!ST.shake) return [0, 0];
  let x = 0, y = 0;
  for (const [t0, a] of IMPACTS) { const d = t - t0; if (d < 0 || d > .45) continue; const e = Math.exp(-d * 9) * a * 14 * U;
    x += e * Math.sin(d * 70 + t0 * 10); y += e * Math.cos(d * 55 + t0 * 7); }
  return [x, y];
}
function joinAt(t) { for (const j of JOINS) { const d = t - j.t; if (d > -.16 && d < .5) return { j, d }; } return null; }
function place(t, box = [0, 0, W, H]) {   // the picture's rectangle inside box (cover), zoomed about the shot's point
  const [bx, by, bw, bh] = box, s = shotAt(t), jn = joinAt(t);
  let z = s.z;
  if (jn && jn.d >= 0) {
    if (jn.j.dress === 'punch') z *= 1 + (ST.punch || .06) * (1 - out3(jn.d / .32));
    if (jn.j.dress === 'focus') z *= 1 + .03 * (1 - out3(jn.d / (ST.focusIn || .45)));
  }
  if (ST.punchHi) for (const w of hiWords()) {   // a hard push in on each key word, held while it's said, eased back out (Signal Lock)
    const d = t - w.t; if (d >= -.01 && d < w.hold) { z *= 1 + (ST.punchHi - 1) * (d > w.hold - .22 ? out3((w.hold - d) / .22) : 1); break; }
  }
  let k = Math.max(bw / W, bh / H), hd = null;
  if (bw < W - 1 || bh < H - 1) {   // a smaller box (a split): zoom out until the head and what's under it (a long face, a beard) fit, sides filled behind (render)
    hd = headAt(t);
    if (hd) k = Math.max(Math.min(bw / W, bh / H), Math.min(k, bh * .92 / Math.max(1, 2 * hd.w * W * z)));
  }
  const pw = W * k * z, ph = H * k * z;
  // the shot's point stays where it would be unzoomed; in a smaller box the face is kept in the middle, the top of the head near the top
  const ax = s.at[0], ay = s.at[1];
  let x = bx + bw * (box[2] === W ? ax : .5) - pw * ax, y = by + bh * (box[3] === H ? ay : .5) - ph * ay;
  if (hd) y = by + bh * .05 - ph * hd.top;
  if (s.follow && !hd) {   // a camera that keeps the speaker framed as they move (0–1: how much of the way it goes), a beat behind them
    const f = follow(t, .3, s.cut);   // a beat behind them, starting over only where the footage cuts
    x = lerp(x, bx + bw * (ST.followX ?? .5) - pw * f.cx, s.follow); y = lerp(y, by + bh * (ST.followY ?? .34) - ph * f.cy, s.follow);
  }
  x = pw >= bw ? Math.min(bx, Math.max(bx + bw - pw, x)) : bx + (bw - pw) / 2;
  y = ph >= bh ? Math.min(by, Math.max(by + bh - ph, y)) : by + (bh - ph) / 2;
  const [sx, sy] = shakeAt(t);
  return { x: x + sx, y: y + sy, w: pw, h: ph };
}
const toScreen = (P, fx, fy) => [P.x + fx * P.w, P.y + fy * P.h];
function drawPicture(ctx, img, t, P, filter) {
  const jn = joinAt(t);
  ctx.save();
  if (filter) ctx.filter = filter;
  if (jn?.j.dress === 'focus' && jn.d >= 0) { const b = 12 * U * (1 - out3(jn.d / (ST.focusIn || .45))); if (b > .3) ctx.filter = `${filter || ''} blur(${b.toFixed(1)}px)`; }
  if (jn?.j.dress === 'whip' && Math.abs(jn.d) < .14) {   // a fast pan through the cut, smeared
    const k = jn.d / .14, off = (k < 0 ? -in3(1 + k) : in3(1 - k)), n = 8, len = W * .14 * (1 - Math.abs(k));
    for (let i = 0; i < n; i++) { ctx.globalAlpha = 1 / (i + 1); ctx.drawImage(img, P.x + off * W * .4 + len * (i / (n - 1) - .5), P.y, P.w, P.h); }
  } else if (jn?.j.dress === 'zoom' && Math.abs(jn.d) < .15) {
    const k = jn.d / .15, z = 1 + .8 * (k < 0 ? in3(1 + k) : in3(1 - k));
    for (let i = 0; i < 7; i++) { ctx.globalAlpha = 1 / (i + 1); const zz = z * (1 + .12 * i / 6); ctx.drawImage(img, P.x + P.w * (1 - zz) / 2, P.y + P.h * (1 - zz) / 2, P.w * zz, P.h * zz); }
  } else ctx.drawImage(img, P.x, P.y, P.w, P.h);
  ctx.restore();
}
function gradeOver(ctx, box = [0, 0, W, H]) {   // tint, second tint, shades for the text, vignette
  const [x, y, w, h] = box;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (G.tint && G.tintAlpha) { ctx.globalCompositeOperation = G.tintMode || 'soft-light'; ctx.fillStyle = rgba(G.tint, G.tintAlpha); ctx.fillRect(x, y, w, h); }
  if (G.tint2) { ctx.globalCompositeOperation = 'soft-light'; const gr = ctx.createLinearGradient(x + w, y, x, y + h);
    gr.addColorStop(0, rgba(G.tint, .0)); gr.addColorStop(1, rgba(G.tint2, .28)); ctx.fillStyle = gr; ctx.fillRect(x, y, w, h); }
  ctx.globalCompositeOperation = 'source-over';
  if (G.top) { const gr = ctx.createLinearGradient(0, y, 0, y + h * .3); gr.addColorStop(0, `rgba(0,0,0,${G.top})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gr; ctx.fillRect(x, y, w, h * .3); }
  if (G.bottom) { const gr = ctx.createLinearGradient(0, y + h * .5, 0, y + h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${G.bottom})`); ctx.fillStyle = gr; ctx.fillRect(x, y + h * .5, w, h * .5); }
  if (G.vignette) { const r = Math.hypot(w, h) / 2, gr = ctx.createRadialGradient(x + w / 2, y + h * .45, r * .35, x + w / 2, y + h * .45, r);
    gr.addColorStop(0, rgba(G.vignetteColor || '#000000', 0)); gr.addColorStop(1, rgba(G.vignetteColor || '#000000', G.vignette)); ctx.fillStyle = gr; ctx.fillRect(x, y, w, h); }
  ctx.restore();
}

// —— text helpers ——
let BOXES = [], WHO = '';   // what text is where in this frame, and which piece it's part of: core/edit/check.mjs keeps it inside the
                           // safe area, off the face, and clear of the other pieces
function text(ctx, s, x, y, o = {}) {
  const f = o.font || TP.fonts.main, px = o.size || 60 * U;
  font(ctx, f, px); ctx.letterSpacing = `${(o.track || 0) * px}px`;
  const w = ctx.measureText(s).width;
  const ax = o.align === 'left' ? 0 : o.align === 'right' ? -w : -w / 2;
  ctx.save(); ctx.translate(x, y);
  if (o.rot) ctx.rotate(o.rot);
  if (o.sx || o.sc) ctx.scale(o.sx ?? o.sc ?? 1, o.sc ?? 1);
  ctx.translate(ax, 0); ctx.globalAlpha *= clamp(o.alpha ?? 1);
  const M = ctx === g && (o.alpha ?? 1) > .2 && !o.decor ? ctx.getTransform() : null;   // where it lands on screen, turned and scaled as drawn
  if (o.blur > .3) ctx.filter = `blur(${o.blur.toFixed(1)}px)`;
  if (o.shadow) { ctx.shadowColor = o.shadow; ctx.shadowBlur = o.shadowBlur ?? px * .35; ctx.shadowOffsetY = o.shadowY ?? px * .08; ctx.shadowOffsetX = o.shadowX ?? 0; }
  if (o.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = o.stroke; ctx.strokeStyle = o.strokeColor || '#000'; ctx.strokeText(s, 0, 0); ctx.shadowColor = 'transparent'; }
  ctx.fillStyle = o.color || C.text; ctx.fillText(s, 0, 0);
  ctx.restore(); ctx.letterSpacing = '0px';
  if (M) {
    const pts = [[0, -px * .8], [w, -px * .8], [0, px * .2], [w, px * .2]].map(([a, b]) => [M.a * a + M.c * b + M.e, M.b * a + M.d * b + M.f]);
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
    BOXES.push({ s, x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0, face: !o.overFace, moving: !!o.moving, who: o.who || WHO });
  }
  return w;
}
function measure(s, f, px, track = 0) { font(tg, f, px); tg.letterSpacing = `${track * px}px`; const w = tg.measureText(s).width; tg.letterSpacing = '0px'; return w; }
function wrapWords(ws, f, px, maxW, track = 0) {   // lines of word objects, each {s, w}
  const space = measure(' ', f, px, track), lines = []; let cur = [], width = 0;
  for (const w of ws) { const ww = measure(w.s, f, px, track);
    if (cur.length && width + space + ww > maxW) { lines.push({ ws: cur, width }); cur = []; width = 0; }
    width += (cur.length ? space : 0) + ww; cur.push({ ...w, wd: ww }); }
  if (cur.length) lines.push({ ws: cur, width });
  return { lines, space };
}
// safe area for 9:16 apps: clear of their header, bottom text and right-hand buttons
const TEXTW = TALL ? .78 : .86;   // the widest a line of text may be: clear of the right-hand buttons on 9:16
const SAFE = TALL ? { top: .115 * H, bottom: .765 * H, side: .045 * W } : { top: .06 * H, bottom: .9 * H, side: .05 * W };
// where captions sit (their middle): under the chin when there's room, else under the mouth, else over the brow, never on the eyes
// or the mouth; clear of a B-roll window. Decided for each caption over its whole time, so it doesn't jump. edit.json can say otherwise.
// While a split B-roll is on they sit on the line between it and the speaker, and move with it as it slides in and out; a caption
// that began during the split stays where the line left it, at the top, until it ends
function capHalf(c) {   // about half the height of a caption as it's drawn
  const cs = TP.captions || {}, big = c && (c.big || c.serif || c.words.some(w => w.big)), px = ((big ? cs.big : cs.size) || cs.size || 60) * U;
  return px * (c && c.words.length > 3 ? 1.05 : .62) + (TID === 'breakdown' ? 20 * U : 0);
}
function capTop(c) {   // about how far a caption reaches above the y it's given: Kinetic and Breakdown centre on it, the others stand on it
  if (TID === 'kinetic' || TID === 'breakdown') return capHalf(c);
  const cs = TP.captions || {}, big = c && (c.big || c.serif || c.words.some(w => w.big || (TID === 'overdrive' && w.hi)));
  return ((big ? cs.big : cs.size) || cs.size || 60) * U * (TID === 'golden-hour' && !big && c && c.words.length > 3 ? 1.45 : .85) + 20 * U;
}
function captionY(t, P, fallback = .6) {
  const c = capAt(t), sb = BROLL.find(b => layoutOf(b) === 'split' && t >= b.t0 && (t < b.t1 || (c && c.t0 >= b.t0 - .1 && c.t0 < b.t1)));
  if (sb) return Math.max(H * .5 * splitK(sb, t), SAFE.top + capTop(c) + 8 * U);
  if (E.place?.y != null) return E.place.y * H;
  const bn = BROLL.find(b => t >= b.t0 && t < b.t1 + .3);
  if (bn && t < bn.t1 && ['full', 'flash', 'plate', 'pip'].includes(layoutOf(bn))) return .72 * H;
  if (!headAt(t) || !TALL) return fallback * H;
  const sp = faceSpan(c ? c.t0 : t, c ? c.t1 : t), f = faceOn(sp, P), half = capHalf(c);
  const win = bn && layoutOf(bn) === 'window' ? windowRect(bn) : null;
  let lo = .46 * H, hi = .7 * H;
  if (win) { lo = Math.max(lo, win.y + win.h + half + 24 * U); hi = Math.max(hi, lo); }
  let y = clamp(f.y + f.h + .07 * H, lo, hi);
  if (f.feat) {   // on the eyes or the mouth: under them if there's room, else above them (not with a window up there), else low
    const a = f.feat.y - half - 16 * U, b = f.feat.y + f.feat.h + half + 16 * U, low = Math.max(hi, .72 * H);
    if (y > a && y < b) y = b <= low ? Math.max(b, lo) : !win && a >= SAFE.top + half ? a : low;
  }
  return y;
}

// —— captions: the groups plan.py made, each template its own way ——
const CAPS = (E.captions || []).filter(c => c.words?.length).map(c => ({ ...c, t0: c.words[0].t, t1: c.end ?? c.words.at(-1).e + .5 }));
const capAt = t => CAPS.findLast(c => t >= c.t0 - .03 && t < c.t1);
let HIS = null;   // the key words, each with how long the picture stays pushed in on it
const hiWords = () => HIS ??= CAPS.flatMap(c => c.words.filter(w => w.hi).map(w => ({ t: w.t, hold: Math.max(.45, (w.e ?? w.t + .3) - w.t + .25) })));
function quiet(t) {   // the hook, a word behind, a slam or a chapter takes the captions' place
  const h = E.hook; if (h && t >= (h.t0 || 0) && t < h.t1 + .16 && !h.captions) return true;   // until the hook has faded
  for (const b of E.behind || []) if (!b.keep && t >= b.t0 && t < b.t1) return true;
  for (const p of E.pops || []) if (!p.keep && (p.kind || POPKIND[TID]) === 'slam' && t >= p.t0 - .03 && t < p.t1) return true;
  if (E.end && t >= E.end.t0 && !E.end.captions) return true;
  const b = BROLL.find(b => t >= b.t0 && t < b.t1);
  if (b && !b.captions && ['full', 'flash', 'plate', 'pip', 'cards'].includes(layoutOf(b))) return true;
  return false;
}
const CAPTION = {
  kinetic(t, c, P) {   // lowercase words that blur-pop in as they're said; big ones in the accent colour
    const cs = TP.captions, base = cs.size * U, f = TP.fonts.main;
    const ws = c.words.map(w => ({ ...w, s: caseOf(w.w, cs.case), px: (w.big || c.big ? cs.big : cs.size) * U }));
    const maxW = W * TEXTW, lines = []; let cur = [], width = 0;
    for (const w of ws) { const ww = measure(w.s, f, w.px, cs.track), sp = measure(' ', f, w.px, cs.track);
      if (cur.length && width + sp + ww > maxW) { lines.push({ ws: cur, width }); cur = []; width = 0; } width += (cur.length ? sp : 0) + ww; cur.push({ ...w, wd: ww, sp }); }
    if (cur.length) lines.push({ ws: cur, width });
    const leave = t > c.t1 - .12 ? clamp((c.t1 - t) / .12) : 1;
    let y = captionY(t, P) - lines.reduce((s, l) => s + Math.max(...l.ws.map(w => w.px)) * .92, 0) / 2;
    for (const l of lines) {
      const lh = Math.max(...l.ws.map(w => w.px)) * .92; y += lh;
      let x = W / 2 - l.width / 2;
      for (const w of l.ws) {
        const k = (t - (w.t - .04)) / .18;
        if (k >= 0) text(g, w.s, x + w.wd / 2, y, { font: f, size: w.px, track: cs.track, align: 'center', color: w.big || w.hi || c.big ? C.accent : C.text,
          sc: lerp(1.25, 1, out3(k)) * lerp(.96, 1, leave), blur: (1 - out3(k)) * 16 * U + (1 - leave) * 8 * U, alpha: clamp(k * 2.5) * leave,
          shadow: C.shadow, shadowBlur: 40 * U, shadowY: 10 * U });
        x += w.wd + w.sp;
      }
    }
  },
  golden(t, c, P) {   // calm lowercase words that rise softly; a "serif" group is one golden italic line, written on
    const cs = TP.captions, y0 = captionY(t, P, .62), leave = t > c.t1 - .25 ? clamp((c.t1 - t) / .25) : 1;
    if (c.serif || c.big) {
      const f = TP.fonts.serif, s = c.words.map(w => w.w).join(' ').toLowerCase(), px = Math.min(cs.big * U, cs.big * U * (W * TEXTW) / Math.max(1, measure(s, f, cs.big * U)));
      const w = measure(s, f, px), k = out3((t - c.t0 + .05) / .5);
      g.save(); g.beginPath(); g.rect(W / 2 - w / 2 - 20 * U, y0 - px * 1.1, (w + 40 * U) * k, px * 1.6); g.clip();
      text(g, s, W / 2, y0 + (1 - k) * 10 * U, { font: f, size: px, color: C.accent, alpha: leave, shadow: C.shadow, shadowBlur: 30 * U });
      g.restore();
      const uk = clamp((t - c.t0 - .45) / .4);   // a hand-drawn underline
      if (uk > 0) { g.save(); g.globalAlpha = leave; g.strokeStyle = C.text; g.lineWidth = 5 * U; g.lineCap = 'round'; g.beginPath();
        const x0 = W / 2 - w * .45, x1 = W / 2 + w * .45, yy = y0 + px * .22;
        for (let i = 0; i <= 24 * uk; i++) { const q = i / 24, xx = lerp(x0, x1, q), y = yy + Math.sin(q * 6.3) * 4 * U + q * 6 * U; i ? g.lineTo(xx, y) : g.moveTo(xx, y); }
        g.stroke(); g.restore(); }
      return;
    }
    const f = TP.fonts.main, px = cs.size * U, ws = c.words.map(w => ({ ...w, s: caseOf(w.w, cs.case) }));
    const { lines, space } = wrapWords(ws, f, px, W * TEXTW, cs.track);
    let y = y0 - (lines.length - 1) * px * .62;
    for (const l of lines) {
      let x = W / 2 - l.width / 2;
      for (const w of l.ws) { const k = (t - (w.t - .05)) / .3;
        if (k >= 0) text(g, w.s, x, y + (1 - out3(k)) * 12 * U, { font: f, size: px, track: cs.track, align: 'left', color: w.hi ? C.accent : C.text, alpha: clamp(k * 1.6) * leave, shadow: C.shadow, shadowBlur: 22 * U, shadowY: 4 * U });
        x += w.wd + space; }
      y += px * 1.24;
    }
  },
  darkroom(t, c, P) {   // small wide-spaced capitals that track in; a "serif" group rises letter by letter in a big serif
    const cs = TP.captions, y0 = captionY(t, P, .66), leave = t > c.t1 - .3 ? clamp((c.t1 - t) / .3) : 1;
    if (c.serif || c.big) {
      const words = c.words.map(w => w.w.toLowerCase().replace(/[.,!?;:]+$/, ''));
      const parts = words.map((s, i) => ({ s, f: i === words.length - 1 && words.length > 1 ? TP.fonts.serifItalic : TP.fonts.serif, t: c.words[i].t }));
      let px = cs.big * U; const total = () => parts.reduce((s, p) => s + measure(p.s, p.f, px), 0) + measure(' ', TP.fonts.serif, px) * (parts.length - 1);
      if (total() > W * TEXTW) px *= W * TEXTW / total();
      let x = W / 2 - total() / 2; const base = y0 + px * .2;
      g.save(); g.beginPath(); g.rect(0, base - px * 1.2, W, px * 1.42); g.clip();
      for (const p of parts) {
        [...p.s].forEach((ch, i) => { const k = outExpo((t - p.t + .05 - i * .028) / .6), cw = measure(ch, p.f, px);
          if (k > 0) text(g, ch, x + cw / 2, base + (1 - k) * px * 1.1, { font: p.f, size: px, align: 'center', color: C.text, alpha: leave, blur: (1 - k) * 6 * U, shadow: C.shadow, shadowBlur: 30 * U, moving: k < .97 });
          x += cw; });
        x += measure(' ', TP.fonts.serif, px);
      }
      g.restore(); return;
    }
    const f = TP.fonts.main, ws = c.words.map(w => ({ ...w, s: caseOf(w.w, 'upper').replace(/[.,;:]+$/, '') }));
    let px = cs.size * U; const width = () => ws.reduce((s, w) => s + measure(w.s, f, px, cs.track), 0) + measure('  ', f, px, cs.track) * (ws.length - 1);
    if (width() > W * TEXTW) px *= W * TEXTW / width();
    let x = W / 2 - width() / 2; const sp = measure('  ', f, px, cs.track);
    for (const w of ws) { const ww = measure(w.s, f, px, cs.track), k = out3((t - w.t + .05) / .35);
      if (k > 0) text(g, w.s, x + ww / 2, y0, { font: f, size: px, track: cs.track, align: 'center', color: w.hi ? C.accent : C.text, sx: lerp(1.4, 1, k), sc: 1, blur: (1 - k) * 6 * U, alpha: clamp(k * 1.5) * leave, shadow: C.shadow, shadowBlur: 16 * U });
      x += ww + sp; }
  },
  breakdown(t, c, P) {   // sentence case in a white box that grows with the words; key words get a marker behind them
    const cs = TP.captions, f = TP.fonts.main, px = cs.size * U, split = layoutNow(t) === 'split';
    const ws = c.words.map(w => ({ ...w, s: w.w })), { lines, space } = wrapWords(ws, f, px, W * (TEXTW - .08), cs.track);
    const lh = px * 1.3, padX = 30 * U, padY = 20 * U, leave = t > c.t1 - .15 ? clamp((c.t1 - t) / .15) : 1;
    const yc = split ? captionY(t, P) : (E.place?.y != null ? E.place.y * H : Math.min(.72 * H, captionY(t, P, .7)));
    const kOf = w => clamp((t - (w.t - .04)) / .12);
    const said = l => { let w = 0, n = 0; for (const x of l.ws) { const k = out3(kOf(x)); if (k > 0) { w += (n ? space : 0) * k + x.wd * k; n++; } } return w; };
    const open = lines.filter(l => said(l) > 0); if (!open.length) return;
    const full = Math.max(...lines.map(l => l.width)) + padX * 2, bx = W / 2 - full / 2;     // it grows to the right from where the whole line will sit
    const bw = Math.max(...open.map(said)) + padX * 2, bh = open.length * lh + padY * 2 - (lh - px), by = yc - (lines.length * lh + padY * 2 - (lh - px)) / 2;
    g.save(); g.globalAlpha = leave; g.shadowColor = C.shadow; g.shadowBlur = 24 * U; g.shadowOffsetY = 8 * U; g.fillStyle = C.box;
    g.beginPath(); g.roundRect(bx, by, bw, bh, 18 * U); g.fill(); g.restore();
    let y = by + padY + px * .82;
    for (const l of open) {
      let x = bx + padX;
      for (const w of l.ws) {
        const k = kOf(w);
        if (w.hi && k > 0) { const mk = out3((t - w.t) / .25); g.save(); g.globalAlpha = leave * .9; g.fillStyle = C.mark;
          g.beginPath(); g.roundRect(x - 6 * U, y - px * .78, (w.wd + 12 * U) * mk, px * 1.02, 6 * U); g.fill(); g.restore(); }
        if (k > 0) text(g, w.s, x, y + (1 - out3(k)) * 8 * U, { font: f, size: px, track: cs.track, align: 'left', color: C.text, alpha: clamp(k * 2) * leave });
        x += w.wd + space;
      }
      y += lh;
    }
  },
  overdrive(t, c, P) {   // slanted capitals with a thick outline; the word being said lights up; key words in the hot colour, bigger
    const cs = TP.captions, f = TP.fonts.main, y0 = captionY(t, P, .6), idx = CAPS.indexOf(c), rot = (idx % 2 ? 1 : -1) * .035;
    const ws = c.words.map(w => ({ ...w, s: caseOf(w.w, 'upper'), px: (w.hi || w.big ? cs.big : cs.size) * U }));
    let width = 0; const sp = measure(' ', f, cs.size * U);
    for (const w of ws) { w.wd = measure(w.s, f, w.px); width += w.wd; } width += sp * (ws.length - 1);
    const sc0 = width * 1.1 > W * TEXTW ? W * TEXTW / (width * 1.1) : 1;   // room for the word being said to grow
    g.save(); g.translate(W / 2, y0); g.rotate(rot); g.scale(sc0, sc0);
    let x = -width / 2;
    for (const w of ws) {
      const k = (t - (w.t - .03)) / .12;
      if (k >= 0) {
        const now = t >= w.t - .03 && t < Math.max(w.e, w.t + .15), sc = lerp(1.6, 1, out3(k));
        for (let gh = 2; gh >= 1 && k < 1; gh--) text(g, w.s, x + w.wd / 2, 0, { font: f, size: w.px, align: 'center', color: C.text, sc: sc * (1 + gh * .12), alpha: .25 * (1 - k), stroke: 0, decor: true });
        text(g, w.s, x + w.wd / 2, 0, { font: f, size: w.px, align: 'center', color: w.hi ? C.hot : now ? C.accent : C.text, sc, moving: k < .6, stroke: 12 * U, strokeColor: C.ink,
          shadow: 'rgba(0,0,0,.9)', shadowBlur: 0, shadowX: 6 * U, shadowY: 8 * U });
      }
      x += w.wd + sp;
    }
    g.restore();
  },
  monolith(t, c, P) {   // tall condensed capitals that rise out of their line as they're said; the key word in the warm accent
    const cs = TP.captions, f = TP.fonts.main, px = (c.big ? cs.big : cs.size) * U, y0 = captionY(t, P, .66), leave = t > c.t1 - .2 ? clamp((c.t1 - t) / .2) : 1;
    const ws = c.words.map(w => ({ ...w, s: caseOf(w.w, 'upper').replace(/[,;:]+$/, '') }));
    const { lines, space } = wrapWords(ws, f, px, W * TEXTW, cs.track);
    let y = y0 + px * .4 - (lines.length - 1) * px * .54;
    for (const l of lines) {
      let x = W / 2 - l.width / 2;
      g.save(); g.beginPath(); g.rect(0, y - px * 1.0, W, px * 1.1); g.clip();
      for (const w of l.ws) { const k = outExpo((t - w.t + .06) / .45);
        if (k > 0) text(g, w.s, x, y + (1 - k) * px * 1.05, { font: f, size: px, track: cs.track, align: 'left', color: w.hi ? C.accent : C.text, alpha: leave,
          shadow: C.shadow, shadowBlur: 26 * U, shadowY: 4 * U, moving: k < .97 });
        x += w.wd + space; }
      g.restore(); y += px * 1.08;
    }
  },
  notes(t, c, P) {   // sentence case in a clean grotesk, each word settling in as it's said; the key word under a highlighter
    const cs = TP.captions, f = TP.fonts.main, px = cs.size * U, y0 = captionY(t, P, .66), leave = t > c.t1 - .18 ? clamp((c.t1 - t) / .18) : 1;
    const { lines, space } = wrapWords(c.words.map(w => ({ ...w, s: w.w })), f, px, W * TEXTW, cs.track);
    let y = y0 + px * .36 - (lines.length - 1) * px * .6;
    for (const l of lines) {
      let x = W / 2 - l.width / 2;
      for (const w of l.ws) {
        const k = out3((t - w.t + .04) / .22), mk = w.hi ? out3((t - w.t) / .3) : 0;
        if (mk > 0) { g.save(); g.globalAlpha = leave; g.fillStyle = C.mark; g.beginPath(); g.roundRect(x - 9 * U, y - px * .8, (w.wd + 18 * U) * mk, px * 1.02, 5 * U); g.fill(); g.restore(); }
        if (k > 0) text(g, w.s, x, y + (1 - k) * 10 * U, { font: f, size: px, track: cs.track, align: 'left', color: mk > .4 ? C.ink : C.text, alpha: clamp(k * 1.8) * leave,
          shadow: mk > .4 ? null : C.shadow, shadowBlur: 18 * U, shadowY: 3 * U });
        x += w.wd + space;
      }
      y += px * 1.2;
    }
  },
  signal(t, c, P) {   // monospaced capitals typed on as they're said, in a dark glass bar with a teal edge; key words in amber
    const cs = TP.captions, f = TP.fonts.body || TP.fonts.main, px = cs.size * U, y0 = captionY(t, P, .7), leave = t > c.t1 - .12 ? clamp((c.t1 - t) / .12) : 1;
    const { lines, space } = wrapWords(c.words.map(w => ({ ...w, s: caseOf(w.w, 'upper') })), f, px, W * (TEXTW - .12), cs.track);
    const lh = px * 1.5, padX = 26 * U, padY = 18 * U, bw = Math.max(...lines.map(l => l.width)) + padX * 2, bh = lines.length * lh + padY * 2 - (lh - px);
    const bx = W / 2 - bw / 2, by = y0 - bh / 2, open = out3((t - c.t0 + .03) / .16);
    g.save(); g.globalAlpha = leave * .8; g.fillStyle = C.ink; g.fillRect(bx, by, bw * open, bh);
    g.globalAlpha = leave; g.fillStyle = C.hud; g.fillRect(bx, by, 4 * U, bh); g.restore();
    let y = by + padY + px * .82;
    for (const l of lines) {
      let x = bx + padX;
      for (const w of l.ws) {
        const n = w.s.length, typed = Math.min(n, Math.floor(clamp((t - w.t + .03) / clamp((w.e - w.t) * .7, .06, .28)) * n + .001));
        if (typed > 0) text(g, w.s.slice(0, typed), x, y, { font: f, size: px, track: cs.track, align: 'left', color: w.hi ? C.accent : C.text, alpha: leave });
        if (typed > 0 && typed < n) { const cx = x + measure(w.s.slice(0, typed), f, px, cs.track); g.save(); g.globalAlpha = leave; g.fillStyle = C.hud; g.fillRect(cx + 2 * U, y - px * .78, px * .55, px * .9); g.restore(); }
        x += w.wd + space;
      }
      y += lh;
    }
  },
};
CAPTION['golden-hour'] = CAPTION.golden;
CAPTION['margin-notes'] = CAPTION.notes; CAPTION['signal-lock'] = CAPTION.signal;

// —— the hook: the first seconds' promise. *word* = accent; "kicker" = a small line above it ——
let HOOK_Y = null;
function hookRows(s) {
  return String(s || '').split('\n').filter(r => r.trim()).map(r => { let acc = false;
    return r.trim().split(/\s+/).map(w => { if (w.startsWith('*')) acc = true; const hi = acc; if (w.endsWith('*')) acc = false; return { s: w.replace(/\*/g, ''), hi }; }); });
}
function hook(t, P) {
  const h = E.hook; if (!h) return;
  const nb = BROLL.find(b => b.t0 > h.t1 - .05 && b.t0 < h.t1 + .2), fade = nb ? Math.max(.06, nb.t0 - h.t1) : .2;   // gone before a B-roll comes in
  if (t < (h.t0 || 0) || t >= h.t1 + fade) return;
  const t0 = h.t0 || 0, leave = t >= h.t1 ? 1 - clamp((t - h.t1) / fade) : 1, rows = hookRows(h.text), style = h.style || TP.hook.style;
  const n = rows.flat().length, span = Math.min(.5, (h.t1 - t0) * .3);
  let i = 0;
  if (HOOK_Y == null) {   // where the captions go, but under the chin when there's room, else under the mouth, else over the brow
    const boxed = style === 'notecard' || style === 'signal';   // these carry their small line inside the block
    const sz = TP.hook.size * U, extra = (h.kicker && !boxed ? 44 * U : 0) + (h.chip ? 50 * U : 0), P0 = place(t0);
    const block = style === 'title' ? rows.length * sz * 1.15 + 60 * U
      : style === 'notecard' ? 97 * U + rows.length * sz * 1.14 : style === 'signal' ? 89 * U + rows.length * sz * 1.22 - sz * .22
      : rows.length * sz * 1.05 + sz * .25 + (style === 'editorial' && h.kicker ? 30 * U : 0);   // as drawn
    const lo = SAFE.top + 40 * U + extra, hi = SAFE.bottom - block - 10 * U;   // the top of the words: a kicker above, the bottom band below
    let y = clamp(captionY(t0, P0, .55) - block / 2, lo, hi);
    const f = faceOn(faceSpan(t0, h.t1), P0);
    if (f) {
      y = Math.max(y, Math.min(f.y + f.h + 30 * U + extra, hi));
      if (f.feat && y - extra < f.feat.y + f.feat.h + 16 * U && y + block > f.feat.y - 16 * U) {
        const under = f.feat.y + f.feat.h + 16 * U + extra, over = f.feat.y - 16 * U - block;
        y = under <= hi ? under : over >= lo ? over : hi;
      }
    }
    HOOK_Y = h.y != null ? h.y * H : y;
  }
  const yTop = HOOK_Y;
  if (style === 'slam') {
    const f = TID === 'overdrive' ? TP.fonts.slam : TP.fonts.main, cs = TP.captions;
    const band = g.createLinearGradient(0, yTop - 140 * U, 0, yTop + rows.length * TP.hook.size * U + 140 * U);
    band.addColorStop(0, 'rgba(0,0,0,0)'); band.addColorStop(.5, `rgba(0,0,0,${.42 * leave})`); band.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = band; g.fillRect(0, yTop - 140 * U, W, rows.length * TP.hook.size * U + 280 * U);
    let y = yTop;
    for (const r of rows) {
      let px = TP.hook.size * U; const words = r.map(w => ({ ...w, s: TID === 'overdrive' ? w.s.toUpperCase() : w.s.toLowerCase() }));
      const sp = measure(' ', f, px, cs.track); let width = words.reduce((s, w) => s + measure(w.s, f, px, cs.track), 0) + sp * (words.length - 1);
      if (width > W * TEXTW) { px *= W * TEXTW / width; width = W * TEXTW; }
      y += px * (TID === 'overdrive' ? 1.0 : 1.04); let x = W / 2 - width / 2;
      for (const w of words) {
        const at = t0 + span * i / Math.max(1, n - 1), k = (t - at) / .14, ww = measure(w.s, f, px, cs.track); i++;
        if (k >= 0) text(g, w.s, x + ww / 2, y, { font: f, size: px, track: TID === 'overdrive' ? .01 : cs.track, align: 'center', color: w.hi ? C.accent : C.text,
          sc: lerp(1.7, 1, out3(k)) * lerp(.95, 1, leave), alpha: clamp(k * 3) * leave, blur: (1 - out3(k)) * 10 * U, moving: k < .55,
          stroke: TID === 'overdrive' ? 12 * U : 0, strokeColor: C.ink, shadow: C.shadow, shadowBlur: 30 * U });
        x += ww + measure(' ', f, px, cs.track);
      }
    }
    return;
  }
  if (style === 'serif') {
    let y = yTop;
    for (const r of rows) {
      const f = TP.fonts.serif; let px = TP.hook.size * U; const s = r.map(w => w.s.toLowerCase()).join(' ');
      if (measure(s, f, px) > W * TEXTW) px *= W * TEXTW / measure(s, f, px);
      y += px * 1.05; let x = W / 2 - measure(s, f, px) / 2;
      for (const w of r) { const at = t0 + span * i / Math.max(1, n - 1), k = out3((t - at) / .4), ww = measure(w.s.toLowerCase(), f, px); i++;
        if (k > 0) text(g, w.s.toLowerCase(), x, y + (1 - k) * 16 * U, { font: f, size: px, align: 'left', color: w.hi ? C.accent : C.text, alpha: k * leave, shadow: C.shadow, shadowBlur: 30 * U });
        x += ww + measure(' ', f, px); }
    }
    return;
  }
  if (style === 'editorial') {
    let y = yTop;
    if (h.kicker) { const k = out3((t - t0) / .4), f = TP.fonts.main, px = 30 * U;
      text(g, h.kicker.toUpperCase(), W / 2, y, { font: f, size: px, track: .32, align: 'center', color: C.accent, sx: lerp(1.4, 1, k), alpha: k * leave }); y += 30 * U; }
    for (const r of rows) {
      let px = TP.hook.size * U; const parts = r.map(w => ({ s: w.s.toLowerCase(), f: w.hi ? TP.fonts.serifItalic : TP.fonts.serif }));
      const tot = () => parts.reduce((s, p) => s + measure(p.s, p.f, px), 0) + measure(' ', TP.fonts.serif, px) * (parts.length - 1);
      if (tot() > W * TEXTW) px *= W * TEXTW / tot();
      y += px * 1.02; let x = W / 2 - tot() / 2;
      g.save(); g.beginPath(); g.rect(0, y - px * 1.05, W, px * 1.3); g.clip();
      for (const p of parts) { [...p.s].forEach((ch, j) => { const k = outExpo((t - t0 - .1 - i * .08 - j * .028) / .6), cw = measure(ch, p.f, px);
          if (k > 0) text(g, ch, x + cw / 2, y + (1 - k) * px * 1.1, { font: p.f, size: px, align: 'center', color: C.text, alpha: leave, shadow: C.shadow, shadowBlur: 30 * U, moving: k < .97 });
          x += cw; }); x += measure(' ', TP.fonts.serif, px); i++; }
      g.restore();
    }
    return;
  }
  if (style === 'monolith') {   // tall condensed capitals rising out of their lines, one after another, a thin rule drawn under them
    let y = yTop; const f = TP.fonts.main;
    for (const r of rows) {
      let px = TP.hook.size * U; const ws = r.map(w => ({ ...w, s: w.s.toUpperCase() })), sp = measure(' ', f, px, .02);
      let width = ws.reduce((s, w) => s + measure(w.s, f, px, .02), 0) + sp * (ws.length - 1);
      if (width > W * TEXTW) { px *= W * TEXTW / width; width = W * TEXTW; }
      y += px * .98; let x = W / 2 - width / 2;
      g.save(); g.beginPath(); g.rect(0, y - px * 1.0, W, px * 1.08); g.clip();
      for (const w of ws) { const at = t0 + span * i / Math.max(1, n - 1), k = outExpo((t - at) / .55), ww = measure(w.s, f, px, .02); i++;
        if (k > 0) text(g, w.s, x + ww / 2, y + (1 - k) * px * 1.05, { font: f, size: px, track: .02, align: 'center', color: w.hi ? C.accent : C.text, alpha: leave,
          shadow: C.shadow, shadowBlur: 30 * U, moving: k < .97 });
        x += ww + measure(' ', f, px, .02); }
      g.restore();
    }
    const rk = out3((t - t0 - .3) / .5);
    if (rk > 0) { g.save(); g.globalAlpha = leave * .85; g.fillStyle = C.accent; g.fillRect(W / 2 - W * .16 * rk, y + 26 * U, W * .32 * rk, 3 * U); g.restore(); }
    return;
  }
  if (style === 'notecard') {   // a paper note, a little tilted, a small mono line over the words; a thin line from it to the speaker follows them
    const f = TP.fonts.main, fk = TP.fonts.mono, kp = 24 * U, pad = 30 * U, k = out3((t - t0) / .35), kick = (h.kicker || 'note').toUpperCase();
    let px = TP.hook.size * U; const lines = rows.map(r => r.map(w => w.s).join(' '));
    const widest = () => Math.max(...lines.map(l => measure(l, f, px, -.01)));
    if (widest() > W * (TEXTW - .12)) px *= W * (TEXTW - .12) / widest();
    const cw = Math.max(widest(), measure(kick, fk, kp, .14)) + pad * 2, ch = pad * 2 + kp * 1.55 + lines.length * px * 1.14;
    const cx = W / 2, cy = yTop + ch / 2 + (1 - k) * 30 * U, rot = -.02, fl = follow(t, .06, t0);
    if (fl) {   // the line: from the note's top edge to a dot on the speaker, at the side of the jaw
      const side = fl.cx < .5 ? 1 : -1, [hx, hy] = toScreen(P, fl.cx + side * fl.w * .52, fl.cy + fl.h * .32), sx = clamp(hx, cx - cw * .4, cx + cw * .4), sy = cy - ch / 2;
      const lk = out3((t - t0 - .3) / .3);
      if (lk > 0) { g.save(); g.globalAlpha = leave; g.strokeStyle = C.paper; g.lineWidth = 3 * U; g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 8 * U;
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(lerp(sx, hx, lk), lerp(sy, hy, lk)); g.stroke();
        if (lk >= 1) { g.fillStyle = C.paper; g.beginPath(); g.arc(hx, hy, 8 * U, 0, Math.PI * 2); g.fill(); }
        g.restore(); }
    }
    g.save(); g.translate(cx, cy); g.rotate(rot); g.scale(lerp(.92, 1, k), lerp(.92, 1, k)); g.globalAlpha = k * leave;
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 36 * U; g.shadowOffsetY = 12 * U; g.fillStyle = C.paper; g.beginPath(); g.roundRect(-cw / 2, -ch / 2, cw, ch, 16 * U); g.fill();
    g.shadowColor = 'transparent';
    text(g, kick, -cw / 2 + pad, -ch / 2 + pad + kp * .8, { font: fk, size: kp, track: .14, align: 'left', color: rgba(C.ink, .55), alpha: k * leave });
    rows.forEach((r, j) => { let x = -cw / 2 + pad; const y = -ch / 2 + pad + kp * 1.55 + px * (j + .86) * 1.14;
      for (const w of r) { const ww = measure(w.s, f, px, -.01), wk = out3((t - t0 - .2 - i * .06) / .3); i++;
        if (w.hi && wk > 0) { g.save(); g.globalAlpha = k * leave; g.fillStyle = C.mark; g.beginPath(); g.roundRect(x - 6 * U, y - px * .8, (ww + 12 * U) * wk, px * 1.0, 5 * U); g.fill(); g.restore(); }
        text(g, w.s, x, y, { font: f, size: px, track: -.01, align: 'left', color: C.ink, alpha: k * leave });
        x += ww + measure(' ', f, px, -.01); } });
    g.restore();
    return;
  }
  if (style === 'signal') {   // monospaced capitals typed on in a dark frame with corner ticks, a blinking line over it; the marked words in amber
    const f = TP.fonts.main, fk = TP.fonts.mono, kp = 22 * U, pad = 26 * U, tr = .04;
    let px = TP.hook.size * U; const R = rows.map(r => r.map(w => ({ ...w, s: w.s.toUpperCase() })));
    const lineW = r => r.reduce((s, w) => s + measure(w.s, f, px, tr), 0) + measure(' ', f, px, tr) * (r.length - 1);
    const widest = () => Math.max(...R.map(lineW));
    if (widest() > W * (TEXTW - .1)) px *= W * (TEXTW - .1) / widest();
    const bw = widest() + pad * 2, bh = pad * 2 + R.length * px * 1.22 - px * .22, bx = W / 2 - bw / 2, by = yTop + kp * 1.7, k = out3((t - t0) / .2);
    const on = Math.floor((t - t0) * 3) % 2 === 0, L = 22 * U;
    g.save(); g.globalAlpha = leave * .78 * k; g.fillStyle = C.ink; g.fillRect(bx, by, bw, bh); g.globalAlpha = leave * k;
    g.strokeStyle = C.hud; g.lineWidth = 3 * U; g.beginPath();
    for (const [x, y, sx, sy] of [[bx, by, 1, 1], [bx + bw, by, -1, 1], [bx, by + bh, 1, -1], [bx + bw, by + bh, -1, -1]]) { g.moveTo(x, y + sy * L); g.lineTo(x, y); g.lineTo(x + sx * L, y); }
    g.stroke(); g.fillStyle = C.accent; if (on) { g.beginPath(); g.arc(bx + 8 * U, by - kp * .75, 7 * U, 0, Math.PI * 2); g.fill(); } g.restore();
    text(g, (h.kicker || 'live analysis').toUpperCase(), bx + 26 * U, by - kp * .45, { font: fk, size: kp, track: .16, align: 'left', color: C.hud, alpha: leave * k });
    const total = R.flat().reduce((s, w) => s + w.s.length + 1, 0), typed = Math.floor(clamp((t - t0 - .12) / Math.max(.35, (h.t1 - t0) * .4)) * total);
    let c0 = 0;
    R.forEach((r, j) => { let x = bx + pad; const y = by + pad + px * .8 + j * px * 1.22;
      for (const w of r) { const show = clamp(typed - c0, 0, w.s.length); c0 += w.s.length + 1;
        if (show > 0) text(g, w.s.slice(0, show), x, y, { font: f, size: px, track: tr, align: 'left', color: w.hi ? C.accent : C.text, alpha: leave });
        x += measure(w.s, f, px, tr) + measure(' ', f, px, tr); } });
    return;
  }
  // title: a white card that slides up, with a chip above it
  const f = TP.fonts.main, px0 = TP.hook.size * U, k = out3((t - t0) / .35);
  const lines = rows.map(r => r.map(w => w.s).join(' ')); let px = px0;
  const widest = () => Math.max(...lines.map(l => measure(l, f, px)));
  if (widest() > W * (TEXTW - .06)) px *= W * (TEXTW - .06) / widest();
  const bw = widest() + 70 * U, bh = lines.length * px * 1.15 + 60 * U, bx = W / 2 - bw / 2, by = yTop + (1 - k) * 60 * U;
  g.save(); g.globalAlpha = k * leave; g.shadowColor = C.shadow; g.shadowBlur = 40 * U; g.shadowOffsetY = 14 * U; g.fillStyle = C.box || '#fff';
  g.beginPath(); g.roundRect(bx, by, bw, bh, 26 * U); g.fill(); g.restore();
  if (h.chip) { const cw = measure(h.chip.toUpperCase(), TP.fonts.mono || f, 30 * U, .08) + 40 * U;
    g.save(); g.globalAlpha = k * leave; g.fillStyle = C.accent; g.beginPath(); g.roundRect(W / 2 - cw / 2, by - 36 * U, cw, 56 * U, 28 * U); g.fill(); g.restore();
    text(g, h.chip.toUpperCase(), W / 2, by + 2 * U, { font: TP.fonts.mono || f, size: 30 * U, track: .08, align: 'center', color: '#fff', alpha: k * leave }); }
  rows.forEach((r, j) => { let x = W / 2 - measure(lines[j], f, px) / 2; const y = by + 30 * U + px * (j + .86) * 1.12;
    for (const w of r) { const ww = measure(w.s, f, px); const wk = clamp((t - t0 - .15 - i * .05) / .2); i++;
      if (w.hi && wk > 0) { g.save(); g.globalAlpha = k * leave; g.fillStyle = C.mark || C.accent; g.beginPath(); g.roundRect(x - 6 * U, y - px * .8, (ww + 12 * U) * out3(wk), px * 1.02, 6 * U); g.fill(); g.restore(); }
      text(g, w.s, x, y, { font: f, size: px, align: 'left', color: C.ink, alpha: k * leave }); x += ww + measure(' ', f, px); } });
}

// —— a word behind the speaker: drawn over the room, under the cut-out ——
const BEHIND_FONT = { kinetic: ['InterTight', 900], 'golden-hour': ['Fraunces', 800, 'italic'], darkroom: ['Bodoni', 800], breakdown: ['Jakarta', 800], overdrive: ['Anton', 400],
  monolith: ['Anton', 400], 'margin-notes': ['SpaceGrotesk', 700], 'signal-lock': ['JetMono', 800] };
function behindAt(t) { return (E.behind || []).find(b => t >= b.t0 && t < b.t1 + .25); }
// a word on the set behind the speaker ("scene": Monolith's): it's part of the picture, so it moves and grows with it as the camera
// follows and pushes in, and the speaker moves in front of it. Its letters rise into place one after another
const SCENE = new Map();
function drawScene(t, P, b) {
  const f = b.font ? [b.font, 400] : BEHIND_FONT[TID], s = caseOf(String(b.text || ''), b.case || 'upper'), tr = b.track ?? .01;
  if (!SCENE.has(b)) {   // where it stands on the set: across the speaker's place over its time, its foot at their eyes, as wide as asked
    let cx = 0, cy = 0, n = 0;
    for (let i = 0; i <= 8; i++) { const f0 = trackAt(lerp(b.t0, b.t1, i / 8)); if (f0) { cx += f0.cx; cy += f0.cy - f0.h * .08; n++; } }
    // its size as a share of the picture's width: as wide as asked when the camera is closest (a push in, the next shot's zoom)
    const px0 = 300 * U, wide = measure(s, f, px0, tr), most = Math.max(...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => place(lerp(b.t0, b.t1 + .25, i / 8)).w));
    SCENE.set(b, { fx: n ? cx / n : .5, fy: n ? cy / n : .3, k: px0 * (W * (b.width ?? .88)) / wide / most });
  }
  const sc = SCENE.get(b), px = sc.k * P.w, [x, y] = toScreen(P, sc.fx, sc.fy), leave = t >= b.t1 ? 1 - out3((t - b.t1) / .25) : 1;
  const tw = measure(s, f, px, tr), lim = Math.max(0, W / 2 - SAFE.side - tw / 2), cx = clamp(x, W / 2 - lim, W / 2 + lim);   // never off the frame
  let lx = cx - tw / 2;
  g.save(); g.beginPath(); g.rect(0, y - px * 1.02, W, px * 1.04); g.clip();
  [...s].forEach((ch, i) => { const cw = measure(ch, f, px, tr), k = outExpo((t - b.t0 - i * .045) / .7);
    if (k > 0) text(g, ch, lx + cw / 2, y + (1 - k) * px * .95, { font: f, size: px, track: tr, align: 'center', color: b.color || C.text, alpha: leave * (b.alpha ?? .96),
      shadow: 'rgba(0,0,0,.35)', shadowBlur: 50 * U, overFace: true, moving: k < .97 });
    lx += cw; });
  g.restore();
}
function drawBehind(t, P, b) {
  if ((b.scene ?? TP.behind?.scene) && TRACK) return drawScene(t, P, b);
  const f = b.font ? [b.font, 900] : BEHIND_FONT[TID], s = caseOf(String(b.text || ''), TID === 'overdrive' ? 'upper' : TID === 'kinetic' || TID === 'golden-hour' ? 'lower' : (b.case || 'upper'));
  let px = 300 * U; const tw = measure(s, f, px, -.02); px = Math.min(px * (W * (b.width ?? .92)) / tw, 340 * U);
  const hd = headAt(t), k = out3((t - b.t0) / .4), leave = t >= b.t1 ? 1 - clamp((t - b.t1) / .25) : 1;
  let base = b.y != null ? b.y * H : hd ? toScreen(P, 0, hd.top)[1] + px * .15 : .3 * H;
  base = Math.max(base, SAFE.top + px * .72);
  text(g, s, W / 2, base + (1 - k) * H * .04, { font: f, size: px, track: -.02, align: 'center', color: b.color || (TID === 'overdrive' ? C.accent : TID === 'golden-hour' ? C.accent : C.text),
    alpha: k * leave, blur: (1 - k) * 12 * U, shadow: 'rgba(0,0,0,.25)', shadowBlur: 40 * U, overFace: true });
}

// —— B-roll panels beside the speaker: placed once for the whole B-roll, clear of where the face goes in that time ——
function windowRect(b) {   // a framed panel on the wall beside the speaker, on the side away from their face
  const h0 = headAt(b.t0), right = !h0 || h0.cx < .5, f = faceOn(faceSpan(b.t0, b.t1), place(b.t0)), fx = f?.feat || f;
  const room = fx ? (right ? W - SAFE.side - (fx.x + fx.w) - 30 * U : fx.x - 30 * U - SAFE.side) : W;
  const pw = clamp(room, W * .34, W * .46), ph = pw * (H * .36) / (W * .46);
  return { x: right ? W - SAFE.side - pw : SAFE.side, y: SAFE.top + 10 * U, w: pw, h: ph, right };
}
function cardRect(b) {     // photo cards: beside the face, level with the chin, when there's room; else under the chin; never on the face
  const h0 = headAt(b.t0), right = !h0 || h0.cx < .5, f = faceOn(faceSpan(b.t0, b.t1), place(b.t0)), chin = f ? f.y + f.h : H * .4;
  const R = W * .88 - 12 * U, L = SAFE.side + 12 * U;   // on the right, clear of the like and share buttons (tilted, a corner sticks out)
  const room = f ? (right ? R - (f.x + f.w) - 24 * U : f.x - 24 * U - L) : W;
  let cw = W * .46, ch, cx, cy;   // m: what the tilt and the bob add above and below
  if (room >= W * .3) { cw = Math.min(cw, room); ch = cw * 1.18; cx = right ? R - cw / 2 : L + cw / 2; const m = cw * .06 + 8 * U;
    cy = clamp(f ? f.y + f.h * .8 : H * .5, SAFE.top + ch / 2 + m, SAFE.bottom - ch / 2 - m); }
  else { ch = clamp(SAFE.bottom - 12 * U - (chin + 24 * U), H * .2, cw * 1.18); cw = ch / 1.18; const m = cw * .06 + 8 * U;
    cx = right ? Math.min(W * .655, R - cw / 2) : Math.max(W * .345, L + cw / 2); cy = Math.min(chin + 24 * U + ch / 2, SAFE.bottom - ch / 2 - m); }
  return { cx, cy, cw, ch, right };
}

// —— callouts: a big word, a handwritten note with an arrow, a label with a line, a slam ——
const POPKIND = { kinetic: 'word', 'golden-hour': 'note', darkroom: 'label', breakdown: 'label', overdrive: 'slam' };
function pops(t, P) {
  for (const p of E.pops || []) {
    if (t < p.t0 || t >= p.t1 + .2) continue;
    WHO = `callout "${p.text}"`;
    const kind = p.kind || POPKIND[TID], k = (t - p.t0) / .3, leave = t >= p.t1 ? 1 - clamp((t - p.t1) / .2) : 1;
    const x = (p.x ?? .5) * W, y = (p.y ?? .3) * H;
    if (kind === 'word') text(g, caseOf(p.text, TP.captions.case), x, y, { font: TP.fonts.main, size: (p.size || 1) * 150 * U, track: -.04, align: 'center', color: C.accent,
      sc: lerp(1.3, 1, out3(k)), blur: (1 - out3(k)) * 14 * U, alpha: clamp(k * 2) * leave, shadow: C.shadow, shadowBlur: 40 * U, overFace: p.overFace });
    else if (kind === 'note') {
      text(g, p.text, x, y, { font: ['Hand', 700], size: (p.size || 1) * 76 * U, align: 'center', color: C.text, alpha: clamp(k * 2) * leave, sc: lerp(.85, 1, back(k)), rot: p.rot ?? -.06, shadow: C.shadow, shadowBlur: 18 * U, overFace: p.overFace });
      if (p.to) { const [tx, ty] = [p.to[0] * W, p.to[1] * H], ak = clamp((t - p.t0 - .2) / .35);
        const sx = x + (tx > x ? 1 : -1) * 40 * U, sy = y + (ty > y ? 30 : -70) * U, mx = (sx + tx) / 2 + (ty - sy) * .25, my = (sy + ty) / 2 - (tx - sx) * .25;
        g.save(); g.globalAlpha = leave; g.strokeStyle = C.text; g.lineWidth = 5 * U; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(sx, sy);
        const steps = 30; let ex = sx, ey = sy, px_ = sx, py_ = sy;
        for (let i = 1; i <= steps * ak; i++) { const q = i / steps; px_ = ex; py_ = ey; ex = (1 - q) ** 2 * sx + 2 * (1 - q) * q * mx + q * q * tx; ey = (1 - q) ** 2 * sy + 2 * (1 - q) * q * my + q * q * ty; g.lineTo(ex, ey); }
        if (ak >= 1) { const a = Math.atan2(ey - py_, ex - px_); g.moveTo(ex, ey); g.lineTo(ex - 22 * U * Math.cos(a - .5), ey - 22 * U * Math.sin(a - .5)); g.moveTo(ex, ey); g.lineTo(ex - 22 * U * Math.cos(a + .5), ey - 22 * U * Math.sin(a + .5)); }
        g.stroke(); g.restore(); }
    } else if (kind === 'label') {
      const mono = TID === 'breakdown', f = mono ? TP.fonts.mono : TP.fonts.main, px = (p.size || 1) * (mono ? 34 : 28) * U, s = caseOf(p.text, mono ? 'upper' : 'upper'), tr = mono ? .04 : .3;
      const w = measure(s, f, px, tr), a = clamp(k * 2) * leave;
      if (p.to) { const [tx, ty] = [p.to[0] * W, p.to[1] * H], lk = out3((t - p.t0) / .3);
        g.save(); g.globalAlpha = a; g.strokeStyle = mono ? '#fff' : C.text; g.lineWidth = 3 * U; g.beginPath(); g.moveTo(x, y); g.lineTo(lerp(x, tx, lk), lerp(y, ty, lk)); g.stroke();
        g.fillStyle = mono ? C.accent : C.text; g.beginPath(); g.arc(tx, ty, 9 * U * lk, 0, Math.PI * 2); g.fill(); g.restore(); }
      if (mono) { g.save(); g.globalAlpha = a; g.fillStyle = '#fff'; g.shadowColor = C.shadow; g.shadowBlur = 18 * U; g.beginPath(); g.roundRect(x - w / 2 - 22 * U, y - px * 1.05, w + 44 * U, px * 1.6, px * .8); g.fill(); g.restore(); }
      text(g, s, x, y, { font: f, size: px, track: tr, align: 'center', color: mono ? C.ink : C.text, alpha: a, sx: mono ? 1 : lerp(1.4, 1, out3(k)), shadow: mono ? null : C.shadow, overFace: p.overFace });
    } else if (kind === 'slam') {
      const f = TP.fonts.slam || TP.fonts.main; let px = (p.size || 1) * 300 * U; const s = p.text.toUpperCase();
      const w = measure(s, f, px); if (w > W * TEXTW) px *= W * TEXTW / w;
      const sk = out3((t - p.t0) / .12), rgb = (1 - clamp((t - p.t0) / .18)) * 14 * U;
      if (rgb > .5) { text(g, s, x - rgb, y, { font: f, size: px, align: 'center', color: 'rgba(255,0,60,.7)', sc: lerp(2.2, 1, sk), alpha: leave, decor: true });
        text(g, s, x + rgb, y, { font: f, size: px, align: 'center', color: 'rgba(0,220,255,.7)', sc: lerp(2.2, 1, sk), alpha: leave, decor: true }); }
      text(g, s, x, y, { font: f, size: px, align: 'center', color: C.accent, sc: lerp(2.2, 1, sk), alpha: clamp(sk * 3) * leave, stroke: 16 * U, strokeColor: C.ink, shadow: 'rgba(0,0,0,.8)', shadowBlur: 0, shadowX: 8 * U, shadowY: 10 * U, overFace: p.overFace, moving: sk < .95 });
    }
  }
}

// —— tags: a word or two pinned beside the head that goes where it goes (track.json): Margin Notes' paper notes, each with a thin
// line to a dot on the speaker; Signal Lock's labels, stacked beside the lock as they're said ——
const TAGKIND = { 'margin-notes': 'note', 'signal-lock': 'hud' };
const TAGS = (E.tags || []).filter(x => x && String(x.text || '').trim()).sort((a, b) => a.t0 - b.t0);
const SIDES = new Map();
function sideOf(key, t0, t1, want) {   // the side of the head with more room over that time, chosen once
  if (want === 'left' || want === 'right') return want;
  if (!SIDES.has(key)) { const f = faceOn(faceSpan(t0, t1), place(t0)); let s = 'right';
    if (f) s = W * .86 - (f.x + f.w) >= f.x - SAFE.side ? 'right' : 'left';
    SIDES.set(key, s); }
  return SIDES.get(key);
}
const NOTES = new Map();   // each note's place: its side, its lines, where it sits from the face; chosen for all of them at once, in order
function layoutNotes() {
  if (NOTES.size) return;
  const notes = TAGS.filter(x => (x.kind || TAGKIND[TID] || 'note') === 'note');
  notes.forEach((tg, n) => {
    const f = TP.fonts.main, fk = TP.fonts.mono || f, px = (tg.size || 1) * 54 * U, kp = 24 * U, pad = 22 * U, gap = 64 * U, s = String(tg.text).trim();
    const kick = tg.kicker != null ? String(tg.kicker).toUpperCase() : String(n + 1).padStart(2, '0');
    const P0 = place(tg.t0), f0 = follow(tg.t0, .16, tg.t0), [fx, fy] = toScreen(P0, f0.cx, f0.cy), fw = f0.w * P0.w, fh = f0.h * P0.h;
    const room = { right: W * .86 - (fx + fw / 2 + gap), left: fx - fw / 2 - gap - SAFE.side };
    const taken = [...NOTES].filter(([o]) => o.t0 < tg.t1 + .22 && tg.t0 < o.t1 + .22).map(([, L]) => L.side);   // a note still up keeps its side
    let order = room.right >= room.left ? ['right', 'left'] : ['left', 'right'];
    if (tg.side === 'left' || tg.side === 'right') order = [tg.side]; else order.sort((a, b) => taken.includes(a) - taken.includes(b));
    const wrap = maxW => wrapWords(s.split(/\s+/).map(w => ({ s: w })), f, px, maxW, -.01).lines;
    let L = null;
    for (const side of order) {   // beside the head, up by the brow, where it fits in two lines
      const maxW = Math.min(W * .42, room[side]) - pad * 2; if (maxW < 120 * U) continue;
      const lines = wrap(maxW); if (lines.length <= 2 && Math.max(...lines.map(l => l.width)) <= maxW + 1) { L = { side, lines, at: 'beside' }; break; }
    }
    if (!L) L = { side: order[0], lines: wrap(W * .5 - pad * 2), at: 'below' };   // else under the chin, out towards that side
    const tw = Math.max(...L.lines.map(l => l.width), measure(kick, fk, kp, .14)), cw = tw + pad * 2;
    const ch = pad * 2 + kp * 1.5 + px * (1 + (L.lines.length - 1) * 1.12), dir = L.side === 'right' ? 1 : -1;
    const x = L.at === 'beside' ? (dir > 0 ? fx + fw / 2 + gap : fx - fw / 2 - gap - cw) : (dir > 0 ? fx + fw * .1 : fx - fw * .1 - cw);
    const y = L.at === 'beside' ? fy - fh * .45 - ch : fy + fh * .62 + 30 * U;
    NOTES.set(tg, Object.assign(L, { kick, px, kp, pad, cw, ch, dir, fx, fy, ox: x - fx, oy: y - fy }));
  });
}
function noteTag(t, P, tg) {   // a paper note with a thin line to a dot on the speaker's cheek; it goes part of the way with them
  layoutNotes();
  const L = NOTES.get(tg), f = TP.fonts.main, fk = TP.fonts.mono || f, { px, kp, pad, cw, ch, dir } = L, s = String(tg.text).trim();
  const now = follow(t, .16, tg.t0), dot = follow(t, .04, tg.t0), [nx, ny] = toScreen(P, now.cx, now.cy), amt = tg.follow ?? .6;
  const x = clamp(lerp(L.fx, nx, amt) + L.ox, SAFE.side, W * .86 - cw), y = clamp(lerp(L.fy, ny, amt) + L.oy, SAFE.top + 12 * U, SAFE.bottom - ch);
  const [dx, dy] = toScreen(P, dot.cx + dir * dot.w * .5, dot.cy + dot.h * .08);   // on the speaker: the edge of the cheek on the note's side
  const beside = L.at === 'beside', ex = beside ? (dir > 0 ? x : x + cw) : (dir > 0 ? x + 28 * U : x + cw - 28 * U), ey = beside ? y + ch - 16 * U : y;
  const a = t - tg.t0, leave = t >= tg.t1 ? 1 - out3((t - tg.t1) / .22) : 1, dk = back(clamp(a / .14)), lk = out3((a - .06) / .26), ok = outExpo((a - .22) / .4);
  g.save(); g.globalAlpha = leave; g.strokeStyle = C.paper; g.fillStyle = C.paper; g.lineWidth = 3 * U; g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 8 * U;
  if (lk > 0) { g.beginPath(); g.moveTo(dx, dy); g.lineTo(lerp(dx, ex, lk), lerp(dy, ey, lk)); g.stroke(); }
  if (dk > 0) { g.beginPath(); g.arc(dx, dy, 8 * U * dk, 0, Math.PI * 2); g.fill(); g.lineWidth = 2.5 * U; g.beginPath(); g.arc(dx, dy, 16 * U * dk, 0, Math.PI * 2); g.stroke(); }
  g.restore();
  if (ok <= 0) return;
  const ox = beside && dir < 0 ? x + cw * (1 - ok) : x, ow = beside ? cw * ok : cw, oh = beside ? ch : ch * ok;   // it opens from the line: outwards, or down
  g.save(); g.globalAlpha = leave; g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 30 * U; g.shadowOffsetY = 10 * U; g.fillStyle = C.paper;
  g.beginPath(); g.roundRect(ox, y, ow, oh, 12 * U); g.fill(); g.restore();
  g.save(); g.beginPath(); g.rect(ox, y, ow, oh); g.clip();
  text(g, L.kick, x + pad, y + pad + kp * .8, { font: fk, size: kp, track: .14, align: 'left', color: rgba(C.ink, .5), alpha: leave, who: `tag "${s}"` });
  const mk = tg.hi ? out3((a - .5) / .4) * L.lines.length : 0;   // the highlighter, line after line
  L.lines.forEach((l, i) => {
    const by = y + pad + kp * 1.5 + px * (.8 + i * 1.12), m = clamp(mk - i);
    if (m > 0) { g.save(); g.globalAlpha = leave; g.fillStyle = C.mark; g.beginPath(); g.roundRect(x + pad - 5 * U, by - px * .78, l.width * m + 10 * U, px * .98, 4 * U); g.fill(); g.restore(); }
    text(g, l.ws.map(w => w.s).join(' '), x + pad, by, { font: f, size: px, track: -.01, align: 'left', color: C.ink, alpha: leave, who: `tag "${s}"` });
  });
  g.restore();
}
function hudTags(t, P) {   // the labels: one under another beside the lock, each typed on with a box that gets its tick
  const on = TAGS.filter(tg => (tg.kind || TAGKIND[TID]) === 'hud' && t >= tg.t0 && t < tg.t1 + .2); if (!on.length) return;
  const side = sideOf('hud', 0, DUR, on[0].side);
  const fr = follow(t, .1, 0), [cx, cy] = toScreen(P, fr.cx, fr.cy), bw = fr.w * P.w * 1.75, bh = fr.h * P.h * 1.55;
  const f = TP.fonts.body || TP.fonts.main, px = 40 * U, lh = 62 * U, dir = side === 'right' ? 1 : -1;
  const x0 = dir > 0 ? cx + bw / 2 + 30 * U : cx - bw / 2 - 30 * U, y0 = Math.max(SAFE.top + 30 * U, cy - bh / 2 + 10 * U);
  const all = TAGS.filter(tg => (tg.kind || TAGKIND[TID]) === 'hud' && tg.t0 <= t);
  all.forEach((tg, j) => {
    if (t >= tg.t1 + .2) return;
    const s = String(tg.text).toUpperCase(), a = t - tg.t0, leave = t >= tg.t1 ? 1 - clamp((t - tg.t1) / .2) : 1, fresh = a < .7;
    const typed = Math.min(s.length, Math.floor(clamp(a / .28) * s.length + .001)), y = y0 + j * lh, box = 28 * U, col = fresh ? C.accent : C.hud;
    const tw = measure(s, f, px, .12), bx = dir > 0 ? x0 : x0 - box, tx = dir > 0 ? x0 + box + 14 * U : x0 - box - 14 * U - tw;
    g.save(); g.globalAlpha = leave; g.strokeStyle = col; g.lineWidth = 2.5 * U; g.strokeRect(bx, y - box * .9, box, box);
    if (a > .3) { g.beginPath(); g.moveTo(bx + box * .22, y - box * .42); g.lineTo(bx + box * .45, y - box * .18); g.lineTo(bx + box * .82, y - box * .72); g.stroke(); }
    g.restore();
    if (typed > 0) text(g, s.slice(0, typed), tx, y, { font: f, size: px, track: .12, align: 'left', color: col, alpha: leave, who: 'hud labels' });
  });
}
function tags(t, P) {
  if (!TRACK) return;   // tags go with the speaker: without a track there's nothing to pin them to (plan.py --check says so)
  for (const tg of TAGS) if ((tg.kind || TAGKIND[TID] || 'note') === 'note' && t >= tg.t0 && t < tg.t1 + .22) noteTag(t, P, tg);
  hudTags(t, P);
}

// —— marks: drawn round the speaker and going with them: a marker circle round the head, the lock's brackets ——
function circleMark(t, P, m) {
  const f = follow(t, .05, m.t0), [cx, cy] = toScreen(P, f.cx, f.cy - f.h * .1), rx = f.w * P.w * .9 * (m.size ?? 1), ry = f.h * P.h * .95 * (m.size ?? 1);
  const k = out3((t - m.t0) / .45), leave = t >= m.t1 ? 1 - clamp((t - m.t1) / .25) : 1, seed = Math.floor(t * FPS / 3) * 7.31;   // the line redrawn every few frames, as by hand
  g.save(); g.globalAlpha = leave * .95; g.strokeStyle = m.color || C.mark || C.accent; g.lineCap = g.lineJoin = 'round';
  const steps = 72, a0 = -2.3, turn = 1.1;
  for (const [lw, off] of [[9 * U, 0], [4 * U, 3.5 * U]]) {
    g.lineWidth = lw; g.beginPath();
    for (let i = 0; i <= steps * turn * k; i++) { const q = i / steps, ang = a0 + q * Math.PI * 2, wob = 1 + (hash(seed + i * .37) - .5) * .025 + Math.sin(q * 8 + seed) * .012, r = 1 + q * .07;
      const x = cx + Math.cos(ang) * rx * r * wob + off, y = cy + Math.sin(ang) * ry * r * wob;
      i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  g.restore();
}
function lockMark(t, P, m) {   // brackets that close in on the face and stay on it, a readout over them; amber for a moment as they lock
  const f = follow(t, .03, m.t0), [cx, cy] = toScreen(P, f.cx, f.cy), a = t - m.t0, acq = clamp(a / .5), sc = lerp(3, 1, back(acq, 1.1));
  const leave = t >= m.t1 ? 1 - clamp((t - m.t1) / .25) : 1, locked = a >= .5, flash = locked && a < .85, col = flash ? C.accent : C.hud;
  const w = f.w * P.w * 1.75 * sc, h = f.h * P.h * 1.55 * sc, x0 = cx - w / 2, y0 = cy - h / 2, L = Math.min(w, h) * .2;
  g.save(); g.globalAlpha = leave * (acq < 1 ? (hash(Math.floor(t * 30)) > .3 ? 1 : .35) : 1); g.strokeStyle = col; g.lineWidth = 3 * U; g.beginPath();
  for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x0 + w, y0, -1, 1], [x0, y0 + h, 1, -1], [x0 + w, y0 + h, -1, -1]]) { g.moveTo(x, y + sy * L); g.lineTo(x, y); g.lineTo(x + sx * L, y); }
  g.stroke();
  if (locked) { g.lineWidth = 2 * U; g.beginPath(); g.moveTo(cx - 10 * U, cy - h / 2 - 1); g.lineTo(cx + 10 * U, cy - h / 2 - 1); g.stroke(); }
  g.restore();
  if (!locked) return;
  const fk = TP.fonts.mono || TP.fonts.main, px = 28 * U, ry = Math.max(y0 - 18 * U, SAFE.top + px + 4 * U);   // over the brackets; it slides, never flips
  text(g, flash ? 'LOCKED' : (m.label || 'SUBJECT 01').toUpperCase(), x0, ry, { font: fk, size: px, track: .14, align: 'left', color: col, alpha: leave, who: 'readout' });
  // where it has them, in a column on the side away from the labels
  const hs = TAGS.find(x => (x.kind || TAGKIND[TID]) === 'hud'), away = sideOf('hud', 0, DUR, hs?.side) === 'right' ? -1 : 1;
  const conf = (.9 + .06 * hash(Math.floor(t * 6))).toFixed(2), nx = away > 0 ? x0 + w + 16 * U : x0 - 16 * U;
  [`X ${f.cx.toFixed(3)}`, `Y ${f.cy.toFixed(3)}`, `C ${conf}`].forEach((s, i) => text(g, s, nx, y0 + 24 * U + i * 32 * U,
    { font: fk, size: 24 * U, track: .06, align: away > 0 ? 'left' : 'right', color: rgba(C.hud, .85), alpha: leave, who: 'readout' }));
}
function marks(t, P) {
  if (!TRACK) return;
  for (const m of E.marks || []) {
    if (!m || t < m.t0 || t >= m.t1 + .25) continue;
    if (m.kind === 'circle') circleMark(t, P, m); else if (m.kind === 'lock') lockMark(t, P, m);
  }
}
// a camera's own marks (Signal Lock): REC and the running time in the corner, the viewfinder's corners round the safe area
function hudChrome(t) {
  if (!TP.hud) return;
  const fk = TP.fonts.mono || TP.fonts.main, px = 30 * U, x = SAFE.side + 18 * U, y = SAFE.top + 50 * U, fr = Math.round(t * FPS), fps = Math.round(FPS);
  g.save(); g.fillStyle = C.rec || '#ff3b30'; g.globalAlpha = Math.floor(t * 2) % 2 ? .25 : 1; g.beginPath(); g.arc(x + 11 * U, y - 11 * U, 11 * U, 0, Math.PI * 2); g.fill(); g.restore();
  text(g, 'REC', x + 32 * U, y, { font: fk, size: px, track: .14, align: 'left', color: C.text, who: 'hud' });
  text(g, `00:00:${String(Math.floor(fr / fps)).padStart(2, '0')}:${String(fr % fps).padStart(2, '0')}`, x + 124 * U, y, { font: fk, size: px, track: .06, align: 'left', color: C.hud, who: 'hud' });
  const L = 46 * U, a = SAFE.side, b = SAFE.top, c = W * .86, d = SAFE.bottom;
  g.save(); g.strokeStyle = rgba(C.hud, .55); g.lineWidth = 2.5 * U; g.beginPath();
  for (const [px_, py, sx, sy] of [[a, b, 1, 1], [c, b, -1, 1], [a, d, 1, -1], [c, d, -1, -1]]) { g.moveTo(px_, py + sy * L); g.lineTo(px_, py); g.lineTo(px_ + sx * L, py); }
  g.stroke(); g.restore();
}

// —— chapters: a numbered card that slides in at the top ——
function chapters(t) {
  for (const c of E.chapters || []) {
    const t1 = c.t1 ?? c.t0 + 1.8; if (t < c.t0 || t >= t1 + .3) continue;
    const k = out3((t - c.t0) / .35), leave = t >= t1 ? 1 - out3((t - t1) / .3) : 1, x0 = SAFE.side + (k * leave - 1) * W * .6, y = SAFE.top + 70 * U;
    const num = String(c.n ?? '').padStart(2, '0'), mono = TP.fonts.mono || TP.fonts.main, f = TP.fonts.main;
    const nw = measure(num, mono, 64 * U), tw = Math.min(W * .62, measure(c.title, f, 50 * U));
    g.save(); g.fillStyle = C.box || '#fff'; g.shadowColor = C.shadow; g.shadowBlur = 24 * U; g.beginPath(); g.roundRect(x0, y - 70 * U, nw + tw + 110 * U, 106 * U, 22 * U); g.fill(); g.restore();
    const mv = k * leave < .98;
    text(g, num, x0 + 30 * U, y + 4 * U, { font: mono, size: 64 * U, align: 'left', color: C.accent, moving: mv });
    text(g, c.title, x0 + nw + 70 * U, y - 2 * U, { font: f, size: Math.min(50 * U, 50 * U * (W * .62) / Math.max(1, measure(c.title, f, 50 * U))), align: 'left', color: C.ink || '#111', moving: mv });
  }
}

// —— the end: a follow line and the handle ——
function endCard(t, P) {
  const e = E.end; if (!e || t < e.t0) return;
  const k = out3((t - e.t0) / .4), y = Math.min(SAFE.bottom - 60 * U, captionY(t, P, .64) + 20 * U);
  if (TID === 'breakdown') {
    const s = e.text || 'Follow for more', w = measure(s, TP.fonts.main, 48 * U) + 60 * U;
    g.save(); g.globalAlpha = k; g.fillStyle = C.accent; g.beginPath(); g.roundRect(W / 2 - w / 2, y - 60 * U + (1 - k) * 40 * U, w, 88 * U, 44 * U); g.fill(); g.restore();
    text(g, s, W / 2, y - 2 * U + (1 - k) * 40 * U, { font: TP.fonts.main, size: 48 * U, align: 'center', color: '#fff', alpha: k });
    if (e.handle) text(g, e.handle, W / 2, y + 90 * U, { font: TP.fonts.mono || TP.fonts.main, size: 36 * U, align: 'center', color: '#fff', alpha: k, shadow: C.shadow });
    return;
  }
  const f = TID === 'golden-hour' ? TP.fonts.serif : TID === 'overdrive' ? TP.fonts.slam : TID === 'darkroom' ? TP.fonts.serif : TP.fonts.main;
  const s = caseOf(e.text || 'follow for more', TID === 'overdrive' ? 'upper' : 'lower');
  let px = (TID === 'overdrive' ? 120 : 96) * U; if (measure(s, f, px) > W * TEXTW) px *= W * TEXTW / measure(s, f, px);
  text(g, s, W / 2, y + (1 - k) * 30 * U, { font: f, size: px, align: 'center', color: TID === 'golden-hour' ? C.accent : C.text, alpha: k, stroke: TID === 'overdrive' ? 12 * U : 0, strokeColor: C.ink, shadow: C.shadow, shadowBlur: 30 * U });
  if (e.handle) text(g, TID === 'darkroom' ? e.handle.toUpperCase() : e.handle, W / 2, y + px * .9, { font: TID === 'darkroom' ? TP.fonts.main : (TID === 'golden-hour' ? ['DMSans', 700] : TP.fonts.main), size: 44 * U,
    track: TID === 'darkroom' ? .3 : 0, align: 'center', color: TID === 'golden-hour' || TID === 'darkroom' ? C.text : C.accent, alpha: clamp((t - e.t0 - .2) / .3), shadow: C.shadow });
}

// —— B-roll: drawn by broll.js in a skin, placed by the layout ——
const BROLL = (E.broll || []).slice().sort((a, b) => a.t0 - b.t0);
await prepareBroll(BROLL);   // the medical kinds' scenes (three.js), only when the edit has one
const brollAt = t => BROLL.find(b => t >= b.t0 - .35 && t < b.t1 + .35);
const layoutOf = b => b.layout || TP.broll.layout;
function layoutNow(t) { const b = BROLL.find(b => t >= b.t0 && t < b.t1); return b ? layoutOf(b) : null; }
function skinOf(b) {
  const s = b.skin || E.skin; let sk = typeof s === 'object' ? s : SKINS[s];
  if (!sk) sk = { bg: TID === 'golden-hour' ? '#FFF4E4' : TID === 'breakdown' ? '#F7F8FB' : '#101114', ink: TID === 'golden-hour' ? '#3a2412' : TID === 'breakdown' ? '#111214' : '#F4F1EA',
    accent: C.accent, dark: !(TID === 'golden-hour' || TID === 'breakdown'), font: 'sans', texture: TID === 'golden-hour' ? 'paper' : TID === 'darkroom' ? 'grain' : 'none', motion: 'snappy', radius: 18, colors: [C.accent] };
  return { ...sk, ...(b.look || {}) };
}
const MEDIA = new Map();
async function mediaFor(b, lt) {
  if (b.kind === 'media' && !/\.(mp4|mov|webm|m4v)$/i.test(b.src)) { if (!MEDIA.has(b.src)) MEDIA.set(b.src, image(b.src)); return MEDIA.get(b.src); }
  if (b.kind === 'media' || b.kind === 'frames') {   // a video (build.sh makes its frames) or a page rendered to frames
    const dir = b.kind === 'frames' ? b.src.replace(/\/$/, '') : `broll/${b.src.replace(/[^\w.-]+/g, '_')}`;
    const n = b.frames || 1e9; return image(`${dir}/${String(Math.min(n - 1, Math.max(0, Math.round(lt * FPS)))).padStart(5, '0')}.jpg`).catch(() => null);
  }
  return null;
}
async function brollCanvas(b, t, w, h, area, ui) {   // the insert at its own time, on BC sized w × h (what it shows inside area, if given; ui: bigger type for small panels)
  const lt = Math.max(0, t - b.t0);
  if (BC.width !== Math.round(w) || BC.height !== Math.round(h)) { BC.width = Math.round(w); BC.height = Math.round(h); }
  bg.setTransform(1, 0, 0, 1, 0, 0); bg.clearRect(0, 0, BC.width, BC.height);
  BC.texts = drawBroll(bg, BC.width, BC.height, lt, { ...b, dur: b.t1 - b.t0, ...(area ? { area } : {}), ...(ui && !b.ui ? { ui } : {}), ...(MEDICAL_KINDS.includes(b.kind) && !b.safe ? { safe: medSafe(b, w, h) } : {}) }, skinOf(b), await mediaFor(b, lt), b.t0);
  return BC;
}
// where a medical scene may put its labels, as fractions of its canvas: the frame's safe area when it fills the frame (clear of the
// speaker's circle in pip), the top half's clear of the captions on the join in split, a margin in a panel
function medSafe(b, w, h) {
  const lay = layoutOf(b), sx = SAFE.side / W;
  if (lay === 'split') return [sx, Math.min(.3, SAFE.top / h), 1 - sx, Math.max(.6, (h - 110 * U) / h)];
  if (Math.round(w) === W && Math.round(h) === H && lay !== 'behind') return [sx, SAFE.top / H, TALL ? .88 : 1 - sx, (lay === 'pip' ? SAFE.bottom - W * .44 : SAFE.bottom) / H];
  return [.06, .06, .94, .94];
}
// a medical scene's labels, where they land on the frame, for check.mjs (moving while the insert slides in or out)
function brollLabels(b, cv, x, y, sx, sy, k = 1) {
  if (!MEDICAL_KINDS.includes(b.kind) || !cv.texts) return;
  const over = ['full', 'flash', 'pip', 'plate'].includes(layoutOf(b));   // these cover the picture: the face under them isn't seen
  for (const r of cv.texts) BOXES.push({ s: r.s, x: x + r.x * sx, y: y + r.y * sy, w: r.w * sx, h: r.h * sy, face: !over, moving: k < .95, who: 'broll' });
}
// how far in and out an insert is: 0 before, 1 fully on
const brollK = (b, t, din = .3, dout = .25) => Math.min(clamp((t - b.t0) / din), clamp((b.t1 - t) / dout));
const splitK = (b, t) => inOut(brollK(b, t, .35, .3));   // how far a split B-roll has slid in: the speaker's box and the captions move with it

// —— a frame ——
const SWEEPS = [0, ...JOINS.filter(j => j.dress === 'focus').map(j => j.t)];
window.DUR = DUR;
window.render = async t => {
  t = clamp(t, 0, DUR - 1e-6); BOXES = [];
  IMPACTS.length = 0;
  if (ST.shake) {
    if (E.hook) IMPACTS.push([E.hook.t0 || 0, 1]);
    for (const p of E.pops || []) if ((p.kind || POPKIND[TID]) === 'slam') IMPACTS.push([p.t0, 1]);
    for (const c of CAPS) for (const w of c.words) if (w.hi) IMPACTS.push([w.t, .6]);
    for (const b of BROLL) IMPACTS.push([b.t0, .5]);
  }
  const img = await frameAt(t), b = brollAt(t), lay = b && layoutOf(b), bk = b ? brollK(b, t) : 0;
  const bh = behindAt(t);
  const needCut = G.lift || bh || (b && (lay === 'behind' || lay === 'window') && bk > 0);
  const mask = needCut ? await maskAt(t) : null;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);

  // the speaker's box: whole frame, or the lower half while a split B-roll is on
  let box = [0, 0, W, H];
  if (b && lay === 'split') { const top = H * .5 * splitK(b, t); box = [0, top, W, H - top]; }
  const P = place(t, box);
  // while a B-roll is behind them, the speaker steps back and down so it shows above their head
  let SP = P, area = null;
  if (b && lay === 'behind' && bk > 0 && mask) {
    const hd = headAt(t), top = hd ? toScreen(P, 0, hd.top)[1] : H * .3, want = H * (b.room ?? .36);
    const sc = top < want ? Math.max(.66, (H - want) / (H - top)) : 1, s = lerp(1, sc, out3(bk)), newTop = H - (H - top) * sc;
    SP = { ...P, x: W / 2 + (P.x - W / 2) * s, y: H + (P.y - H) * s, w: P.w * s, h: P.h * s };
    area = [.05, SAFE.top / H, .95, Math.min(.62, newTop / H + .1)];
  }
  SHOWN = { t, P: SP, hidden: !!(b && bk > .5 && ['full', 'flash', 'pip', 'plate'].includes(lay)) };   // where the face is, for FACE
  // the room
  g.save(); g.beginPath(); g.rect(...box); g.clip();
  if (b && lay === 'behind' && bk > 0 && mask) {   // B-roll replaces the room (the room steps back with the speaker: no double image as it fades)
    g.fillStyle = skinOf(b).bg; g.fillRect(...box); drawPicture(g, img, t, SP, G.filter); gradeOver(g, box);
    g.globalAlpha = out3(bk); const cvb = await brollCanvas(b, t, W, H, area); g.drawImage(cvb, 0, 0); g.globalAlpha = 1; brollLabels(b, cvb, 0, 0, 1, 1, bk);
  } else {
    if (P.w < box[2] - 1 || P.h < box[3] - 1) {   // the picture doesn't fill its box: a soft, dark copy behind it
      const k = Math.max(box[2] / W, box[3] / H) * 1.08, cw = W * k, ch = H * k;
      g.save(); g.filter = 'blur(28px) brightness(.5)'; g.drawImage(img, box[0] + (box[2] - cw) / 2, box[1] + (box[3] - ch) / 2, cw, ch); g.restore();
    }
    drawPicture(g, img, t, P, G.filter); gradeOver(g, box);
  }
  if (b && lay === 'window' && bk > 0) {   // a framed panel on the wall beside the speaker, on the side away from their face
    const { x: px, y: py, w: pw, h: ph } = windowRect(b), k = out3(bk);
    g.save(); g.globalAlpha = k; g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 40 * U; g.fillStyle = '#000'; g.fillRect(px - 8 * U, py - 8 * U + (1 - k) * 30 * U, pw + 16 * U, ph + 16 * U);
    g.shadowColor = 'transparent'; const cvw = await brollCanvas(b, t, pw, ph, null, 1.9 * Math.sqrt(W * .46 / pw)); g.drawImage(cvw, px, py + (1 - k) * 30 * U, pw, ph); g.restore();
    brollLabels(b, cvw, px, py + (1 - k) * 30 * U, pw / cvw.width, ph / cvw.height, bk);
    if (k > .5) BOXES.push({ s: 'the B-roll window', x: px - 8 * U, y: py - 8 * U, w: pw + 16 * U, h: ph + 16 * U, face: true, panel: true, who: 'broll' });
  }
  if (bh) { WHO = 'word behind'; drawBehind(t, P, bh); }
  // the speaker, cut out, over what's behind them (and lifted, in Darkroom)
  if (mask) {
    pg.setTransform(1, 0, 0, 1, 0, 0); pg.globalCompositeOperation = 'source-over'; pg.clearRect(0, 0, W, H);
    pg.globalAlpha = 1; pg.drawImage(mask.A, SP.x, SP.y, SP.w, SP.h);
    if (mask.B) { pg.globalAlpha = mask.k; pg.drawImage(mask.B, SP.x, SP.y, SP.w, SP.h); pg.globalAlpha = 1; }
    pg.globalCompositeOperation = 'source-in'; drawPicture(pg, img, t, SP, G.lift ? G.speaker : G.filter);
    if (!G.lift && G.tint && G.tintAlpha) { pg.globalCompositeOperation = 'source-atop'; pg.globalAlpha = G.tintAlpha * .6; pg.fillStyle = G.tint; pg.fillRect(0, 0, W, H); pg.globalAlpha = 1; }
    pg.globalCompositeOperation = 'source-over';
    g.drawImage(PC, 0, 0);
  }
  g.restore();
  // a soft light on the face that goes where it goes (Monolith): the further from it, the darker, and a little warmth where it falls
  if (G.spot && TRACK && !SHOWN.hidden) {
    const f = follow(t, .18), [sx, sy] = toScreen(SP, f.cx, f.cy), r0 = f.h * SP.h * 1.1, r1 = Math.hypot(W, H) * .62;
    const gr = g.createRadialGradient(sx, sy, r0, sx, sy, r1); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${G.spot})`);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    if (G.warm) { const wg = g.createRadialGradient(sx, sy, 0, sx, sy, r0 * 3.2); wg.addColorStop(0, `rgba(255,190,130,${G.warm})`); wg.addColorStop(1, 'rgba(255,190,130,0)');
      g.save(); g.globalCompositeOperation = 'soft-light'; g.fillStyle = wg; g.fillRect(0, 0, W, H); g.restore(); }
  }
  // scan lines and a faint flicker, as on a monitor (Signal Lock)
  if (G.scan) { g.save(); g.fillStyle = `rgba(0,0,0,${G.scan})`; for (let y = 0; y < H; y += 4 * U) g.fillRect(0, y, W, 1.5 * U);
    g.fillStyle = `rgba(127,230,218,${.02 + .02 * hash(Math.floor(t * 12))})`; g.fillRect(0, 0, W, H); g.restore(); }
  // a light that sweeps across as a section opens (Darkroom)
  if (TID === 'darkroom') for (const s of SWEEPS) { const k = (t - s) / .9; if (k < 0 || k > 1) continue;
    const x = lerp(-W * .5, W * 1.5, inOut(k)), gr = g.createLinearGradient(x - W * .3, 0, x + W * .3, H * .3);
    gr.addColorStop(0, 'rgba(255,240,220,0)'); gr.addColorStop(.5, 'rgba(255,240,220,.13)'); gr.addColorStop(1, 'rgba(255,240,220,0)');
    g.save(); g.globalCompositeOperation = 'screen'; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore(); }

  // B-roll over the picture
  if (b && bk > 0) {
    const k = out3(bk);
    if (lay === 'full' || lay === 'flash') {
      const enterK = clamp((t - b.t0) / .25), sc = lay === 'full' ? lerp(1.08, 1, out3(enterK)) : 1;
      const cvb = await brollCanvas(b, t, W, H);
      g.save();
      if (lay === 'flash' && (t - b.t0 < .14 || b.t1 - t < .14)) {   // glitch in and out: slices pushed sideways, colours split
        const q = t - b.t0 < .14 ? 1 - (t - b.t0) / .14 : 1 - (b.t1 - t) / .14;
        for (let i = 0; i < 9; i++) { const y0 = H * i / 9, off = (hash(i + Math.floor(t * 30)) - .5) * W * .3 * q;
          g.drawImage(cvb, 0, y0, W, H / 9, off, y0, W, H / 9); }
        g.globalCompositeOperation = 'screen'; g.globalAlpha = .5 * q; g.drawImage(cvb, 10 * U * q, 0); g.globalCompositeOperation = 'source-over';
      } else { g.translate(W / 2, H / 2); g.scale(sc, sc); g.translate(-W / 2, -H / 2); g.globalAlpha = lay === 'full' ? clamp(bk * 4) : 1; g.drawImage(cvb, 0, 0); brollLabels(b, cvb, W / 2 * (1 - sc), H / 2 * (1 - sc), sc, sc, bk); }
      g.restore();
      if (lay === 'full' && t - b.t0 < .12) { g.fillStyle = `rgba(255,255,255,${.35 * (1 - (t - b.t0) / .12)})`; g.fillRect(0, 0, W, H); }
    } else if (lay === 'split') {
      const sh = box[1]; if (sh > 2) { const cvs = await brollCanvas(b, t, W, H * .5); g.drawImage(cvs, 0, sh - H * .5, W, H * .5); brollLabels(b, cvs, 0, sh - H * .5, W / cvs.width, H * .5 / cvs.height, splitK(b, t));
        g.fillStyle = '#fff'; g.fillRect(0, sh - 3 * U, W, 6 * U); }
    } else if (lay === 'pip') {
      g.save(); g.globalAlpha = clamp(bk * 3); const cvp = await brollCanvas(b, t, W, H); g.drawImage(cvp, 0, 0); g.restore(); brollLabels(b, cvp, 0, 0, 1, 1, bk);
      const r = W * .19 * out3(clamp((t - b.t0 - .15) / .3)), cx = SAFE.side + W * .2, cy = SAFE.bottom - W * .22;
      if (r > 2) { g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip(); const hd = headAt(t) || { cx: .5, top: .2, chin: .4 };
        const sc = (r * 1.5) / Math.max(.05, hd.chin - hd.top) / H;   // the face about three quarters of the circle
        g.filter = G.filter || 'none'; g.drawImage(img, cx - hd.cx * W * sc, cy - ((hd.top + hd.chin) / 2) * H * sc, W * sc, H * sc); g.filter = 'none'; g.restore();
        g.save(); g.strokeStyle = '#fff'; g.lineWidth = 8 * U; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); g.restore();
        if (r > W * .15) BOXES.push({ s: 'the circle with the speaker', x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, face: false, panel: true, who: 'broll' }); }
    } else if (lay === 'cards') {   // photo cards that float up beside the speaker, tilted, bobbing
      const { cx, cy, cw, ch, right } = cardRect(b);   // placed once, away from the face
      const enter = back(clamp((t - b.t0) / .55), 1.4), leave = clamp((b.t1 - t) / .35);
      if (t - b.t0 > .6 && leave > .95) BOXES.push({ s: 'the B-roll card', x: cx - cw / 2 - ch * .05, y: cy - ch / 2 - cw * .05, w: cw + ch * .1, h: ch + cw * .1, face: true, panel: true, who: 'broll' });
      const rot = (right ? .07 : -.07) + Math.sin(t * 1.3) * .012, bob = Math.sin(t * 1.7) * 6 * U;
      g.save(); g.translate(cx, cy + (1 - enter) * H * .25 + (1 - leave) * H * .12 + bob); g.rotate(rot * lerp(2, 1, enter)); g.globalAlpha = clamp(enter * 2) * leave;
      g.shadowColor = 'rgba(40,20,0,.45)'; g.shadowBlur = 40 * U; g.shadowOffsetY = 18 * U; g.fillStyle = C.card || '#FFF8EE';
      g.beginPath(); g.roundRect(-cw / 2, -ch / 2, cw, ch, 26 * U); g.fill(); g.shadowColor = 'transparent';
      const iw = cw - 36 * U, ih = ch - (b.caption ? 110 : 36) * U;
      g.save(); g.beginPath(); g.roundRect(-iw / 2, -ch / 2 + 18 * U, iw, ih, 16 * U); g.clip(); const cvc = await brollCanvas(b, t, iw, ih, null, 1.7); g.drawImage(cvc, -iw / 2, -ch / 2 + 18 * U, iw, ih); g.restore();
      if (MEDICAL_KINDS.includes(b.kind) && cvc.texts) {   // the card's labels, through its tilt, onto the frame: their bounding boxes
        const m = g.getTransform(), sx = iw / cvc.width, sy = ih / cvc.height;
        for (const r of cvc.texts) { const pts = [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].map(([x, y]) => m.transformPoint(new DOMPoint(-iw / 2 + x * sx, -ch / 2 + 18 * U + y * sy)));
          const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
          BOXES.push({ s: r.s, x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), face: true, moving: enter < .95 || leave < .95, who: 'broll' }); }
      }
      if (b.caption) text(g, b.caption, 0, ch / 2 - 38 * U, { font: ['Hand', 700], size: 54 * U, align: 'center', color: '#3a2412', decor: true });
      g.restore();
    } else if (lay === 'plate') {   // a framed print over the dimmed picture
      g.fillStyle = `rgba(8,8,10,${.62 * k})`; g.fillRect(0, 0, W, H);
      const pw = W * .8, ph = Math.min(pw * 1.25, H * .52), px = (W - pw) / 2, py = SAFE.top + (H * .62 - SAFE.top - ph) / 2 + (1 - k) * 24 * U;
      g.save(); g.globalAlpha = k; const cvl = await brollCanvas(b, t, pw, ph); g.drawImage(cvl, px, py, pw, ph); brollLabels(b, cvl, px, py, pw / cvl.width, ph / cvl.height, bk);
      g.strokeStyle = rgba(C.text, .7); g.lineWidth = 2 * U; g.strokeRect(px - 14 * U, py - 14 * U, pw + 28 * U, ph + 28 * U); g.restore();
      const plateLabel = MEDICAL_KINDS.includes(b.kind) ? b.caption : b.label;   // a medical scene labels itself; its plate line is `caption`
      if (plateLabel) text(g, plateLabel.toUpperCase(), W / 2, py + ph + 70 * U, { font: TP.fonts.main, size: 26 * U, track: .32, align: 'center', color: C.text, alpha: k, who: 'B-roll label' });
    }
  }

  // text
  const c = capAt(t);
  WHO = 'mark'; marks(t, SP); WHO = 'hud'; hudChrome(t); WHO = 'tag'; tags(t, SP);
  WHO = 'caption'; if (c && !quiet(t)) (CAPTION[TID] || CAPTION.kinetic)(t, c, SP);
  pops(t, SP); WHO = 'chapter'; chapters(t); WHO = 'hook'; hook(t, SP); WHO = 'end card'; endCard(t, SP); WHO = '';
  // flashes on top of it all
  const jn = joinAt(t);
  if (jn?.j.dress === 'flash' && jn.d >= -.04 && jn.d < .2) { g.fillStyle = `rgba(255,255,255,${.85 * (1 - clamp((jn.d + .04) / .24))})`; g.fillRect(0, 0, W, H); }
  if (jn?.j.dress === 'zoom' && Math.abs(jn.d) < .15) { g.fillStyle = `rgba(255,255,255,${.3 * (1 - Math.abs(jn.d) / .15) ** 2})`; g.fillRect(0, 0, W, H); }
  if (TID === 'overdrive' && E.hook && t - (E.hook.t0 || 0) >= 0 && t - (E.hook.t0 || 0) < .15) { g.fillStyle = `rgba(255,255,255,${.6 * (1 - (t - (E.hook.t0 || 0)) / .15)})`; g.fillRect(0, 0, W, H); }
};

// —— the sounds that go with what's on screen (core/captions/mix.py reads them through core/render/events.mjs) ——
const EV = [], SFX = TP.sfx || {};
const add = (key, t, extra = {}) => { const s = SFX[key]; if (s) EV.push({ t, type: s[0], gain: s[1], ...extra }); };
if (E.autoSfx !== false) {
  if (E.hook) add('hook', E.hook.t0 || 0);
  for (const j of JOINS) add('join', j.t - (j.dress === 'whip' ? .1 : 0));
  for (const b of BROLL) { add('brollIn', b.t0 - (SFX.brollIn?.[0] === 'whoosh' ? .12 : 0)); add('brollOut', b.t1 - .05);
    for (const a of b.at || []) add('item', a); }
  for (const b of E.behind || []) add('behind', b.t0);
  for (const p of E.pops || []) { const kind = p.kind || POPKIND[TID]; add(kind === 'slam' ? 'slam' : kind === 'note' ? 'note' : 'pop', p.t0); }
  for (const c of E.chapters || []) add('chapter', c.t0);
  if (TID === 'darkroom') for (const c of CAPS) if (c.serif || c.big) add('rise', c.t0);
  if (E.end) add('pop', E.end.t0);
  if (TRACK) {
    for (const tg of TAGS) add('tag', tg.t0 + ((tg.kind || TAGKIND[TID] || 'note') === 'note' ? .22 : 0));   // a note as it opens, a label as it starts
    for (const m of E.marks || []) if (m?.kind === 'circle') add('mark', m.t0, { dur: .45 }); else if (m?.kind === 'lock') add('lock', m.t0 + .5);
  }
  if (ST.punchHi) for (const w of hiWords()) add('punch', w.t - .02);
}
for (const s of E.sfx || []) EV.push({ ...s });
window.EV = EV.filter(e => e.t >= 0 && e.t < DUR && e.type).sort((a, b) => a.t - b.t);
window.TEXTS = () => BOXES.map(b => b.s);
window.BOXES = () => BOXES;
window.HEAD = t => headAt(t);
window.FACE = t => { if (SHOWN?.t === t && SHOWN.hidden) return null; return faceOn(headAt(t), SHOWN?.t === t ? SHOWN.P : place(t)); };
window.SAFE = () => ({ ...SAFE, W, H, tall: TALL });
if (Q.has('t')) await window.render(+Q.get('t'));
window.READY = true;
