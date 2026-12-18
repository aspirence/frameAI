// The cast: organs (and a few guests) drawn as soft, shaded cartoon characters with big faces and stick limbs.
// Every shape is drawn in "reference units" (a body about 300 tall); drawChar scales it to the size it is given.
import { TAU, clamp, lerp, rng, noise1, closedCurve, openCurve, polar, hex, mix } from './util.js';
import { drawProp } from './props.js';

export const INK = '#211a3f';          // limbs, eye outlines, brows: one deep ink for the whole cast
const MOUTH = '#4a1431', TONGUE = '#f07088';

// ———————————————————————————————— body shapes ————————————————————————————————
const cache = {};
const once = (k, f) => cache[k] || (cache[k] = f());

// brain folds: the zero lines of a smooth random wave field, which wind like the grooves of a real cortex and keep an even spacing.
// Traced once with marching squares over the box, only where inside(x, y); returned as one Path2D of short segments.
function folds(seed, box, inside, wave = 46, h = 2.5) {
  const r = rng(seed), waves = [];
  for (let i = 0; i < 14; i++) { const a = r() * TAU, k = TAU / (wave * (.8 + r() * .45)); waves.push([Math.cos(a) * k, Math.sin(a) * k, r() * TAU, .6 + r() * .6]); }
  const f = (x, y) => waves.reduce((s, [kx, ky, ph, am]) => s + am * Math.sin(kx * x + ky * y + ph), 0);
  const nx = Math.ceil((box[2] - box[0]) / h), ny = Math.ceil((box[3] - box[1]) / h), V = [];
  for (let j = 0; j <= ny; j++) { const row = []; for (let i = 0; i <= nx; i++) row.push(f(box[0] + i * h, box[1] + j * h)); V.push(row); }
  const p = new Path2D(), lerpZ = (a, b) => a / (a - b);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = box[0] + i * h, y = box[1] + j * h; if (!inside(x + h / 2, y + h / 2)) continue;
    const a = V[j][i], b = V[j][i + 1], c = V[j + 1][i + 1], d = V[j + 1][i], pts = [];
    if ((a > 0) !== (b > 0)) pts.push([x + lerpZ(a, b) * h, y]);
    if ((b > 0) !== (c > 0)) pts.push([x + h, y + lerpZ(b, c) * h]);
    if ((d > 0) !== (c > 0)) pts.push([x + lerpZ(d, c) * h, y + h]);
    if ((a > 0) !== (d > 0)) pts.push([x, y + lerpZ(a, d) * h]);
    for (let k = 0; k + 1 < pts.length; k += 2) { p.moveTo(pts[k][0], pts[k][1]); p.lineTo(pts[k + 1][0], pts[k + 1][1]); }
  }
  return p;
}

const KINDS = {
  brain: {
    c: { base: '#f5878d', light: '#ffc0b6', dark: '#dc6272', line: '#9e3653' },
    w: 300, top: -128, bottom: 118, legLen: 118, face: [0, 14, 1], soft: true, shoulders: [[-146, 34], [146, 34]], hips: [[-42, 112], [42, 112]],
    shape: () => once('brain', () => closedCurve(polar(64, 152, 124, a => 1 + .02 * Math.sin(9 * a + .5) + .012 * Math.sin(15 * a + 1.2) - (Math.sin(a) > .55 ? .05 * (Math.sin(a) - .55) : 0)))),
    back(g, k) {   // the little cerebellum peeking out behind, lower back
      g.save(); g.translate(78, 92);
      const p = closedCurve(polar(28, 74, 44, a => 1 + .03 * Math.sin(9 * a)));
      const gr = g.createLinearGradient(0, -44, 0, 44); gr.addColorStop(0, '#f3b0a6'); gr.addColorStop(1, '#d8848a');
      g.fillStyle = gr; g.fill(p); g.save(); g.clip(p); g.strokeStyle = hex('#b8606e', .55); g.lineWidth = 4;
      for (let i = -3; i <= 3; i++) { g.beginPath(); g.ellipse(0, i * 13 - 4, 80, 10, 0, Math.PI * .05, Math.PI * .95); g.stroke(); }
      g.restore(); g.strokeStyle = this.c.line; g.lineWidth = 6; g.stroke(p); g.restore();
    },
    detail(g) {     // the cortex: winding grooves pressed into a smooth coral surface; each groove has a soft shadow below it and a lit edge above
      const p = once('brain-folds', () => folds('cortex', [-160, -135, 160, 125], (x, y) => (x / 146) ** 2 + (y / 119) ** 2 < 1));
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.save(); g.translate(3, 4.5); g.strokeStyle = hex('#b9405a', .3); g.lineWidth = 11; g.stroke(p); g.restore();
      g.save(); g.translate(-2.5, -3); g.strokeStyle = hex('#ffc4bc', .6); g.lineWidth = 5; g.stroke(p); g.restore();
      g.strokeStyle = '#c0485f'; g.lineWidth = 4.5; g.stroke(p);
    },
  },
  heart: {
    c: { base: '#e8465b', light: '#ff9c9c', dark: '#b22a43', line: '#8f1f39' },
    w: 260, top: -175, bottom: 150, legLen: 104, face: [-4, 18, .95], shoulders: [[-122, 12], [124, 10]], hips: [[-30, 122], [36, 118]],
    shape: () => once('heart', () => { const p = new Path2D(); p.moveTo(0, -100); p.bezierCurveTo(-60, -126, -132, -96, -126, 0); p.bezierCurveTo(-120, 72, -42, 122, 12, 150); p.bezierCurveTo(70, 116, 132, 62, 126, -4); p.bezierCurveTo(121, -92, 55, -122, 0, -100); p.closePath(); return p; }),
    back(g) {
      const tube = (pts, w, fill, line) => { const p = openCurve(pts); g.lineCap = 'round'; g.strokeStyle = line; g.lineWidth = w + 12; g.stroke(p); g.strokeStyle = fill; g.lineWidth = w; g.stroke(p); g.strokeStyle = hex('#ffffff', .25); g.lineWidth = w * .25; g.save(); g.translate(-w * .18, -w * .1); g.stroke(p); g.restore(); };
      tube([[96, -64], [104, -118], [108, -150]], 30, '#7393ea', '#3c56aa');           // vena cava
      tube([[-58, -84], [-80, -122], [-100, -140]], 32, '#6f8ee6', '#3c56aa');       // pulmonary artery
      tube([[-2, -92], [2, -150], [30, -184], [66, -186]], 46, '#f2717f', '#8f1f39');   // the aorta, curling over like a cane
      [[10, -170, 0, -208], [36, -186, 40, -222]].forEach(([a, b, c, d]) => tube([[a, b], [c, d]], 18, '#f2717f', '#8f1f39'));
      g.fillStyle = '#5a2030'; [[108, -150, 9], [-100, -140, 9], [70, -186, 13], [0, -208, 5], [40, -222, 5]].forEach(([x, y, r]) => { g.beginPath(); g.ellipse(x, y, r * 1.4, r * .8, -.3, 0, TAU); g.fill(); });
    },
    detail(g) {
      g.strokeStyle = hex('#9c2238', .55); g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(40, -96); g.bezierCurveTo(10, -40, 34, 40, 8, 140); g.stroke();
      g.strokeStyle = hex('#ffb3b3', .5); g.lineWidth = 2.5; g.beginPath(); g.moveTo(37, -96); g.bezierCurveTo(7, -40, 31, 40, 5, 138); g.stroke();
    },
  },
  stomach: {
    c: { base: '#f6a25d', light: '#ffd7a0', dark: '#cf7231', line: '#a95a21' },
    w: 300, top: -200, bottom: 150, legLen: 100, face: [-14, 44, .95], shoulders: [[-136, 30], [128, 70]], hips: [[-46, 140], [42, 144]],
    shape: () => once('stomach', () => { const p = new Path2D(); p.moveTo(-62, -108); p.bezierCurveTo(-148, -96, -156, 44, -86, 112); p.bezierCurveTo(-24, 166, 112, 152, 142, 72); p.bezierCurveTo(160, 20, 126, -8, 86, 10); p.bezierCurveTo(46, 28, 24, 2, 14, -40); p.bezierCurveTo(4, -90, -22, -114, -62, -108); p.closePath(); return p; }),
    back(g) {
      const p = openCurve([[-44, -100], [-40, -150], [-26, -196]]); g.lineCap = 'round';
      g.strokeStyle = this.c.line; g.lineWidth = 56; g.stroke(p); g.strokeStyle = '#f7b77c'; g.lineWidth = 44; g.stroke(p);
      g.fillStyle = '#c86a3a'; g.strokeStyle = this.c.line; g.lineWidth = 5; g.beginPath(); g.ellipse(-26, -198, 22, 9, -.15, 0, TAU); g.fill(); g.stroke();
      const d = openCurve([[132, 60], [168, 44], [196, 56]]); g.strokeStyle = this.c.line; g.lineWidth = 42; g.stroke(d); g.strokeStyle = '#f7b77c'; g.lineWidth = 30; g.stroke(d);
    },
    detail(g) {
      g.strokeStyle = hex('#c0652a', .5); g.lineWidth = 5; g.lineCap = 'round';
      [[[40, 60], [90, 40], [120, 52]], [[30, 96], [84, 82], [124, 92]], [[-110, -40], [-120, 10], [-104, 60]]].forEach(pts => g.stroke(openCurve(pts)));
    },
  },
  pancreas: {
    c: { base: '#f3d27d', light: '#fff4c6', dark: '#d3a64c', line: '#ad8431' },
    w: 380, top: -95, bottom: 88, legLen: 112, face: [-74, 4, .86], shoulders: [[-172, 12], [40, 44]], hips: [[-104, 74], [-36, 78]],
    shape: () => once('pancreas', () => {
      const pts = [];
      for (let i = 0; i < 70; i++) {
        const a = i / 70 * TAU, x0 = Math.cos(a), y0 = Math.sin(a);
        const x = -10 + x0 * 192, taper = 1 - .58 * clamp((x + 60) / 250), bump = 1 + .05 * Math.sin(17 * a) + .03 * Math.sin(29 * a + 1);
        pts.push([x, (y0 * 88 * taper - (x > 60 ? (x - 60) * .18 : 0)) * bump]);
      }
      return closedCurve(pts);
    }),
    detail(g) {
      const r = rng('islets'); g.fillStyle = hex('#cf9f42', .5);
      for (let i = 0; i < 70; i++) { const x = -190 + r() * 370, y = -80 + r() * 160; g.beginPath(); g.arc(x, y, 2 + r() * 4, 0, TAU); g.fill(); }
      g.fillStyle = hex('#fff6d6', .55);
      for (let i = 0; i < 40; i++) { const x = -190 + r() * 370, y = -80 + r() * 160; g.beginPath(); g.arc(x, y, 1.5 + r() * 3, 0, TAU); g.fill(); }
    },
  },
  liver: {
    c: { base: '#b6485f', light: '#e47f92', dark: '#872a44', line: '#691e36' },
    w: 370, top: -138, bottom: 120, legLen: 104, face: [-56, -2, 1], shoulders: [[-158, 6], [86, 48]], hips: [[-96, 98], [-14, 92]],
    shape: () => once('liver', () => { const p = new Path2D(); p.moveTo(-152, -60); p.bezierCurveTo(-150, -122, -40, -138, 60, -122); p.bezierCurveTo(140, -110, 196, -86, 204, -56); p.bezierCurveTo(210, -28, 150, 12, 62, 62); p.bezierCurveTo(2, 96, -58, 122, -110, 96); p.bezierCurveTo(-162, 70, -166, 2, -152, -60); p.closePath(); return p; }),
    detail(g) {
      g.strokeStyle = hex('#6f1f38', .6); g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(26, -126); g.bezierCurveTo(42, -60, 36, 10, 30, 70); g.stroke();
      g.strokeStyle = hex('#f29aac', .45); g.lineWidth = 2.5; g.beginPath(); g.moveTo(23, -126); g.bezierCurveTo(39, -60, 33, 10, 27, 70); g.stroke();
      g.strokeStyle = hex('#6f1f38', .35); g.lineWidth = 4; [[120, -70, 140, -60], [150, -50, 166, -44], [110, -20, 126, -14]].forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); });
    },
  },
  lungs: {
    c: { base: '#f4a0b4', light: '#ffd8e0', dark: '#d06a89', line: '#b04f71' },
    w: 300, top: -180, bottom: 140, legLen: 98, face: [0, 26, 1], shoulders: [[-140, 16], [140, 16]], hips: [[-46, 128], [46, 128]],
    shape: () => once('lungs', () => {
      const p = new Path2D(), lobe = s => { p.moveTo(-4 * s, -96); p.bezierCurveTo(-60 * s, -126, -146 * s, -62, -144 * s, 42); p.bezierCurveTo(-142 * s, 118, -88 * s, 146, -38 * s, 132); p.bezierCurveTo(-6 * s, 122, -2 * s, 60, -4 * s, -96); p.closePath(); };
      lobe(1); lobe(-1); return p;
    }),
    back(g) {
      g.lineCap = 'round'; const t = openCurve([[0, -98], [0, -140], [0, -182]]);
      g.strokeStyle = this.c.line; g.lineWidth = 50; g.stroke(t); g.strokeStyle = '#f6cbd6'; g.lineWidth = 38; g.stroke(t);
      g.strokeStyle = hex('#c46a86', .6); g.lineWidth = 4; for (let y = -170; y < -100; y += 16) { g.beginPath(); g.moveTo(-17, y); g.quadraticCurveTo(0, y + 6, 17, y); g.stroke(); }
    },
    detail(g) {
      const r = rng('alveoli'); g.strokeStyle = hex('#d0708c', .35); g.lineWidth = 2.5;
      for (let i = 0; i < 46; i++) { const s = r() < .5 ? -1 : 1, x = s * (30 + r() * 100), y = -60 + r() * 170; g.beginPath(); g.arc(x, y, 5 + r() * 6, 0, TAU); g.stroke(); }
      g.strokeStyle = hex('#b04f71', .55); g.lineWidth = 5; [-1, 1].forEach(s => { g.beginPath(); g.moveTo(s * 4, -90); g.bezierCurveTo(s * 30, -40, s * 70, -20, s * 96, 6); g.stroke(); });
    },
  },
  wbc: {     // a white blood cell: the immune guard
    c: { base: '#efedfc', light: '#ffffff', dark: '#bfb8e6', line: '#837ab8' },
    w: 280, top: -140, bottom: 136, legLen: 96, face: [0, 4, 1], shoulders: [[-132, 30], [132, 30]], hips: [[-42, 126], [42, 126]],
    shape: () => once('wbc', () => closedCurve(polar(72, 138, 136, a => 1 + .045 * Math.sin(11 * a) + .028 * Math.sin(23 * a + 1) + .02 * Math.sin(5 * a)))),
    detail(g) {
      g.fillStyle = hex('#a77ad6', .28);
      [[30, 54, 46, 34, .4], [-30, 72, 40, 30, -.3], [72, 8, 34, 40, .2]].forEach(([x, y, a, b, r]) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); g.fill(); });
      const r = rng('granules'); g.fillStyle = hex('#9a8fd0', .35);
      for (let i = 0; i < 40; i++) { const a = r() * TAU, d = r() * 118; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 2 + r() * 3, 0, TAU); g.fill(); }
    },
  },
  virus: {
    c: { base: '#94cf56', light: '#d3f59c', dark: '#5a962a', line: '#447519' },
    w: 210, top: -125, bottom: 100, legLen: 54, face: [0, 6, .72], shoulders: [[-92, 26], [92, 26]], hips: [[-30, 90], [30, 90]],
    shape: () => once('virus', () => closedCurve(polar(48, 96, 94, a => 1 + .025 * Math.sin(7 * a)))),
    back(g, t) {
      g.lineCap = 'round';
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU + .13 + .06 * Math.sin(t * 3 + i), x1 = Math.cos(a) * 88, y1 = Math.sin(a) * 88, x2 = Math.cos(a) * 124, y2 = Math.sin(a) * 124;
        g.strokeStyle = this.c.line; g.lineWidth = 15; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
        g.strokeStyle = '#7fbf44'; g.lineWidth = 8; g.stroke();
        g.fillStyle = '#f1c94e'; g.strokeStyle = this.c.line; g.lineWidth = 4; g.beginPath(); g.arc(x2, y2, 12, 0, TAU); g.fill(); g.stroke();
      }
    },
    detail(g) {
      g.fillStyle = hex('#6fae36', .45); const r = rng('virus');
      for (let i = 0; i < 16; i++) { const a = r() * TAU, d = r() * 70; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 4 + r() * 7, 0, TAU); g.fill(); }
    },
  },
  phone: {   // the night's tempter: a glowing phone
    c: { base: '#2d3050', light: '#4b4f7a', dark: '#171930', line: '#0f1022' },
    w: 190, top: -158, bottom: 158, legLen: 92, face: [0, -6, .9], shoulders: [[-96, 30], [96, 30]], hips: [[-40, 156], [40, 156]], screen: true,
    shape: () => once('phone', () => { const p = new Path2D(); p.roundRect(-95, -158, 190, 316, 38); return p; }),
    detail(g, t) {
      const s = new Path2D(); s.roundRect(-80, -136, 160, 272, 22);
      const gr = g.createLinearGradient(0, -136, 0, 136); gr.addColorStop(0, '#9fe2ff'); gr.addColorStop(.55, '#6f9bff'); gr.addColorStop(1, '#6a64f0');
      g.fillStyle = gr; g.fill(s);
      g.save(); g.clip(s); g.fillStyle = hex('#ffffff', .18); g.beginPath(); g.moveTo(-80, -40); g.lineTo(80, -136); g.lineTo(80, -70); g.lineTo(-80, 26); g.fill();
      g.fillStyle = hex('#ffffff', .35); for (let i = 0; i < 3; i++) { g.beginPath(); g.roundRect(-58, 86 + i * 0, 116, 10, 5); }
      g.restore();
      g.fillStyle = '#0f1022'; g.beginPath(); g.roundRect(-26, -150, 52, 9, 5); g.fill();
    },
  },
};
// the screen glow behind the phone
KINDS.phone.back = function (g, t) {
  const gr = g.createRadialGradient(0, 0, 60, 0, 0, 300); gr.addColorStop(0, hex('#8fb4ff', .45)); gr.addColorStop(1, hex('#8fb4ff', 0));
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 300, 0, TAU); g.fill();
};
export const kinds = KINDS;

// ———————————————————————————————— faces ————————————————————————————————
// mood → eyes, brows and mouth. Numbers in reference units; a mood can be blended into the next one.
export const MOODS = {
  neutral: { lid: .12, tilt: 0, by: 0, bt: 0, curve: .25, open: 0 },
  happy: { lid: 0, tilt: 0, by: -7, bt: -.06, curve: .85, open: .42 },
  excited: { lid: 0, tilt: 0, by: -15, bt: -.12, curve: 1, open: .85, pupil: 1.12 },
  worried: { lid: .08, tilt: -.3, by: -8, bt: -.45, curve: -.2, open: 0, wavy: 1 },
  sad: { lid: .3, tilt: -.25, by: -2, bt: -.42, curve: -.65, open: .06 },
  angry: { lid: .3, tilt: .38, by: 7, bt: .52, curve: -.55, open: .22, teeth: 1 },
  grumpy: { lid: .4, tilt: .16, by: 7, bt: .3, curve: -.4, open: 0 },
  tired: { lid: .56, tilt: -.05, by: 6, bt: -.12, curve: -.15, open: .05, bags: 1 },
  shocked: { lid: 0, tilt: 0, by: -22, bt: -.16, curve: 0, open: 1, O: 1, pupil: .72 },
  smug: { lid: .42, tilt: .06, by: 0, bt: .1, raise: -14, curve: .55, open: 0, smirk: 1 },
  sly: { lid: .36, tilt: .28, by: 3, bt: .36, curve: .9, open: .3, smirk: 1, teeth: 1 },
  sleep: { closed: -1, by: 4, bt: -.05, curve: 0, open: .25, O: 1 },
  joy: { closed: 1, by: -9, bt: -.08, curve: 1, open: .72 },
  dizzy: { lid: .22, tilt: 0, by: -4, bt: -.25, curve: -.1, open: 0, wavy: 1, cross: 1 },
};
function blendMood(a, b, k) {
  const A = MOODS[a] || MOODS.neutral, B = MOODS[b] || MOODS.neutral, o = {};
  for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) o[key] = lerp(A[key] || 0, B[key] || 0, k);
  o.pupil = lerp(A.pupil || 1, B.pupil || 1, k);
  return o;
}

function eye(g, side, m, st, C) {
  const ex = side * 49, rx = 42, ry = 50, lidCol = mix(C.base, C.dark, .25);
  g.save(); g.translate(ex, 0);
  if (Math.abs(m.closed) > .5) {     // closed: ∩ for joy, ∪ for sleep
    g.strokeStyle = INK; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath();
    if (m.closed > 0) { g.moveTo(-26, 8); g.quadraticCurveTo(0, -26, 26, 8); } else { g.moveTo(-26, -2); g.quadraticCurveTo(0, 24, 26, -2); }
    g.stroke(); g.restore(); return;
  }
  const sclera = new Path2D(); sclera.ellipse(0, 0, rx, ry, 0, 0, TAU);
  g.fillStyle = '#ffffff'; g.fill(sclera);
  g.save(); g.clip(sclera);
  const sh = g.createLinearGradient(0, -ry, 0, ry * .2); sh.addColorStop(0, '#d5d8ee'); sh.addColorStop(.45, '#ffffff'); g.fillStyle = sh; g.fillRect(-rx, -ry, rx * 2, ry * 2);
  // pupil, following the look (and crossing when dizzy)
  const lk = st.look || [0, 0], cross = m.cross || 0;
  const px = clamp(lk[0] * 15 - side * cross * 13, -20, 20), py = clamp(lk[1] * 14 + cross * 3, -18, 18), pr = 12.5 * (m.pupil || 1);
  g.fillStyle = '#120d24'; g.beginPath(); g.arc(px, py, pr, 0, TAU); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px + pr * .38, py - pr * .42, pr * .3, 0, TAU); g.fill();
  // upper lid: covers the top by `lid`, tilted (positive tilt = angry V), plus the blink
  const lid = clamp(Math.max(m.lid || 0, st.blink || 0)), tilt = (m.tilt || 0) * side;
  if (lid > .01) {
    const y0 = -ry + lid * 2 * ry, dy = tilt * 30;
    const p = new Path2D(); p.moveTo(-rx - 4, -ry - 6); p.lineTo(rx + 4, -ry - 6); p.lineTo(rx + 4, y0 + dy); p.quadraticCurveTo(0, y0 + 6 + (lid > .9 ? 0 : 4), -rx - 4, y0 - dy); p.closePath();
    g.fillStyle = lidCol; g.fill(p);
    g.strokeStyle = INK; g.lineWidth = 5.5; g.beginPath(); g.moveTo(rx + 4, y0 + dy); g.quadraticCurveTo(0, y0 + 6 + (lid > .9 ? 0 : 4), -rx - 4, y0 - dy); g.stroke();
  }
  g.restore();
  g.strokeStyle = INK; g.lineWidth = 6; g.stroke(sclera);
  if (m.bags > .3) { g.strokeStyle = hex('#7d4f9e', .55 * m.bags); g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.arc(0, ry * .62, rx * .8, Math.PI * .2, Math.PI * .8); g.stroke(); }
  g.restore();
}

function brows(g, m) {
  g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = 15;
  [-1, 1].forEach(s => {
    const y = -70 + (m.by || 0) + (s > 0 ? (m.raise || 0) : 0), a = (m.bt || 0) * s;
    g.save(); g.translate(s * 50, y); g.rotate(a); g.beginPath(); g.moveTo(-27, 5); g.quadraticCurveTo(0, -9, 27, 5); g.stroke(); g.restore();
  });
}

function mouth(g, m, talk, t) {
  const y = 78; g.lineJoin = 'round'; g.lineCap = 'round';
  let open = Math.max(m.open || 0, talk), curve = m.curve || 0;
  if (talk > .05 && (m.O || 0) < .5) curve = Math.max(curve, .1);
  if ((m.wavy || 0) > .5 && talk < .15) {    // a nervous wiggle
    g.strokeStyle = INK; g.lineWidth = 6; g.beginPath();
    for (let i = 0; i <= 12; i++) { const x = -28 + i * (56 / 12), yy = y + Math.sin(i / 12 * TAU * 2 + t * 2) * 5; i ? g.lineTo(x, yy) : g.moveTo(x, yy); }
    g.stroke(); return;
  }
  if ((m.O || 0) > .5) {
    const h = lerp(16, 48, clamp(open)) * (talk > .05 ? lerp(.7, 1.1, talk) : 1), w = h * .72;
    const p = new Path2D(); p.ellipse(0, y + 6, w, h * .66, 0, 0, TAU);
    g.fillStyle = MOUTH; g.fill(p); g.save(); g.clip(p); g.fillStyle = TONGUE; g.beginPath(); g.ellipse(0, y + 6 + h * .5, w * .8, h * .35, 0, 0, TAU); g.fill(); g.restore();
    g.strokeStyle = INK; g.lineWidth = 6; g.stroke(p); return;
  }
  const w = lerp(74, 86, curve * .5 + .5) - open * 6, h = open * 54, sm = (m.smirk || 0) > .5 ? 1 : 0;
  const lx = -w / 2, rx = w / 2, ly = y - curve * 10 * (1 - sm) + sm * 6, ry = y - curve * 10 - sm * 10;
  if (h < 4) {
    g.strokeStyle = INK; g.lineWidth = 6.5; g.beginPath(); g.moveTo(lx, ly); g.quadraticCurveTo(0, y + curve * 16, rx, ry); g.stroke(); return;
  }
  const p = new Path2D(); p.moveTo(lx, ly); p.quadraticCurveTo(0, y + curve * 8 - h * .05, rx, ry);
  p.bezierCurveTo(rx - 2, ry + h * .9, lx + 2, ly + h * .9 + curve * 10, lx, ly); p.closePath();
  g.fillStyle = MOUTH; g.fill(p);
  g.save(); g.clip(p);
  g.fillStyle = TONGUE; g.beginPath(); g.ellipse(0, y + h * .8 + curve * 6, w * .32, h * .42, 0, 0, TAU); g.fill();
  if (h > 12 || m.teeth > .5) { g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(lx, ly - 4); g.quadraticCurveTo(0, y + curve * 8 - h * .05 - 4, rx, ry - 4); g.lineTo(rx, ry + Math.max(7, h * .2)); g.quadraticCurveTo(0, y + curve * 8 + Math.max(7, h * .2), lx, ly + Math.max(7, h * .2)); g.fill(); }
  g.restore();
  g.strokeStyle = INK; g.lineWidth = 6; g.stroke(p);
}

function face(g, st, C, t) {
  const m = blendMood(st.moodFrom || st.mood || 'neutral', st.mood || 'neutral', st.moodK == null ? 1 : st.moodK);
  if (st.blush) { g.fillStyle = hex('#ff6f8f', .28 * st.blush); [-1, 1].forEach(s => { g.beginPath(); g.ellipse(s * 72, 52, 20, 11, 0, 0, TAU); g.fill(); }); }
  eye(g, -1, m, st, C); eye(g, 1, m, st, C); brows(g, m); mouth(g, m, st.talk || 0, t);
}

// ———————————————————————————————— limbs ————————————————————————————————
export const POSES = {
  down: [[24, 92], -.25], rest: [[36, 82], -.3], up: [[60, -94], .25], cheer: [[96, -82], .2], wave: [[86, -64], .3],
  point: [[122, -18], .04], hip: [[-4, 54], -1.05], chin: [[-74, -58], -.45], shrug: [[78, -40], .95], hold: [[72, 26], -.35],
  head: [[-40, -150], .55], stop: [[104, -44], .08], fist: [[70, -60], -.6], cover: [[-70, -128], .3],
};
function arm(g, sx, sy, side, pose, k2, t, wave) {
  const [a, b] = [POSES[pose[0]] || POSES.down, POSES[pose[1]] || POSES.down], k = clamp(k2);
  let hx = lerp(a[0][0], b[0][0], k), hy = lerp(a[0][1], b[0][1], k); const bend = lerp(a[1], b[1], k);
  if (wave) { hx += Math.sin(t * 11) * 16; hy += Math.cos(t * 11) * 6; }
  hx *= side; const ex = sx + hx, ey = sy + hy;
  const mx = (sx + ex) / 2, my = (sy + ey) / 2, dx = ex - sx, dy = ey - sy, L = Math.hypot(dx, dy) || 1;
  const cx = mx - dy / L * bend * L * .5 * side, cy = my + dx / L * bend * L * .5 * side;
  g.strokeStyle = INK; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();
  const dir = Math.atan2(ey - cy, ex - cx); g.lineWidth = 6.5;
  [-.62, 0, .62].forEach(o => { g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + Math.cos(dir + o) * 15, ey + Math.sin(dir + o) * 15); g.stroke(); });
  return [ex, ey];
}

// ———————————————————————————————— the character ————————————————————————————————
// st: { x, y (feet on the ground, world px), size (scale: 1 = reference size), flip, tilt, squash, mood, moodFrom, moodK, talk,
//       look:[x,y], blink, arms:[[from,to],[from,to]], armK:[k,k], wave:[l,r], walk (phase, or null), alpha, shadow (colour), fx,
//       prop: { kind, hand (0 left, 1 right), k (0..1 pop-in) } }
export function drawChar(g, kind, st, t) {
  const K = KINDS[kind], C = K.c, s = st.size || 1, P = K.shape();
  g.save(); g.globalAlpha = st.alpha == null ? 1 : st.alpha;
  g.translate(st.x, st.y); g.scale(s, s);
  if (st.shadow !== false && !st.float) { g.fillStyle = st.shadow || hex('#a8326a', .16); g.beginPath(); g.ellipse(0, 4, K.w * .42, 16, 0, 0, TAU); g.fill(); }
  const lift = st.lift || 0;
  g.translate(0, -lift); g.rotate(st.tilt || 0);
  const sq = st.squash || 0; g.scale((st.flip ? -1 : 1) * (1 - sq * .5), 1 + sq);
  const legs = st.float ? 0 : K.legLen, by = -(legs + K.bottom);
  // legs: sticks with small feet, stepping when walking
  if (!st.float) {
    g.strokeStyle = INK; g.lineWidth = 8.5; g.lineCap = 'round'; g.lineJoin = 'round';
    K.hips.forEach(([hx, hyy], i) => {
      const ph = st.walk == null ? null : st.walk + i * Math.PI, sx = hx, sy = by + hyy;
      const fx = hx * .82 + (ph == null ? 0 : Math.sin(ph) * 26), fy = (ph == null ? 0 : -Math.max(0, Math.cos(ph)) * 22) + lift * 0;
      g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo((sx + fx) / 2 + (ph == null ? 0 : Math.cos(ph) * 8), (sy + fy) / 2, fx, fy);
      const out = hx < 0 ? -1 : 1; g.lineTo(fx + out * 13, fy + 1); g.stroke();
    });
  }
  g.translate(0, by);
  const breathe = Math.sin(t * 2.1 + (st.seed || 0)) * .012; g.scale(1 - breathe * .5, 1 + breathe);
  if (K.back) K.back.call(K, g, t);
  // arms behind the body, then the body, then the face
  const sh = K.shoulders, arms = st.arms || [['down', 'down'], ['down', 'down']], ak = st.armK || [1, 1], wv = st.wave || [0, 0];
  const hands = [arm(g, sh[0][0], sh[0][1], -1, arms[0], ak[0], t, wv[0]), arm(g, sh[1][0], sh[1][1], 1, arms[1], ak[1], t + .3, wv[1])];
  const gr = g.createRadialGradient(-K.w * .22, K.top * .45, 8, -K.w * .05, 0, K.w * .78);
  gr.addColorStop(0, C.light); gr.addColorStop(.42, C.base); gr.addColorStop(1, C.dark);
  g.fillStyle = gr; g.fill(P);
  g.save(); g.clip(P);
  if (K.detail) K.detail.call(K, g, t);
  if (K.soft) {     // a textured body (the brain's folds): soft light and shade only, no hard rim bands
    const sg = g.createRadialGradient(-K.w * .18, K.top * .45, K.w * .05, -K.w * .08, K.top * .1, K.w * .66);
    sg.addColorStop(0, hex('#ffffff', .26)); sg.addColorStop(.35, hex('#ffffff', 0)); sg.addColorStop(.7, hex(C.dark, 0)); sg.addColorStop(1, hex(C.dark, .42));
    g.fillStyle = sg; g.fillRect(-400, -400, 800, 800);
  } else {
    g.strokeStyle = hex(C.dark, .55); g.lineWidth = 34; g.save(); g.translate(-12, -16); g.stroke(P); g.restore();     // core shadow, lower right
    g.strokeStyle = hex(C.light, .55); g.lineWidth = 16; g.save(); g.translate(10, 12); g.stroke(P); g.restore();      // rim light, upper left
    const hl = g.createRadialGradient(-K.w * .2, K.top * .55, 2, -K.w * .2, K.top * .55, K.w * .3);
    hl.addColorStop(0, hex('#ffffff', .5)); hl.addColorStop(1, hex('#ffffff', 0)); g.fillStyle = hl; g.fillRect(-400, -400, 800, 800);
  }
  g.restore();
  g.strokeStyle = C.line; g.lineWidth = 7; g.lineJoin = 'round'; g.stroke(P);
  const [fx, fy, fs] = K.face;
  g.save(); g.translate(fx + (st.look ? st.look[0] * 6 : 0), fy + (st.look ? st.look[1] * 4 : 0) - (st.talk || 0) * 3); g.scale(fs, fs);
  if (st.flip) g.scale(-1, 1);
  face(g, st, C, t);
  g.restore();
  if (st.prop) { const [hx, hy] = hands[st.prop.hand]; drawProp(g, st.prop.kind, hx + (st.prop.hand ? 24 : -24), hy - 30, 1.0, (st.prop.hand ? .18 : -.18) + Math.sin(t * 2) * .04, st.prop.k); }   // held in front, in the hand
  if (st.fx) fxOn(g, st.fx, K, t);
  g.restore();
  return hands;
}

function fxOn(g, list, K, t) {
  for (const f of list) {
    if (f === 'sweat') { const y = ((t * 60) % 40); g.fillStyle = '#8fd0ff'; g.strokeStyle = '#3d7bb8'; g.lineWidth = 4; g.save(); g.translate(K.w * .38, K.top * .55 + y); g.beginPath(); g.moveTo(0, -18); g.quadraticCurveTo(13, 4, 0, 10); g.quadraticCurveTo(-13, 4, 0, -18); g.fill(); g.stroke(); g.restore(); }
    if (f === 'zzz') { g.font = '700 44px Fredoka'; g.lineWidth = 7; g.strokeStyle = INK; g.fillStyle = '#ffffff';
      for (let i = 0; i < 3; i++) { const p = (t * .5 + i / 3) % 1, x = K.w * .3 + p * 70, y = K.top - p * 120; g.globalAlpha = Math.sin(p * Math.PI); g.font = `700 ${30 + p * 30}px Fredoka`; g.strokeText('z', x, y); g.fillText('z', x, y); } g.globalAlpha = 1; }
    if (f === 'vein') { g.save(); g.translate(K.w * .28, K.top * .62); g.strokeStyle = '#d62b45'; g.lineWidth = 6; g.lineCap = 'round'; const s = 1 + .12 * Math.sin(t * 14);
      g.scale(s, s); [[-14, -4, -4, -4, -4, -14], [4, -14, 4, -4, 14, -4], [14, 4, 4, 4, 4, 14], [-4, 14, -4, 4, -14, 4]].forEach(([a, b, c, d, e, f2]) => { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(c, d, e, f2); g.stroke(); }); g.restore(); }
    if (f === 'stars') { for (let i = 0; i < 4; i++) { const a = t * 2.4 + i / 4 * TAU, x = Math.cos(a) * K.w * .42, y = K.top - 10 + Math.sin(a) * 22; star(g, x, y, 13, '#ffd84a'); } }
    if (f === 'spark') { for (let i = 0; i < 3; i++) { const p = (t * .8 + i / 3) % 1; star(g, -K.w * .5 + i * K.w * .5, K.top - 20 - p * 40, 10 * Math.sin(p * Math.PI) + 2, '#ffffff'); } }
  }
}
export function star(g, x, y, r, col) {
  g.save(); g.translate(x, y); g.fillStyle = col; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath();
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU - Math.PI / 2, rr = i % 2 ? r * .38 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath(); g.fill(); g.stroke(); g.restore();
}
// how tall a character stands, in reference units (for framing shots)
export const height = kind => KINDS[kind].legLen + KINDS[kind].bottom - KINDS[kind].top;
