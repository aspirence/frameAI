// The player: loads the film, times every scene by its voice and its reading time, and draws any moment of it.
// ?film=other.js plays another film file; without vo/dur.json (no voice made yet) the spoken lines are timed by their length.
import * as K from './ink.js';
import { MAKE, X, F, B, C } from './scenes.js';
const { W, H, u, clamp, lerp, sstep, outCubic, inOut } = K;
const { FILM } = await import('./' + (new URLSearchParams(location.search).get('film') || 'film.js'));
const cv = document.getElementById('c'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
const json = (f, or) => fetch(f).then(r => r.ok ? r.json() : or).catch(() => or), FPS = 24, snap = t => Math.ceil(t * FPS - 1e-6) / FPS;

// —— what the film needs ——
const S = FILM.scenes, has = k => [...new Set(S.map(s => s[k]).filter(Boolean))], dir = FILM.vo || 'vo';
const [lines, durs, docs, map] = await Promise.all([json(dir + '/lines.json', []), json(dir + '/dur.json', {}), has('doc').length ? json('assets/docs.json', {}) : {}, S.some(s => s.type === 'map') ? json('assets/india.json') : null, ...Object.values(F).map(f => document.fonts.load(f(40), 'भोपाल ABC 123'))]);
await Promise.all([...has('photo'), ...has('doc')].map(async n => { X.img[n] = await K.load(`photos/${n}.jpg`); })); X.doc = docs; X.folio = FILM.folio;
if (map) {   // the whole of India, or no film: a map that leaves out Jammu & Kashmir, Ladakh or Arunachal Pradesh is an offence to publish in India
  const out = Object.entries(map.must).filter(([, p]) => !K.inside(p, map.india)).map(([n]) => n); if (out.length || Object.keys(map.must).length < 10) throw new Error('india.json is not the Government of India\'s map, outside it: ' + (out.join(', ') || 'places missing') + '. Run tools/map.py again');
  X.map = { ...map, credit: 'नक्शा: Natural Earth (भारत सरकार की सीमा के अनुसार)' };
}

// —— timing ——
const GAP = .08, read = s => Math.max(1.5, [...s].filter(c => !/\s/.test(c)).length / 15 + 1.5), VO = {}, EV = [];   // read(): the seconds core/render/readcheck.mjs asks for
const IN = { cut: [0, 0], turn: [0, .42], lay: [0, .46], tear: [0, .62], dive: [.44, .04] }, OFF = .9;   // seconds a change of scene takes before and after the cut; OFF: the part of the first that the old page's words are already fading
let t0 = 0, free = FILM.lead ?? .14;
S.forEach((s, i) => {
  const say = [].concat(s.say || []); s.t0 = t0; s.into = i ? s.into || 'turn' : 'cut'; if (!MAKE[s.type]) throw new Error('no template called ' + s.type);
  for (const id of say) { const L = lines.find(l => l.id === id); if (!L && !durs[id]) throw new Error(`no line ${id} in ${dir}/lines.json`); VO[id] = { t: Math.max(free, t0 + (s.wait ?? .06)), d: durs[id] || L.text.length / 13 }; free = VO[id].t + VO[id].d + GAP; EV.push({ t: VO[id].t, type: 'vo', id }); }
  const cue = x => { if (typeof x !== 'string') return x; const [id, k] = x.split(':'), v = VO[id]; if (!v) throw new Error(`${s.type}: "${x}" names a line that hasn't been spoken yet`); return Math.max(0, v.t + v.d * (+k || 0) - t0); };
  s.m = MAKE[s.type](s, cue); for (const x of s.m.texts) x.at = Math.max(x.at, IN[s.into][1] * .84);   // not readable until the page before is off it
  const v = VO[say.at(-1)], next = S[i + 1], lost = next ? IN[next.into || 'turn'][0] * OFF : 0;
  const voice = v ? v.t + v.d * (1 - (s.over || 0)) + (s.over ? 0 : GAP) + (s.hold || 0) - t0 : 0, words = Math.max(0, ...s.m.texts.filter(x => !x.pass && !x.carry).map(x => x.at + 1 / 12 + read(x.text) + lost));
  s.len = snap(Math.max(voice + (next ? 0 : FILM.tail ?? .5), words, s.min || 1.5)); s.slow = words > voice + .05 ? words - voice : 0; t0 += s.len;
  EV.push({ t: s.t0, type: 'scene', kind: s.type, d: s.len }); if (i) EV.push({ t: s.t0 - IN[s.into][0], type: s.into, d: IN[s.into][0] + IN[s.into][1] }); for (const e of s.m.ev || []) EV.push({ ...e, t: s.t0 + e.t });
});
window.DUR = snap(Math.max(t0, free - GAP + (FILM.tail ?? .5))); S.at(-1).len += window.DUR - t0; window.EV = EV.sort((a, b) => a.t - b.t); window.VO = VO; window.SCENES = S.map(s => ({ type: s.type, t: +s.t0.toFixed(3), len: +s.len.toFixed(3), waits: +s.slow.toFixed(2) }));

// —— drawing ——  each scene under its camera: a slow push towards one point, and a small knock when something lands
const LIGHT = K.mk(W, H), lq = LIGHT.getContext('2d'), G = lq.createRadialGradient(W * .46, H * .4, Math.min(W, H) * .42, W * .5, H * .5, Math.hypot(W, H) * .56); G.addColorStop(0, 'rgba(70,48,20,0)'); G.addColorStop(1, 'rgba(70,48,20,.26)'); lq.fillStyle = G; lq.fillRect(0, 0, W, H);
function cam(s, t) {
  const z = s.m.zoom || { x: W / 2, y: H / 2, k: 0 }; let dy = 0;
  for (const e of s.m.ev || []) if (/land|stamp|hit/.test(e.type) && t > e.t + .12) dy += u(e.type === 'hit' ? 7 : 2.6 * e.v) * Math.exp(-(t - e.t - .12) / .05);
  return { x: z.x, y: z.y, dy, s: 1 + z.k * t / s.len };
}
function scene(q, s, t, e) { const c = cam(s, t); q.save(); q.translate(c.x, c.y + c.dy); q.scale(c.s, c.s); q.translate(-c.x, -c.y); s.m.draw(q, t, s.len, e); q.restore(); }
// a whole page as a loose sheet, moved by (x, y) and turned: its edges throw a soft shadow on what lies under it
function sheet(q, s, t, x, y, rot, z = 1) {
  const r = u(70), [x0, y0, x1, y1] = [-B, -B, W + B, H + B], band = (ax, ay, bx, by, ...f) => { const l = q.createLinearGradient(ax, ay, bx, by); l.addColorStop(0, 'rgba(30,20,8,.34)'); l.addColorStop(1, 'rgba(30,20,8,0)'); q.fillStyle = l; q.fillRect(...f); };
  q.save(); q.translate(W / 2 + x, H / 2 + y); q.rotate(rot); q.scale(z, z); q.translate(-W / 2, -H / 2);
  band(x1, 0, x1 + r, 0, x1, y0, r, y1 - y0); band(x0, 0, x0 - r, 0, x0 - r, y0, r, y1 - y0); band(0, y1, 0, y1 + r, x0, y1, x1 - x0, r); band(0, y0, 0, y0 - r, x0, y0 - r, x1 - x0, r);
  q.beginPath(); q.rect(x0, y0, x1 - x0, y1 - y0); q.clip(); scene(q, s, t); q.restore();
}
// the changes of scene: from a (at its time ta) to b (tb), k = 0 to 1
let LENS;
const GO = {
  turn(a, b, ta, tb, k) { scene(g, b, tb); const e = k * k * (2.4 - 1.4 * k); sheet(g, a, ta, -e * (W + 2.6 * B), -e * H * .05, -e * .07, 1 + .03 * Math.sin(Math.PI * k)); },
  lay(a, b, ta, tb, k) { scene(g, a, ta); const e = 1 - outCubic(k); sheet(g, b, tb, e * W * .12, e * (H + 2.6 * B), e * .09); },
  tear(a, b, ta, tb, k) {   // it opens from the top, then the halves come away
    scene(g, b, tb); const cut = K.rip(W * .56, -B, W * .45, H + B, u(9), 7), open = sstep(0, .5, k), go = K.inCubic((k - .22) / .78);
    for (const d of [-1, 1]) {
      const half = o => [...cut.map(([x, y]) => [x + o, y]), ...(d < 0 ? [[-B, H + B], [-B, -B]] : [[W + B, H + B], [W + B, -B]])];
      g.save(); g.translate(W / 2 + d * go * (W * .62 + B), H + B + go * H * .1); g.rotate(d * (open * .055 + go * .2)); g.translate(-W / 2, -H - B);
      g.save(); g.shadowColor = 'rgba(30,20,8,.5)'; g.shadowBlur = u(46); g.shadowOffsetY = u(12); K.path(g, half(d < 0 ? u(13) : 0)); g.fillStyle = C.core; g.fill(); g.restore(); K.path(g, half(0)); g.clip(); scene(g, a, ta); g.restore();
    }
  },
  dive(a, b, ta, tb, k) {   // the map rushes up, and the next picture is inside its ring
    const h = a.m.hole(k, ta, a.len), c = cam(a, ta), z = 1 + .5 * (1 - k) ** 1.5, hx = c.x + (h.x - c.x) * c.s, hy = c.y + (h.y - c.y) * c.s; scene(g, a, ta, k); LENS ||= K.mk(W, H); scene(LENS.getContext('2d'), b, tb);
    g.save(); g.beginPath(); g.ellipse(hx, hy, h.rx * c.s, h.ry * c.s, 0, 0, 7); g.clip(); g.globalAlpha = clamp((k - .1) * 3.4); g.translate(hx, hy); g.scale(z, z); g.translate(-W / 2, -H / 2); g.drawImage(LENS, 0, 0); g.restore();
  },
};
window.render = t => {
  t = clamp(t, 0, window.DUR - 1e-4); let i = S.length - 1; while (i && t < S[i].t0 - 1e-6) i--; const s = S[i], n = S[i + 1], p = S[i - 1], x = t - s.t0; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
  const go = (a, b) => { const [pre, post] = IN[b.into], k = (t - b.t0 + pre) / (pre + post); if (!(pre + post) || k < -1e-6 || k >= 1) return false; GO[b.into](a, b, t - a.t0, Math.max(0, t - b.t0), clamp(k)); return true; };
  if (!(p && go(p, s)) && !(n && go(s, n))) scene(g, s, x); g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(LIGHT, 0, 0); g.restore();
};
// what can be read at t, and where (core/render/readcheck.mjs)
window.TEXTS = t => {
  let i = S.length - 1; while (i && t < S[i].t0 - 1e-6) i--; const s = S[i], x = t - s.t0, c = cam(s, x), n = S[i + 1]; if (n && x > s.len - IN[n.into][0] * OFF) return [];
  return s.m.texts.filter(o => x >= (o.at && o.at + 1 / 24)).map(o => { const [x0, y0, x1, y1] = o.box, f = s.m.zoom ? (a, b) => b + (a - b) * c.s : a => a; return { id: /^n:/.test(o.id) ? o.id : i + o.id, text: o.text, pass: o.pass, x0: f(x0, c.x), y0: f(y0, c.y), x1: f(x1, c.x), y1: f(y1, c.y) }; });
};
window.render(0); window.READY = true;
