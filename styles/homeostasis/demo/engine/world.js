// The places: the soft pink inner world on rolling hills (day or night), the inside of a blood vessel,
// and the plain lavender stage for cards. Layers move at their own depth when the camera moves.
import { TAU, clamp, lerp, rng, noise1, closedCurve, polar, hex, mix } from './util.js';
import { INK } from './cast.js';

export const GROUND = 880;     // where the cast stands, in world px (the world is 1920 wide at zoom 1)

// camera: look at world (x, y) with zoom z; a layer with depth p (0 = fixed to the screen, 1 = moves with the cast)
export function cam(g, v, p = 1) {
  const z = 1 + (v.cam.z - 1) * p, cx = 960 + (v.cam.x - 960) * p, cy = 540 + (v.cam.y - 540) * p;
  g.translate(v.W / 2, v.H / 2); g.scale(v.u * z, v.u * z); g.translate(-cx, -cy);
}

const PAL = {
  day: { sky: ['#e7d6f4', '#f3c6df', '#f6a9c3'], far: '#f5b8cd', farLine: '#ec9ab6', mid: '#f3a5bf', midLine: '#e88aa9', near: ['#f39cb6', '#ec8aa8'], nearLine: '#e07c9d', tuft: '#d9668c', pad: '#fde7b8', padLine: '#efc98a', ray: '#ffffff' },
  dusk: { sky: ['#d9c7f2', '#f1bcd6', '#f8b7a8'], far: '#f2b5c4', farLine: '#e797ad', mid: '#efa2b5', midLine: '#e186a1', near: ['#ee98ad', '#e5849e'], nearLine: '#d9768f', tuft: '#cf5f82', pad: '#fde3b0', padLine: '#ecc384', ray: '#fff2d6' },
  night: { sky: ['#1d1b4b', '#3a2f72', '#6a4a8c'], far: '#5b4486', farLine: '#4b3775', mid: '#6a4b8f', midLine: '#563c7c', near: ['#704f93', '#5e417f'], nearLine: '#4e3570', tuft: '#4a3168', pad: '#8b78b8', padLine: '#6e5ca0', ray: '#b9b4ff' },
};

function hill(seed, y, amp, w0 = -1400, w1 = 3400) {
  const r = rng(seed), f = [r() * 2 + 1, r() * 3 + 2, r() * 5 + 4], ph = [r() * 6, r() * 6, r() * 6];
  const p = new Path2D(); p.moveTo(w0, 2400);
  for (let x = w0; x <= w1; x += 20) {
    const k = x / 1920; p.lineTo(x, y - amp * (.55 * Math.sin(k * TAU * f[0] * .5 + ph[0]) + .3 * Math.sin(k * TAU * f[1] * .5 + ph[1]) + .15 * Math.sin(k * TAU * f[2] * .5 + ph[2])));
  }
  p.lineTo(w1, 2400); p.closePath(); return p;
}
const H1 = hill('far', 640, 80), H2 = hill('mid', 740, 60), H3 = hill('near', 820, 26);

function cloud(g, x, y, s, a = 1) {
  g.save(); g.translate(x, y); g.scale(s, s); g.globalAlpha *= a;
  const blobs = [[-70, 10, 46], [-20, -16, 60], [40, -4, 52], [88, 16, 38], [10, 22, 50]];
  g.fillStyle = '#dfd8f4'; blobs.forEach(([bx, by, r]) => { g.beginPath(); g.arc(bx + 6, by + 10, r, 0, TAU); g.fill(); });
  g.fillStyle = '#ffffff'; blobs.forEach(([bx, by, r]) => { g.beginPath(); g.arc(bx, by, r, 0, TAU); g.fill(); });
  g.restore();
}

// a cluster of glossy cells, the inner world's shrubs
function cells(g, x, y, s, col, seed, shade = '#7a2448', line = '#5a1a3a') {
  const r = rng(seed), n = 9 + Math.floor(r() * 5), list = [];
  for (let i = 0; i < n; i++) list.push([(r() - .5) * 160, -r() * 95, 26 + r() * 18]);
  list.sort((a, b) => a[1] - b[1]);
  g.save(); g.translate(x, y); g.scale(s, s);
  for (const [cx, cy, rr] of list) {
    const gr = g.createRadialGradient(cx - rr * .35, cy - rr * .4, rr * .1, cx, cy, rr);
    gr.addColorStop(0, mix(col, '#ffffff', .6)); gr.addColorStop(.45, col); gr.addColorStop(1, mix(col, shade, .38));
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rr, 0, TAU); g.fill();
    g.strokeStyle = mix(col, line, .5); g.lineWidth = 4; g.stroke();
    g.fillStyle = hex('#ffffff', .75); g.beginPath(); g.ellipse(cx - rr * .38, cy - rr * .42, rr * .2, rr * .12, -.6, 0, TAU); g.fill();
  }
  g.restore();
}
function tuft(g, x, y, s, col) {
  g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = col; g.lineWidth = 3.5; g.lineCap = 'round';
  [[-14, -8], [-6, -18], [0, -24], [7, -17], [14, -9]].forEach(([a, b]) => { g.beginPath(); g.moveTo(a * .4, 0); g.quadraticCurveTo(a * .6, b * .5, a, b); g.stroke(); });
  g.restore();
}
function pad(g, x, y, w, P) {   // a flat, pale disc lying on the ground
  g.save(); g.translate(x, y);
  const gr = g.createLinearGradient(0, -w * .09, 0, w * .09); gr.addColorStop(0, mix(P.pad, '#ffffff', .4)); gr.addColorStop(1, P.pad);
  g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, w / 2, w * .085, 0, 0, TAU); g.fill();
  g.strokeStyle = P.padLine; g.lineWidth = 3; g.stroke();
  g.strokeStyle = hex(P.padLine, .6); g.beginPath(); g.ellipse(0, 0, w * .36, w * .055, 0, 0, TAU); g.stroke();
  g.restore();
}

// what a layer of depth p shows of the world: its left, right and bottom edges (for placing things in a 9:16 frame)
function edges(v, p) {
  const z = 1 + (v.cam.z - 1) * p, cx = 960 + (v.cam.x - 960) * p, cy = 540 + (v.cam.y - 540) * p, hw = v.W / 2 / (v.u * z), hh = v.H / 2 / (v.u * z);
  return { l: cx - hw, r: cx + hw, b: cy + hh, z };
}

// —— the hills, by day, dusk or night ——   opt: { cells, cellsBack, clouds, anchor (9:16: the shot's centre, to set the ground discs round it) }
export function hills(g, v, t, look = 'day', opt = {}) {
  const P = PAL[look], { W, H } = v, A = v.portrait ? (opt.anchor ?? 960) : null;
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, P.sky[0]); sky.addColorStop(.55, P.sky[1]); sky.addColorStop(1, P.sky[2]);
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  if (look === 'night') {
    const r = rng('stars');
    for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * H * .6, tw = .5 + .5 * Math.sin(t * (1 + r() * 2) + r() * 6); g.fillStyle = hex('#ffffff', .25 + .6 * tw * r()); g.beginPath(); g.arc(x, y, (1 + r() * 2.2) * v.u, 0, TAU); g.fill(); }
    g.save(); cam(g, v, .05);
    const mg = g.createRadialGradient(1460, 230, 40, 1460, 230, 260); mg.addColorStop(0, hex('#fff6d8', .55)); mg.addColorStop(1, hex('#fff6d8', 0));
    g.fillStyle = mg; g.beginPath(); g.arc(1460, 230, 260, 0, TAU); g.fill();
    g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(1460, 230, 82, 0, TAU); g.fill();
    g.fillStyle = hex('#e8d9a8', .6); [[1430, 205, 14], [1490, 250, 10], [1450, 265, 7]].forEach(([x, y, r2]) => { g.beginPath(); g.arc(x, y, r2, 0, TAU); g.fill(); });
    g.restore();
  } else {   // soft rays of light from the upper left
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const a = -.2 + i * .17 + .03 * Math.sin(t * .3 + i), len = H * 1.6;
      const gr = g.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len); gr.addColorStop(0, hex(P.ray, .085)); gr.addColorStop(1, hex(P.ray, 0));
      g.fillStyle = gr; g.beginPath(); g.moveTo(-W * .05, -H * .1); g.lineTo(Math.cos(a - .05) * len, Math.sin(a - .05) * len); g.lineTo(Math.cos(a + .05) * len, Math.sin(a + .05) * len); g.fill();
    }
    g.restore();
    g.save(); cam(g, v, .15);
    [[300, 170, 1], [1480, 120, .8], [980, 260, .55]].forEach(([x, y, s], i) => cloud(g, x + Math.sin(t * .08 + i) * 30, y, s, opt.clouds == null ? .95 : opt.clouds));
    g.restore();
  }
  // three hills, far to near
  g.save(); cam(g, v, .35); g.fillStyle = P.far; g.fill(H1); g.strokeStyle = P.farLine; g.lineWidth = 4; g.stroke(H1); g.restore();
  g.save(); cam(g, v, .6);
  g.fillStyle = P.mid; g.fill(H2); g.strokeStyle = P.midLine; g.lineWidth = 4; g.stroke(H2);
  (A == null ? [[-160, 760, 380], [1780, 770, 420]] : [[960 + (A - 960) * .6 - 330, 762, 320], [960 + (A - 960) * .6 + 350, 768, 340]]).forEach(([x, y, w]) => pad(g, x, y, w, P));
  g.restore();
  g.save(); cam(g, v, 1);
  const ng = g.createLinearGradient(0, 780, 0, 1300); ng.addColorStop(0, P.near[0]); ng.addColorStop(1, P.near[1]);
  g.fillStyle = ng; g.fill(H3); g.strokeStyle = P.nearLine; g.lineWidth = 4; g.stroke(H3);
  (A == null ? [[260, 845, 330], [1580, 850, 360]] : [[A - 340, 846, 300], [A + 380, 852, 320]]).forEach(([x, y, w]) => pad(g, x, y, w, P));
  const r = rng('tufts'); for (let i = 0; i < 26; i++) tuft(g, -600 + r() * 3100, 830 + r() * 220, .8 + r() * .7, P.tuft);
  // the ground lines: long soft contours across the plain
  g.strokeStyle = hex(P.nearLine, .55); g.lineWidth = 3;
  [[930, .02], [1010, .015]].forEach(([y, f], i) => { g.beginPath(); for (let x = -900; x <= 2900; x += 40) { const yy = y + Math.sin(x * .002 + i * 2) * 18; x === -900 ? g.moveTo(x, yy) : g.lineTo(x, yy); } g.stroke(); });
  g.restore();
  if (opt.cells !== false) {
    g.save(); cam(g, v, 1.25);
    // fat cells: glossy golden spheres in the corners (lilac by night)
    const night = look === 'night', col = night ? '#9b84d6' : '#f4c236', back = night ? '#8e78c8' : '#f7cf52';
    const sh = night ? '#3a2a6a' : '#b0560a', ln = night ? '#2a1d55' : '#6b3505';
    if (v.portrait) {     // 9:16: in the bottom corners of what the camera sees
      const e = edges(v, 1.25), s = 1.15 / Math.sqrt(e.z);
      cells(g, e.l + 40 / e.z, e.b + 10 / e.z, s, col, 'cl1', sh, ln); cells(g, e.r - 30 / e.z, e.b + 20 / e.z, s * 1.08, col, 'cl2', sh, ln);
      if (opt.cellsBack !== false) { cells(g, e.l + 70 / e.z, 885, s * .55, back, 'cl3', sh, ln); cells(g, e.r - 80 / e.z, 888, s * .5, back, 'cl4', sh, ln); }
    } else {
      cells(g, -70, 1080, 1.25, col, 'cl1', sh, ln); cells(g, 1990, 1090, 1.35, col, 'cl2', sh, ln);
      if (opt.cellsBack !== false) { cells(g, 120, 880, .7, back, 'cl3', sh, ln); cells(g, 1830, 885, .65, back, 'cl4', sh, ln); }
    }
    g.restore();
  }
}

// floating motes in the air: little dots and sparkles drifting slowly (screen space)
export function motes(g, v, t, look = 'day', n = 34) {
  const r = rng('motes'); const { W, H, u } = v;
  for (let i = 0; i < n; i++) {
    const sp = 18 + r() * 30, x0 = r() * W, y0 = r() * H, ph = r() * 6, kind = r();
    const y = ((y0 + t * sp * u) % (H + 40)) - 20, x = x0 + Math.sin(t * .6 + ph) * 24 * u;
    const a = .35 + .4 * Math.sin(t * 1.3 + ph) ** 2;
    if (kind < .45) { g.fillStyle = hex(look === 'night' ? '#d9d2ff' : '#ffffff', a * .8); g.beginPath(); g.arc(x, y, (2 + r() * 3) * u, 0, TAU); g.fill(); }
    else {   // a little golden fleck tumbling down: an orange edge round a yellow core
      g.save(); g.translate(x, y); g.rotate(t * (.5 + kind) + ph); g.lineCap = 'round'; const s = (8 + r() * 8) * u, al = .55 + .4 * a;
      g.strokeStyle = hex(look === 'night' ? '#c9a84a' : '#e39a1c', al); g.lineWidth = 6 * u; g.beginPath(); g.moveTo(0, -s); g.lineTo(0, s); g.stroke();
      g.strokeStyle = hex(look === 'night' ? '#fff2b0' : '#ffd95a', al); g.lineWidth = 3 * u; g.beginPath(); g.moveTo(0, -s + 1.5 * u); g.lineTo(0, s - 1.5 * u); g.stroke(); g.restore(); }
  }
}

// —— inside a blood vessel: red blood cells drift past in layers ——
function rbc(g, x, y, r, tilt, a = 1) {
  g.save(); g.translate(x, y); g.rotate(tilt); g.scale(1, .62); g.globalAlpha *= a;
  const gr = g.createRadialGradient(-r * .3, -r * .3, r * .1, 0, 0, r); gr.addColorStop(0, '#ff8a8f'); gr.addColorStop(.6, '#e8434f'); gr.addColorStop(1, '#b8243a');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.fillStyle = hex('#a81c34', .55); g.beginPath(); g.ellipse(0, 0, r * .52, r * .48, 0, 0, TAU); g.fill();
  g.strokeStyle = hex('#ffb0b0', .6); g.lineWidth = r * .08; g.beginPath(); g.arc(0, 0, r * .75, Math.PI * 1.05, Math.PI * 1.6); g.stroke();
  g.strokeStyle = '#8e1a31'; g.lineWidth = r * .07; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
  g.restore();
}
export function vessel(g, v, t, opt = {}) {
  const { W, H } = v;
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#d9485c'); bg.addColorStop(.5, '#c23049'); bg.addColorStop(1, '#93183a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const flow = opt.flow == null ? 1 : opt.flow;
  g.save(); cam(g, v, .3);
  const r = rng('rbc-far'); for (let i = 0; i < 26; i++) { const x = ((r() * 3200 + t * 60 * flow) % 3200) - 640, y = 200 + r() * 700; rbc(g, x, y, 26 + r() * 16, r() * 3, .45); }
  g.restore();
  // the vessel wall, top and bottom
  g.save(); cam(g, v, .7);
  const wall = (y0, dir) => { const p = new Path2D(); p.moveTo(-1500, y0 - dir * 600); for (let x = -1500; x <= 3500; x += 30) p.lineTo(x, y0 + Math.sin(x * .004) * 22 + Math.sin(x * .011) * 8); p.lineTo(3500, y0 - dir * 600); p.closePath(); return p; };
  const top = wall(170, 1); const tg = g.createLinearGradient(0, -300, 0, 200); tg.addColorStop(0, '#a3203d'); tg.addColorStop(1, '#e9687a');
  g.fillStyle = tg; g.fill(top); g.strokeStyle = '#ffadb4'; g.lineWidth = 6; g.stroke(top);
  const rr = rng('wall'); g.fillStyle = hex('#ffffff', .12); for (let i = 0; i < 40; i++) { g.beginPath(); g.ellipse(-1200 + rr() * 4500, 60 + rr() * 90, 26 + rr() * 30, 9, 0, 0, TAU); g.fill(); }
  const bot = wall(990, -1); const bgr = g.createLinearGradient(0, 960, 0, 1400); bgr.addColorStop(0, '#c4344d'); bgr.addColorStop(1, '#7c1230');
  g.fillStyle = bgr; g.fill(bot); g.strokeStyle = hex('#ff9aa5', .8); g.lineWidth = 5; g.stroke(bot);
  g.restore();
  g.save(); cam(g, v, 1);
  const r2 = rng('rbc-mid'); for (let i = 0; i < 14; i++) { const x = ((r2() * 3400 + t * 140 * flow) % 3400) - 700, y = 260 + r2() * 640; rbc(g, x, y, 44 + r2() * 16, Math.sin(t * .7 + i) * .5 + r2() * 3, .95); }
  g.restore();
}
export function vesselFront(g, v, t, opt = {}) {    // a few big cells sweeping close past the lens
  const flow = opt.flow == null ? 1 : opt.flow;
  g.save(); cam(g, v, 1.6); const r = rng('rbc-near');
  for (let i = 0; i < 3; i++) { const x = ((r() * 5000 + t * 300 * flow) % 5000) - 1200, y = r() < .5 ? 40 + r() * 160 : 960 + r() * 140; rbc(g, x, y, 120 + r() * 40, r() * 3 + t * .3, .8); }
  g.restore();
}

// —— the card stage: lavender, nothing else ——
export function stage(g, v) {
  const { W, H } = v; const gr = g.createRadialGradient(W / 2, H * .45, 40, W / 2, H / 2, W * .75);
  gr.addColorStop(0, '#f6f5ff'); gr.addColorStop(1, '#d9dbf3'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
}
