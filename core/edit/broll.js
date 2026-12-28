// B-roll for core/edit/page.js: short inserts drawn in code, in the look of a frameAI style (a "skin" from skins.json: its
// colours, type, texture and the way it moves), with the drawing parts of the explainer runtime (core/explainer/runtime, MIT).
// drawBroll(ctx, w, h, t, item, skin, media) draws item at t seconds into it, on a canvas w × h. The kinds and their fields are in
// plugin/skills/edit/broll.md. Everything is drawn from the item's own words and numbers: no pictures but the user's own (media).
import { drawPaperBackground, drawTechGrid, drawDotGrid, drawRadialGlow, drawVignette, drawScanlines, drawCard, drawHighlighter,
  drawLineChart, drawDonutChart, drawWorldMap, drawRouteArc, drawMapPin, lonLatToXY } from '/core/explainer/runtime/primitives.js';
import { drawMarkerStroke, drawSketchCircle, drawHalftoneDots } from '/core/explainer/runtime/sketch-fx.js';
import { Easing, withAlpha, createRng } from '/core/explainer/runtime/motion.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
const FAMILY = { sans: ['Inter', 800], round: ['Mont', 900], serif: ['Bodoni', 800], mono: ['JetMono', 800], hand: ['Hand', 700],
  display: ['Anton', 400], grotesk: ['SpaceGrotesk', 700], jakarta: ['Jakarta', 800] };
const FALLBACK = ', Deva, Inter, sans-serif';

// how a skin moves things in: bouncy (overshoots), snappy (fast, settles), smooth (eased both ways)
function enter(skin, k) {
  k = clamp(k);
  if (skin.motion === 'bouncy') return Easing.easeOutBack ? Easing.easeOutBack(k, 1.7) : 1 - (1 - k) ** 3;
  if (skin.motion === 'smooth') return Easing.easeInOutCubic(k);
  return Easing.easeOutExpo(k);
}
const appear = (t, at, d = .35) => clamp((t - at) / d);

// —— a small stage for the runtime's parts: drawText with fitting, and a record of what was written ——
export function stageFor(ctx, w, h, skin) {
  const texts = [];
  return {
    ctx, W: w, H: h, texts,
    drawText(text, x, y, o = {}) {
      const s = String(text ?? ''); if (!s.trim()) return { width: 0, height: 0 };
      const [fam, wt] = FAMILY[o.font || skin.font] || FAMILY.sans;
      let size = o.size || 36;
      const font = px => `${o.style || ''} ${o.weight || wt} ${px.toFixed(1)}px ${o.family || fam + FALLBACK}`;
      ctx.save(); ctx.globalAlpha *= clamp(o.alpha ?? 1); ctx.font = font(size);
      ctx.textAlign = o.align || 'left'; ctx.textBaseline = o.baseline || 'alphabetic';
      ctx.letterSpacing = `${(o.letterSpacing || 0) * size}px`;
      let m = ctx.measureText(s);
      if (o.maxWidth && m.width > o.maxWidth) { size *= o.maxWidth / m.width; ctx.font = font(size); ctx.letterSpacing = `${(o.letterSpacing || 0) * size}px`; m = ctx.measureText(s); }
      if (o.shadow) { ctx.shadowColor = o.shadow; ctx.shadowBlur = o.shadowBlur ?? size * .25; ctx.shadowOffsetY = o.shadowY ?? size * .06; }
      if (o.strokeWidth) { ctx.lineJoin = 'round'; ctx.lineWidth = o.strokeWidth; ctx.strokeStyle = o.strokeColor || '#000'; ctx.strokeText(s, x, y); }
      ctx.fillStyle = o.color || skin.ink; ctx.fillText(s, x, y);
      ctx.restore();
      texts.push({ s, x, y, w: m.width, size });
      return { width: m.width, height: size };
    },
  };
}
function fontOf(skin, which, px) { const [fam, wt] = FAMILY[which || skin.font] || FAMILY.sans; return `${wt} ${px}px ${fam}${FALLBACK}`; }
function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/).filter(Boolean), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}
// a block of text that fits a box: the biggest size up to `size` at which it fits in `lines` lines
function fit(ctx, skin, text, maxW, size, lines = 3, which) {
  let px = size;
  for (let i = 0; i < 30; i++) { ctx.font = fontOf(skin, which, px); const l = wrap(ctx, text, maxW); if (l.length <= lines && l.every(x => ctx.measureText(x).width <= maxW)) return { px, lines: l }; px *= .92; }
  ctx.font = fontOf(skin, which, px); return { px, lines: wrap(ctx, text, maxW) };
}

// —— the ground every kind stands on ——
const patterns = new Map();
function grain(ctx, w, h, alpha, seed = 7) {
  const key = `g${seed}`; let p = patterns.get(key);
  if (!p) { const c = new OffscreenCanvas(160, 160), g = c.getContext('2d'), im = g.createImageData(160, 160), r = createRng(seed);
    for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (r() - .5) * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); p = c; patterns.set(key, p); }
  ctx.save(); ctx.globalAlpha = alpha; ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = ctx.createPattern(p, 'repeat'); ctx.fillRect(0, 0, w, h); ctx.restore();
}
export function ground(ctx, w, h, t, skin) {
  const u = Math.min(w, h) / 1080;
  if (skin.texture === 'paper') drawPaperBackground(ctx, w, h, skin.bg, skin.ink, 101);
  else { ctx.fillStyle = skin.bg; ctx.fillRect(0, 0, w, h); }
  if (skin.bg2) { const g = ctx.createLinearGradient(0, 0, w * .3, h); g.addColorStop(0, withAlpha(skin.bg2, 0)); g.addColorStop(1, withAlpha(skin.bg2, .55)); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }
  if (skin.texture === 'grid') drawTechGrid(ctx, w, h, { spacing: 60 * u, minor: withAlpha(skin.ink, .05), major: withAlpha(skin.ink, .1), offsetY: -t * 6 * u });
  if (skin.texture === 'dots' || skin.texture === 'pixel') drawDotGrid(ctx, w, h, { spacing: 44 * u, radius: 2 * u, color: withAlpha(skin.ink, .12) });
  if (skin.glow || skin.texture === 'scan') drawRadialGlow(ctx, w * .5, h * .42, Math.max(w, h) * .55, skin.accent, .16);
  if (skin.texture === 'halftone') drawHalftoneDots(ctx, w * .55, -h * .05, w * .5, h * .4, { color: withAlpha(skin.accent, .35), spacing: 18 * u, radius: 5 * u });
}
export function finish(ctx, w, h, t, skin) {
  if (skin.texture === 'scan') drawScanlines(ctx, w, h, .07, Math.max(3, Math.round(4 * Math.min(w, h) / 1080)));
  if (skin.texture === 'grain' || skin.texture === 'paper') grain(ctx, w, h, skin.texture === 'grain' ? .07 : .04);
  drawVignette(ctx, w, h, skin.dark ? .45 : .18, skin.dark ? '#000000' : skin.ink);
}

// —— the kinds ——
const KINDS = {};

// a big number that counts up, with what it counts
KINDS.number = (ctx, w, h, t, it, skin, S) => {
  const u = Math.min(w, h) / 1080 * (it.ui || 1), pad = 70 * u, k = enter(skin, appear(t, .05, .5));
  const raw = String(it.value ?? ''), m = raw.match(/([-+]?\d[\d,]*\.?\d*)/);
  let shown = raw;
  if (m) {
    const target = parseFloat(m[1].replace(/,/g, '')), dec = (m[1].split('.')[1] || '').length, from = it.from ?? 0;
    const v = lerp(from, target, Easing.easeOutCubic(clamp((t - .1) / (it.count ?? .9))));
    const s = m[1].includes(',') ? v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : v.toFixed(dec);
    shown = raw.replace(m[1], s);
  }
  const pct = /%$/.test(raw.trim()) && m ? clamp(parseFloat(m[1]) / 100) : null;
  const cy = h * (it.label ? .42 : .5);
  if (pct !== null) {   // a ring that fills to the share
    const R = Math.min(w, h) * .3;
    ctx.save(); ctx.lineWidth = 34 * u; ctx.strokeStyle = withAlpha(skin.ink, .1); ctx.beginPath(); ctx.arc(w / 2, cy, R, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    drawDonutChart(ctx, w / 2, cy, R, 34 * u, [{ value: pct, color: skin.accent }, { value: 1 - pct, color: 'rgba(0,0,0,0)' }], clamp((t - .1) / (it.count ?? .9)));
  }
  ctx.save(); ctx.translate(w / 2, cy); ctx.scale(lerp(.6, 1, k), lerp(.6, 1, k)); ctx.globalAlpha = clamp(k * 1.4);
  const maxW = pct !== null ? Math.min(w, h) * .46 : w - pad * 2;
  S.drawText(shown, 0, 0, { size: (pct !== null ? 190 : 300) * u, maxWidth: maxW, align: 'center', baseline: 'middle', color: pct !== null ? skin.ink : skin.accent,
    font: skin.numFont || skin.font, letterSpacing: -.02, shadow: skin.shadow === 'glow' ? withAlpha(skin.accent, .7) : null });
  ctx.restore();
  if (it.label) {
    const a = appear(t, .35, .35); ctx.font = fontOf(skin, skin.font, 64 * u);
    const f = fit(ctx, skin, it.label, w - pad * 2, 64 * u, 3);
    f.lines.forEach((l, i) => S.drawText(l, w / 2, h * .72 + i * f.px * 1.15 + (1 - a) * 30 * u, { size: f.px, align: 'center', baseline: 'middle', alpha: a, color: skin.ink }));
  }
};

// a list that builds, item by item (at the times in `at`, or one every 0.45 s)
KINDS.list = (ctx, w, h, t, it, skin, S, abs) => {
  const u = Math.min(w, h) / 1080 * (it.ui || 1), pad = 80 * u, items = it.items || [], n = items.length || 1;
  let top = pad * 1.3;
  if (it.title) {
    const a = enter(skin, appear(t, 0, .4)); ctx.font = fontOf(skin, skin.font, 78 * u); const f = fit(ctx, skin, it.title, w - pad * 2, 78 * u, 2);
    f.lines.forEach((l, i) => S.drawText(l, pad, top + f.px * (i + .85), { size: f.px, alpha: a, color: skin.ink }));
    top += f.px * (f.lines.length + .6);
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = skin.accent; ctx.fillRect(pad, top - 18 * u, 120 * u * a, 10 * u); ctx.restore(); top += 30 * u;
  }
  const rowH = Math.min(190 * u, (h - top - pad) / n);
  items.forEach((s, i) => {
    const at = it.at?.[i] != null ? it.at[i] - abs : .25 + i * .45, a = appear(t, at, .32), k = enter(skin, a);
    if (a <= 0) return;
    const y = top + rowH * (i + .5), bx = pad + 30 * u;
    ctx.save(); ctx.globalAlpha = clamp(a * 2); ctx.translate((1 - k) * -60 * u, 0);
    if (it.numbered) {
      ctx.fillStyle = skin.accent; ctx.beginPath(); ctx.arc(bx, y, 34 * u, 0, Math.PI * 2); ctx.fill();
      S.drawText(String(i + 1), bx, y + 2 * u, { size: 40 * u, align: 'center', baseline: 'middle', color: skin.onAccent || skin.bg });
    } else {
      ctx.lineWidth = 5 * u; ctx.strokeStyle = withAlpha(skin.ink, .35); ctx.beginPath(); ctx.roundRect(bx - 26 * u, y - 26 * u, 52 * u, 52 * u, 10 * u); ctx.stroke();
      drawMarkerStroke(ctx, [[bx - 16 * u, y], [bx - 4 * u, y + 13 * u], [bx + 22 * u, y - 20 * u]], clamp((t - at - .12) / .25), { color: skin.accent, width: 9 * u, wobble: .8 });
    }
    ctx.font = fontOf(skin, skin.font, 58 * u); const f = fit(ctx, skin, s, w - bx - 70 * u - pad, 58 * u, 2);
    f.lines.forEach((l, j) => S.drawText(l, bx + 64 * u, y + (j - (f.lines.length - 1) / 2) * f.px * 1.12 + f.px * .35, { size: f.px, color: skin.ink }));
    ctx.restore();
  });
};
KINDS.steps = (ctx, w, h, t, it, skin, S, abs) => KINDS.list(ctx, w, h, t, { ...it, numbered: true }, skin, S, abs);

// two things side by side (top and bottom on a tall frame); the winner lights up
KINDS.versus = (ctx, w, h, t, it, skin, S) => {
  const u = Math.min(w, h) / 1080 * (it.ui || 1), tall = h > w * 1.1, pad = 60 * u;
  const halves = tall ? [[0, 0, w, h / 2], [0, h / 2, w, h / 2]] : [[0, 0, w / 2, h], [w / 2, 0, w / 2, h]];
  const win = it.winner === 'a' ? 0 : it.winner === 'b' ? 1 : -1, wk = clamp((t - (it.decide ?? 1.1)) / .3);
  [[it.a, it.aNote], [it.b, it.bNote]].forEach(([label, note], i) => {
    const [x, y, hw, hh] = halves[i], a = enter(skin, appear(t, i * .3, .4));
    ctx.save(); ctx.globalAlpha = clamp(a * 1.5);
    const off = (1 - a) * (tall ? (i ? 1 : -1) * 80 * u : (i ? 1 : -1) * 80 * u);
    ctx.translate(tall ? 0 : off, tall ? off : 0);
    const loser = win >= 0 && i !== win;
    drawCard(ctx, x + pad, y + pad * (tall && i === 1 ? .5 : 1), hw - pad * 2, hh - pad * 1.5, { radius: skin.radius * u, fill: i === win && wk > 0 ? withAlpha(skin.accent, .18 * wk + .06) : withAlpha(skin.ink, .06),
      stroke: i === win ? withAlpha(skin.accent, .4 + .6 * wk) : withAlpha(skin.ink, .14), strokeWidth: (i === win ? 6 : 2) * u, shadowBlur: skin.shadow === 'soft' ? 30 * u : 0 });
    const cx = x + hw / 2, cy = y + hh / 2 + (tall && i === 1 ? -pad * .25 : 0);
    ctx.globalAlpha *= loser ? lerp(1, .45, wk) : 1;
    S.drawText(label || '', cx, cy - (note ? 34 * u : 0), { size: 120 * u, maxWidth: hw - pad * 3, align: 'center', baseline: 'middle', color: i === win ? skin.accent : skin.ink });
    if (note) S.drawText(note, cx, cy + 70 * u, { size: 46 * u, maxWidth: hw - pad * 3, align: 'center', baseline: 'middle', color: withAlpha(skin.ink, .75) });
    if (loser && wk > 0) { ctx.strokeStyle = withAlpha(skin.ink, .6); ctx.lineWidth = 8 * u; ctx.beginPath(); ctx.moveTo(cx - hw * .3, cy - 30 * u); ctx.lineTo(cx - hw * .3 + hw * .6 * wk, cy - 30 * u); ctx.stroke(); }
    ctx.restore();
  });
  const vk = enter(skin, appear(t, .55, .35));   // the badge between them
  if (vk > 0) {
    const cx = w / 2, cy = h / 2, r = 74 * u * vk;
    ctx.save(); ctx.fillStyle = skin.accent; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    S.drawText(it.vs || 'VS', cx, cy + 3 * u, { size: 64 * u * vk, align: 'center', baseline: 'middle', color: skin.onAccent || skin.bg });
  }
};

// bars (or a line) that grow
KINDS.chart = (ctx, w, h, t, it, skin, S) => {
  const u = Math.min(w, h) / 1080 * (it.ui || 1), pad = 80 * u; let top = pad;
  if (it.title) { const f = (ctx.font = fontOf(skin, skin.font, 70 * u), fit(ctx, skin, it.title, w - pad * 2, 70 * u, 2));
    f.lines.forEach((l, i) => S.drawText(l, pad, top + f.px * (i + .9), { size: f.px, alpha: appear(t, 0, .3), color: skin.ink })); top += f.px * (f.lines.length + .9); }
  const box = { x: pad, y: top + 40 * u, w: w - pad * 2, h: h - top - pad * 2.2 }, p = clamp((t - .2) / (it.grow ?? 1.2));
  if (it.kind === 'line' || it.values) {
    const vals = it.values || (it.bars || []).map(b => b.value);
    drawLineChart(ctx, S, box, vals, Easing.easeInOutCubic(p), { color: skin.accent, gridColor: withAlpha(skin.ink, .1), labelColor: withAlpha(skin.ink, .7), labels: it.labels || (it.bars || []).map(b => b.label), tipBg: skin.ink,
      formatTip: v => (it.prefix || '') + (Math.round(v * 10) / 10).toLocaleString('en-US') + (it.unit || '') });
  } else {
    // bars sized for a phone: the label under each, its value counting up on top; the one that matters (hi) in the accent, the rest quiet
    const bars = it.bars || [], n = Math.max(1, bars.length), top_ = Math.max(...bars.map(b => +b.value || 0), 1) * 1.08;
    const lab = 44 * u, val = 76 * u, area = { x: box.x, y: box.y + val * 1.3, w: box.w, h: box.h - val * 1.3 - lab * 1.9 };
    const slot = area.w / n, bw = slot * .62, r = Math.min(18, skin.radius || 0) * u;
    bars.forEach((b, i) => {
      const k = Easing.easeOutCubic(clamp((p - i * .12) / .7)), v = (+b.value || 0) * k, bh = Math.max(2 * u, area.h * v / top_);
      const x = area.x + slot * i + (slot - bw) / 2, y = area.y + area.h - bh, on = it.hi == null || i === it.hi;
      ctx.save(); ctx.fillStyle = b.color || (on ? (it.hi == null ? (skin.colors?.[i % (skin.colors?.length || 1)] || skin.accent) : skin.accent) : withAlpha(skin.ink, .2));
      ctx.beginPath(); ctx.roundRect(x, y, bw, bh, [r, r, 0, 0]); ctx.fill(); ctx.restore();
      const dec = String(b.value).split('.')[1]?.length || 0, shown = (it.prefix || '') + v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + (it.unit || '');
      if (k > .05) S.drawText(shown, x + bw / 2, y - val * .3, { size: val, align: 'center', color: on ? skin.ink : withAlpha(skin.ink, .55), font: skin.numFont || skin.font, alpha: clamp(k * 2) });
      S.drawText(b.label, x + bw / 2, area.y + area.h + lab * 1.25, { size: lab, align: 'center', color: withAlpha(skin.ink, on ? .9 : .6), maxWidth: slot - 8 * u, alpha: appear(t, .1 + i * .1, .3) });
    });
    ctx.save(); ctx.strokeStyle = withAlpha(skin.ink, .35); ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.moveTo(area.x, area.y + area.h); ctx.lineTo(area.x + area.w, area.y + area.h); ctx.stroke(); ctx.restore();
  }
};

// a line of dates, each with a few words
KINDS.timeline = (ctx, w, h, t, it, skin, S, abs) => {
  const u = Math.min(w, h) / 1080 * (it.ui || 1), pad = 90 * u, pts = it.points || [], n = pts.length || 1, x0 = pad + 40 * u;
  const y0 = pad * 1.4, y1 = h - pad * 1.4, p = clamp((t - .05) / (.4 + n * .35));
  ctx.save(); ctx.strokeStyle = withAlpha(skin.ink, .25); ctx.lineWidth = 6 * u; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0, lerp(y0, y1, Easing.easeOutCubic(p))); ctx.stroke(); ctx.restore();
  pts.forEach((pt, i) => {
    const at = it.at?.[i] != null ? it.at[i] - abs : .3 + i * .45, a = enter(skin, appear(t, at, .35)); if (a <= 0) return;
    const y = lerp(y0, y1, n > 1 ? i / (n - 1) : .5);
    ctx.save(); ctx.globalAlpha = clamp(a * 2); ctx.fillStyle = skin.accent; ctx.beginPath(); ctx.arc(x0, y, 20 * u * a, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    S.drawText(pt.label || '', x0 + 60 * u, y - 10 * u, { size: 76 * u, alpha: a, color: skin.accent, font: skin.numFont || skin.font, maxWidth: w - x0 - pad * 1.5 });
    if (pt.text) { ctx.font = fontOf(skin, skin.font, 44 * u); const f = fit(ctx, skin, pt.text, w - x0 - pad * 1.6, 44 * u, 2);
      f.lines.forEach((l, j) => S.drawText(l, x0 + 60 * u, y + 46 * u + j * f.px * 1.15, { size: f.px, alpha: a, color: skin.ink })); }
  });
};

// a quote, its key words marked as it plays
KINDS.quote = (ctx, w, h, t, it, skin, S) => {
  const u = Math.min(w, h) / 1080 * (it.ui || 1), pad = 90 * u, a = enter(skin, appear(t, 0, .45));
  S.drawText('“', pad - 10 * u, pad + 210 * u, { size: 300 * u, color: withAlpha(skin.accent, .9), font: 'serif', alpha: a });
  ctx.font = fontOf(skin, it.font || skin.quoteFont || skin.font, 84 * u);
  let f = fit(ctx, skin, it.text || '', w - pad * 2, 84 * u, 6, it.font || skin.quoteFont || skin.font);
  // and in height (the first line's baseline to the last one's descent, under the quote mark): in a small card the words get smaller, never cut off
  const room = h - pad * 1.35 - 110 * u - (it.by ? 80 * u : 0), tall = f => (f.lines.length - 1) * f.px * 1.22 + f.px * 1.1;
  for (let i = 0; i < 20 && tall(f) > room; i++) f = fit(ctx, skin, it.text || '', w - pad * 2, f.px * .92, 6, it.font || skin.quoteFont || skin.font);
  const lh = f.px * 1.22, top = Math.max(pad + 110 * u + f.px * .85, h / 2 - (f.lines.length * lh) / 2);   // the first line just under the quote mark
  const marks = (it.mark || []).map(s => s.toLowerCase());
  f.lines.forEach((l, i) => {
    const y = top + i * lh, la = appear(t, .15 + i * .12, .35);
    ctx.font = fontOf(skin, it.font || skin.quoteFont || skin.font, f.px);
    let x = pad;   // the marked words get a highlighter behind them, one after another
    for (const word of l.split(' ')) {
      const ww = ctx.measureText(word).width, key = word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      const mi = marks.findIndex(m => m.split(/\s+/).map(z => z.replace(/[^\p{L}\p{N}]/gu, '')).includes(key));
      if (mi >= 0) drawHighlighter(ctx, x - 6 * u, y - f.px * .78, ww + 12 * u, f.px * .95, clamp((t - .6 - mi * .35) / .35), skin.mark || skin.accent, skin.dark ? .45 : .6);
      x += ww + ctx.measureText(' ').width;
    }
    S.drawText(l, pad, y, { size: f.px, alpha: la, color: skin.ink, font: it.font || skin.quoteFont || skin.font });
  });
  if (it.by) S.drawText('— ' + it.by, pad, top + f.lines.length * lh + 50 * u, { size: 44 * u, alpha: appear(t, .6, .4), color: withAlpha(skin.ink, .7) });
};

// a phone screen: a search being typed, a chat, a notification, a note (no real apps or logos)
KINDS.screen = (ctx, w, h, t, it, skin, S) => {
  const u = Math.min(w, h) / 1080 * (it.ui || 1), pw = Math.min(w * .78, h * .5), ph = Math.min(h * .86, pw * 2.05), px = (w - pw) / 2, py = (h - ph) / 2;
  const a = enter(skin, appear(t, 0, .45)), dark = !!skin.dark;
  ctx.save(); ctx.translate(0, (1 - a) * 120 * u); ctx.globalAlpha = clamp(a * 1.6);
  const bg = dark ? '#0f1115' : '#fbfbfc', fg = dark ? '#eef0f3' : '#16181d', mute = dark ? 'rgba(238,240,243,.45)' : 'rgba(22,24,29,.42)';
  drawCard(ctx, px, py, pw, ph, { radius: 64 * u, fill: bg, stroke: withAlpha(skin.ink, .25), strokeWidth: 10 * u, shadowBlur: 60 * u, shadowY: 24 * u });
  ctx.fillStyle = dark ? '#000' : '#16181d'; ctx.beginPath(); ctx.roundRect(px + pw / 2 - 70 * u, py + 26 * u, 140 * u, 36 * u, 18 * u); ctx.fill();
  const ix = px + 50 * u, iw = pw - 100 * u; let y = py + 140 * u;
  const typed = (s, at, cps = 16) => { const n = Math.floor(clamp((t - at) * cps, 0, s.length)); return s.slice(0, n); };
  const caret = (x, yy) => { if (Math.floor(t * 2.2) % 2 === 0) { ctx.fillStyle = skin.accent; ctx.fillRect(x + 4 * u, yy - 38 * u, 5 * u, 46 * u); } };
  const app = it.app || 'search';
  if (app === 'search') {
    drawCard(ctx, ix, y, iw, 96 * u, { radius: 48 * u, fill: dark ? '#1b1e24' : '#eef0f3', stroke: null, shadowBlur: 0 });
    ctx.strokeStyle = mute; ctx.lineWidth = 5 * u; ctx.beginPath(); ctx.arc(ix + 52 * u, y + 46 * u, 17 * u, 0, Math.PI * 2); ctx.moveTo(ix + 64 * u, y + 58 * u); ctx.lineTo(ix + 78 * u, y + 72 * u); ctx.stroke();
    const s = typed(it.text || '', .4); const r = S.drawText(s, ix + 100 * u, y + 62 * u, { size: 40 * u, color: fg, font: 'sans', maxWidth: iw - 130 * u }); caret(ix + 100 * u + r.width, y + 62 * u);
    const done = .4 + (it.text || '').length / 16 + .25;
    for (let i = 0; i < 4; i++) { const ra = appear(t, done + i * .12, .3); if (ra <= 0) continue; const ry = y + 160 * u + i * 150 * u;
      ctx.globalAlpha = clamp(a * 1.6) * ra; ctx.fillStyle = withAlpha(skin.accent, i ? .35 : .9); ctx.fillRect(ix, ry, iw * (i ? .55 : .75), 26 * u);
      ctx.fillStyle = dark ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.08)'; ctx.fillRect(ix, ry + 44 * u, iw * .92, 18 * u); ctx.fillRect(ix, ry + 74 * u, iw * .7, 18 * u); }
  } else if (app === 'chat') {
    const msgs = it.messages || [{ from: 'them', text: it.text || '' }, ...(it.reply ? [{ from: 'me', text: it.reply }] : [])];
    msgs.forEach((m, i) => { const at = m.at ?? (.3 + i * 1.0), ma = enter(skin, appear(t, at, .3)); if (ma <= 0) return;
      ctx.font = `600 ${38 * u}px Inter${FALLBACK}`; const lines = wrap(ctx, m.text, iw * .72), bw = Math.max(...lines.map(l => ctx.measureText(l).width)) + 56 * u, bh = lines.length * 48 * u + 36 * u;
      const me = m.from === 'me', bx = me ? ix + iw - bw : ix;
      ctx.save(); ctx.globalAlpha *= ma; ctx.translate(0, (1 - ma) * 24 * u);
      drawCard(ctx, bx, y, bw, bh, { radius: 30 * u, fill: me ? skin.accent : (dark ? '#22262e' : '#eceef2'), stroke: null, shadowBlur: 0 });
      lines.forEach((l, j) => S.drawText(l, bx + 28 * u, y + 52 * u + j * 48 * u, { size: 38 * u, color: me ? (skin.onAccent || '#fff') : fg, font: 'sans' }));
      ctx.restore(); y += bh + 26 * u; });
  } else if (app === 'notify') {
    const na = enter(skin, appear(t, .35, .4)); ctx.save(); ctx.translate(0, (1 - na) * -160 * u); ctx.globalAlpha *= clamp(na * 2);
    drawCard(ctx, ix - 14 * u, y, iw + 28 * u, 190 * u, { radius: 40 * u, fill: dark ? '#20242b' : '#ffffff', stroke: withAlpha(skin.ink, .1), shadowBlur: 40 * u, shadowY: 14 * u });
    ctx.fillStyle = skin.accent; ctx.beginPath(); ctx.roundRect(ix + 14 * u, y + 30 * u, 70 * u, 70 * u, 18 * u); ctx.fill();
    S.drawText(it.title || 'Reminder', ix + 104 * u, y + 66 * u, { size: 36 * u, color: fg, font: 'sans', maxWidth: iw - 130 * u });
    S.drawText(it.text || '', ix + 104 * u, y + 118 * u, { size: 34 * u, color: mute, font: 'sans', maxWidth: iw - 130 * u });
    ctx.restore();
  } else {   // note
    S.drawText(it.title || 'Notes', ix, y + 20 * u, { size: 56 * u, color: fg, font: 'sans' }); y += 110 * u;
    const lines = String(it.text || '').split('\n'); let at = .4;
    lines.forEach(l => { const s = typed(l, at, 20); const r = S.drawText(s, ix, y, { size: 40 * u, color: fg, font: 'sans', maxWidth: iw });
      if (s.length < l.length && s.length) caret(ix + r.width, y); at += l.length / 20 + .15; y += 64 * u; });
  }
  ctx.restore();
};

// one word, huge, on a shape
KINDS.word = (ctx, w, h, t, it, skin, S) => {
  const u = Math.min(w, h) / 1080 * (it.ui || 1), a = enter(skin, appear(t, 0, .4)), s = String(it.text || '');
  const R = Math.min(w, h) * .36 * a;
  ctx.save(); ctx.fillStyle = withAlpha(skin.accent, skin.dark ? .22 : .9); ctx.beginPath(); ctx.arc(w / 2, h / 2, R, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  ctx.font = fontOf(skin, skin.wordFont || skin.font, 260 * u);   // as big as fits inside the disc
  const size = Math.min(260 * u, 260 * u * Math.min(w * .84, Math.min(w, h) * .62) / Math.max(1, ctx.measureText(s).width));
  const letters = [...s]; ctx.font = fontOf(skin, skin.wordFont || skin.font, size);
  let x = w / 2 - ctx.measureText(s).width / 2;
  letters.forEach((ch, i) => { const k = enter(skin, appear(t, .1 + i * .04, .3)); const cw = ctx.measureText(ch).width;
    S.drawText(ch, x + cw / 2, h / 2 + size * .34 + (1 - k) * 80 * u, { size, align: 'center', alpha: clamp(k * 2), color: skin.dark ? skin.accent : (skin.onAccent || skin.ink), font: skin.wordFont || skin.font }); x += cw; });
  if (it.sub) S.drawText(it.sub, w / 2, h / 2 + R + 90 * u, { size: 52 * u, align: 'center', alpha: appear(t, .45, .35), color: skin.ink, maxWidth: w * .85 });
};

// a place on the world map (and the way from another place)
KINDS.map = (ctx, w, h, t, it, skin, S) => {
  const u = Math.min(w, h) / 1080 * (it.ui || 1), p = Easing.easeInOutCubic(clamp(t / (it.zoomTime ?? 1.6)));
  const zoom = lerp(1, it.zoom ?? 2.6, p), mw = Math.max(w, h * 1.9) * zoom, mh = mw * .5;
  const target = lonLatToXY(it.lon ?? 0, it.lat ?? 0, { x: 0, y: 0, w: mw, h: mh });
  const box = { x: w / 2 - lerp(mw / 2, target.x, p), y: h * .46 - lerp(mh / 2, target.y, p), w: mw, h: mh };
  drawWorldMap(ctx, box, { fill: withAlpha(skin.accent, skin.dark ? .16 : .22), stroke: withAlpha(skin.ink, .5), graticule: withAlpha(skin.ink, .08), lineWidth: 2 * u });
  const pt = lonLatToXY(it.lon ?? 0, it.lat ?? 0, box);
  if (it.from) { const f = lonLatToXY(it.from.lon, it.from.lat, box); drawRouteArc(ctx, f, pt, clamp((t - .4) / 1.2), { color: skin.accent, lineWidth: 6 * u, dashed: true }); }
  drawMapPin(ctx, null, pt.x, pt.y, '', clamp((t - (it.from ? 1.4 : 1.0)) / .4), { color: skin.accent, pulsePhase: t * .8 });
  if (it.place) { const a = appear(t, it.from ? 1.6 : 1.2, .35);
    S.drawText(it.place, w / 2, h * .8, { size: 92 * u, align: 'center', baseline: 'middle', alpha: a, color: skin.ink, maxWidth: w * .84, shadow: skin.dark ? 'rgba(0,0,0,.6)' : null }); }
};

// the user's own picture or video, slowly moving
KINDS.media = (ctx, w, h, t, it, skin, S, abs, media) => {
  const img = media; if (!img) { ctx.fillStyle = '#222'; ctx.fillRect(0, 0, w, h); return; }
  const iw = img.width, ih = img.height, k = Math.max(w / iw, h / ih) * lerp(1, it.zoom ?? 1.08, clamp(t / Math.max(.1, it.dur || 3)));
  const dw = iw * k, dh = ih * k, fx = it.focus?.[0] ?? .5, fy = it.focus?.[1] ?? .5;
  ctx.drawImage(img, (w - dw) * fx, (h - dh) * fy, dw, dh);
  if (it.caption) S.drawText(it.caption, w / 2, h * .86, { size: 50 * u_(w, h), align: 'center', color: '#fff', shadow: 'rgba(0,0,0,.6)', maxWidth: w * .86 });
};
const u_ = (w, h) => Math.min(w, h) / 1080;
KINDS.frames = KINDS.media;

// the medical kinds, drawn as frameAI's medical styles' own scenes (core/edit/medical.js, on three.js): loaded only when an edit
// uses one, so every other edit draws exactly as before. page.js awaits prepareBroll(items) before the first frame.
export const MEDICAL_KINDS = ['anatomy', 'bloodflow', 'cells', 'cell', 'tissue', 'procedure'];
let MED = null;
export async function prepareBroll(items) { if (!MED && (items || []).some(b => MEDICAL_KINDS.includes(b?.kind))) MED = await import('./medical.js'); }
export const BROLL_KINDS = [...Object.keys(KINDS), ...MEDICAL_KINDS];
export const SELF_BACKGROUND = new Set(['media', 'frames']);
export function drawBroll(ctx, w, h, t, it, skin, media, abs) {
  if (MEDICAL_KINDS.includes(it.kind)) {   // the style's own ground, light and lettering: the skin isn't used
    if (!MED) throw new Error(`B-roll ${it.kind}: medical.js isn't loaded (page.js calls prepareBroll first)`);
    return MED.draw(ctx, w, h, t, it, abs);
  }
  const S = stageFor(ctx, w, h, skin);
  ctx.save();
  if (!SELF_BACKGROUND.has(it.kind)) ground(ctx, w, h, t, skin);
  if (it.area && !SELF_BACKGROUND.has(it.kind)) {   // the ground fills the frame; what it shows keeps to a part of it ([x0, y0, x1, y1], 0–1)
    const [x0, y0, x1, y1] = it.area, aw = w * (x1 - x0), ah = h * (y1 - y0);
    ctx.save(); ctx.translate(w * x0, h * y0);
    (KINDS[it.kind] || KINDS.word)(ctx, aw, ah, t, it, skin, stageFor(ctx, aw, ah, skin), abs, media);
    ctx.restore();
  } else (KINDS[it.kind] || KINDS.word)(ctx, w, h, t, it, skin, S, abs, media);
  if (!SELF_BACKGROUND.has(it.kind)) finish(ctx, w, h, t, skin);
  ctx.restore();
  return S.texts;
}
