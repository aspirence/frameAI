// The caption page: draws <project>/edit.json over the user's own video, one frame at a time (window.render(t), for
// core/render/video.mjs, still.mjs and events.mjs). The project folder holds index.html (prep.py writes it), source.json,
// frames/, edit.json and, when words go behind the speaker, masks/. The format of edit.json is in
// plugin/skills/captions/edit-format.md. ?edit=other.json draws another edit of the same video.
const BASE = new URL('.', location.href), Q = new URLSearchParams(location.search);
const json = async (f, opt) => { const r = await fetch(new URL(f, BASE)); if (!r.ok) { if (opt) return null; throw new Error(`${f}: ${r.status}`); } return r.json(); };
const SRC = await json('source.json'), E = await json(Q.get('edit') || 'edit.json'), MASKS = await json('masks/index.json', true);
const W = innerWidth, H = innerHeight, U = Math.min(W, H) / 720, TALL = H > W;
const cv = document.createElement('canvas'); cv.width = W; cv.height = H; document.body.appendChild(cv);
const g = cv.getContext('2d');
const layer = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
const [PC, pg] = layer();   // the speaker, cut out, over words behind them

// —— fonts (core/captions/fonts.sh fetches them) ——
const FONT_FILES = [['Silk', 'silkscreen-latin-400-normal', 400], ['Silk', 'silkscreen-latin-700-normal', 700], ['Tiny', 'tiny5-latin-400-normal', 400],
  ['Anton', 'anton-latin-400-normal', 400], ['Hand', 'caveat-latin-700-normal', 700], ['Mont', 'montserrat-latin-800-normal', 800],
  ['Mont', 'montserrat-latin-900-normal', 900], ['Inter', 'inter-latin-600-normal', 600], ['Inter', 'inter-latin-800-normal', 800],
  ['Deva', 'mukta-devanagari-700-normal', 700], ['Deva', 'mukta-devanagari-800-normal', 800]];
await Promise.all(FONT_FILES.map(async ([fam, file, wt]) => {
  const f = new FontFace(fam, `url(/core/captions/fonts/${file}.woff2)`, { weight: String(wt) });
  try { await f.load(); document.fonts.add(f); } catch { console.warn(`font ${file} is missing: run sh core/captions/fonts.sh`); }
}));
const fam = f => `${f}, Deva, sans-serif`;   // Devanagari letters fall back to Mukta in every look

// —— the looks: sizes are pixels on a 720-wide short side ——
const LOOKS = {
  pixel: { font: 'Silk', w: 400, small: 34, big: 54, lh: 1.18, gap: .22, align: 'left', build: true, fade: .16, shadow: 'rgba(0,0,0,.38)', sh: 2.2,
    pop: { font: 'Tiny', w: 400, size: 86, shadow: 'rgba(40,30,0,.55)', sh: 4 }, title: { font: 'Silk', w: 700 } },
  bold: { font: 'Mont', w: 900, small: 46, big: 64, lh: 1.08, gap: .12, align: 'center', build: false, karaoke: true, stroke: .2,
    pop: { font: 'Mont', w: 900, size: 70, shadow: 'rgba(0,0,0,.6)', sh: 0, stroke: .18 }, title: { font: 'Mont', w: 900 } },
  clean: { font: 'Inter', w: 800, small: 38, big: 50, lh: 1.2, gap: .18, align: 'center', build: true, fade: .14, box: 'rgba(12,12,16,.62)',
    pop: { font: 'Inter', w: 800, size: 60, shadow: 'rgba(0,0,0,.45)', sh: 3 }, title: { font: 'Inter', w: 800 } },
};
const L = LOOKS[E.look] || LOOKS.pixel;
const C = Object.assign({ text: '#ffffff', dim: '#a9a9a9', accent: '#ffe600', frame: '#d6c4ef', behind: '#cdb2ec' }, E.colors || {});
// a wide frame sets text a little smaller, as subtitles on a screen are
const SIZE = (E.size || 1) * U * (TALL ? 1 : .8), UP = E.uppercase ?? E.look === 'pixel';
const show = s => UP ? s.toUpperCase() : s;

// —— easing ——
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
const sstep = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const out3 = k => 1 - (1 - k) ** 3, in3 = k => k ** 3;
const back = k => { const s = 1.9; k -= 1; return 1 + (s + 1) * k ** 3 + s * k ** 2; };   // overshoots, then settles
function mix(c1, c2, k) {
  const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const a = p(c1), b = p(c2); return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], k))).join(',')})`;
}

// —— frames and masks ——
const N = SRC.n, FPS = SRC.fps, DUR = N / FPS;
const cache = new Map();
async function image(url) {
  if (cache.has(url)) return cache.get(url);
  const p = fetch(new URL(url, BASE)).then(r => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.blob(); }).then(createImageBitmap);
  cache.set(url, p); if (cache.size > 12) { const k = cache.keys().next().value; cache.get(k).then(b => b.close?.(), () => {}); cache.delete(k); }
  return p;
}
const frameAt = t => image(`frames/${String(clamp(Math.round(t * FPS), 0, N - 1)).padStart(5, '0')}.jpg`);
// a mask for frame i: the computed ones around it, blended (masks.py computes every few frames)
async function maskAt(t) {
  if (!MASKS?.frames?.length) return null;
  const i = t * FPS, F = MASKS.frames;
  let lo = 0, hi = F.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (F[m] <= i) lo = m; else hi = m - 1; }
  const a = F[lo], b = F[Math.min(F.length - 1, lo + 1)];
  if (i < a - MASKS.step * 1.5 || i > b + MASKS.step * 1.5) return null;
  const k = b > a ? clamp((i - a) / (b - a)) : 0;
  const [A, B] = await Promise.all([image(`masks/${a}.png`), k > .02 ? image(`masks/${b}.png`) : null]);
  return { A, B, k };
}

// —— where the picture goes: zooms, the frame, a dressed cut ——
const on = (x, t) => t >= x.t0 && t < x.t1;
const frames = E.frames || [], zooms = E.zooms || [], cuts = E.cuts || [];
function framing(t) {   // the picture's scale and centre for the frame (a border in a flat colour), or null
  for (const f of frames) {
    const pad = f.pad ?? .075, s = 1 - 2 * pad, din = .26, dout = .2;
    if (t < f.t0 || t >= f.t1 + dout) continue;
    const k = t < f.t0 + din ? back(clamp((t - f.t0) / din)) : t >= f.t1 ? 1 - out3(clamp((t - f.t1) / dout)) : 1;
    return { s: lerp(1, s, k), cy: lerp(.5, f.cy ?? .5, k), color: f.color || C.frame, k };
  }
  return null;
}
function zoomAt(t) {
  for (const z of zooms) {
    const din = z.ease ?? .16, dout = .24;
    if (t < z.t0 || t >= z.t1 + dout) continue;
    const k = t < z.t0 + din ? out3(clamp((t - z.t0) / din)) : t >= z.t1 ? 1 - sstep(0, 1, (t - z.t1) / dout) : 1;
    return { z: lerp(1, z.z ?? 1.15, k), at: z.at || [.5, .4] };
  }
  return { z: 1, at: [.5, .5] };
}
function cutAt(t) {   // a dressed cut: how far into it (-1 … 1, 0 = the cut itself)
  for (const c of cuts) { const d = c.dur ?? (c.type === 'flash' ? .4 : .32); if (Math.abs(t - c.t) < d / 2) return { c, k: (t - c.t) / (d / 2) }; }
  return null;
}
// the picture's rectangle on screen: [x, y, w, h], and how it moves for a dressed cut
function place(t, extra = {}) {
  const fr = framing(t), zo = zoomAt(t);
  let s = (fr ? fr.s : 1) * zo.z, cx = W / 2, cy = H * (fr ? fr.cy : .5);
  const w = W * s, h = H * s;
  // a zoom keeps its point where it was on screen
  let x = cx - w / 2 + (zo.z - 1) * (fr ? fr.s : 1) * W * (.5 - zo.at[0]), y = cy - h / 2 + (zo.z - 1) * (fr ? fr.s : 1) * H * (.5 - zo.at[1]);
  return { x: x + (extra.dx || 0), y, w, h, fr };
}
function drawPicture(ctx, img, t, clipFrame = true) {
  const P = place(t), cu = cutAt(t);
  ctx.save();
  if (P.fr) { ctx.beginPath(); ctx.rect(P.x, P.y, P.w, P.h); if (clipFrame) ctx.clip(); }
  if (!cu || cu.c.type === 'flash') ctx.drawImage(img, P.x, P.y, P.w, P.h);
  else if (cu.c.type === 'whip') {   // a fast pan: the picture slides off, the next one slides in, smeared
    const dir = cu.c.dir === 'right' ? -1 : 1, k = cu.k;
    const off = k < 0 ? -in3(1 + k) : in3(1 - k), speed = 3 * (k < 0 ? (1 + k) ** 2 : (1 - k) ** 2);
    const dx = dir * off * W * .5, len = dir * speed * W * .16, n = 10;
    for (let i = 0; i < n; i++) {
      ctx.globalAlpha = 1 / (i + 1);   // each new sample weighs as much as the ones before together: an even blur
      const x = P.x + dx + len * (i / (n - 1) - .5);
      for (const tile of [-1, 0, 1]) ctx.drawImage(img, x + tile * P.w, P.y, P.w, P.h);
    }
  } else if (cu.c.type === 'zoom') {   // rush in through the cut
    const k = cu.k, z = k < 0 ? 1 + .9 * in3(1 + k) : 1 + .9 * in3(1 - k), n = 9, spread = .18 * (1 - Math.abs(k)) ** .5;
    for (let i = 0; i < n; i++) {
      ctx.globalAlpha = 1 / (i + 1);
      const zz = z * (1 + spread * i / (n - 1)), w = P.w * zz, h = P.h * zz;
      ctx.drawImage(img, P.x + (P.w - w) / 2, P.y + (P.h - h) / 2, w, h);
    }
  }
  ctx.restore();
  return P;
}

// —— text ——
function font(ctx, f, w, px) { ctx.font = `${w} ${px}px ${fam(f)}`; }
function textW(ctx, s) { return ctx.measureText(s).width; }

// captions: lay a card out once (every word's place, even those not said yet, so nothing moves as words come in)
const CAPS = (E.captions || []).filter(c => c.lines?.some(l => l.words?.length)).map(c => {
  const ws = c.lines.flatMap(l => l.words); return { ...c, t0: ws[0].t, t1: c.end ?? ws.at(-1).e + .6, ws };
});
const lay = new Map();
function layout(c) {
  if (lay.has(c)) return lay.get(c);
  const maxW = W * (TALL ? .84 : .7), lines = [];
  for (const l of c.lines) {
    let px = (l.big ? L.big : L.small) * SIZE; font(g, L.font, L.w, px);
    const space = textW(g, ' '), ws = l.words.map(w => ({ ...w, s: show(w.w) }));
    let width = ws.reduce((s, w) => s + textW(g, w.s), 0) + space * (ws.length - 1);
    if (width > maxW) { px *= maxW / width; width = maxW; }   // a long line is set smaller rather than run off the frame
    lines.push({ px, ws, width, big: l.big });
  }
  const bw = Math.max(...lines.map(l => l.width)), x0 = (E.place?.x ?? .5) * W - bw / 2;
  let y = (E.place?.y ?? (TALL ? .2 : .75)) * H;
  for (const l of lines) {
    font(g, L.font, L.w, l.px); const space = textW(g, ' ');
    let x = L.align === 'center' ? (E.place?.x ?? .5) * W - l.width / 2 : x0;
    y += l.px * (l === lines[0] ? .8 : L.lh + L.gap * (l.big !== lines[lines.indexOf(l) - 1]?.big ? 1 : 0));
    for (const w of l.ws) { w.x = x; w.y = y; w.wd = textW(g, w.s); x += w.wd + space; }
  }
  const box = { x0: Math.min(...lines.map(l => l.ws[0].x)), x1: Math.max(...lines.map(l => l.ws.at(-1).x + l.ws.at(-1).wd)),
    y0: lines[0].ws[0].y - lines[0].px * .8, y1: y + lines.at(-1).px * .25 };
  const r = { lines, box }; lay.set(c, r); return r;
}
// the other text takes the captions' place while it's on (unless it says keep)
function captionsOff(t) {
  const h = E.hook; if (h && t >= (h.t0 || 0) && t < h.t1 && !h.captions) return true;
  for (const p of E.pops || []) if (!p.keep && t >= p.words[0].t - .05 && t < popEnd(p)) return true;
  for (const b of E.behind || []) if (!b.keep && on(b, t)) return true;
  for (const d of E.draw || []) if (!d.keep && on(d, t)) return true;
  return false;
}
function captions(t) {
  if (captionsOff(t)) return;
  const c = CAPS.findLast(c => t >= c.t0 - .03 && t < c.t1); if (!c) return;
  const { lines, box } = layout(c);
  if (L.box) {   // the clean look: a soft dark box behind the words said so far
    const seen = c.ws.filter(w => t >= w.t - .03); if (!seen.length) return;
    const pad = 14 * SIZE; g.fillStyle = L.box;
    g.beginPath(); g.roundRect(box.x0 - pad, box.y0 - pad * .7, box.x1 - box.x0 + pad * 2, box.y1 - box.y0 + pad * 1.2, 12 * SIZE); g.fill();
  }
  for (const l of lines) {
    font(g, L.font, L.w, l.px);
    for (const w of l.ws) {
      const k = (t - (w.t - .03)) / (L.fade || .1);
      if (L.build && k < 0) continue;
      const col = w.hi ? C.accent : C.text;
      let fill = L.build ? (k < 1 ? mix(C.dim, col, sstep(0, 1, k)) : col) : col, sc = 1;
      if (L.karaoke) {
        const said = t >= w.t - .03 && t < Math.max(w.e, w.t + .12);
        if (said) { fill = C.accent; sc = 1 + .08 * (1 - sstep(0, .12, t - w.t)); }
      }
      g.save(); g.translate(w.x + w.wd / 2, w.y); g.scale(sc, sc); g.translate(-w.wd / 2, 0);
      if (L.stroke) { g.lineJoin = 'round'; g.lineWidth = l.px * L.stroke; g.strokeStyle = '#000'; g.strokeText(w.s, 0, 0); }
      if (L.shadow) { g.fillStyle = L.shadow; g.fillText(w.s, L.sh * U, L.sh * U); }
      g.globalAlpha = L.build ? clamp(k * 3) : 1; g.fillStyle = fill; g.fillText(w.s, 0, 0);
      g.restore();
    }
  }
}

// pops: callout words that pop in where you point them, one line each, staying until `until`
const popEnd = p => p.until ?? p.words.at(-1).t + 1.2;
function pops(t) {
  for (const p of E.pops || []) {
    if (t < p.words[0].t - .03 || t >= popEnd(p) + .12) continue;
    const st = L.pop, px = st.size * SIZE * (p.size || 1), col = p.color || C.accent, lh = px * (p.lh || 1.02);
    font(g, st.font, st.w, px);
    const leave = t >= popEnd(p) ? 1 - clamp((t - popEnd(p)) / .12) : 1;
    p.words.forEach((w, i) => {
      const k = (t - (w.t - .03)) / .2; if (k < 0) return;
      const s = show(w.w), tw = textW(g, s), x = p.x * W, y = p.y * H + i * lh;
      const ax = p.align === 'left' ? 0 : p.align === 'right' ? -tw : -tw / 2;
      const sc = (k < 1 ? lerp(.55, 1, back(k)) : 1) * leave;
      g.save(); g.translate(x, y); g.scale(sc, sc); g.translate(ax, 0);
      if (st.stroke) { g.lineJoin = 'round'; g.lineWidth = px * st.stroke; g.strokeStyle = '#000'; g.strokeText(s, 0, 0); }
      if (st.sh) { g.fillStyle = p.shadow || st.shadow; g.fillText(s, st.sh * U, st.sh * U); }
      g.fillStyle = col; g.fillText(s, 0, 0); g.restore();
    });
  }
}

// behind: one huge word between the room and the speaker
function behind(t) {
  const b = (E.behind || []).find(b => t >= b.t0 && t < b.t1 + .25); if (!b) return null;
  const s = show(b.text || ''), k = out3(clamp((t - b.t0) / .38)), leave = t >= b.t1 ? 1 - clamp((t - b.t1) / .25) : 1;
  let px = 300 * U; font(g, 'Anton', 400, px); g.letterSpacing = `${(b.track ?? .01) * px}px`;
  px *= (W * (b.width ?? .94)) / textW(g, s); font(g, 'Anton', 400, px); g.letterSpacing = `${(b.track ?? .01) * px}px`;
  const tw = textW(g, s), y = (b.y ?? .42) * H + px * .36 + (1 - k) * H * .05;
  g.save(); g.globalAlpha = k * leave;
  g.fillStyle = 'rgba(0,0,0,.22)'; g.fillText(s, (W - tw) / 2 + 5 * U, y + 7 * U);
  g.fillStyle = b.color || C.behind; g.fillText(s, (W - tw) / 2, y);
  g.restore(); g.letterSpacing = '0px';
  return b;
}

// draw: a big handwritten word or number, written on in an outline, with a small label beside it
function draw(t) {
  for (const d of E.draw || []) {
    if (t < d.t0 || t >= d.t1 + .2) continue;
    const px = 230 * SIZE * (d.size || 1), x = (d.x ?? .3) * W, y = (d.y ?? .3) * H, leave = t >= d.t1 ? 1 - clamp((t - d.t1) / .2) : 1;
    font(g, 'Hand', 700, px); const s = d.text || '', tw = textW(g, s), k = clamp((t - d.t0) / (d.write ?? .5));
    g.save(); g.globalAlpha = leave;
    g.beginPath(); g.rect(x - tw / 2 - px * .2, y - px, (tw + px * .4) * out3(k), px * 1.4); g.clip();
    g.lineJoin = 'round'; g.lineWidth = Math.max(2, 3.2 * U * (d.size || 1)); g.strokeStyle = 'rgba(0,0,0,.25)';
    g.strokeText(s, x - tw / 2 + 3 * U, y + 3 * U); g.strokeStyle = d.color || '#ffffff'; g.strokeText(s, x - tw / 2, y);
    g.restore();
    if (d.label && t >= d.t0 + (d.write ?? .5) * .7) {
      const lk = clamp((t - d.t0 - (d.write ?? .5) * .7) / .15), lp = 44 * SIZE * (d.size || 1);
      font(g, L.font, L.w, lp); g.save(); g.globalAlpha = lk * leave;
      if (L.shadow) { g.fillStyle = L.shadow; g.fillText(show(d.label), x + tw / 2 + 4 * U, y - px * .05 + L.sh * U); }
      g.fillStyle = d.labelColor || C.text; g.fillText(show(d.label), x + tw / 2 + 2 * U, y - px * .05); g.restore();
    }
  }
}

// the hook: the first seconds' promise, set big. *word* = in the accent colour; a line all in *…* = a big line.
function hook(t) {
  const h = E.hook; if (!h || t < (h.t0 || 0) || t >= h.t1 + .15) return;
  const t0 = h.t0 || 0, leave = t >= h.t1 ? 1 - clamp((t - h.t1) / .15) : 1;
  const rows = String(h.text || '').split('\n').filter(r => r.trim()).map(r => {
    const big = /^\*[^*]+\*$/.test(r.trim()); let acc = false;
    const words = r.trim().split(/\s+/).map(w => {   // *…* may span several words
      if (w.startsWith('*')) acc = true; const hi = acc; if (w.endsWith('*')) acc = false;
      return { s: show(w.replace(/\*/g, '')), hi };
    });
    return { big, words };
  });
  const kind = h.kind || 'title', st = kind === 'title' ? L.title : L, total = rows.reduce((n, r) => n + r.words.length, 0);
  const maxW = W * (TALL ? .86 : .72);
  let y = (h.y ?? (TALL ? .17 : .2)) * H, i = 0;
  if (kind === 'title' && h.shade !== false) {   // a soft dark band so the words read over any picture
    const sg = g.createLinearGradient(0, y - 160 * U, 0, y + 260 * U * rows.length * .6);
    sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(.35, `rgba(0,0,0,${.4 * leave})`); sg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sg; g.fillRect(0, y - 160 * U, W, 160 * U + 260 * U * rows.length * .6);
  }
  const span = Math.max(.3, ((h.t1 - t0) * (kind === 'type' ? .7 : .35)));
  for (const r of rows) {
    let px = (r.big ? L.big * 1.25 : L.small * 1.35) * SIZE * (kind === 'type' ? .78 : 1) * (h.size || 1);
    font(g, st.font, st.w, px); const space = textW(g, ' ');
    let width = r.words.reduce((s, w) => s + textW(g, w.s), 0) + space * (r.words.length - 1);
    if (width > maxW) { px *= maxW / width; font(g, st.font, st.w, px); width = maxW; }
    y += px * 1.12;
    let x = (h.x ?? .5) * W - width / 2;
    for (const w of r.words) {
      const at = t0 + span * i / Math.max(1, total - 1) * (kind === 'type' ? 1 : .6), k = (t - at) / .18; i++;
      const ww = textW(g, w.s);
      if (k >= 0) {
        const sc = kind === 'title' ? (k < 1 ? lerp(.6, 1, back(k)) : 1) : 1;
        g.save(); g.globalAlpha = leave * (kind === 'type' ? clamp(k * 3) : 1);
        g.translate(x + ww / 2, y); g.scale(sc, sc); g.translate(-ww / 2, 0);
        if (L.stroke) { g.lineJoin = 'round'; g.lineWidth = px * L.stroke; g.strokeStyle = '#000'; g.strokeText(w.s, 0, 0); }
        if (L.shadow || kind === 'title') { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillText(w.s, 3 * U, 3 * U); }
        g.fillStyle = w.hi ? (h.accent || C.accent) : C.text; g.fillText(w.s, 0, 0); g.restore();
      }
      x += ww + space;
    }
  }
}

// —— a frame ——
window.DUR = DUR;
window.render = async t => {
  t = clamp(t, 0, DUR - 1e-6);
  const img = await frameAt(t), fr = framing(t);
  g.globalAlpha = 1; g.fillStyle = fr ? fr.color : '#000'; g.fillRect(0, 0, W, H);
  drawPicture(g, img, t);
  const b = behind(t);
  if (b) {   // the speaker over the word: the picture again, through the cut-out mask
    const m = await maskAt(t);
    if (m) {
      pg.globalCompositeOperation = 'source-over'; pg.clearRect(0, 0, W, H);
      const P = place(t);
      pg.globalAlpha = 1; pg.drawImage(m.A, P.x, P.y, P.w, P.h);
      if (m.B) { pg.globalAlpha = m.k; pg.drawImage(m.B, P.x, P.y, P.w, P.h); pg.globalAlpha = 1; }
      pg.globalCompositeOperation = 'source-in'; drawPicture(pg, img, t);
      pg.globalCompositeOperation = 'source-over';
      g.drawImage(PC, 0, 0);
    }
  }
  draw(t); pops(t); captions(t); hook(t);
  const cu = cutAt(t);
  if (cu?.c.type === 'flash' || cu?.c.type === 'zoom') {
    const a = (cu.c.type === 'flash' ? .85 : .35) * (1 - Math.abs(cu.k)) ** 2;
    g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(0, 0, W, H);
  }
};

// —— the sounds that go with what's on screen (mix.py reads them through core/render/events.mjs) ——
const EV = [];
if (E.autoSfx !== false) {
  const h = E.hook;
  if (h) {
    EV.push({ t: h.t0 || 0, type: h.kind === 'type' ? 'tick' : 'hit' });
    if (h.kind !== 'type') EV.push({ t: (h.t0 || 0) + .02, type: 'pop', gain: .7 });
  }
  for (const f of frames) EV.push({ t: f.t0, type: 'thud' }, { t: f.t1, type: 'swish', gain: .6 });
  for (const p of E.pops || []) p.words.forEach((w, i) => EV.push({ t: w.t, type: 'pop', gain: i ? .8 : 1 }));
  for (const b of E.behind || []) EV.push({ t: b.t0, type: 'rise' });
  for (const d of E.draw || []) EV.push({ t: d.t0, type: 'scribble', dur: d.write ?? .5 });
  for (const z of zooms) EV.push({ t: z.t0, type: 'punch', gain: .8 });
  for (const c of cuts) EV.push({ t: c.t, type: c.type === 'flash' ? 'hit' : 'whoosh', gain: c.type === 'flash' ? .8 : 1 });
}
for (const s of E.sfx || []) EV.push({ ...s });
window.EV = EV.filter(e => e.t >= 0 && e.t < DUR).sort((a, b) => a.t - b.t);
window.TEXTS = () => [];
if (Q.has('t')) await window.render(+Q.get('t'));
window.READY = true;
