// A training mannequin built entirely in code: a smooth, faceless figure (female or male) made of sculpted
// tubes with muscle contours, jointed like a skeleton so it can be posed, and a shader that lights up any
// muscle group in any colour (a working muscle in orange-red, a fault in red, the fix in green).
// Used by the Gym Mannequin Program and Form Check styles; see their STYLE.md.
//
//   const m = makeMannequin({ sex: 'female', skin: '#a9afb6', cloth: '#f07a1c' });
//   scene.add(m.root);
//   m.setPose(pose);                       // joint angles in degrees (motions.js makes them)
//   m.setMuscles({ deltFront: 1 });        // glow strength 0..1 in the highlight colour,
//   m.setMuscles({ quads: ['#ff2a2a', 1] }) // or a colour of its own
//
// Units are metres; the figure stands on y = 0 and faces +z.
import * as THREE from 'three';

/** Muscle groups that can glow. Both sides of the body share a group. */
export const MUSCLES = ['none', 'deltFront', 'deltSide', 'deltRear', 'biceps', 'triceps', 'forearms', 'grip',
  'pecs', 'abs', 'obliques', 'lats', 'traps', 'upperBack', 'lowerBack', 'glutes', 'quads', 'hamstrings',
  'adductors', 'calves', 'neck', 'elbows', 'knees', 'hips', 'shoulders'];
const MID = Object.fromEntries(MUSCLES.map((m, i) => [m, i]));

/** Body plans: lengths and widths in metres. The male plan is taller, broader and more muscular. */
const PLANS = {
  female: {
    ankle: .075, shin: .40, thigh: .405, hipSpread: .088, torso: .555, waistUp: .25, neck: .085,
    shoulderX: .178, upper: .285, fore: .245, fist: .085, head: [.076, .103, .09], footLen: .2,
    torsoR: [[0, .158, .084], [.1, .156, .1], [.26, .142, .108], [.43, .11, .082], [.6, .126, .088], [.76, .168, .106], [.9, .166, .094], [1, .072, .054]],
    bust: .2, muscle: .85, armR: 1.08, legR: 1.04,
  },
  male: {
    ankle: .08, shin: .43, thigh: .43, hipSpread: .092, torso: .6, waistUp: .26, neck: .095,
    shoulderX: .208, upper: .31, fore: .265, fist: .095, head: [.081, .108, .096], footLen: .225,
    torsoR: [[0, .19, .096], [.1, .186, .118], [.24, .17, .122], [.43, .135, .094], [.6, .138, .094], [.76, .158, .102], [.9, .142, .09], [1, .074, .056]],
    bust: 0, muscle: 1.25, armR: 1.2, legR: 1.12,
  },
};

const TAU = Math.PI * 2;
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
/** Piecewise-linear profile through [t, rx, rz] points, smoothed. */
function profile(points) {
  return t => {
    let i = 0; while (i < points.length - 2 && t > points[i + 1][0]) i++;
    const [t0, x0, z0] = points[i], [t1, x1, z1] = points[i + 1];
    const k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0 || 1))), s = k * k * (3 - 2 * k);
    return [x0 + (x1 - x0) * s, z0 + (z1 - z0) * s];
  };
}

/**
 * A sculpted tube running from y = 0 down to y = -len: elliptical rings (rx across, rz front to back), shaped by
 * Gaussian bumps (muscles) and with rounded ends. Angle 0 is the front (+z), +π/2 is +x. Each bump with an id also
 * paints a soft mask, so its muscle can glow; a bump with h = 0 paints a mask without changing the shape.
 * from/to cut a band out of it (for clothing), with open ends.
 */
function tube({ len, prof, bumps = [], off = () => [0, 0], rings = 44, seg = 44, cap = [1, 1], from = 0, to = 1, grow = 1, slope = false }) {
  const ringsT = [];
  const capTop = from === 0 && cap[0] > 0, capBot = to === 1 && cap[1] > 0;   // a cut end stays open (clothing, the waist)
  const [r0x, r0z] = prof(from), [r1x, r1z] = prof(to);
  // top cap (a flattened half-sphere), the body, the bottom cap
  const capRings = 9;
  if (capTop) for (let i = capRings; i >= 1; i--) {
    const u = i / capRings, ph = u * Math.PI / 2;
    if (slope) ringsT.push({ t: from, y: -from * len + Math.pow(u, 1.6) * Math.min(r0x, r0z) * cap[0], k: 1 - u * .97 });
    else ringsT.push({ t: from, y: -from * len + Math.sin(ph) * Math.min(r0x, r0z) * cap[0], k: Math.cos(ph) });
  }
  const n = Math.max(2, Math.round(rings * (to - from)) + 1);
  for (let i = 0; i < n; i++) { const t = from + (to - from) * i / (n - 1); ringsT.push({ t, y: -t * len, k: 1 }); }
  if (capBot) for (let i = 1; i <= capRings; i++) {
    const ph = (i / capRings) * Math.PI / 2;
    ringsT.push({ t: to, y: -to * len - Math.sin(ph) * Math.min(r1x, r1z) * cap[1], k: Math.cos(ph) });
  }
  const pos = [], mid = [], mw = [];
  for (const r of ringsT) {
    const [rx, rz] = prof(r.t), [ox, oz] = off(r.t);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * TAU;
      let f = 1, best = 0, bestId = 0;
      for (const b of bumps) {
        const dt = (r.t - b.t) / b.wt, da = angDiff(a, b.a) / b.wa;
        if (b.h) f += b.h * Math.exp(-(dt * dt + da * da) / 2);
        if (b.id) {
          const s = b.mask || 1.3, mt = dt / s, ma = da / s, m = Math.exp(-(mt * mt + ma * ma) / 2);
          if (m > best) { best = m; bestId = MID[b.id]; }
        }
      }
      const k = r.k * grow;
      pos.push(ox + Math.sin(a) * rx * f * k, r.y, oz + Math.cos(a) * rz * f * k);
      mid.push(bestId); mw.push(best);
    }
  }
  // the ends of a closed tube meet in a point
  const poles = [];
  if (capTop) { const [ox, oz] = off(from); poles.push(pos.length / 3); pos.push(ox, ringsT[0].y + (ringsT[0].y - ringsT[1].y) * .35, oz); mid.push(0); mw.push(0); }
  if (capBot) { const [ox, oz] = off(to); const L = ringsT.length; poles.push(pos.length / 3); pos.push(ox, ringsT[L - 1].y + (ringsT[L - 1].y - ringsT[L - 2].y) * .35, oz); mid.push(0); mw.push(0); }
  const idx = [];
  for (let i = 0; i < ringsT.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * seg + j, b = i * seg + (j + 1) % seg, c = (i + 1) * seg + j, d = (i + 1) * seg + (j + 1) % seg;
    idx.push(a, c, b, b, c, d);
  }
  if (capTop) for (let j = 0; j < seg; j++) idx.push(poles[0], j, (j + 1) % seg);
  if (capBot) { const base = (ringsT.length - 1) * seg, p = poles[poles.length - 1]; for (let j = 0; j < seg; j++) idx.push(p, base + (j + 1) % seg, base + j); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 1));
  g.setAttribute('aMw', new THREE.Float32BufferAttribute(mw, 1));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Mirror a bump to the other side of the body (angle → −angle). */
const mirror = bs => bs.flatMap(b => (b.center || !b.a || Math.abs(Math.abs(b.a) - Math.PI) < 1e-3) ? [b] : [b, { ...b, a: -b.a }]);
/** Bumps of a left limb (lateral side at +π/2) made for the right limb. */
const flip = bs => bs.map(b => ({ ...b, a: -b.a }));

/** The skin: a standard material with a muscle-glow layer. uMus[i] = (r, g, b, strength) for muscle group i. */
function skinMaterial(color) {
  const uMus = { value: MUSCLES.map(() => new THREE.Vector4(1, .35, .12, 0)) };
  const uGlow = { value: .55 }, uFiber = { value: .22 };
  const mat = new THREE.MeshStandardMaterial({ color, roughness: .46, metalness: 0 });
  mat.onBeforeCompile = s => {
    s.uniforms.uMus = uMus; s.uniforms.uGlow = uGlow; s.uniforms.uFiber = uFiber;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aMid; attribute float aMw; flat out float vMid; out float vMw; out vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMid = aMid; vMw = aMw; vLocal = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nflat in float vMid; in float vMw; in vec3 vLocal;\nuniform vec4 uMus[${MUSCLES.length}]; uniform float uGlow; uniform float uFiber;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 mus = uMus[int(vMid + .5)];
        float hw = min(1., mus.a * smoothstep(.03, .62, vMw));
        // muscle fibres: fine stripes along the limb, only where it glows
        float fib = .5 + .5 * sin(vLocal.y * 520. + sin(vLocal.x * 90.) * 2.);
        vec3 core = mus.rgb, edge = min(vec3(1.), mus.rgb + vec3(.3, .32, .02));
        vec3 hc = mix(edge, core, smoothstep(.3, .95, vMw)) * (1. - uFiber * .5 + uFiber * fib);
        diffuseColor.rgb = mix(diffuseColor.rgb, hc, hw);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mus.rgb * hw * uGlow;');
  };
  mat.userData = { uMus, uGlow, uFiber };
  return mat;
}

/**
 * Builds the mannequin. Options:
 *   sex 'female' | 'male'; build 0.6..1.6 (muscle size); skin, cloth (colours); top true|false (a sports top);
 *   highlight (the default glow colour); shorts 'short' | 'long'.
 * Returns { root, j (the joints), setPose, setMuscles, skin (material), height }.
 */
export function makeMannequin(o = {}) {
  const sex = o.sex === 'male' ? 'male' : 'female', P = PLANS[sex];
  const build = o.build ?? 1, mu = P.muscle * build;
  const skin = skinMaterial(new THREE.Color(o.skin || '#a9afb6'));
  const clothMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(o.cloth || '#f07a1c'), roughness: .72, metalness: 0 });
  const highlight = new THREE.Color(o.highlight || '#ff4a1c');
  const meshes = [];
  const add = (parent, geo, mat = skin) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); meshes.push(m); return m; };
  const node = (parent, x = 0, y = 0, z = 0, order = 'XYZ') => { const n = new THREE.Object3D(); n.position.set(x, y, z); n.rotation.order = order; parent.add(n); return n; };

  const hipY = P.ankle + P.shin + P.thigh;
  const root = new THREE.Group();
  const hips = node(root, 0, hipY, 0, 'YXZ');            // the pelvis: turns, hinges forward, tilts
  const j = { hips };

  // ——— torso: pelvis + abdomen (fixed to the hips) and chest (on the spine joint at the waist) ———
  const lr = P.legR, ar = P.armR;
  const thighR0 = [.09 * lr, .093 * lr];                // the top of the thigh
  const hipOuter = P.hipSpread + thighR0[0];
  const torsoProf = profile(P.torsoR.map(([t, x, z]) => t > .8 && t < 1 ? [t, Math.max(x, hipOuter - .004), z] : [t, x, z]));
  const torsoTop = P.torso - .065;                         // the shoulder line above the hip joints
  const waistT = 1 - P.waistUp / P.torso;                  // the waist, in torso t
  const torsoOff = t => [0, .012 * Math.exp(-(((t - .26) / .12) ** 2)) - .014 * Math.exp(-(((t - .8) / .1) ** 2)) - .022 * Math.max(0, (t - .88) / .12)];
  const torsoBumps = mirror([
    ...(P.bust ? [{ t: .27, a: .5, h: P.bust, wt: .085, wa: .42, id: 'pecs' }] : []),
    { t: .2, a: .42, h: .07 * mu, wt: .1, wa: .55, id: 'pecs' },
    { t: .43, a: .14, h: .05 * mu, wt: .034, wa: .17, id: 'abs' }, { t: .515, a: .14, h: .05 * mu, wt: .034, wa: .17, id: 'abs' },
    { t: .6, a: .14, h: .045 * mu, wt: .034, wa: .17, id: 'abs' },
    { t: .5, a: 1.05, h: .035 * mu, wt: .14, wa: .35, id: 'obliques' },
    { t: .22, a: 2.05, h: .075 * mu, wt: .17, wa: .55, id: 'lats' },
    { t: .03, a: 2.55, h: .1 * mu, wt: .09, wa: .7, id: 'traps' },
    { t: .14, a: 2.85, h: .045 * mu, wt: .1, wa: .32, id: 'upperBack' },
    { t: .56, a: 2.92, h: .05 * mu, wt: .16, wa: .2, id: 'lowerBack' },
    { t: .45, a: Math.PI, h: -.035, wt: .42, wa: .1, center: true },  // the spine's groove
    { t: .83, a: 2.6, h: .17, wt: .12, wa: .75, id: 'glutes' },
    { t: .43, a: 0, h: -.012, wt: .25, wa: .05, center: true },     // linea alba
  ]);
  function torsoPoint(t, a, lift = 1) {
    const u = Math.max(0, -t), tt = Math.max(0, t), [rx, rz] = torsoProf(tt), [ox, oz] = torsoOff(tt);
    let f = 1;
    for (const b of torsoBumps) if (b.h) { const dt = (tt - b.t) / b.wt, da = angDiff(a, b.a) / b.wa; f += b.h * Math.exp(-(dt * dt + da * da) / 2); }
    const k = (u ? 1 - u * .97 : 1) * f * lift;
    const y = u ? Math.pow(u, 1.6) * Math.min(rx, rz) * .95 : -tt * P.torso;
    return new THREE.Vector3(ox + Math.sin(a) * rx * k, y, oz + Math.cos(a) * rz * k);
  }
  const chest = node(hips, 0, torsoTop - P.torso * waistT, 0, 'YXZ');  // the spine joint, at the waist
  j.chest = chest;
  // the torso is one sculpted tube, cut at the waist: the chest moves with the spine, the rest with the hips
  const chestGeo = tube({ len: P.torso, prof: torsoProf, bumps: torsoBumps, off: torsoOff, to: waistT + .07, cap: [.95, 0], slope: true });
  chestGeo.translate(0, torsoTop - (torsoTop - P.torso * waistT), 0);
  add(chest, chestGeo);
  const pelvisGeo = tube({ len: P.torso, prof: torsoProf, bumps: torsoBumps, off: torsoOff, from: waistT - .04, cap: [0, .28] });
  pelvisGeo.translate(0, torsoTop, 0);
  add(hips, pelvisGeo);
  // close the chest piece's open bottom inside the body
  const plug = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), skin);
  plug.scale.set(torsoProf(waistT)[0] * .9, .06, torsoProf(waistT)[1] * .9); chest.add(plug);

  // ——— neck and head ———
  const neckN = node(chest, 0, (torsoTop - (torsoTop - P.torso * waistT)) + .03, .006, 'YXZ'); j.neck = neckN;
  add(neckN, tube({ len: P.neck + .05, prof: () => [.043 * (sex === 'male' ? 1.14 : 1), .041 * (sex === 'male' ? 1.08 : 1)], bumps: mirror([{ t: .8, a: 2.4, h: .16 * mu, wt: .35, wa: .8, id: 'traps' }, { t: .5, a: .6, h: .06, wt: .4, wa: .3, id: 'neck' }]), cap: [0, 0] }).translate(0, P.neck - .02, 0));
  const head = node(neckN, 0, P.neck - .015, .006, 'YXZ'); j.head = head;
  const [hx, hy, hz] = P.head;
  const headGeo = new THREE.SphereGeometry(1, 48, 36);
  {
    const p = headGeo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      // an egg with a jaw: narrower and forward at the bottom, a soft brow and a hint of a nose
      const low = Math.max(0, -v.y);
      v.x *= 1 - .1 * low; v.z *= 1 - .03 * low; v.z += .1 * low * low;
      v.z += .035 * Math.exp(-((v.y + .05) ** 2) / .02 - (v.x ** 2) / .01) * Math.max(0, v.z);
      v.z += .03 * Math.exp(-((v.y - .22) ** 2) / .01 - (v.x ** 2) / .08) * Math.max(0, v.z);
      p.setXYZ(i, v.x * hx, v.y * hy, v.z * hz);
    }
    headGeo.computeVertexNormals();
    headGeo.setAttribute('aMid', new THREE.Float32BufferAttribute(new Float32Array(p.count), 1));
    headGeo.setAttribute('aMw', new THREE.Float32BufferAttribute(new Float32Array(p.count), 1));
  }
  add(head, headGeo).position.set(0, hy * .55, .01);

  // ——— arms ———
  const armBumps = [
    { t: .1, a: .55, h: .2 * mu, wt: .15, wa: .85, id: 'deltFront' },
    { t: .08, a: 1.57, h: .22 * mu, wt: .14, wa: .7, id: 'deltSide' },
    { t: .1, a: 2.55, h: .17 * mu, wt: .15, wa: .8, id: 'deltRear' },
    { t: .55, a: .1, h: .15 * mu, wt: .19, wa: .85, id: 'biceps' },
    { t: .45, a: 3.05, h: .13 * mu, wt: .24, wa: .95, id: 'triceps' },
    { t: .32, a: 2.3, h: .07 * mu, wt: .16, wa: .5, id: 'triceps' },
    { t: .98, a: 0, h: 0, wt: .1, wa: 3, mask: 1, id: 'elbows' },
  ];
  const foreBumps = [
    { t: .25, a: .95, h: .13 * mu, wt: .2, wa: .7, id: 'forearms' },
    { t: .3, a: -.45, h: .08 * mu, wt: .24, wa: .6, id: 'forearms' },
    { t: .3, a: 2.6, h: .06 * mu, wt: .24, wa: .7, id: 'forearms' },
    { t: .02, a: 0, h: 0, wt: .1, wa: 3, mask: 1, id: 'elbows' },
  ];
  const upperProf = profile([[0, .05 * ar, .05 * ar], [.25, .045 * ar, .047 * ar], [.55, .038 * ar, .043 * ar], [.85, .033 * ar, .034 * ar], [1, .031 * ar, .031 * ar]]);
  const foreProf = profile([[0, .033 * ar, .031 * ar], [.25, .041 * ar, .033 * ar], [.7, .029 * ar, .024 * ar], [1, .024 * ar, .019 * ar]]);
  const fistProf = profile([[0, .03 * ar, .021 * ar], [.35, .043 * ar, .031 * ar], [1, .036 * ar, .03 * ar]]);
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R';
    const sh = node(chest, s * P.shoulderX, (torsoTop - (torsoTop - P.torso * waistT)) - .028, -.004, 'ZXY'); j['shoulder' + L] = sh;
    add(sh, tube({ len: P.upper, prof: upperProf, bumps: s > 0 ? armBumps : flip(armBumps), cap: [1.05, .9] }));
    const el = node(sh, 0, -P.upper, 0, 'XYZ'); j['elbow' + L] = el;
    add(el, tube({ len: P.fore, prof: foreProf, bumps: s > 0 ? foreBumps : flip(foreBumps), cap: [.9, .6] }));
    const wr = node(el, 0, -P.fore, 0, 'YXZ'); j['wrist' + L] = wr;
    const fist = add(wr, tube({ len: P.fist, prof: fistProf, bumps: [{ t: .5, a: 0, h: 0, wt: 1, wa: 4, mask: 1, id: 'grip' }, { t: .3, a: s > 0 ? -1.1 : 1.1, h: .25, wt: .2, wa: .5 }], cap: [.7, 1] }));
    fist.position.y = -.004;
    j['hand' + L] = node(wr, 0, -P.fist * .55, 0);       // where a held object sits
  }

  // ——— legs ———
  const thighProf = profile([[0, ...thighR0], [.35, .08 * lr, .085 * lr], [.75, .058 * lr, .061 * lr], [1, .046 * lr, .049 * lr]]);
  const shinProf = profile([[0, .045 * lr, .048 * lr], [.27, .052 * lr, .056 * lr], [.72, .033 * lr, .035 * lr], [1, .027 * lr, .03 * lr]]);
  const thighBumps = [
    { t: .38, a: .1, h: .1 * mu, wt: .32, wa: .75, id: 'quads' },
    { t: .48, a: 1.2, h: .1 * mu, wt: .3, wa: .65, id: 'quads' },
    { t: .78, a: -.75, h: .12 * mu, wt: .13, wa: .55, id: 'quads' },
    { t: .45, a: 3.05, h: .08 * mu, wt: .3, wa: .9, id: 'hamstrings' },
    { t: .25, a: -1.65, h: .06 * mu, wt: .25, wa: .6, id: 'adductors' },
    { t: .02, a: 2.6, h: 0, wt: .2, wa: 1.2, id: 'glutes' },
    { t: .97, a: 0, h: 0, wt: .1, wa: 3, mask: 1, id: 'knees' },
  ];
  const shinBumps = [
    { t: .3, a: 3.0, h: .24 * mu, wt: .19, wa: 1.0, id: 'calves' },
    { t: .24, a: 1.95, h: .13 * mu, wt: .14, wa: .55, id: 'calves' }, { t: .3, a: -2.05, h: .16 * mu, wt: .15, wa: .6, id: 'calves' },
    { t: .03, a: 0, h: 0, wt: .1, wa: 3, mask: 1, id: 'knees' },
  ];
  const footProf = profile([[0, .03, .034], [.22, .039, .044], [.55, .044, .031], [.85, .042, .021], [1, .036, .016]]);
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R';
    const hp = node(hips, s * P.hipSpread, 0, 0, 'ZXY'); j['hip' + L] = hp;
    add(hp, tube({ len: P.thigh, prof: thighProf, bumps: s > 0 ? thighBumps : flip(thighBumps), cap: [.9, .8] }));
    const kn = node(hp, 0, -P.thigh, 0, 'XYZ'); j['knee' + L] = kn;
    add(kn, tube({ len: P.shin, prof: shinProf, bumps: s > 0 ? shinBumps : flip(shinBumps), cap: [.8, .7] }));
    const an = node(kn, 0, -P.shin, 0, 'XYZ'); j['ankle' + L] = an;
    const foot = add(an, tube({ len: P.footLen, prof: footProf, cap: [.9, .8] }));
    foot.rotation.x = -Math.PI / 2; foot.position.set(0, -P.ankle + .042, -.045);
  }

  // ——— joints: a sphere at each knee, elbow, ankle and wrist fills the gap between the two segments ———
  const jointGeo = (id, r) => {
    const g = new THREE.SphereGeometry(r, 28, 20), n = g.attributes.position.count;
    g.setAttribute('aMid', new THREE.Float32BufferAttribute(new Float32Array(n).fill(MID[id] || 0), 1));
    g.setAttribute('aMw', new THREE.Float32BufferAttribute(new Float32Array(n).fill(id ? .9 : 0), 1));
    return g;
  };
  for (const L of ['L', 'R']) {
    add(j['knee' + L], jointGeo('knees', .049 * lr));
    add(j['elbow' + L], jointGeo('elbows', .032 * ar));
    add(j['ankle' + L], jointGeo(null, .031 * lr));
    add(j['wrist' + L], jointGeo('grip', .024 * ar));
  }

  // ——— clothing: a sports top and shorts, cut from the same tubes, a little larger ———
  if (o.top ?? sex === 'female') {
    const topGeo = tube({ len: P.torso, prof: torsoProf, bumps: torsoBumps, off: torsoOff, from: .085, to: .4, grow: 1.025 });
    topGeo.translate(0, torsoTop - (torsoTop - P.torso * waistT), 0);
    add(chest, topGeo, clothMat);
    // straps: from the top of the front, over the shoulder between the neck and the arm, down to the back
    for (const s of [1, -1]) {
      const pts = [[.1, .6], [.02, .58], [-.2, .86], [-.47, 1.57], [-.2, 2.28], [.02, 2.5], [.1, 2.56]]
        .map(([t, a]) => torsoPoint(t, s * a, 1.03).add(new THREE.Vector3(0, P.torso * waistT + (t < 0 ? .004 : 0), 0)));
      add(chest, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .0075, 8, false), clothMat);
    }
  }
  {
    const shortsGeo = tube({ len: P.torso, prof: torsoProf, bumps: torsoBumps, off: torsoOff, from: .64, to: 1, grow: 1.018, cap: [0, .28] });
    shortsGeo.translate(0, torsoTop, 0);
    add(hips, shortsGeo, clothMat);
    const legTo = o.shorts === 'long' || sex === 'male' ? .5 : .46;
    for (const s of [1, -1]) add(j['hip' + (s > 0 ? 'L' : 'R')], tube({ len: P.thigh, prof: thighProf, bumps: s > 0 ? thighBumps : flip(thighBumps), to: legTo, grow: 1.022 }), clothMat);
  }

  // ——— posing ———
  const D = Math.PI / 180;
  const set = (n, [x = 0, y = 0, z = 0] = []) => n.rotation.set(x * D, y * D, z * D);
  const DOWN = new THREE.Vector3(0, -1, 0), UPY = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  const qTw = new THREE.Quaternion(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qX = new THREE.Quaternion();
  const vA = new THREE.Vector3(), vB = new THREE.Vector3();
  /**
   * Points a limb (it hangs straight down at 0, 0): flex swings it forward (90 = straight ahead, 170 = overhead),
   * abduct swings it out to its side (90 = straight out), and the two combine (flex 90 + abduct 90 = out to the side at
   * shoulder height, so a fly is abduct on a flexed arm). twist turns it about its own length.
   */
  function aim(n, s, f = 0, ab = 0, tw = 0) {
    const F = Math.min(f, 176) * D, A = ab * D;
    dir.set(s * Math.sin(A), -Math.cos(A) * Math.cos(F), Math.cos(A) * Math.sin(F)).normalize();
    n.quaternion.setFromUnitVectors(DOWN, dir).multiply(qTw.setFromAxisAngle(UPY, s * tw * D));
  }
  /**
   * pose: { hips: [lean forward, turn, tilt], chest, neck, head: same; shoulderL/R: [flex, abduct, twist];
   *   elbowL/R: bend; wristL/R: [flex, twist, deviate]; hipL/R: [flex, abduct, twist]; kneeL/R: bend; ankleL/R: toes up;
   *   seat: [x, y, z] where the hip joints sit (seated moves; otherwise the feet stay planted on the floor);
   *   root: [x, y, z] extra offset }   (degrees and metres)
   * Standing, the body is moved so both feet stay where they stand, flat on the floor, however the joints bend.
   */
  function setPose(p = {}) {
    hips.position.set(0, hipY, 0);
    const h = p.hips || [0, 0, 0]; set(hips, [h[0], h[1], h[2]]);
    const c = p.chest || [0, 0, 0]; set(chest, [c[0], c[1], c[2]]);
    const n = p.neck || [0, 0, 0]; set(neckN, [n[0], n[1], n[2]]);
    const hd = p.head || [0, 0, 0]; set(head, [hd[0], hd[1], hd[2]]);
    for (const s of [1, -1]) {
      const L = s > 0 ? 'L' : 'R';
      aim(j['shoulder' + L], s, ...(p['shoulder' + L] || []));
      set(j['elbow' + L], [-(p['elbow' + L] ?? 0), 0, 0]);
      const [wf = 0, wt = 0, wd = 0] = p['wrist' + L] || [];
      set(j['wrist' + L], [-wf, s * wt, s * wd]);
      aim(j['hip' + L], s, ...(p['hip' + L] || []));
      set(j['knee' + L], [p['knee' + L] ?? 0, 0, 0]);
    }
    root.updateMatrixWorld(true);
    if (p.seat) hips.position.set(p.seat[0], p.seat[1], p.seat[2]);
    else {
      // keep the feet where they stand: move the body so the ankles return to their place on the floor
      j.ankleL.getWorldPosition(vA); j.ankleR.getWorldPosition(vB); root.worldToLocal(vA); root.worldToLocal(vB);
      hips.position.x -= (vA.x + vB.x) / 2; hips.position.z -= (vA.z + vB.z) / 2;
      hips.position.y -= Math.min(vA.y, vB.y) - P.ankle;
    }
    if (p.root) hips.position.add(vA.set(p.root[0], p.root[1], p.root[2]));
    root.updateMatrixWorld(true);
    // feet flat on the floor (facing ahead), then any extra toes-up angle
    root.getWorldQuaternion(qA);
    for (const s of [1, -1]) {
      const L = s > 0 ? 'L' : 'R', an = j['ankle' + L];
      an.parent.getWorldQuaternion(qB);
      an.quaternion.copy(qB.invert().multiply(qA));
      const toes = p['ankle' + L]; if (toes) an.quaternion.multiply(qX.setFromAxisAngle(vB.set(1, 0, 0), -toes * D));
    }
    root.updateMatrixWorld(true);
  }

  /** muscles: { name: strength } in the highlight colour, or { name: [colour, strength] }; groups left out go dark. */
  function setMuscles(map = {}) {
    for (let i = 1; i < MUSCLES.length; i++) {
      const v = map[MUSCLES[i]], u = skin.userData.uMus.value[i];
      if (v == null) { u.w = 0; continue; }
      const [col, k] = Array.isArray(v) ? [new THREE.Color(v[0]), v[1] ?? 1] : [highlight, v];
      u.set(col.r, col.g, col.b, k);
    }
  }

  setPose({});
  return { root, j, setPose, setMuscles, skin, cloth: clothMat, meshes, height: hipY + torsoTop + P.neck + P.head[1] * 2 + .04, hipY };
}
