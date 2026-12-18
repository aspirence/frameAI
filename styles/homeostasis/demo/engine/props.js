// Props: small things the cast holds (a pizza slice, a coffee) or that drift through a shot (sugar cubes).
// Each is drawn centred on (0, 0) in reference units, about 90 across, in the cast's ink and soft shading.
import { TAU, rng, hex } from './util.js';
import { INK } from './cast.js';

function shaded(g, p, light, base, dark, box) {   // fill a path with a soft top-left light, then ink it
  const gr = g.createLinearGradient(box[0], box[1], box[2], box[3]);
  gr.addColorStop(0, light); gr.addColorStop(.5, base); gr.addColorStop(1, dark);
  g.fillStyle = gr; g.fill(p); g.strokeStyle = INK; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke(p);
}

const PROPS = {
  pizza(g) {      // a slice, crust up, tip down
    const p = new Path2D(); p.moveTo(-46, -34); p.quadraticCurveTo(0, -52, 46, -34); p.lineTo(4, 56); p.quadraticCurveTo(0, 60, -4, 56); p.closePath();
    shaded(g, p, '#ffe48a', '#ffcd4f', '#f0a93a', [-40, -40, 30, 60]);
    g.save(); g.clip(p);
    g.fillStyle = '#f4b347'; [[-16, 18, 7], [14, 4, 6], [-4, 40, 5]].forEach(([x, y, r]) => { g.beginPath(); g.ellipse(x, y, r * 1.6, r, .4, 0, TAU); g.fill(); });   // melted cheese
    [[-18, -10, 11], [16, -16, 10], [4, 22, 9]].forEach(([x, y, r]) => {
      g.fillStyle = '#e2474b'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = hex('#8f1f39', .8); g.lineWidth = 3; g.stroke();
      g.fillStyle = hex('#ffffff', .45); g.beginPath(); g.arc(x - r * .35, y - r * .35, r * .3, 0, TAU); g.fill();
    });
    g.restore();
    const c = new Path2D(); c.moveTo(-52, -32); c.quadraticCurveTo(0, -58, 52, -32); c.quadraticCurveTo(54, -20, 44, -20); c.quadraticCurveTo(0, -40, -44, -20); c.quadraticCurveTo(-54, -20, -52, -32); c.closePath();
    shaded(g, c, '#f2b766', '#e0923e', '#c2702a', [0, -52, 0, -20]);
  },
  coffee(g) {     // a takeaway cup with a lid, a sleeve and steam
    const cup = new Path2D(); cup.moveTo(-34, -40); cup.lineTo(34, -40); cup.lineTo(26, 52); cup.quadraticCurveTo(0, 58, -26, 52); cup.closePath();
    shaded(g, cup, '#ffffff', '#f4eef6', '#d9cde3', [-30, -40, 30, 50]);
    const sl = new Path2D(); sl.moveTo(-31, -6); sl.lineTo(31, -6); sl.lineTo(28, 26); sl.lineTo(-28, 26); sl.closePath();
    shaded(g, sl, '#d99a5c', '#b8743a', '#965a2a', [0, -6, 0, 26]);
    const lid = new Path2D(); lid.roundRect(-40, -56, 80, 18, 8); shaded(g, lid, '#7a5a4a', '#5a3d30', '#40281f', [0, -56, 0, -38]);
    g.strokeStyle = hex('#ffffff', .8); g.lineWidth = 5; g.lineCap = 'round';
    for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(i * 16, -66); g.bezierCurveTo(i * 16 - 10, -80, i * 16 + 10, -90, i * 16, -104); g.stroke(); }
  },
  cookie(g) {
    const r = rng('cookie'), p = new Path2D(); for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU, rr = 44 + (r() - .5) * 5; i ? p.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : p.moveTo(rr, 0); } p.closePath();
    shaded(g, p, '#f3c27a', '#e0a35a', '#b9773a', [-40, -40, 40, 40]);
    g.fillStyle = '#5a3326'; [[-16, -14, 7], [14, -20, 6], [18, 10, 7], [-10, 18, 6], [0, -2, 5], [-26, 4, 4]].forEach(([x, y, rr]) => { g.beginPath(); g.ellipse(x, y, rr, rr * .8, .5, 0, TAU); g.fill(); });
  },
  cube(g) {       // a sugar cube: a white block with a lit top and a shaded side
    const f = new Path2D(); f.roundRect(-30, -22, 52, 52, 8); shaded(g, f, '#ffffff', '#f6f2fb', '#dcd3ea', [-30, -22, 22, 30]);
    const top = new Path2D(); top.moveTo(-30, -22); top.lineTo(-14, -38); top.lineTo(38, -38); top.lineTo(22, -22); top.closePath(); shaded(g, top, '#ffffff', '#ffffff', '#efe9f7', [0, -38, 0, -22]);
    const side = new Path2D(); side.moveTo(22, -22); side.lineTo(38, -38); side.lineTo(38, 14); side.lineTo(22, 30); side.closePath(); shaded(g, side, '#e4dcef', '#d6cbe6', '#c4b6d9', [22, 0, 38, 0]);
    g.fillStyle = hex('#c9bddc', .8); [[-14, -4], [6, 10], [-8, 16], [10, -10]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 2.5, 0, TAU); g.fill(); });
  },
  apple(g) {
    const p = new Path2D(); p.moveTo(0, -30); p.bezierCurveTo(-30, -48, -58, -20, -50, 12); p.bezierCurveTo(-44, 44, -16, 56, 0, 46); p.bezierCurveTo(16, 56, 44, 44, 50, 12); p.bezierCurveTo(58, -20, 30, -48, 0, -30); p.closePath();
    shaded(g, p, '#ff8a8a', '#e8434f', '#b8243a', [-40, -40, 40, 50]);
    g.fillStyle = hex('#ffffff', .55); g.beginPath(); g.ellipse(-24, -16, 9, 5, -.7, 0, TAU); g.fill();
    g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -30); g.quadraticCurveTo(2, -46, 8, -54); g.stroke();
    const l = new Path2D(); l.moveTo(8, -46); l.quadraticCurveTo(26, -64, 42, -52); l.quadraticCurveTo(26, -36, 8, -46); l.closePath(); shaded(g, l, '#9fe07a', '#5fbf4a', '#3e9a38', [8, -60, 40, -40]);
  },
  water(g) {      // a glass of water
    const gl = new Path2D(); gl.moveTo(-32, -50); gl.lineTo(32, -50); gl.lineTo(24, 50); gl.lineTo(-24, 50); gl.closePath();
    g.fillStyle = hex('#ffffff', .55); g.fill(gl);
    const w = new Path2D(); w.moveTo(-28.5, -18); w.quadraticCurveTo(0, -10, 28.5, -18); w.lineTo(24, 50); w.lineTo(-24, 50); w.closePath();
    const gr = g.createLinearGradient(0, -18, 0, 50); gr.addColorStop(0, '#9fdcff'); gr.addColorStop(1, '#4fa6f0'); g.fillStyle = gr; g.fill(w);
    g.strokeStyle = INK; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke(gl);
    g.strokeStyle = hex('#ffffff', .85); g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(-18, -38); g.lineTo(-14, 36); g.stroke();
  },
};
export const propKinds = Object.keys(PROPS);

// one prop at (x, y), scale s, turned by rot; k (0..1) pops it in
export function drawProp(g, kind, x, y, s = 1, rot = 0, k = 1) {
  const f = PROPS[kind]; if (!f || k <= 0) return;
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s * k, s * k); f(g); g.restore();
}

// props drifting through a shot in screen space, slowly turning (like sugar cubes in the bloodstream)
export function drift(g, v, t, list) {
  for (const d of list) {
    const r = rng('drift-' + d.kind), n = d.n || 6;
    for (let i = 0; i < n; i++) {
      const depth = .55 + r() * .6, sp = (d.speed || 60) * depth, y0 = (d.band ? d.band[0] + r() * (d.band[1] - d.band[0]) : .15 + r() * .6) * v.H;
      const x = ((r() * (v.W + 300) + t * sp * v.u) % (v.W + 300)) - 150, y = y0 + Math.sin(t * 1.1 + i * 2) * 18 * v.u;
      drawProp(g, d.kind, x, y, (d.size || .55) * depth * v.u, Math.sin(t * .9 + i) * .6 + i, 1);
    }
  }
}
