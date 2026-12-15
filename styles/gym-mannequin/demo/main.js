// Workout Video Style · style demo. A real-looking muscular man (or a grey anatomical mannequin) works through a run of exercises, the muscles each
// one trains glowing, each named on screen with its sets and reps. Every exercise is its own shot (or two), at its own
// station: a bench, a cable tower, the power tower, a leg machine, a mat; the barbell, the cable and the machine's lever
// move with the body. What to show comes from film.js: a workout the exercise library picks for a part of the body
// ("chest", "legs and glutes", "full body") or a list of exercises (core/three/fitness/catalog.js).
import * as THREE from 'three';
import { makePost } from '/core/three/post.js';
import { clamp, seg, ss } from '/core/lib.js';
import { loadBody } from '/core/three/fitness/body.js';
import { MUSCLES } from '/core/three/fitness/mannequin.js';
import { MOVES, movePose, movePoseAt, liftAt, repOf, onFrame, STAND, from } from '/core/three/fitness/motions.js';
import { loadCatalog } from '/core/three/fitness/catalog.js';
import * as KIT from '/core/three/fitness/kit.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { blenderHooks } from '/core/three/fitness/blender.js';
import { makeGym, makeStudio } from './gym.js';
import { FILM } from './film.js';

const QS = new URLSearchParams(location.search);
// the on-screen text is drawn with this font: wait for it first (without it, the film still gets made, in another face)
await document.fonts.load('650 64px "Inter Tight"').catch(e => console.warn('fonts/InterTight-var.woff2:', e.message));
const W = innerWidth, H = innerHeight, SS = +(QS.get('ss') || 2);
const D2R = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// —— renderer, scene, camera ——
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(SS); renderer.setSize(W, H);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('stage').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FILM.camera?.fov ?? 30, W / H, .05, 60);
const post = makePost(renderer, scene, camera, W, H, { ssaa: 1, ao: QS.get('ao') !== '0', aoRadius: .22, aoAmt: .7 });
post.dof.aper = .55;   // in focus on the figure; the room behind just soft
post.bloom.strength = .18; post.bloom.threshold = .95; post.bloom.radius = .5;
post.vig.uniforms.amt.value = .34; post.vig.uniforms.contrast.value = .08; post.vig.uniforms.sat.value = 1.04;

// —— the room: the dark gym, or a light photo studio ——
const LOOK = QS.get('look') || FILM.set.look || 'gym';   // ?look=studio (checking)
const room = LOOK === 'studio' ? makeStudio(scene, renderer, FILM.set, FILM.accent) : makeGym(scene, renderer, FILM.set, FILM.accent);
if (LOOK === 'studio') { post.vig.uniforms.amt.value = .16; post.bloom.strength = .06; }
renderer.toneMappingExposure = +(QS.get('exp') || FILM.exposure || (LOOK === 'studio' ? .7 : .9));   // the light studio's lights are many and bright

// —— the figure, on a stage that turns so the camera (always in front of the room) sees each move from its angle ——
const figure = { ...FILM.figure, ...(QS.has('def') ? { definition: +QS.get('def') } : {}), ...(QS.has('sex') ? { sex: QS.get('sex') } : {}), ...(QS.has('figure') ? { look: QS.get('figure') } : {}), ...(QS.has('over') ? { glowOver: +QS.get('over') } : {}) };   // ?sex=male, ?figure=mannequin, ?def=0..3, ?over=1 (checking)
// the real-looking person (figure.look 'real'), where there is one: the man so far. The woman, and look 'mannequin', are the grey figure
const PERSON = { male: './assets/man/' }, REAL = figure.look !== 'mannequin' && PERSON[figure.sex === 'male' ? 'male' : 'female'];
const { look: _look, skinTone, hairColor, shoes, socks, ...grey } = figure, person = REAL ? { person: REAL, skinTone, hairColor, shoes, socks, shorts: { to: .6, ...figure.shorts }, cloth: figure.cloth || '#1b1c20' } : { cloth: figure.cloth || '#dd7430' };
const fig = await loadBody({ ...grey, ...person, glowOver: typeof figure.glowOver === 'number' ? figure.glowOver : 0 });   // 'auto': per exercise, below
const stage = new THREE.Group(); scene.add(stage); stage.add(fig.root);

// —— the workout: from the library (catalog.js), by focus or as a list ——
const cat = await loadCatalog();
const picked = QS.get('workout') ? cat.pick({ focus: QS.get('workout'), count: +(QS.get('n') || 5), equipment: QS.get('kit') })   // ?workout=chest&n=4&kit=dumbbell (checking)
  : QS.get('moves') ? QS.get('moves').split(',').map(m => resolve({ move: m }))                                                       // ?moves=benchPress,pushUp (checking)
  : FILM.exercises?.length ? FILM.exercises.map(resolve) : cat.pick(FILM.workout || {});
if (!picked.length) throw new Error('film.js: no exercises (FILM.workout picked none, and FILM.exercises is empty)');
/** One of FILM.exercises: { id } (the dataset's), { move } (motions.js) or { name } (words to look up), with any of
 * its settings (name, sets, sec, muscles, kit, attach, cam, cuts) changed. */
function resolve(x) {
  const e = x.id || (x.name && !x.move) ? cat.find(x.id || x.name)
    : cat.find(x.move) || (MOVES[x.move] && { id: null, move: x.move, title: MOVES[x.move].name, kit: MOVES[x.move].kit, attach: MOVES[x.move].attach, label: null, sets: '3 × 12' });
  if (!e || !e.move) throw new Error(`film.js: can't show "${x.id || x.name || x.move}": it isn't an exercise the mannequin can do (node core/three/fitness/tools/exercises.mjs --all lists them)`);
  return { ...e, ...x, move: x.move || e.move, title: x.name || e.title, kit: 'kit' in x ? x.kit : e.kit, attach: x.attach ?? e.attach };
}

// —— timing: each exercise a shot or two; a hard cut between them, as in a training reel ——
const CUTS = +(QS.get('cuts') || FILM.cuts || 1);
// every exercise lasts whole beats of the music (audio.py takes its tempo from them), so each cut lands on a beat: on the
// frame nearest it, so that every rep meets the same frames and Blender can use a pose's picture again
const BEAT = 60 / (FILM.sound?.bpm || 123), onBeat = x => Math.max(4, Math.round(x / BEAT)) * BEAT;
let clock = 0;   // the music's
const SEGS = picked.map((e, i) => {
  const m = MOVES[e.move];
  const beats = onBeat(e.sec ?? FILM.sec ?? clamp(m.rep * (m.alt ? 2 : 1.6) + .5, 3, 5.6)), t0 = onFrame(clock), t1 = onFrame(clock += beats);
  const s = { i, e, m, name: e.title, sets: e.sets || '3 × 12', label: e.label, muscles: e.muscles && !Array.isArray(e.muscles) ? e.muscles : m.muscles,
    kit: e.kit, attach: e.attach ?? m.attach, t0, t1, sec: t1 - t0, beats };
  // the muscles lit: the main movers (at 0.7 or more) in full, as a trainer would point to them; FILM.helpers: true lights
  // the helpers too, as strong as they help
  const main = Math.min(.7, Math.max(...Object.values(s.muscles)));
  s.lit = FILM.helpers ? s.muscles : Object.fromEntries(Object.entries(s.muscles).filter(([, v]) => v >= main).map(([m]) => [m, 1]));
  return s;
});
const WORK_END = SEGS.at(-1).t1;
const DUR = +(QS.get('dur') || WORK_END);

// —— the kit: a station for each exercise (built once, shown during its shot), the things that move with the body ——
const v1 = V(), v3 = V(), v4 = V(), m4 = new THREE.Matrix4();
const local = (o, out) => stage.worldToLocal(o.getWorldPosition(out));     // a joint's place in the stage's frame
const kneeMid = out => local(fig.bones.lowerleg01_L, v4).add(local(fig.bones.lowerleg01_R, out)).multiplyScalar(.5);
/** A point of the body as it is posed now, for lining kit up with it (stage frame). */
function bodyPoint(name) {
  stage.updateMatrixWorld(true);
  if (name === 'knees') return kneeMid(V());
  if (name === 'grip') return local(fig.j.handL, V()).add(local(fig.j.handR, v3)).multiplyScalar(.5);
  const p = fig.placeOf(name); return V(p.x, p.low, p.z);
}
function anchorOf(kit, key) {
  const u = kit.userData;
  if (key === 'bar') return V(0, u.bar, u.barZ ?? 0);
  if (key === 'dip') return V(0, u.dip, u.dipZ ?? 0);
  const a = u[key]; if (a == null) throw new Error(`station: the kit has no "${key}" to line up`);
  return a.isVector3 ? a.clone() : V(0, a, 0);
}
/** A move's station as kit, placed where the move's first pose has the body: the kit's anchor (align[0]) under a point
 * of the body (align[1]) seen from above, the kit standing on the floor. Returns { group, parts } (the kit by kind). */
function buildStation(s) {
  const st = s.m.station || {}, group = new THREE.Group(), parts = {};
  fig.setPose(movePoseAt(s.m, 0));
  const put = (kind, kit, spec = {}) => {
    const holder = new THREE.Group(); holder.add(kit); group.add(holder);
    holder.rotation.y = (spec.turn || 0) * D2R;
    if (spec.at) holder.position.set(...spec.at);
    if (spec.align) {
      const a = anchorOf(kit, spec.align[0]).applyAxisAngle(V(0, 1, 0), holder.rotation.y), b = bodyPoint(spec.align[1]);
      holder.position.set(b.x - a.x, 0, b.z - a.z);
    }
    parts[kind] = kit; return holder;
  };
  if (st.mat) put('mat', KIT.mat(st.mat));
  if (st.bench) put('bench', KIT.bench({ incline: st.bench.incline || 0 }), st.bench);
  if (st.box) put('box', KIT.box({ h: st.box.h ?? .4 }), st.box);
  if (st.pullUp) put('pullUp', KIT.pullUpStation(), st.pullUp);
  if (st.legMachine) put('legMachine', KIT.legMachine({ kind: st.legMachine.kind || 'extension' }), st.legMachine);
  if (st.tower) put('tower', KIT.cableTower({ seat: st.tower.seat || null }), { ...st.tower, at: st.tower.at || (st.tower.align ? null : [0, 0, .62]) });
  group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  group.visible = false; stage.add(group);
  return { group, parts };
}

// the props that move: made once each, shown when an exercise uses them (each goes to Blender as a prop)
const kg = figure.kg ?? 6;
const PROPS = {
  dumbbellL: KIT.dumbbell({ kg }), dumbbellR: KIT.dumbbell({ kg }), dumbbell: KIT.dumbbell({ kg: Math.max(kg * 2, 10) }),
  barbell: KIT.barbell({ kg: FILM.barbellKg ?? 60 }), ez: KIT.barbell({ kg: 20, ez: true }), kettlebell: KIT.kettlebell({ kg: 16 }),
  cable: KIT.cableLine(),
};
fig.j.handL.add(PROPS.dumbbellL); fig.j.handR.add(PROPS.dumbbellR);
for (const k of ['dumbbell', 'barbell', 'ez', 'kettlebell', 'cable']) stage.add(PROPS[k]);
for (const s of SEGS) {
  s.station = buildStation(s);
  s.uses = new Set();
  const kit = s.kit;
  if (kit === 'dumbbells') s.uses.add('dumbbellL').add('dumbbellR');
  else if (kit === 'dumbbellR') s.uses.add('dumbbellR');
  else if (['dumbbell', 'barbell', 'ez', 'kettlebell'].includes(kit)) s.uses.add(kit);
  else if (kit === 'cable') {
    const kind = s.attach || 'bar', name = 'attach_' + kind, seat = s.m.station?.tower?.seat;
    if (!PROPS[name]) { PROPS[name] = KIT.cableAttachment(kind); stage.add(PROPS[name]); }
    s.uses.add(name).add('cable');
    s.cable = { kind, att: PROPS[name], tower: s.station.parts.tower, pulley: s.m.pulley || (seat === 'row' ? 'low' : 'high') };
  }
}
for (const o of Object.values(PROPS)) o.visible = false;

const UP = V(0, 1, 0), DOWN = V(0, -1, 0);
/** A rotation whose x axis is ax and whose y axis is as near `up` as it can be. */
function basis(ax, up = UP) {
  const x = ax.clone().normalize(), y = up.clone().addScaledVector(x, -up.dot(x)).normalize(), z = V().crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(x, y, z));
}
/** Everything that moves with the body, for exercise s as the figure is posed now. */
function placeKit(s) {
  for (const [k, o] of Object.entries(PROPS)) o.visible = s.uses.has(k);
  for (const x of SEGS) x.station.group.visible = x === s;
  const hl = local(fig.j.handL, V()), hr = local(fig.j.handR, V()), mid = hl.clone().add(hr).multiplyScalar(.5), across = hl.clone().sub(hr);
  if (s.uses.has('barbell') || s.uses.has('ez')) {
    const bar = s.uses.has('barbell') ? PROPS.barbell : PROPS.ez, u = bar.userData;
    const at = mid.clone();
    if (s.m.barOn === 'lap') { const lap = fig.placeOf('lap', DOWN); at.lerp(V(0, -lap.low + .016, lap.z), .5); }   // resting on the hips
    bar.quaternion.copy(basis(across));
    if (u.gripZ) at.addScaledVector(V(0, 0, 1).applyQuaternion(bar.quaternion), -u.gripZ);   // the EZ bar: the hands on its angled grips
    at.y = Math.max(at.y, u.radius ?? 0);                                                  // the plates never sink into the floor
    bar.position.copy(at);
  }
  if (s.uses.has('kettlebell')) {
    const kb = PROPS.kettlebell, sh = local(fig.bones.upperarm01_L, V()).add(local(fig.bones.upperarm01_R, v3)).multiplyScalar(.5);
    const down = s.e.move === 'kettlebellSwing' ? mid.clone().sub(sh).normalize() : DOWN.clone();   // swung out along the arms, else hanging
    const zk = across.clone().normalize(), yk = down.clone().negate().addScaledVector(zk, down.dot(zk)).normalize(), xk = V().crossVectors(yk, zk);
    kb.quaternion.setFromRotationMatrix(m4.makeBasis(xk, yk, zk)); kb.position.copy(mid);
  }
  if (s.uses.has('dumbbell')) {   // one dumbbell in both hands, on end under them (goblet squat, overhead extension)
    const d = PROPS.dumbbell; d.quaternion.setFromUnitVectors(V(0, 0, 1), UP); d.position.copy(mid).add(V(0, -.1, 0));
  }
  if (s.cable) {
    const { att, tower, pulley, kind } = s.cable, c = PROPS.cable;
    const p = stage.worldToLocal(tower.localToWorld(tower.userData[pulley].clone()));
    const toward = p.clone().sub(mid).normalize();
    let hook;
    if (kind === 'rope') { att.position.set(0, 0, 0); att.quaternion.identity(); hook = mid.clone().addScaledVector(toward, att.userData.hook?.y ?? .4); att.userData.update(hook, hl, hr); }   // at the rope's own length
    else {
      const x = across.clone().normalize(), y = toward.clone().addScaledVector(x, -toward.dot(x)).normalize(), z = V().crossVectors(x, y);
      att.quaternion.setFromRotationMatrix(m4.makeBasis(x, y, z)); att.position.copy(mid);
      hook = att.userData.hook.clone().applyQuaternion(att.quaternion).add(att.position);
    }
    c.userData.update(p, hook);
    // the stack rises as far as the cable is pulled out past its length at the move's start
    const len = p.distanceTo(hook); s.cable.len0 ??= len;
    tower.userData.setLift?.(clamp(len - s.cable.len0, 0, .3));
  }
  const lm = s.station.parts.legMachine;
  if (lm) {   // the lever follows the shins: its angle from hanging straight down, forwards (extension) or back (curl)
    const k = kneeMid(V()), a = local(fig.bones.foot_L, V()).add(local(fig.bones.foot_R, v3)).multiplyScalar(.5).sub(k);
    a.applyQuaternion(lm.parent.quaternion.clone().invert());
    lm.userData.setAngle(clamp(Math.atan2(lm.userData.kind === 'curl' ? -a.z : a.z, -a.y) / D2R, -125, 125));
  }
}

// —— the cameras: each exercise's own angle (its move's cam: yaw round the figure, pitch, framing), framed on the body
// through the whole rep, pushing in slowly; with FILM.cuts 2, a second, closer shot of the working muscles ——
const restP = fig.mesh.geometry.attributes.position, NV = restP.count, hipRest = fig.rest.upperleg01_L.y;
const SEL = { full: [], upper: [], lower: [] };
for (let i = 0; i < NV; i += 7) {
  const y = restP.getY(i); SEL.full.push(i);
  if (y > hipRest - .12) SEL.upper.push(i);
  if (y < hipRest + .12) SEL.lower.push(i);
}
const BACK_MUSCLES = new Set(['deltRear', 'triceps', 'upperBack', 'lats', 'traps', 'lowerBack', 'glutes', 'hamstrings', 'calves']);
function muscleVerts(mus) {
  const want = new Set(Object.entries(mus).filter(([, v]) => v >= .7).map(([m]) => m)), ids = [];
  for (let i = 0; i < NV; i += 3) for (let k = 0; k < 3; k++) {
    if (fig.masks.wts[i * 3 + k] > .45 && want.has(MUSCLES[fig.masks.ids[i * 3 + k]])) { ids.push(i); break; }
  }
  return ids.length > 40 ? ids : SEL.full;
}
/** The box round the chosen vertices through a rep (start, middle, peak, and the other side's for alternating moves), in the room's frame;
 * with props, round what the hands hold too (dumbbells, a kettlebell, a rope; not a long bar, which a close-up may crop). */
// side -1 or 1: only what is on that side of x = cx (one arm of a press, for a close-up)
function repBox(s, ids, props = false, side = 0, cx = 0) {   // props 'all': a long bar too
  const box = new THREE.Box3(), pb = new THREE.Box3(), on = p => !side || (p.x - cx) * side > 0;
  for (const [k, mir] of [[0, false], [.5, false], [1, false], ...(s.m.alt ? [[1, true]] : [])]) {
    fig.setPose(movePoseAt(s.m, k, mir)); stage.updateMatrixWorld(true);
    for (const i of ids) { fig.mesh.getVertexPosition(i, v1).applyMatrix4(fig.mesh.matrixWorld); if (on(v1)) box.expandByPoint(v1); }
    if (!props) continue;
    placeKit(s); stage.updateMatrixWorld(true);
    for (const n of s.uses) {
      if (n === 'cable' || !PROPS[n]) continue;
      pb.setFromObject(PROPS[n]); const z = pb.getSize(V());
      if (!pb.isEmpty() && (props === 'all' || Math.max(z.x, z.y, z.z) < .5) && on(pb.getCenter(V()))) box.union(pb);
    }
  }
  return box;
}
/** The vertices that move most through a rep (from the start to the peak, either side): what a close-up must keep in
 * the picture so the rep is seen (the forearm and the handle in a curl or a pushdown). None when nothing moves much. */
function movers(s) {
  if (s.movers) return s.movers;   // the same vertices whichever way the stage is turned
  const at = (k, mir) => { fig.setPose(movePoseAt(s.m, k, mir)); stage.updateMatrixWorld(true); return SEL.full.map(i => fig.mesh.getVertexPosition(i, V()).applyMatrix4(fig.mesh.matrixWorld)); };
  const a = at(0, false), peaks = [at(1, false), ...(s.m.alt ? [at(1, true)] : [])];
  const d = SEL.full.map((_, j) => Math.max(...peaks.map(p => p[j].distanceTo(a[j])))), top = Math.max(...d);
  return s.movers = top < .08 ? [] : SEL.full.filter((_, j) => d[j] >= top * .6);
}
const FILLS = { full: .84, upper: .9, lower: .9, muscle: .6, action: .86 };   // how much of the picture the framed part fills
// the overlay along the top (thumbnails, the name, the sets, the muscles) covers part of the picture: each shot frames
// its subject in the band below it
const THUMBS_ON = FILM.thumbs !== false && QS.get('thumbs') !== '0';
const TW = Math.min(W * .15, W * .8 / Math.max(1, SEGS.length)), TH = TW / .8;
const HUD_TOP = ((THUMBS_ON ? H * .055 + TH + W * .1 : H * .1) + (FILM.muscleLine !== false ? W * .11 : W * .065)) / H;
const BAND = 1 - HUD_TOP - .025, BAND_SHIFT = (HUD_TOP - .025) / 2;   // the band's height, and how far below the middle its centre is (shares of H)
function makeShot(s, cam, t0, t1, kind) {
  const yaw = cam.yaw ?? -(s.m.view ?? 0), pitch = cam.pitch ?? 8, frame = cam.frame || 'full';
  stage.rotation.y = -yaw * D2R;
  const ids = frame === 'muscle' ? muscleVerts(s.muscles) : SEL[frame] || SEL.full;
  let b = repBox(s, ids), framed = frame, why = '';
  if (frame === 'muscle') {   // the working muscles and what moves through the rep (and what the hands hold), unless that is most of the body (a squat, a pull-up)
    const mv = movers(s), sz = x => x.getSize(V()), fits = (m, u) => Math.max(sz(u).x, sz(u).y) <= Math.max(1.15, 1.6 * Math.max(sz(m).x, sz(m).y));
    const u = mv.length ? b.clone().union(repBox(s, mv)) : b;
    why = `muscles ${sz(b).x.toFixed(2)}x${sz(b).y.toFixed(2)}, with what moves ${sz(u).x.toFixed(2)}x${sz(u).y.toFixed(2)}`;
    if (u !== b && fits(b, u)) { b = u.union(repBox(s, [], true)).expandByScalar(.03); framed = 'action'; }
    else if (u !== b && sz(u).x > sz(u).y) {   // too wide (a press or a raise with the arms out): the side nearer the camera, one arm
      const cx = b.getCenter(V()).x, L = repBox(s, ids, false, -1, cx), R = repBox(s, ids, false, 1, cx);
      const side = R.isEmpty() || (!L.isEmpty() && L.max.z + L.min.z > R.max.z + R.min.z) ? -1 : 1, m = side < 0 ? L : R;
      const uh = m.clone().union(repBox(s, mv, false, side, cx));
      if (!m.isEmpty() && fits(m, uh)) { b = uh.union(repBox(s, [], true, side, cx)).expandByScalar(.03); framed = 'action'; why += `, one side ${sz(uh).x.toFixed(2)}x${sz(uh).y.toFixed(2)}`; }
    }
    const z = sz(b), MIN = .5;   // never closer than half a metre across (a plank's abs, seen edge on, are a sliver)
    if (Math.max(z.x, z.y) < MIN) b.expandByVector(V(Math.max(0, MIN - z.x) / 2, Math.max(0, MIN - z.y) / 2, 0));
  } else {   // the body's shot: what it holds stays under the overlay too (a barbell's plates, dumbbells overhead), though a long bar may run off the sides
    const p = repBox(s, [], 'all');
    if (!p.isEmpty()) { b.min.y = Math.min(b.min.y, p.min.y); b.max.y = Math.max(b.max.y, p.max.y); }
  }
  const c = b.getCenter(V()), size = b.getSize(V());
  const fill = (cam.fill ?? FILLS[framed] ?? .85) * (FILM.camera?.tight ?? 1);
  const th = Math.tan(camera.fov * D2R / 2), aspect = W / H;
  const dist = Math.max(size.y / (fill * BAND) / 2 / th, size.x / fill / 2 / (th * aspect)) + size.z / 2;
  const subj = c.clone();   // what is in focus
  c.y += BAND_SHIFT * 2 * th * Math.max(.9, dist - size.z / 2);   // look a little above the subject, so it sits in the band under the overlay
  const dir = V(Math.sin((cam.side ?? 0) * D2R), Math.sin(pitch * D2R), Math.cos(pitch * D2R)).normalize();
  const depth = Math.abs(size.x * dir.x) + Math.abs(size.y * dir.y) + Math.abs(size.z * dir.z);   // how deep the subject is, seen from the camera (Blender keeps it sharp)
  return { s, t0, t1, kind, yaw, target: c, subj, dir, dist: Math.max(.9, dist), push: cam.push ?? .07, depth, framed, why };
}
// the clothes: how much of an exercise's lit muscles they hide (the glutes under the shorts, a woman's chest and back under
// her top). figure.glowOver 'auto' (the default) shows the working muscles through the clothes when they hide most of them
const ALWAYS_COVERED = new Set(['hips', 'adductors']);   // the hip flexors and the inner thigh: under any shorts, and small; they don't count
function hidden(lit) {
  lit = Object.fromEntries(Object.entries(lit).filter(([m]) => !ALWAYS_COVERED.has(m)));
  const W = fig.masks.wts, I = fig.masks.ids, D = fig.clothD; let all = 0, under = 0;
  for (let i = 0; i < NV; i += 2) for (let k = 0; k < 3; k++) {
    const w = W[i * 3 + k]; if (w > .3 && lit[MUSCLES[I[i * 3 + k]]]) { all += w; if (D[i] > 0) under += w; }
  }
  return all ? under / all : 0;
}
for (const s of SEGS) s.over = typeof figure.glowOver === 'number' ? figure.glowOver : hidden(s.lit) > .6 ? 1 : 0;
const SHOTS = [];
for (const s of SEGS) {
  const cam = { ...(s.m.cam || {}), ...(FILM.camera?.moves?.[s.e.move] || {}), ...(s.e.cam || {}) };
  if ((s.e.cuts ?? CUTS) >= 2) {
    const strong = Object.keys(s.muscles).filter(m => s.muscles[m] >= .7), back = strong.filter(m => BACK_MUSCLES.has(m)).length > strong.length / 2;
    const yaw = cam.yaw ?? -(s.m.view ?? 0), cut = onFrame(s.t0 + Math.round(s.sec * .55 / BEAT) * BEAT);
    // the close shot: round toward the side the working muscles face (behind for the back's, in front for the front's), at
    // least a little off the first angle; a hold (a plank) stays at its angle. A move's own close (motions.js) or the film's
    // camera.moves.<move>.close ({ yaw, pitch, fill }) wins.
    const want = back ? 180 : 0, diff = ((want - yaw) % 360 + 540) % 360 - 180;
    const yaw2 = !movers(s).length ? yaw : Math.abs(diff) > 120 ? yaw + (diff >= 0 ? 150 : -150)
      : Math.abs(diff) >= 30 ? yaw + Math.sign(diff) * Math.min(45, Math.abs(diff)) : yaw + (yaw >= 0 ? -30 : 30);
    SHOTS.push(makeShot(s, cam, s.t0, cut, 'main'));
    SHOTS.push(makeShot(s, { ...cam, yaw: yaw2, pitch: (cam.pitch ?? 8) + 4, frame: 'muscle', push: .05, ...(s.m.close || {}), ...(cam.close || {}) }, cut, s.t1, 'close'));
  } else SHOTS.push(makeShot(s, cam, s.t0, s.t1, 'main'));
}
const shotAt = t => { const i = SHOTS.findIndex(x => t < x.t1); return i < 0 ? SHOTS.length - 1 : i; };

// —— the sound's cues, for audio.py (core/render/events.mjs reads window.EV): the film's sound settings, each move's
// start (a whoosh), its tick landing (a click), the top and bottom of every rep (a soft clink) ——
const EV = [{ type: 'sound', t: 0, music: FILM.sound?.music !== false, sfx: FILM.sound?.sfx !== false, clinks: FILM.sound?.clinks !== false, bpm: 60 / BEAT }];
for (const [i, s] of SEGS.entries()) {
  EV.push({ type: 'move', t: s.t0, i, sec: s.beats });   // (its length in whole beats: the music's tempo comes from it)
  if (FILM.thumbs !== false) EV.push({ type: 'tick', t: s.t0 + .45, i });
  for (let n = 0, r = repOf(s.m); ; n++) {
    const top = s.t0 + n * r.rep + r.top, bottom = s.t0 + (n + 1) * r.rep;
    if (top < s.t1 - .15) EV.push({ type: 'top', t: top, i });
    if (bottom < s.t1 - .15) EV.push({ type: 'bottom', t: bottom, i }); else break;
  }
}
EV.push({ type: 'end', t: WORK_END });
window.EV = EV.sort((a, b) => a.t - b.t);

// —— the row of anatomy thumbnails along the top: one per exercise, a headless torso with that move's muscles in the
// accent colour, seen from the front or from behind as the muscles face; drawn once, laid over every frame by hud() ——
const thumbs = THUMBS_ON && QS.get('thumbs') !== 'skip' ? await makeThumbs() : [];   // ?thumbs=0 leaves them out (checking); skip: not drawn, but the shots keep room for them (Blender's export)
async function makeThumbs() {
  const tr = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  tr.setPixelRatio(SS); tr.setSize(TW, TH); tr.setClearColor(0x000000, 0);
  tr.toneMapping = renderer.toneMapping; tr.toneMappingExposure = 1; tr.localClippingEnabled = true;
  const ts = new THREE.Scene();
  ts.environment = new THREE.PMREMGenerator(tr).fromScene(new RoomEnvironment(), .04).texture; ts.environmentIntensity = .5;
  ts.add(new THREE.HemisphereLight('#ffffff', '#6d737c', 1.15));
  const key = new THREE.DirectionalLight('#ffffff', 2.6); ts.add(key);
  // an anatomy chart's figure, the lines between the muscles drawn deeper than on the film's own figure
  const tf = await loadBody({ ...grey, skin: FILM.thumbSkin || (LOOK === 'studio' ? '#aab0b8' : '#d9dde2'), cloth: '#eef0f3', highlight: FILM.accent, definition: 1.5, glowOver: 1 });   // a chart: the muscles over the clothes
  const tu = tf.skin.userData;
  tu.uFiber.value = .1; tu.uGlow.value = .45; tu.uGlowOver.value = 1; tu.uCavity.value = .6;
  tf.skin.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), tf.rest.neck01.y + .02)];   // no head
  tf.setPose(from(STAND, { shoulder: [2, 15, 0], elbow: 14 }));
  ts.add(tf.root);
  const cam = new THREE.PerspectiveCamera(20, TW / TH, .1, 20), mid = (tf.rest.neck01.y + tf.rest.upperleg01_L.y) / 2 - .06;
  const out = [];
  for (const s of SEGS) {
    let f = 0, b = 0;
    for (const [m, v] of Object.entries(s.muscles)) BACK_MUSCLES.has(m) ? (b += v) : (f += v);
    const z = b > f ? -1 : 1;
    tf.setMuscles(Object.fromEntries(Object.entries(s.muscles).map(([m, v]) => [m, v >= .55 ? 1 : 0])));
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
const scaleMuscles = (m, k) => Object.fromEntries(Object.entries(m).map(([n, v]) => [n, v * k]));

// —— 2D overlay: the move's name, its sets × reps, the muscles it works ——
const ov = document.getElementById('ov');
ov.width = W * SS; ov.height = H * SS; ov.style.width = W + 'px'; ov.style.height = H + 'px';
const g = ov.getContext('2d'); g.scale(SS, SS);
const TICK = FILM.tick || '#2fbf71', TEXT = FILM.text || {};
// on the light studio wall the words are dark, and the muscle line a deeper shade of the accent so it reads
const LIGHT = LOOK === 'studio', deep = c => '#' + new THREE.Color(c).multiplyScalar(.42).getHexString();
const INK = TEXT.color || (LIGHT ? '#1c1f23' : '#ffffff'), INK2 = TEXT.sub || (LIGHT ? 'rgba(28,31,35,.66)' : 'rgba(255,255,255,.82)');
const INK3 = TEXT.muscles || (LIGHT ? deep(FILM.figure?.highlight || FILM.accent) : FILM.accent);
// round the words: a light halo in the studio, a dark shadow in the gym; text.shadow false for none, or a colour
const SHADOW = TEXT.shadow === false ? null : typeof TEXT.shadow === 'string' ? TEXT.shadow : LIGHT ? 'rgba(255,255,255,.9)' : 'rgba(0,0,0,.45)';
// an exercise's title fading in and out, its tick doing the same, and the tick's pop as it lands
const titleIn = (s, t) => ss(seg(t, s.t0 + .02, s.t0 + .3)) * (1 - ss(seg(t, s.t1 - .3, s.t1 - .02)));
const tickIn = (s, t) => ss(seg(t, s.t0 + .35, s.t0 + .55)) * (1 - ss(seg(t, s.t1 - .25, s.t1 - .05)));
const tickPop = (s, t) => Math.sin(Math.PI * Math.min(1, seg(t, s.t0 + .35, s.t0 + .75)));
// the overlay at t, as a line of numbers: the same line, the same overlay (the Blender export draws each one once)
window.HUDKEY = t => SEGS.map(s => [titleIn(s, t), tickIn(s, t), tickIn(s, t) && tickPop(s, t)].map(x => x.toFixed(3))).join();
function hud(t) {
  g.clearRect(0, 0, W, H);
  thumbs.forEach((img, i) => {
    const x = W / 2 + (i - (thumbs.length - 1) / 2) * TW * 1.12, y = H * .055;
    g.drawImage(img, x - TW / 2, y, TW, TH);
    const s = SEGS[i], a = tickIn(s, t);
    if (a <= 0) return;
    const r = W * .016 * (1 + .25 * tickPop(s, t)), cy = y + TH + W * .028;
    g.save(); g.globalAlpha = a;
    g.fillStyle = TICK; g.beginPath(); g.arc(x, cy, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = r * .26; g.lineCap = g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x - r * .45, cy + r * .02); g.lineTo(x - r * .1, cy + r * .36); g.lineTo(x + r * .48, cy - r * .32); g.stroke();
    g.restore();
  });
  const top = thumbs.length ? H * .055 + TH + W * .1 : H * .1;
  for (const s of SEGS) {
    const a = titleIn(s, t);
    if (a <= 0) continue;
    const rise = (1 - a) * H * .006;
    g.save(); g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    if (SHADOW) { g.shadowColor = SHADOW; g.shadowBlur = W * (LIGHT ? .016 : .012); }
    // in the studio the dark words get a light halo, drawn twice over, so they stay clear over the black kit
    const put = (txt, y) => { g.fillText(txt, W / 2, y); if (SHADOW && LIGHT) g.fillText(txt, W / 2, y); };
    g.fillStyle = INK; g.font = `650 ${W * .05}px "Inter Tight"`;
    put(s.name, top + rise);
    g.fillStyle = INK2; g.font = `500 ${W * .033}px "Inter Tight"`;
    put(s.sets, top + W * .05 + rise);
    if (FILM.muscleLine !== false && s.label) {   // the muscles it works, from the library: CHEST · TRICEPS · SHOULDERS
      if (!LIGHT) g.shadowBlur = 0;
      g.fillStyle = INK3; g.font = `650 ${W * .025}px "Inter Tight"`;
      put([s.label.target, ...s.label.also.slice(0, 2)].map(w => w.toUpperCase()).join('  ·  '), top + W * .095 + rise);
    }
    g.restore();
  }
}

// —— each frame: update(t) poses the figure, the kit and the camera; render(t) draws it and the overlay ——
// (?hud=only draws the overlay alone on a transparent page: the Blender render lays it over its own frames)
const HUD_ONLY = QS.get('hud') === 'only';
if (HUD_ONLY) { renderer.domElement.style.display = 'none'; document.documentElement.style.background = document.body.style.background = 'transparent'; }
let shotNow = 0;
function update(t) {
  shotNow = shotAt(t);
  const sh = SHOTS[shotNow], s = sh.s, lt = Math.max(0, t - s.t0);
  stage.rotation.y = -sh.yaw * D2R;
  fig.setPose(movePose(s.m, lt));
  fig.setMuscles(QS.get('mus') ? Object.fromEntries(QS.get('mus').split(',').map(m => [m, 1])) : scaleMuscles(s.lit, .72 + .28 * liftAt(s.m, lt)));   // ?mus=triceps (checking)
  fig.skin.userData.uGlowOver.value = s.over;
  stage.updateMatrixWorld(true);
  placeKit(s);
  // the camera: the shot's framing, pushing in slowly through it, with a breath of sway
  const k = seg(t, sh.t0, sh.t1), d = sh.dist * (1 - sh.push * ss(k));
  camera.position.copy(sh.target).addScaledVector(sh.dir, d).add(V(Math.sin(t * .37) * .01, Math.sin(t * .23) * .007, 0));
  camera.lookAt(sh.target);
  if (/,/.test(QS.get('cam') || '')) { const c = QS.get('cam').split(',').map(Number); camera.position.set(c[0], c[1], c[2]); camera.lookAt(c[3], c[4], c[5]); }   // ?cam=x,y,z,lookx,looky,lookz (checking)
  post.dof.focus = camera.position.distanceTo(sh.subj);
}
window.render = t => {
  update(t);
  if (!HUD_ONLY) post.composer.render();
  hud(t);
};
// the same film for Blender (core/three/fitness/blender/render.sh): the set; the kit, which comes and goes with the
// shots but stands still in each; the props that move with the body; each frame's pose and shot
const KITS = Object.fromEntries(SEGS.map(s => [`station${s.i}`, s.station.group]));
const MOVING = { ...PROPS };   // and every part that moves on its own inside a prop or a station (kit.js tags them userData.moving)
const partsOf = (root, pre) => root.traverse(o => { if (o !== root && o.userData.moving) MOVING[`${pre}_${o.name || 'part'}_${o.id}`] = o; });
for (const [k, o] of Object.entries(PROPS)) partsOf(o, k);
for (const s of SEGS) partsOf(s.station.group, 's' + s.i);
window.BLENDER = blenderHooks({ set: room.group, scene, fig, camera, renderer, props: MOVING, kit: KITS, update,
  extra: () => ({ focus: post.dof.focus, shot: shotNow, depth: SHOTS[shotNow].depth, over: SHOTS[shotNow].s.over }), tune: { ...FILM.blender, ...(REAL ? FILM.blenderReal : {}), ...(LOOK === 'studio' ? FILM.blenderStudio : FILM.blenderGym) } });
window.FILMINFO = { exercises: SEGS.map(s => ({ id: s.e.id, move: s.e.move, name: s.name, sets: s.sets, t0: s.t0, t1: s.t1 })), shots: SHOTS.map(x => ({ t0: x.t0, t1: x.t1, kind: x.kind, yaw: x.yaw, framed: x.framed, why: x.why })),
  over: SEGS.map(s => s.over), ...(QS.has('cover') ? { cover: Object.fromEntries(MUSCLES.map(m => [m, +hidden({ [m]: 1 }).toFixed(2)])) } : {}) };
window.DUR = DUR;
update(0);
document.fonts.ready.then(() => { window.READY = true; });
