// Gym Mannequin Program · style demo. A grey training mannequin works through a run of exercises in a dark gym,
// the working muscles glowing, each move named on screen with its sets and reps. Everything that changes from
// film to film is in film.js.
import * as THREE from 'three';
import { makePost } from '/core/three/post.js';
import { clamp, seg, ss } from '/core/lib.js';
import { makeMannequin } from '/core/three/fitness/mannequin.js';
import { loadBody } from '/core/three/fitness/body.js';
import { MOVES, movePose, blendPose, liftAt, STAND, from } from '/core/three/fitness/motions.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { dumbbell } from '/core/three/fitness/equipment.js';
import { blenderHooks } from '/core/three/fitness/blender.js';
import { makeGym } from './gym.js';
import { FILM } from './film.js';

const QS = new URLSearchParams(location.search);
// the on-screen text is drawn with these fonts: wait for them first
await Promise.all(['650 64px "Inter Tight"', '400 64px "Instrument Serif"'].map(f => document.fonts.load(f)));
const W = innerWidth, H = innerHeight, SS = +(QS.get('ss') || 2);

// —— renderer, scene, camera ——
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(SS); renderer.setSize(W, H);
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = +(QS.get('exp') || .9);   // keeps the orange and the glow saturated
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('stage').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, W / H, .1, 60);
const post = makePost(renderer, scene, camera, W, H, { ssaa: 1, ao: QS.get('ao') !== '0', aoRadius: .22, aoAmt: .7 });
post.dof.aper = .55;   // in focus on the figure; the wall behind just soft
post.bloom.strength = .18; post.bloom.threshold = .95; post.bloom.radius = .5;
post.vig.uniforms.amt.value = .34; post.vig.uniforms.contrast.value = .08; post.vig.uniforms.sat.value = 1.04;

const gym = makeGym(scene, renderer, FILM.set, FILM.accent);
// the realistic MakeHuman body (core/assets/fitness); ?fig=tubes shows the code-built mannequin instead
const fig = QS.get('fig') === 'tubes' ? makeMannequin(FILM.figure) : await loadBody({ ...FILM.figure, ...(QS.has('def') ? { definition: +QS.get('def') } : {}) });   // ?def=0..2 (checking)
scene.add(fig.root);
const kit = [dumbbell({ kg: FILM.figure.kg ?? 6 }), dumbbell({ kg: FILM.figure.kg ?? 6 })];
fig.j.handL.add(kit[0]); fig.j.handR.add(kit[1]);

// —— the timeline: one exercise after another ——
const BLEND = .45;
let t0 = .2;
const SEGS = FILM.exercises.map(e => { const s = { ...e, m: MOVES[e.move], t0, t1: t0 + e.sec }; t0 = s.t1; return s; });
const WORK_END = t0;
const DUR = +(QS.get('dur') || (WORK_END + .3));

// —— the sound's cues, for audio.py (core/render/events.mjs reads window.EV): the film's sound settings, each move's
// start (a whoosh), its tick landing (a click), the top and bottom of every rep (the dumbbells' soft clink) ——
const EV = [{ type: 'sound', t: 0, music: FILM.sound?.music !== false, sfx: FILM.sound?.sfx !== false, clinks: FILM.sound?.clinks !== false }];
for (const [i, s] of SEGS.entries()) {
  EV.push({ type: 'move', t: s.t0, i, sec: s.sec });
  if (FILM.thumbs !== false) EV.push({ type: 'tick', t: s.t0 + .45, i });   // hud(): the tick pops in from s.t0 + .35, fullest at + .55
  for (let n = 0; ; n++) {
    const top = s.t0 + (n + s.m.up) * s.m.rep, bottom = s.t0 + (n + 1) * s.m.rep;
    if (top < s.t1 - BLEND) EV.push({ type: 'top', t: top, i });
    if (bottom < s.t1 - BLEND) EV.push({ type: 'bottom', t: bottom, i }); else break;
  }
}
EV.push({ type: 'end', t: WORK_END });
window.EV = EV.sort((a, b) => a.t - b.t);

// —— the row of anatomy thumbnails along the top: one per exercise, a headless white torso with that move's muscles
// in the accent colour, seen from the front or from behind as the muscles face. Drawn once, here, by a second body in a
// small renderer of its own (with a transparent background), then laid over every frame by hud() ——
const BACK = new Set(['deltRear', 'triceps', 'upperBack', 'lats', 'traps', 'lowerBack', 'glutes', 'hamstrings', 'calves']);
const TW = Math.min(W * .15, W * .8 / Math.max(1, SEGS.length)), TH = TW / .8;
const thumbs = FILM.thumbs === false || QS.get('thumbs') === '0' ? [] : await makeThumbs();   // ?thumbs=0 leaves them out (checking)
async function makeThumbs() {
  const tr = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  tr.setPixelRatio(SS); tr.setSize(TW, TH); tr.setClearColor(0x000000, 0);
  tr.toneMapping = renderer.toneMapping; tr.toneMappingExposure = 1; tr.localClippingEnabled = true;
  const ts = new THREE.Scene();
  ts.environment = new THREE.PMREMGenerator(tr).fromScene(new RoomEnvironment(), .04).texture; ts.environmentIntensity = .5;
  ts.add(new THREE.HemisphereLight('#ffffff', '#6d737c', 1.15));
  const key = new THREE.DirectionalLight('#ffffff', 2.6); ts.add(key);
  // an anatomy chart's figure: white, the lines between the muscles drawn deeper than on the film's own figure
  const tf = await loadBody({ ...FILM.figure, skin: '#d9dde2', cloth: '#eef0f3', highlight: FILM.accent, definition: 1.5 });
  const tu = tf.skin.userData;
  tu.uFiber.value = .1; tu.uGlow.value = .45; tu.uGlowOver.value = 1; tu.uCavity.value = .6;
  tf.skin.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), tf.rest.neck01.y + .02)];   // no head
  tf.setPose(from(STAND, { shoulder: [2, 15, 0], elbow: 14 }));
  ts.add(tf.root);
  const cam = new THREE.PerspectiveCamera(20, TW / TH, .1, 20), mid = (tf.rest.neck01.y + tf.rest.upperleg01_L.y) / 2 - .06;
  const out = [];
  for (const s of SEGS) {
    const mus = s.muscles || s.m.muscles; let f = 0, b = 0;
    for (const [m, v] of Object.entries(mus)) BACK.has(m) ? (b += v) : (f += v);
    const z = b > f ? -1 : 1;
    // only the muscles a move is for (strength from about half up), each in full, as an anatomy chart marks them
    tf.setMuscles(Object.fromEntries(Object.entries(mus).map(([m, v]) => [m, v >= .55 ? 1 : 0])));
    cam.position.set(0, mid + .05, 2.15 * z); cam.lookAt(0, mid, 0);
    key.position.set(-1.2 * z, mid + 2.5, 3 * z);
    tr.clear(); tr.render(ts, cam);
    const c = document.createElement('canvas'); c.width = tr.domElement.width; c.height = tr.domElement.height;
    c.getContext('2d').drawImage(tr.domElement, 0, 0);
    out.push(c);
  }
  tr.dispose(); tr.forceContextLoss();
  return out;
}

// how far the figure turns to show a move (the film's own turn, else the move's view, else facing the camera)
const turnOf = s => s.turn ?? s.m.view ?? 0;
function poseAt(t) {
  let i = SEGS.findIndex(s => t < s.t1); if (i < 0) i = SEGS.length - 1;
  const s = SEGS[i];
  const local = Math.max(0, t - s.t0);
  let p = movePose(s.m, local), mus = scaleMuscles(s.muscles || s.m.muscles, .72 + .28 * liftAt(s.m, local)), turn = turnOf(s);
  const next = SEGS[i + 1];
  if (next && t > s.t1 - BLEND) {
    const k = ss(seg(t, s.t1 - BLEND, s.t1));
    p = blendPose(p, movePose(next.m, 0), k);
    mus = mixMuscles(mus, scaleMuscles(next.muscles || next.m.muscles, .72), k);
    turn += (turnOf(next) - turn) * k;
  }
  return { p, mus, turn, s };
}
const scaleMuscles = (m, k) => Object.fromEntries(Object.entries(m).map(([n, v]) => [n, v * k]));
function mixMuscles(a, b, k) {
  const out = {};
  for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) out[n] = (a[n] || 0) * (1 - k) + (b[n] || 0) * k;
  return out;
}

// —— 2D overlay: the move's name and its sets × reps ——
const ov = document.getElementById('ov');
ov.width = W * SS; ov.height = H * SS; ov.style.width = W + 'px'; ov.style.height = H + 'px';
const g = ov.getContext('2d'); g.scale(SS, SS);
const TICK = FILM.tick || '#2fbf71';
function hud(t) {
  g.clearRect(0, 0, W, H);
  // the anatomy thumbnails, and a tick under the one being worked (it pops in, then goes with its move)
  thumbs.forEach((img, i) => {
    const x = W / 2 + (i - (thumbs.length - 1) / 2) * TW * 1.12, y = H * .07;
    g.drawImage(img, x - TW / 2, y, TW, TH);
    const s = SEGS[i], a = ss(seg(t, s.t0 + .35, s.t0 + .55)) * (1 - ss(seg(t, s.t1 - .25, s.t1 - .05)));
    if (a <= 0) return;
    const r = W * .016 * (1 + .25 * Math.sin(Math.PI * Math.min(1, seg(t, s.t0 + .35, s.t0 + .75)))), cy = y + TH + W * .028;
    g.save(); g.globalAlpha = a;
    g.fillStyle = TICK; g.beginPath(); g.arc(x, cy, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = r * .26; g.lineCap = g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x - r * .45, cy + r * .02); g.lineTo(x - r * .1, cy + r * .36); g.lineTo(x + r * .48, cy - r * .32); g.stroke();
    g.restore();
  });
  for (const s of SEGS) {
    // one title at a time: the old one is gone before the next comes in
    const a = ss(seg(t, s.t0 + .02, s.t0 + .3)) * (1 - ss(seg(t, s.t1 - .3, s.t1 - .02)));
    if (a <= 0) continue;
    const rise = (1 - a) * H * .006;
    g.save(); g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = W * .012;
    g.fillStyle = FILM.text.color; g.font = `650 ${W * .043}px "Inter Tight"`;
    g.fillText(s.name, W / 2, H * .262 + rise);
    g.fillStyle = FILM.text.sub; g.font = `500 ${W * .031}px "Inter Tight"`;
    g.fillText(s.sets, W / 2, H * .262 + W * .046 + rise);
    g.restore();
  }
}

// —— each frame: update(t) poses the figure and the camera; render(t) draws it and the overlay ——
// (?hud=only draws the overlay alone on a transparent page: the Blender render lays it over its own frames)
const HUD_ONLY = QS.get('hud') === 'only';
if (HUD_ONLY) { renderer.domElement.style.display = 'none'; document.documentElement.style.background = document.body.style.background = 'transparent'; }
function update(t) {
  const { p, mus, turn } = poseAt(t);
  fig.setPose(p); fig.setMuscles(QS.get('mus') ? Object.fromEntries(QS.get('mus').split(',').map(m => [m, 1])) : mus);   // ?mus=triceps,biceps (checking)
  fig.root.rotation.y = turn * Math.PI / 180;
  const z = 5.1 - .18 * clamp(t / DUR, 0, 1);
  camera.position.set(Math.sin(t * .31) * .04, 1.2, z); camera.lookAt(0, 1.27, 0);
  if (QS.get('cam') === 'close') { camera.position.set(.15, 1.3, 2.3); camera.lookAt(0, 1.15, 0); }
  if (QS.get('cam') === 'side') { camera.position.set(3.4, 1.2, 1.2); camera.lookAt(0, 1.0, 0); }
  if (/,/.test(QS.get('cam') || '')) { const c = QS.get('cam').split(',').map(Number); camera.position.set(c[0], c[1], c[2]); camera.lookAt(c[3], c[4], c[5]); }   // ?cam=x,y,z,lookx,looky,lookz (checking)
  post.dof.focus = camera.position.distanceTo(fig.root.position) - .1;
}
window.render = t => {
  update(t);
  if (!HUD_ONLY) post.composer.render();
  hud(t);
};
// the same film for Blender (core/three/fitness/blender/render.sh): the set, the figure, and each frame's pose
window.BLENDER = blenderHooks({ set: gym.group, scene, fig, camera, renderer, props: { dumbbellL: kit[0], dumbbellR: kit[1] }, update,
  extra: () => ({ focus: post.dof.focus }), tune: FILM.blender });
window.DUR = DUR;
document.fonts.ready.then(() => { window.READY = true; });
