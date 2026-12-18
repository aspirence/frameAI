// What sits on top of the picture: the time card (an icon and a big label), the fact caption with its source,
// a big number callout, and the title. All in screen space, sized by v.u (1 at 1920 wide).
import { TAU, clamp, lerp, ease, ramp, hex } from './util.js';
import { INK } from './cast.js';

const FONT = 'Fredoka';
// split text into lines no wider than max px, at the font already set
function wrap(g, text, max) {
  const words = text.split(' '), out = []; let line = '';
  for (const w of words) { const tryL = line ? line + ' ' + w : w; if (line && g.measureText(tryL).width > max) { out.push(line); line = w; } else line = tryL; }
  if (line) out.push(line); return out;
}
// the same, but balanced: the narrowest width that still needs no more lines (no lone word on the last line)
function wrapEven(g, text, max) {
  const n = wrap(g, text, max).length; let w = max;
  while (n > 1 && w > max * .4 && wrap(g, text, w * .96).length === n) w *= .96;
  return wrap(g, text, w);
}
function outlined(g, text, x, y, size, { fill = '#ffffff', stroke = INK, sw = .16, weight = 700, shadow = null, sh = .06, align = 'center' } = {}) {
  g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (shadow) { g.fillStyle = shadow; g.strokeStyle = shadow; g.lineWidth = size * sw; g.strokeText(text, x + size * sh, y + size * sh); g.fillText(text, x + size * sh, y + size * sh); }
  g.strokeStyle = stroke; g.lineWidth = size * sw; g.strokeText(text, x, y);
  g.fillStyle = fill; g.fillText(text, x, y);
}

// —— icons for the time card ——
function calendar(g, s, label) {
  g.save(); g.scale(s, s);
  g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.roundRect(-62, -58, 124, 122, 16); g.fill(); g.stroke();
  g.fillStyle = '#f04f6c'; g.beginPath(); g.roundRect(-62, -58, 124, 36, [16, 16, 0, 0]); g.fill(); g.stroke();
  g.fillStyle = INK; [-32, 32].forEach(x => { g.beginPath(); g.roundRect(x - 6, -74, 12, 30, 6); g.fill(); });
  outlined(g, label, 0, 22, 62, { fill: INK, stroke: INK, sw: .02 });
  g.restore();
}
function clock(g, s, hour, t) {
  g.save(); g.scale(s, s);
  g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 66, 0, TAU); g.fill(); g.stroke();
  g.strokeStyle = '#f04f6c'; g.lineWidth = 5; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.beginPath(); g.moveTo(Math.cos(a) * 50, Math.sin(a) * 50); g.lineTo(Math.cos(a) * 58, Math.sin(a) * 58); g.stroke(); }
  const ha = (hour % 12) / 12 * TAU - Math.PI / 2, ma = (t * .5 % 1) * TAU - Math.PI / 2;
  g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = 10; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(ha) * 30, Math.sin(ha) * 30); g.stroke();
  g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(ma) * 46, Math.sin(ma) * 46); g.stroke();
  g.fillStyle = '#f04f6c'; g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill();
  g.restore();
}
function moon(g, s) {     // a full crescent: a disc with a bite out of its upper right, centred on the icon's middle
  g.save(); g.scale(s, s); g.translate(14, 6);
  const R = 74, bx = 40, by = -26, r = 62, d = Math.hypot(bx, by), a = (R * R - r * r + d * d) / (2 * d), h = Math.sqrt(R * R - a * a);
  const px = bx * a / d, py = by * a / d, i1 = [px - h * by / d, py + h * bx / d], i2 = [px + h * by / d, py - h * bx / d];
  const p = new Path2D();
  p.arc(0, 0, R, Math.atan2(i2[1], i2[0]), Math.atan2(i1[1], i1[0]), true);
  p.arc(bx, by, r, Math.atan2(i1[1] - by, i1[0] - bx), Math.atan2(i2[1] - by, i2[0] - bx), false); p.closePath();
  const gr = g.createLinearGradient(-70, -60, 40, 70); gr.addColorStop(0, '#ffe78f'); gr.addColorStop(1, '#ffbf36');
  g.fillStyle = gr; g.fill(p);
  g.save(); g.clip(p); g.fillStyle = hex('#e0901c', .35); [[-40, 30, 11], [-18, 52, 7], [-52, -8, 6]].forEach(([x, y, rr]) => { g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill(); }); g.restore();
  g.strokeStyle = INK; g.lineWidth = 7; g.lineJoin = 'round'; g.stroke(p);
  g.fillStyle = '#ffffff'; [[46, -30, 15], [84, 10, 9], [70, -70, 9]].forEach(([x, y, r2]) => { g.beginPath(); for (let i = 0; i < 8; i++) { const an = i / 8 * TAU - Math.PI / 2, rr = i % 2 ? r2 * .4 : r2; g.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); } g.closePath(); g.fill(); g.lineWidth = 3.5; g.stroke(); });
  g.restore();
}

// the time card: an icon pops in with spark lines around it, then the label lands under it
export function card(g, v, t, c) {
  const { W, H, u } = v, k = clamp(t / .45), kt = clamp((t - .18) / .45);
  g.save(); g.translate(W / 2, H * (v.portrait ? .37 : .34));
  const s = ease.spring(k) * u * 2.0; g.rotate((1 - ease.out(k)) * -.3);
  if (c.icon === 'clock') clock(g, s, c.hour || 12, t); else if (c.icon === 'moon') moon(g, s); else calendar(g, s, c.num || '');
  // spark lines
  // spark lines: three on each side, shooting out as the icon lands and then staying, breathing a little
  const sp = ease.out(clamp((t - .15) / .4)); g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = 7 * u;
  if (sp > 0) for (const a of [-2.5, -2.82, 3.06, -.64, -.32, .08]) {
    const r0 = ((c.icon === 'clock' || c.icon === 'moon' ? 166 : 182) + 6 * Math.sin(t * 3 + a)) * u * (.8 + .2 * sp), r1 = r0 + 46 * u * sp;
    g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke();
  }
  g.restore();
  g.save(); g.translate(W / 2, H * (v.portrait ? .57 : .7)); const ts = ease.spring(kt); g.scale(ts, ts);
  g.font = `700 ${170 * u}px ${FONT}`; const size = 170 * u * Math.min(1, W * .88 / g.measureText(c.text).width);     // shrunk to fit a narrow frame
  g.font = `700 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.fillStyle = '#c23a5e'; g.strokeStyle = '#c23a5e'; g.lineWidth = size * .2; g.strokeText(c.text, 0, size * .07); g.fillText(c.text, 0, size * .07);
  g.strokeStyle = '#ffffff'; g.lineWidth = size * .17; g.strokeText(c.text, 0, 0);
  const gr = g.createLinearGradient(0, -size * .5, 0, size * .5); gr.addColorStop(0, '#ff7a95'); gr.addColorStop(1, '#ee4470');
  g.fillStyle = gr; g.fillText(c.text, 0, 0);
  g.restore();
}

// the fact under the picture, with its source in small type beneath
export function caption(g, v, t, c, dur) {
  const { W, H, u } = v, a = clamp(t / .25) * clamp((dur - t) / .25);
  if (a <= 0) return;
  g.save(); g.globalAlpha = a; g.translate(0, (1 - ease.out(clamp(t / .3))) * 20 * u);
  if (v.portrait) {     // 9:16: wrapped, under the cast's feet
    const size = 52 * u; g.font = `600 ${size}px ${FONT}`; const lines = wrapEven(g, c.text, W * .86);
    let y = H * .735; lines.forEach(l => { outlined(g, l, W / 2, y, size, { sw: .22, weight: 600 }); y += size * 1.18; });
    if (c.src) { g.font = `500 ${28 * u}px ${FONT}`; wrapEven(g, c.src, W * .86).forEach(l => { outlined(g, l, W / 2, y + 2 * u, 28 * u, { sw: .24, weight: 500, fill: '#fff4f8' }); y += 33 * u; }); }
    g.restore(); return;
  }
  const y = H - 118 * u;
  outlined(g, c.text, W / 2, y, 44 * u, { sw: .22, weight: 600 });
  if (c.src) outlined(g, c.src, W / 2, y + 44 * u, 24 * u, { sw: .24, weight: 500, fill: '#fff4f8' });
  g.restore();
}

// a big number with a label, beside the speaker
export function stat(g, v, t, c, dur) {
  const { u } = v, k = ease.spring(clamp(t / .5)), a = clamp((dur - t) / .3);
  if (a <= 0) return;
  g.save(); g.globalAlpha = a; if (v.portrait) g.translate(v.W / 2, v.H * .15); else g.translate(c.x * u, c.y * u);     // 9:16: centred above the heads g.scale(k, k); g.rotate(-.04);
  const num = c.count ? (c.from + (c.to - c.from) * ease.out(clamp((t - .2) / 1.2))).toFixed(c.dp || 0) + (c.unit || '') : c.text;
  outlined(g, num, 0, 0, 150 * u, { sw: .14, shadow: c.shadow || '#4fcf9f', sh: .05 });
  if (c.label) outlined(g, c.label, 0, 108 * u, 40 * u, { sw: .2, weight: 600 });
  g.restore();
}

export function title(g, v, t, lines) {
  const { W, u } = v, k = ease.spring(clamp(t / .6));
  const P = v.portrait, size = (P ? 86 : 78) * u;
  g.save(); g.translate(W / 2, P ? v.H * .085 : 92 * u); g.scale(k, k);
  lines.forEach((l, i) => outlined(g, l, 0, i * size * 1.1, size, { sw: .2, shadow: '#e0507a', sh: .06 }));
  g.restore();
}

// a soft white flash and a quick zoom punch at a cut
export function flash(g, v, k) { if (k <= 0) return; g.fillStyle = hex('#ffffff', k * .8); g.fillRect(0, 0, v.W, v.H); }
