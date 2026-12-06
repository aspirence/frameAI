// Gym kit for the fitness films, built in code: barbells, kettlebells, an adjustable bench, a mat, a plyo box, a power
// tower, a cable tower with its attachments and cable, and seated leg machines. The look is commercial kit seen up
// close: black powder-coated steel tube with softly rounded edges, black vinyl pads with piped seams, chrome rods and
// pins, small yellow pin knobs, rubber feet and plastic end caps. No names, logos or text anywhere. Plain colours only
// (no textures), so every piece goes through GLTFExporter and Blender's glTF importer as it is (blender.js, render.py).
//
// Metres, y up; the figure faces +z, its left is +x. Each builder returns a THREE.Group and keeps in group.userData the
// numbers the poses are written against (plain numbers, or THREE.Vector3s in the group's own frame).
// The parts that move inside a piece (the leg machine's lever, a stack's rising plates and its cable, the rope's
// ferrule, strands and end stops) have a name of their own and userData.moving = true. Each moves by its own transform
// only, never by changing geometry, and nothing under it moves against it, so a film can hand each to Blender as a prop
// (blender.js) and it moves there too. A piece the film moves whole (a barbell, a kettlebell, an attachment, a cable)
// isn't marked: the film hands it over itself. The bench's back is set when the bench is built (another incline,
// another bench). userData's functions (update, setAngle, setLift) and Vector3s don't survive clone(): build again.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { dumbbell } from './equipment.js';

const D2R = Math.PI / 180;
const _Y = new THREE.Vector3(0, 1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const v3 = p => (p.isVector3 ? p : V(p[0], p[1], p[2]));

/** The finishes, a fresh set for each piece (recolouring one piece leaves the others alone). */
function finishes() {
  const std = (name, color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ name, color, roughness, metalness });
  return {
    steel: std('steel', '#1d1e21', .45, .3),            // powder-coated frame
    plate: std('stack plate', '#232427', .5, .35),      // weight stack plates
    vinyl: new THREE.MeshPhysicalMaterial({ name: 'vinyl', color: '#151517', roughness: .55, metalness: 0, clearcoat: .3, clearcoatRoughness: .45 }),
    chrome: std('chrome', '#c8ccd2', .25, .95),
    knurl: std('knurl', '#9a9ea6', .55, .9),            // knurled bar steel: matte
    yellow: std('yellow', '#e6b422', .42),
    rubber: std('rubber', '#141416', .85),              // feet, grips, end stops, tyres
    plastic: std('plastic', '#0f0f11', .45),            // end caps, pulley wheels, collars
    cable: std('cable', '#0c0c0d', .35),
    board: std('board', '#0a0a0b', .8),                 // the boards under the pads
    hole: std('hole', '#030303', .95),
  };
}
const shadows = g => { g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; };
/** Marks a part that moves inside its piece (by its own transform), and names it. */
const moving = (o, name) => { o.name = name; o.userData.moving = true; return o; };

// —— geometry, made once and shared: a piece never changes its geometry, only transforms ——
const GEO = new Map();
const geo = (k, make) => { let g = GEO.get(k); if (!g) GEO.set(k, (g = make())); return g; };
const key = (...a) => a.map(x => (typeof x === 'number' ? +x.toFixed(5) : x)).join(' ');
const rbox = (w, h, d, r = .006, s = 2) => geo(key('rbox', w, h, d, r, s), () => new RoundedBoxGeometry(w, h, d, s, r));
const cylY = (r, h, seg = 24, open = false) => geo(key('cyl', r, h, seg, open), () => new THREE.CylinderGeometry(r, r, h, seg, 1, open));
const cylX = (r, h, seg = 24, open = false) => geo(key('cylx', r, h, seg, open), () => new THREE.CylinderGeometry(r, r, h, seg, 1, open).rotateZ(Math.PI / 2));
const cylZ = (r, h, seg = 24, open = false) => geo(key('cylz', r, h, seg, open), () => new THREE.CylinderGeometry(r, r, h, seg, 1, open).rotateX(Math.PI / 2));
/** A solid of revolution from [r, y] points round y (turned to lie along x or z with ax). name: unique to the points. */
const lathe = (name, pts, seg = 48, ax = 'y') => geo(key('lathe', name, seg, ax), () => {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  if (ax === 'x') g.rotateZ(-Math.PI / 2);
  if (ax === 'z') g.rotateX(Math.PI / 2);
  return g;
});
/** [x, y] points along an arc round (cx, cy), radius r, from a0 to a1 degrees in n steps. */
const arc = (cx, cy, r, a0, a1, n = 4) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * D2R; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });

function put(parent, g, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); parent.add(o); return o; }
/** A rounded box filling the space between two corners: a steel tube along an axis, a plate, a foot. */
function block(parent, a, b, m, r = .006, s = 2) {
  return put(parent, rbox(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2]), r, s), m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}
/** A rectangular tube from a to b at any angle, w across (towards `side`, default x) and d deep. */
function beam(parent, a, b, w, d, m, r = .006, side = [1, 0, 0]) {
  a = v3(a); b = v3(b);
  const Y = V().subVectors(b, a), len = Y.length(); Y.divideScalar(len);
  const X = v3(side).clone(); X.addScaledVector(Y, -X.dot(Y)).normalize();
  const o = put(parent, rbox(w, len, d, r), m);
  o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, V().crossVectors(X, Y)));
  o.position.addVectors(a, b).multiplyScalar(.5);
  return o;
}
/** A round rod from a to b. */
function rod(parent, a, b, r, m, seg = 20, open = false) {
  a = v3(a); b = v3(b);
  const d = V().subVectors(b, a), len = d.length();
  const o = put(parent, cylY(r, len, seg, open), m);
  o.quaternion.setFromUnitVectors(_Y, d.divideScalar(len));
  o.position.addVectors(a, b).multiplyScalar(.5);
  return o;
}
/** A round bar bent along a polyline, each corner rounded to radius rb (a bent tube, a curl bar, a handle's loop). */
function bentRodGeo(pts, r, rb, segs = 120, radial = 16) {
  const P = pts.map(v3), path = new THREE.CurvePath();
  let from = P[0];
  for (let i = 1; i < P.length - 1; i++) {
    const c = P[i], da = V().subVectors(P[i - 1], c), db = V().subVectors(P[i + 1], c);
    const la = da.length(), lb = db.length(); da.divideScalar(la); db.divideScalar(lb);
    const cut = Math.min(rb / Math.tan(da.angleTo(db) / 2), la * .5, lb * .5);
    const p0 = c.clone().addScaledVector(da, cut), p1 = c.clone().addScaledVector(db, cut);
    path.add(new THREE.LineCurve3(from, p0)); path.add(new THREE.QuadraticBezierCurve3(p0, c.clone(), p1));
    from = p1;
  }
  path.add(new THREE.LineCurve3(from, P[P.length - 1]));
  return new THREE.TubeGeometry(path, segs, r, radial, false);
}
/** A flat plate cut from a 2D shape drawn in (z, y), t thick along x, centred on x = 0; its edges eased. */
function sidePlate(name, shape, t = .006) {
  return geo(key('plate', name, t), () => {
    const e = Math.min(.0012, t * .2);
    return new THREE.ExtrudeGeometry(shape, { depth: t - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelSegments: 1, curveSegments: 10 })
      .translate(0, 0, -(t - 2 * e) / 2).rotateY(-Math.PI / 2);
  });
}
const roundRectShape = (z0, y0, z1, y1, r) => {
  const s = new THREE.Shape();
  s.moveTo(z0 + r, y0); s.lineTo(z1 - r, y0); s.absarc(z1 - r, y0 + r, r, -Math.PI / 2, 0); s.lineTo(z1, y1 - r);
  s.absarc(z1 - r, y1 - r, r, 0, Math.PI / 2); s.lineTo(z0 + r, y1); s.absarc(z0 + r, y1 - r, r, Math.PI / 2, Math.PI);
  s.lineTo(z0, y0 + r); s.absarc(z0 + r, y0 + r, r, Math.PI, Math.PI * 1.5);
  return s;
};
/** A hex bolt head with its washer, at p, facing `dir` (a unit axis vector). */
function bolt(parent, p, dir, m, r = .0075) {
  const g = new THREE.Group(); g.position.copy(v3(p)); g.quaternion.setFromUnitVectors(_Y, v3(dir));
  put(g, cylY(r * 1.75, .0018, 20), m, 0, .0009, 0);
  put(g, cylY(r, .0055, 6), m, 0, .0018 + .00275, 0);
  parent.add(g); return g;
}
/** A plastic cap closing a tube's end: the tube's section w × d, at p, facing dir ('x', '-x', 'y', 'z', '-z' …). */
function endCap(parent, p, dir, w, d, m) {
  const t = .007, [x, y, z] = p, s = dir.startsWith('-') ? -1 : 1, ax = dir.slice(-1);
  const size = ax === 'x' ? [t, w + .003, d + .003] : ax === 'y' ? [w + .003, t, d + .003] : [w + .003, d + .003, t];
  const o = put(parent, rbox(...size, .0025), m, x, y, z);
  o.position[ax] += s * t / 2;
  return o;
}

// —— upholstery: a surface swept round a rounded rectangle ——
/** Samples round a rounded rectangle (half sizes a × b in x and z, corner radius r): [x, z, nx, nz] (point, outward normal). */
function roundRect(a, b, r, n = 6) {
  const pts = [];
  for (const [sx, sz, q] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]])
    for (let i = 0; i <= n; i++) {
      const t = (q + i / n) * Math.PI / 2, nx = Math.cos(t), nz = Math.sin(t);
      pts.push([sx * (a - r) + nx * r, sz * (b - r) + nz * r, nx, nz]);
    }
  return pts;
}
/** The outline `out` swept along a profile of rings [o, y, nh, ny] (offset out from the outline, height, and the normal's
 * outward and upward parts); caps close the first ring (facing up) and the last (facing down) with flat lids. */
function sweepGeo(out, prof, { capTop = false, capBottom = false } = {}) {
  const pos = [], nor = [], idx = [], N = out.length;
  for (const [o, y, nh, ny] of prof) {
    const l = Math.hypot(nh, ny) || 1;
    for (const [x, z, nx, nz] of out) { pos.push(x + nx * o, y, z + nz * o); nor.push(nx * nh / l, ny / l, nz * nh / l); }
  }
  for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < N; j++) {
    const j2 = (j + 1) % N, a = i * N + j, b = (i + 1) * N + j, c = (i + 1) * N + j2, d = i * N + j2;
    idx.push(a, d, b, b, d, c);
  }
  const lid = (ring, up) => {
    const [o, y] = prof[ring], c = pos.length / 3, ny = up ? 1 : -1;
    pos.push(0, y, 0); nor.push(0, ny, 0);
    for (const [x, z, nx, nz] of out) { pos.push(x + nx * o, y, z + nz * o); nor.push(0, ny, 0); }
    for (let j = 0; j < N; j++) { const j2 = (j + 1) % N; up ? idx.push(c, c + 1 + j2, c + 1 + j) : idx.push(c, c + 1 + j, c + 1 + j2); }
  };
  if (capTop) lid(0, true);
  if (capBottom) lid(prof.length - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
/**
 * An upholstered pad's shape, w (x) × l (z) × t, its top's middle at the origin: the top crowned a little and rolling
 * into a rounded edge (radius re), straight sides, a tighter edge underneath (rb), the corners rounded to rc seen from
 * above. Also where its seams run: round the top edge and round the bottom edge.
 */
function padShape(w, l, t, { rc = .05, re = .022, rb = .008, crown = .003, n = 6 } = {}) {
  let cw = Math.min(Math.max(.004, rc - re), .035);
  const f0 = crown > 0 ? Math.atan(2 * crown / cw) : 0, ow = re * (1 - Math.sin(f0)), rcc = Math.max(.004, rc - ow);
  cw = Math.min(cw, rcc);
  const out = roundRect(w / 2 - ow, l / 2 - ow, rcc, n), prof = [];
  if (crown > 0) for (let i = 0; i <= 4; i++) { const f = i / 4; prof.push([-cw * (1 - f), -crown * f * f, 2 * crown * f / cw, 1]); }
  else prof.push([0, 0, 0, 1]);
  const oc = -re * Math.sin(f0), yc = -crown - re * Math.cos(f0);
  for (let i = 1; i <= 8; i++) { const p = f0 + (Math.PI / 2 - f0) * i / 8; prof.push([oc + re * Math.sin(p), yc + re * Math.cos(p), Math.sin(p), Math.cos(p)]); }
  for (let i = 0; i <= 4; i++) { const p = Math.PI / 2 * i / 4; prof.push([ow - rb + rb * Math.cos(p), -t + rb - rb * Math.sin(p), Math.cos(p), -Math.sin(p)]); }
  const ps = Math.max(f0, Math.PI * .27), pb = Math.PI / 4;
  return {
    out, prof, ow, rcc, a: w / 2 - ow, b: l / 2 - ow,
    seam: [oc + re * Math.sin(ps), yc + re * Math.cos(ps), Math.sin(ps), Math.cos(ps)],
    seamLow: [ow - rb + rb * Math.cos(pb), -t + rb - rb * Math.sin(pb), Math.cos(pb), -Math.sin(pb)],
  };
}
/** Piping: a cord of radius rho laid round the outline at a seam (as padShape gives it), standing a little proud. */
function pipeGeo(out, [o, y, nh, ny], rho = .0022) {
  const l = Math.hypot(nh, ny), cx = o + nh / l * rho * .35, cy = y + ny / l * rho * .35, prof = [];
  for (let k = 0; k <= 8; k++) { const a = Math.PI / 2 - k / 8 * Math.PI * 2; prof.push([cx + rho * Math.cos(a), cy + rho * Math.sin(a), Math.cos(a), Math.sin(a)]); }
  return sweepGeo(out, prof);
}
/** A vinyl pad on its board, w × l × t (padShape's options), the top's middle at the origin, a piped seam round the top. */
function pad(M, w, l, t, o = {}) {
  const g = new THREE.Group(), k0 = key('pad', w, l, t, o.rc, o.re, o.rb, o.crown);
  const s = geo(k0 + ' shape', () => padShape(w, l, t, o));
  put(g, geo(k0, () => sweepGeo(s.out, s.prof, { capTop: true, capBottom: true })), M.vinyl);
  if (o.seam !== false) put(g, geo(k0 + ' seam', () => pipeGeo(s.out, s.seam, o.pipe ?? .0022)), M.vinyl);
  if (o.board !== false) {
    const kb = key('board', w, l, o.rc), bs = geo(kb + ' shape', () => padShape(w - .012, l - .012, .012, { rc: Math.max(.006, (o.rc ?? .05) - .006), re: .003, rb: .003, crown: 0 }));
    put(g, geo(kb, () => sweepGeo(bs.out, bs.prof, { capTop: true, capBottom: true })), M.board, 0, -t, 0);
  }
  return g;
}
/** A foam roller pad along x: vinyl over foam, the ends rounded, plastic caps with a chrome bolt in the middle. */
function roller(M, r, l) {
  const g = new THREE.Group(), e = Math.min(.014, r * .3), h = l / 2;
  put(g, lathe(key('roller', r, l), [[.016, -h + .003], ...arc(r - e, -h + e, e, -90, 0, 5), ...arc(r - e, h - e, e, 0, 90, 5), [.016, h - .003]], 40, 'x'), M.vinyl);
  for (const s of [1, -1]) {
    put(g, cylX(.024, .008, 28), M.plastic, s * (h - .002), 0, 0);
    put(g, cylX(.008, .006, 6), M.chrome, s * (h + .004), 0, 0);
  }
  return g;
}
/** A grooved pulley wheel (black nylon) along x, radius R, w wide, with its chrome bearing caps. */
function pulley(M, R, w = .022) {
  const g = new THREE.Group(), h = w / 2;
  put(g, lathe(key('pulley', R, w), [[.009, -h * .75], [R * .42, -h * .75], [R * .5, -h], [R - .002, -h], [R, -h + .002], [R, -h * .5],
    [R - .006, -h * .25], [R - .008, 0], [R - .006, h * .25], [R, h * .5], [R, h - .002], [R - .002, h], [R * .5, h], [R * .42, h * .75], [.009, h * .75]], 40, 'x'), M.plastic);
  for (const s of [1, -1]) put(g, cylX(.011, .004, 20), M.chrome, s * (h * .75 + .002), 0, 0);
  return g;
}
/** A pull pin: a chrome pin along +z with a yellow knob on its end, its tip at the origin, l long. */
function pin(M, l = .1, r = .0055) {
  const g = new THREE.Group();
  put(g, cylZ(r, l, 14), M.chrome, 0, 0, l / 2);
  put(g, lathe('knob', [[0, 0], [.0075, 0], [.011, .003], [.015, .008], [.0155, .012], [.0155, .022], [.014, .027], [.009, .03], [0, .0305]], 28, 'z'), M.yellow, 0, 0, l - .004);
  return g;
}

// —————————————————————————— free weights ——————————————————————————

/** A rubber bumper plate, 450 mm across, T thick, along x: a recessed face, a full-width rim, a steel hub. */
function bumper(T) {
  const h = T / 2, R = .225;
  return lathe(key('bumper', T), [[.046, -h + .002], [.049, -h], [.075, -h], [.079, -h + .0035], [.184, -h + .0035], [.188, -h], [R - .008, -h],
    ...arc(R - .008, -h + .008, .008, -90, 0, 4).slice(1), [R, h - .008], ...arc(R - .008, h - .008, .008, 0, 90, 4).slice(1),
    [.188, h], [.184, h - .0035], [.079, h - .0035], [.075, h], [.049, h], [.046, h - .002]], 72, 'x');
}

/**
 * An Olympic barbell, 2.2 m (ez: an EZ curl bar, 1.2 m, with its zigzag grip), loaded to kg in all (the bar itself:
 * 20 kg, the EZ bar 10) with black rubber bumper plates 450 mm across and small iron change plates, held by lock-jaw
 * collars; below 20 kg, just the bar. Centred on the middle of the bar, the bar along x. The EZ bar's bends lie in the
 * x–z plane, its grips angled back towards −z (the hands at ±gripHalf, gripZ). userData: radius (the largest plate's,
 * or the sleeve's with no plates: what the bar rests at on the floor), gripHalf (half the usual hand spacing).
 */
export function barbell({ kg = 40, ez = false, plate = '#1b1b1d', ring = null } = {}) {
  const g = new THREE.Group(), M = finishes();
  const L = ez ? 1.2 : 2.2, own = ez ? 10 : 20, r = .014, rs = .025, half = L / 2;
  const inner = ez ? .39 : .655, x0 = inner + .03;   // the inner collars' faces; the sleeves run from ±x0 to the ends
  if (ez) {
    const P = [[-inner - .005, 0, 0], [-.195, 0, 0], [-.085, 0, -.045], [-.025, 0, 0], [.025, 0, 0], [.085, 0, -.045], [.195, 0, 0], [inner + .005, 0, 0]];
    put(g, geo('ez bar', () => bentRodGeo(P, r, .022, 260, 20)), M.chrome);
    for (const [a, b] of [[[.085, -.045], [.195, 0]], [[.025, 0], [.085, -.045]]]) for (const s of [1, -1]) {
      const A = V(s * a[0], 0, a[1]), B = V(s * b[0], 0, b[1]), u = V().subVectors(B, A).normalize();
      rod(g, A.clone().addScaledVector(u, .017), B.clone().addScaledVector(u, -.017), r + .0003, M.knurl, 20, true);
    }
  } else {
    // smooth and knurled bands: the centre knurl, then the main knurl with its marks 810 and 910 mm apart
    const bands = [[.06, .215, 0], [.215, .4025, 1], [.4025, .4075, 0], [.4075, .4525, 1], [.4525, .4575, 0], [.4575, .625, 1], [.625, inner + .002, 0]];
    put(g, cylX(r, .12, 24, true), M.knurl);
    for (const [a, b, k] of bands) for (const s of [1, -1]) put(g, cylX(r, b - a, 24, true), k ? M.knurl : M.chrome, s * (a + b) / 2, 0, 0);
  }
  const len = half - x0;
  const collar = lathe(key('collar', r), [[r, -.015], [.03, -.015], [.034, -.0135], [.036, -.0095], [.036, .0095], [.034, .0135], [.03, .015], [rs, .015]], 40, 'x');
  const sleeve = lathe(key('sleeve', len), [[rs, 0], [rs, .02], [rs - .0007, .0205], [rs - .0007, .0235], [rs, .024], [rs, len - .03], [rs - .0007, len - .0295],
    [rs - .0007, len - .0265], [rs, len - .026], [rs, len - .004], [rs - .002, len - .001], [rs - .004, len], [.013, len], [.011, len - .002], [0, len - .002]], 40, 'x');
  // the plates for one side: bumpers first, the heaviest innermost, then change plates
  const per = kg >= 20 ? Math.max(0, (kg - own) / 2) : 0, list = [];
  let left = per + 1e-6;
  for (const [w, t] of [[25, .084], [20, .07], [15, .056], [10, .045], [5, .03]]) while (left >= w) { list.push({ w, t, R: .225 }); left -= w; }
  for (const [w, t, R] of [[2.5, .016, .105], [1.25, .012, .085]]) while (left >= w) { list.push({ w, t, R }); left -= w; }
  const rubber = new THREE.MeshStandardMaterial({ name: 'bumper', color: plate, roughness: .72, metalness: 0 });
  const ringM = ring && new THREE.MeshStandardMaterial({ name: 'plate ring', color: ring, roughness: .6, metalness: 0 });
  let loaded = own, radius = rs;
  for (const s of [1, -1]) {
    const side = new THREE.Group(); side.rotation.y = s > 0 ? 0 : Math.PI; g.add(side);   // built for +x, turned round for −x
    put(side, collar, M.chrome, inner + .015, 0, 0);
    put(side, sleeve, M.chrome, x0, 0, 0);
    let x = x0 + .002;
    for (const p of list) {
      if (x + p.t > half - .05) break;
      const c = x + p.t / 2;
      if (p.R > .2) {
        put(side, bumper(p.t), rubber, c, 0, 0);
        const hi = p.t / 2 + .0008;
        put(side, lathe(key('hub', p.t), [[.0256, -hi], [.047, -hi], [.049, -hi + .0015], [.049, hi - .0015], [.047, hi], [.0256, hi], [.0256, -hi]], 40, 'x'), M.chrome, c, 0, 0);
        if (ringM) for (const f of [1, -1]) { const o = put(side, geo('plate ring', () => new THREE.RingGeometry(.15, .166, 72)), ringM, c + f * (p.t / 2 - .0032), 0, 0); o.rotation.y = f * Math.PI / 2; }
      } else {
        const h = p.t / 2;
        put(side, lathe(key('change', p.R, p.t), [[.0256, -h], [p.R - .004, -h], [p.R, -h + .004], [p.R, h - .004], [p.R - .004, h], [.06, h], [.056, h - .0025], [.0256, h - .0025], [.0256, -h]], 56, 'x'), M.steel, c, 0, 0);
      }
      x += p.t + .001; radius = Math.max(radius, p.R); if (s > 0) loaded += 2 * p.w;
    }
    if (x > x0 + .01) {   // a lock-jaw collar outside the plates
      const c = x + .021;
      put(side, lathe('lockjaw', [[rs + .0004, -.02], [.04, -.02], [.0435, -.0165], [.0435, .0165], [.04, .02], [rs + .0004, .02], [rs + .0004, -.02]], 36, 'x'), M.plastic, c, 0, 0);
      put(side, rbox(.03, .011, .048, .004), M.plastic, c, .047, -.004);
      put(side, cylX(.005, .034, 12), M.chrome, c, .046, .022);
    }
  }
  g.userData = { radius, gripHalf: ez ? .14 : .3, gripZ: ez ? -.0225 : 0, length: L, kg: loaded };
  return shadows(g);
}

/**
 * A cast-iron kettlebell, powder-coated, sized by kg (a 12 kg bell is about 17 cm across, 23 cm tall). Centred on the
 * middle of the handle, the handle along z, the bell hanging below. userData: drop (handle's middle to the bell's
 * bottom), radius (the bell's), handle (the handle's radius), width (inside the window).
 */
export function kettlebell({ kg = 12, color = '#1b1b1d' } = {}) {
  const g = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ name: 'kettlebell', color, roughness: .5, metalness: .15 });
  const Rb = (.13 + .0032 * kg) / 2, H = .19 + .0037 * kg, hr = Math.min(.0195, .014 + .0002 * kg), drop = H - hr;
  const rf = .5 * Rb, yc = -drop + Math.sqrt(Rb * Rb - rf * rf), b0 = Math.asin(rf / Rb) + .06;
  // the bell: a ball on a flat foot
  const pts = [[0, -drop], [rf - .012, -drop], [rf - .004, -drop + .001]];
  for (let i = 0; i <= 26; i++) { const b = b0 + (Math.PI - b0) * i / 26; pts.push([Rb * Math.sin(b), yc - Rb * Math.cos(b)]); }
  put(g, lathe(key('bell', kg), pts, 56), iron);
  // the handle: the horns rise from the bell, flaring out a little, round into the bar on top
  const thb = 38 * D2R, zb = Rb * Math.sin(thb), yb = yc + Rb * Math.cos(thb), win = .62 * 2 * Rb, zt = win / 2 + hr;
  const dir = V(0, -yb, zt - zb).normalize(), P0 = V(0, yb, zb).addScaledVector(dir, -.02);
  put(g, geo(key('kb handle', kg), () => bentRodGeo([[0, P0.y, P0.z], [0, 0, zt], [0, 0, -zt], [0, P0.y, -P0.z]], hr, .026, 150, 24)), iron);
  // where each horn meets the bell, a cast fillet
  const flare = lathe(key('kb flare', kg), [[hr * 1.8, -.014], [hr * 1.62, 0], [hr * 1.3, .007], [hr * 1.1, .015], [hr * .99, .026]], 28);
  for (const s of [1, -1]) {
    const f = put(g, flare, iron, 0, yb, s * zb);
    f.quaternion.setFromUnitVectors(_Y, V(0, dir.y, s * dir.z));
  }
  g.userData = { drop, radius: Rb, handle: hr, width: win, kg };
  return shadows(g);
}

// —————————————————————————— floor kit ——————————————————————————

/** An exercise mat on the floor, 8 mm thick, its corners rounded, the long side along z; centred on the floor. userData.top. */
export function mat({ length = 1.8, width = .62, color = '#2b2c30' } = {}) {
  const g = new THREE.Group(), t = .008;
  const m = new THREE.MeshStandardMaterial({ name: 'mat', color, roughness: .88, metalness: 0 });
  const s = padShape(width, length, t, { rc: .035, re: .003, rb: .002, crown: 0, n: 8 });
  put(g, sweepGeo(s.out, s.prof, { capTop: true, capBottom: true }), m, 0, t, 0);
  g.userData = { top: t, length, width };
  return shadows(g);
}

/**
 * A plyo box, w (x) × d (z) × h, on the floor, centred. kind 'foam' (default): black vinyl over foam, edges rounded and
 * piped; 'wood': birch plywood with hand holds. userData.top = h.
 */
export function box({ h = .5, w = .6, d = .45, kind = 'foam' } = {}) {
  const g = new THREE.Group(), M = finishes();
  if (kind === 'wood') {
    // 18 mm birch plywood, varnished, its seven plies showing at the edges; a hand hold routed through each side
    const T = .018, N = 7;
    const face = new THREE.MeshPhysicalMaterial({ name: 'plywood', color: '#d9bc90', roughness: .5, metalness: 0, clearcoat: .25, clearcoatRoughness: .5 });
    const core = new THREE.MeshStandardMaterial({ name: 'plywood core', color: '#9c7a4f', roughness: .7, metalness: 0 });
    const slab = (a, b) => geo(key('slab', ...a, ...b), () => new THREE.BoxGeometry(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])));
    const panel = (a, b, ax) => {   // corner to corner, its thickness along axis ax (0 x, 1 y, 2 z), in plies
      for (let i = 0; i < N; i++) {
        const lo = [...a], hi = [...b];
        lo[ax] = a[ax] + (b[ax] - a[ax]) * i / N; hi[ax] = a[ax] + (b[ax] - a[ax]) * (i + 1) / N;
        const o = put(g, slab(lo, hi), i % 2 ? core : face, (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
        o.userData.surface = 'wood';   // for render.py's wood grain
      }
    };
    panel([-w / 2, h - T, -d / 2], [w / 2, h, d / 2], 1);
    for (const s of [1, -1]) {
      panel([-w / 2, 0, s * d / 2], [w / 2, h - T, s * (d / 2 - T)], 2);
      panel([s * w / 2, 0, -d / 2 + T], [s * (w / 2 - T), h - T, d / 2 - T], 0);
      put(g, sidePlate(key('hand hold', h), roundRectShape(-.065, h * .72, .065, h * .72 + .038, .019), .0012), M.hole, s * (w / 2 + .0002), 0, 0);
    }
  } else {
    const s = padShape(w, d, h, { rc: .045, re: .03, rb: .022, crown: .002, n: 8 });
    put(g, sweepGeo(s.out, s.prof, { capTop: true, capBottom: true }), M.vinyl, 0, h, 0);
    put(g, pipeGeo(s.out, s.seam, .0028), M.vinyl, 0, h, 0);
    put(g, pipeGeo(s.out, s.seamLow, .0028), M.vinyl, 0, h, 0);
    // the corner seams, upright
    const yTop = h + s.seam[1], yLow = h + s.seamLow[1], rr = s.rcc + s.ow + .0028 * .35;
    for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      const cx = sx * (s.a - s.rcc) + sx * rr * Math.SQRT1_2, cz = sz * (s.b - s.rcc) + sz * rr * Math.SQRT1_2;
      put(g, cylY(.0028, yTop - yLow, 8, true), M.vinyl, cx, (yTop + yLow) / 2, cz);
    }
  }
  g.userData = { top: h, w, d, kind };
  return shadows(g);
}

// —————————————————————————— the bench ——————————————————————————

/**
 * An adjustable bench: a flat seat (0.34 m, its top at 0.45) and a back pad (0.84 m) hinged at the seat's rear end,
 * raised by incline degrees (0 flat, 85 upright); pads 0.27 wide, 0.07 thick. A steel spine on front and rear floor
 * bars, small wheels at the front, a handle at the back; the back rides on fan-shaped hinge plates whose arc slot runs
 * round the hinge on the pads' surface, and rests on a support arm whose foot sits in the ladder on the spine.
 * Origin on the floor below the hinge; the seat runs towards +z, the back pad towards −z (the head end).
 * userData: top, hinge (on the pad surface at the hinge), seatLen, backLen, incline, width, head (the back pad's far
 * end on its surface), seatFront (z of the seat's front end).
 */
export function bench({ incline = 0 } = {}) {
  const g = new THREE.Group(), M = finishes();
  const TOP = .45, T = .07, W = .27, SEAT = .34, BACK = .84, GAP = .003;
  const deg = Math.min(85, Math.max(0, incline)), th = deg * D2R;
  const seat = pad(M, W, SEAT, T, { rc: .055 }); seat.position.set(0, TOP, GAP + SEAT / 2); g.add(seat);

  // —— the frame ——
  const SP = [.072, .172];                                          // the spine's bottom and top (50 × 100 tube)
  block(g, [-.025, SP[0], -.86], [.025, SP[1], .36], M.steel);
  endCap(g, [0, (SP[0] + SP[1]) / 2, .36], 'z', .05, .1, M.plastic);
  endCap(g, [0, (SP[0] + SP[1]) / 2, -.86], '-z', .05, .1, M.plastic);
  for (const [z0, z1] of [[.27, .33], [-.83, -.77]]) {              // floor bars, on rubber feet
    block(g, [-.29, .012, z0], [.29, .072, z1], M.steel);
    for (const s of [1, -1]) {
      endCap(g, [s * .29, .042, (z0 + z1) / 2], s > 0 ? 'x' : '-x', .06, .06, M.plastic);
      block(g, [s * .255 - .028, 0, z0 + .004], [s * .255 + .028, .0125, z1 - .004], M.rubber, .004);
      block(g, [s * .025, .066, z0 + .006], [s * .031, .15, z1 - .006], M.steel, .002);   // a bracket either side of the spine
      bolt(g, [s * .031, .122, (z0 + z1) / 2], [s, 0, 0], M.chrome, .006);
    }
  }
  // the seat: a post with gussets, a bracket under the board
  block(g, [-.03, SP[1], .14], [.03, .338, .2], M.steel);
  block(g, [-.024, .338, .03], [.024, .368, .32], M.steel, .004);
  const gus = new THREE.Shape(); gus.moveTo(0, 0); gus.lineTo(.07, 0); gus.lineTo(0, .07); gus.lineTo(0, 0);
  for (const s of [1, -1]) {
    put(g, sidePlate('gusset70', gus, .006), M.steel, 0, SP[1], s > 0 ? .2 : .14).rotation.y = s > 0 ? 0 : Math.PI;
    bolt(g, [s * .03, .32, .17], [s, 0, 0], M.chrome, .006);
  }
  // the hinge: a post standing between the back's hinge plates; its bolt rides in their arc slots
  const F = V(0, .335, -.1);
  block(g, [-.025, SP[1], -.125], [.025, .36, -.075], M.steel);
  rod(g, [-.044, F.y, F.z], [.044, F.y, F.z], .008, M.chrome, 16);
  for (const s of [1, -1]) bolt(g, [s * .0372, F.y, F.z], [s, 0, 0], M.chrome, .0085);
  // the ladder: notched plates either side of the spine, the support arm's foot rests on them
  const LAD = [-.845, -.17], toothTop = .207, footY = toothTop + .0095;
  const lad = new THREE.Shape(); lad.moveTo(LAD[0], .13); lad.lineTo(LAD[1], .13); lad.lineTo(LAD[1], toothTop);
  for (let z = LAD[1] - .03; z > LAD[0] + .02; z -= .045) { lad.lineTo(z + .011, toothTop); lad.absarc(z, toothTop, .011, 0, -Math.PI, true); }
  lad.lineTo(LAD[0], toothTop); lad.lineTo(LAD[0], .13);
  for (const s of [1, -1]) put(g, sidePlate('ladder', lad, .005), M.steel, s * .0275, 0, 0);
  // wheels at the front, a handle at the back
  const tyre = lathe('bench tyre', [[.021, -.0125], [.029, -.0125], [.033, -.0095], [.0345, -.0055], [.0345, .0055], [.033, .0095], [.029, .0125], [.021, .0125]], 36, 'x');
  const hub = lathe('bench hub', [[.006, -.011], [.0215, -.011], [.0215, .011], [.006, .011]], 28, 'x');
  for (const s of [1, -1]) {
    put(g, tyre, M.rubber, s * .31, .0375, .3); put(g, hub, M.plastic, s * .31, .0375, .3);
    put(g, cylX(.0065, .008, 6), M.chrome, s * .3265, .0375, .3);
  }
  put(g, geo('bench handle', () => bentRodGeo([[-.11, .06, -.8], [-.11, .14, -.915], [.11, .14, -.915], [.11, .06, -.8]], .0125, .04, 90, 16)), M.steel);
  put(g, cylX(.0165, .15, 24), M.rubber, 0, .14, -.915);

  // —— the back: everything that turns with the back pad, about the hinge on the pads' surface ——
  const back = new THREE.Group(); back.position.set(0, TOP, 0); back.rotation.x = th; g.add(back);
  const bp = pad(M, W, BACK, T, { rc: .055 }); bp.position.z = -GAP - BACK / 2; back.add(bp);
  block(back, [-.025, -.122, -.8], [.025, -.082, -.05], M.steel);    // its spine
  const R = .178, ch = Math.sqrt(R * R - .09 * .09), a1 = Math.atan2(-.09, ch);
  const fan = new THREE.Shape(); fan.moveTo(-ch, -.09); fan.lineTo(ch, -.09); fan.absarc(0, 0, R, a1, -Math.PI - a1, true);
  const rs = Math.hypot(F.y - TOP, F.z), p0 = Math.atan2(F.y - TOP, F.z), s0 = p0 - 5 * D2R, s1 = p0 + 90 * D2R, sw = .009;
  const slot = new THREE.Path(); slot.moveTo((rs + sw) * Math.cos(s0), (rs + sw) * Math.sin(s0));
  slot.absarc(0, 0, rs + sw, s0, s1, false); slot.absarc(rs * Math.cos(s1), rs * Math.sin(s1), sw, s1, s1 + Math.PI, false);
  slot.absarc(0, 0, rs - sw, s1, s0, true); slot.absarc(rs * Math.cos(s0), rs * Math.sin(s0), sw, s0 + Math.PI, s0 + 2 * Math.PI, false);
  fan.holes.push(slot);
  for (const s of [1, -1]) put(back, sidePlate('bench fan', fan, .006), M.steel, s * .031, 0, 0);
  // the support arm: hung from a lug under the back's spine, its foot on the ladder (the rearward of the two places a
  // straight arm of this length can reach)
  const Pa = V(0, -.142, -.3), La = .53;
  const Pw = Pa.clone().applyAxisAngle(V(1, 0, 0), th).add(V(0, TOP, 0));
  const foot = V(0, footY, Pw.z - Math.sqrt(Math.max(0, La * La - (Pw.y - footY) ** 2)));
  const footL = foot.clone().sub(V(0, TOP, 0)).applyAxisAngle(V(1, 0, 0), -th);
  for (const s of [1, -1]) block(back, [s * .0235 - .003, -.162, -.325], [s * .0235 + .003, -.118, -.275], M.steel, .003);
  rod(back, [-.033, Pa.y, Pa.z], [.033, Pa.y, Pa.z], .006, M.chrome, 12);
  beam(back, Pa, footL, .04, .04, M.steel, .005);
  rod(back, [-.045, footL.y, footL.z], [.045, footL.y, footL.z], .0095, M.chrome, 16);
  const hinge = V(0, TOP, 0), head = V(0, TOP + BACK * Math.sin(th), -BACK * Math.cos(th));
  g.userData = { top: TOP, hinge, seatLen: SEAT, backLen: BACK, incline: deg, width: W, head, seatFront: GAP + SEAT };
  return shadows(g);
}

// —————————————————————————— the power tower ——————————————————————————

/**
 * A free-standing power tower: a pull-up bar at 2.3 m along x (its ends angled forwards with rubber grips, for a
 * neutral grip), dip handles at 1.22 m at x = ±0.27 running along z with foam grips and forearm pads behind them, a
 * padded back rest, steps. Origin on the floor below the middle of the pull-up bar; the uprights stand behind (−z).
 * userData: bar, barZ, dip, dipX, dipZ (the grips' middle), barHalf (half the straight bar), pad (the back rest's
 * face, its middle).
 */
export function pullUpStation() {
  const g = new THREE.Group(), M = finishes();
  const UX = .47, UZ = [-.39, -.29], BAR = 2.3, DIP = 1.22, DX = .27;
  for (const s of [1, -1]) {
    const x0 = s * UX - .03, x1 = s * UX + .03;
    block(g, [x0, .01, -.95], [x1, .08, .5], M.steel);                      // floor runner
    endCap(g, [s * UX, .045, .5], 'z', .06, .07, M.plastic); endCap(g, [s * UX, .045, -.95], '-z', .06, .07, M.plastic);
    for (const z of [.44, -.89]) block(g, [x0 + .002, 0, z - .045], [x1 - .002, .0105, z + .045], M.rubber, .004);
    block(g, [x0, .08, UZ[0]], [x1, 2.26, UZ[1]], M.steel);                 // upright, 60 × 100
    beam(g, [s * UX, .07, .2], [s * UX, .62, UZ[1] + .01], .05, .05, M.steel); // braces, front and back
    beam(g, [s * UX, .07, -.82], [s * UX, .62, UZ[0] - .01], .05, .05, M.steel);
    block(g, [x0, 2.27, UZ[1]], [x1, 2.33, .04], M.steel);                  // the arm out to the bar
    endCap(g, [s * UX, 2.3, .04], 'z', .06, .06, M.plastic);
    const gs = new THREE.Shape(); gs.moveTo(0, 0); gs.lineTo(.13, 0); gs.lineTo(0, -.13); gs.lineTo(0, 0);
    put(g, sidePlate('tower gusset', gs, .006), M.steel, s * UX, 2.27, UZ[1]);
    // a step out of the upright's inside face: a plate on a gusset, a rubber tread
    const xi = s * (UX - .03), xs = s * (UX - .2);
    block(g, [xi, .434, UZ[0]], [xs, .442, UZ[1] + .1], M.steel, .003);
    block(g, [xi - s * .008, .442, UZ[0] + .008], [xs + s * .008, .446, UZ[1] + .092], M.rubber, .0015);
    const sg = new THREE.Shape(); sg.moveTo(0, 0); sg.lineTo(.14, 0); sg.lineTo(0, -.09); sg.lineTo(0, 0);
    put(g, sidePlate('step gusset', sg, .006), M.steel, xi, .434, -.34).rotation.y = -s * Math.PI / 2;
  }
  block(g, [-UX - .03, 2.26, UZ[0]], [UX + .03, 2.36, UZ[1]], M.steel);       // top beam
  for (const s of [1, -1]) endCap(g, [s * (UX + .03), 2.31, (UZ[0] + UZ[1]) / 2], s > 0 ? 'x' : '-x', .1, .1, M.plastic);
  block(g, [-UX + .03, .012, -.93], [UX - .03, .072, -.87], M.steel);          // rear floor bar
  block(g, [-UX + .03, .28, UZ[0] + .02], [UX - .03, .34, UZ[1] - .02], M.steel);   // crossbars: low, and the two for the back rest
  for (const y of [.94, 1.36]) block(g, [-UX + .03, y - .03, UZ[0] + .02], [UX - .03, y + .03, UZ[1] - .02], M.steel);
  // the pull-up bar, its ends angled forwards for a neutral grip, with rubber grips
  put(g, geo('pullup bar', () => bentRodGeo([[-.7, BAR - .03, .17], [-.58, BAR, 0], [.58, BAR, 0], [.7, BAR - .03, .17]], .016, .05, 200, 20)), M.steel);
  for (const s of [1, -1]) {
    const a = V(s * .615, BAR - .009, .05), b = V(s * .695, BAR - .029, .163);
    rod(g, a, b, .0205, M.rubber, 20);
    rod(g, b, b.clone().addScaledVector(V().subVectors(b, a).normalize(), .008), .017, M.plastic, 20);
  }
  // dip handles: bent tubes out of the uprights, foam grips at the front, forearm pads behind
  let dipZ = 0;
  for (const s of [1, -1]) {
    put(g, geo('dip ' + s, () => bentRodGeo([[s * (UX - .03), DIP, -.34], [s * DX, DIP, -.34], [s * DX, DIP, .31]], .019, .06, 90, 20)), M.steel);
    block(g, [s * (UX - .03) - s * .006, DIP - .06, UZ[0]], [s * (UX - .03), DIP + .06, UZ[1]], M.steel, .003);
    const g0 = .07, g1 = .3; dipZ = (g0 + g1) / 2;
    put(g, cylZ(.0245, g1 - g0, 28), M.rubber, s * DX, DIP, dipZ);
    put(g, cylZ(.0215, .012, 24), M.plastic, s * DX, DIP, .316);
    block(g, [s * DX - .035, DIP + .017, -.24], [s * DX + .035, DIP + .023, .04], M.steel, .002);
    const fp = pad(M, .095, .27, .05, { rc: .035, re: .016, crown: .002 }); fp.position.set(s * DX, DIP + .023 + .05 + .012, -.1); g.add(fp);
  }
  // the back rest, standing, its face towards +z
  const bp = pad(M, .27, .62, .07, { rc: .055 }); bp.rotation.x = Math.PI / 2; bp.position.set(0, 1.15, -.198); g.add(bp);
  block(g, [-.07, .9, -.31], [.07, 1.4, -.28], M.steel, .004);
  g.userData = { bar: BAR, barZ: 0, dip: DIP, dipX: DX, dipZ, barHalf: .58, pad: V(0, 1.15, -.198) };
  return shadows(g);
}

// —————————————————————————— the cable tower ——————————————————————————

/**
 * A selectorised weight stack, its base at the origin: n plates (w × t × d, the pin holes on their front, +z) on two
 * chrome guide rods up to rodTop, a head plate with the cable's clevis, and the pin with its yellow knob in the
 * pin-th plate from the top. Returns the group, the part that rises (head plate, the plates above the pin, the pin)
 * and the clevis's top (where a cable leaves).
 */
function weightStack(M, { n = 15, w = .32, d = .14, t = .025, rodX = .12, rodTop = 2.1, pinAt = 5 } = {}) {
  const g = new THREE.Group(), lift = new THREE.Group(); g.add(lift);
  block(g, [-w / 2, 0, -d / 2], [w / 2, .008, d / 2], M.steel, .003);
  const base = .046;
  for (const s of [1, -1]) put(g, cylY(.026, base - .008, 24), M.rubber, s * rodX, .008 + (base - .008) / 2, 0);
  const plateG = rbox(w, t - .0008, d, .0045, 2), holeG = geo('pin hole', () => new THREE.CircleGeometry(.0072, 16));
  for (let i = 0; i < n; i++) {
    const y = base + i * t + t / 2, to = i >= n - pinAt ? lift : g;
    put(to, plateG, M.plate, 0, y, 0);
    put(to, holeG, M.hole, 0, y, d / 2 + .0003);
  }
  const yTop = base + n * t, hp = .042;
  put(lift, rbox(w, hp, d, .008, 3), M.plate, 0, yTop + hp / 2, 0);
  for (const s of [1, -1]) put(lift, cylY(.02, .006, 24), M.plastic, s * rodX, yTop + hp + .003, 0);   // bushings
  put(lift, cylY(.016, .012, 20), M.chrome, 0, yTop + hp + .006, 0);
  const cl = yTop + hp + .012;
  for (const s of [1, -1]) block(lift, [s * .011 - .0025, cl, -.012], [s * .011 + .0025, cl + .03, .012], M.chrome, .002);
  put(lift, cylX(.004, .03, 10), M.chrome, 0, cl + .02, 0);
  for (const s of [1, -1]) rod(g, [s * rodX, 0, 0], [s * rodX, rodTop, 0], .0125, M.chrome, 20);
  const pn = pin(M, .13); pn.position.set(0, base + (n - pinAt) * t + t / 2, d / 2 - .09); lift.add(pn);
  return { group: g, lift, top: cl + .03 };
}
/** A pulley housing: two steel cheeks in (z, y) either side of a wheel, a bolt through the wheel's axle. */
function housing(M, parent, shape, name, c, gap = .034) {
  for (const s of [1, -1]) {
    put(parent, sidePlate(name, shape, .005), M.steel, s * gap, 0, 0);
    bolt(parent, [s * (gap + .0025), c.y, c.z], [s, 0, 0], M.chrome, .0075);
  }
  put(parent, cylX(.007, 2 * gap, 12), M.chrome, 0, c.y, c.z);
}
/** A short length of cable bent round a wheel: radius R round c (in the y–z plane), from a0 through a1 degrees (0 = +z, 90 = +y). */
function cableArc(M, parent, c, R, a0, a1) {
  const o = put(parent, geo(key('cable arc', R, a1 - a0), () => new THREE.TorusGeometry(R, .0035, 8, 28, (a1 - a0) * D2R)), M.cable, 0, c.y, c.z);
  o.rotation.set(0, -Math.PI / 2, a0 * D2R, 'YXZ');
  return o;
}

/**
 * A single-stack cable column (a lat pulldown / cable crossover tower): rectangular steel uprights 2.35 m tall under a
 * top frame, a 15-plate stack on two chrome guide rods behind the open front, the pin's yellow knob, a high pulley out
 * front at the top and a low pulley at the front bottom (the cable runs inside the frame; the cable that leaves the
 * pulleys for the hands is cableLine's). The front faces +z; origin on the floor at the middle of the front face.
 * seat: null (stand in front), 'pulldown' (a seat at 0.5 m under the high pulley, thigh rollers above it; the user
 * sits facing the tower), 'row' (a long low seat at 0.42 m running towards +z, split foot plates near the tower).
 * userData: high, low (where the cable leaves each pulley, towards the user), seatTop, seatZ (where the hips go),
 * thighPad (the rollers' underside, pulldown), footPlate (the middle between the two foot plates on their face, row;
 * footX: each plate's x, footTilt: their lean back from upright), setLift(m) (raises the selected plates).
 */
export function cableTower({ seat = null } = {}) {
  const g = new THREE.Group(), M = finishes();
  const RC = .046;                                                   // the cable's radius round a 50 mm wheel
  // —— base: floor rails, cross rails clear of a seated user's feet, under the stack, at the back ——
  for (const s of [1, -1]) {
    block(g, [s * .27, .012, -.8], [s * .35, .062, .06], M.steel);
    endCap(g, [s * .31, .037, .06], 'z', .08, .05, M.plastic); endCap(g, [s * .31, .037, -.8], '-z', .08, .05, M.plastic);
    for (const z of [.02, -.76]) block(g, [s * .31 - .035, 0, z - .03], [s * .31 + .035, .0125, z + .03], M.rubber, .004);
  }
  for (const [z0, z1] of [[-.3, -.24], [-.49, -.43], [-.8, -.74]]) block(g, [-.27, .012, z0], [.27, .072, z1], M.steel);
  // —— uprights and the top frame; the centre beam carries the cables, out over the front to the high pulley ——
  for (const s of [1, -1]) for (const [z0, z1] of [[-.1, 0], [-.76, -.66]]) block(g, [s * .28, .062, z0], [s * .34, 2.25, z1], M.steel);
  block(g, [-.34, 2.25, -.1], [.34, 2.35, 0], M.steel);
  block(g, [-.34, 2.25, -.76], [.34, 2.35, -.66], M.steel);
  for (const s of [1, -1]) {
    block(g, [s * .28, 2.25, -.66], [s * .34, 2.35, -.1], M.steel);
    for (const z of [-.05, -.71]) endCap(g, [s * .34, 2.3, z], s > 0 ? 'x' : '-x', .1, .1, M.plastic);
  }
  block(g, [-.03, 2.26, -.66], [.03, 2.34, .13], M.steel);
  endCap(g, [0, 2.3, .13], 'z', .06, .08, M.plastic);
  // corner gussets under the top frame, front
  const gs = new THREE.Shape(); gs.moveTo(0, 0); gs.lineTo(0, -.12); gs.lineTo(-.12, 0); gs.lineTo(0, 0);
  for (const s of [1, -1]) put(g, sidePlate('tower corner', gs, .006), M.steel, s * .31, 2.25, -.1);
  // —— the high pulley ——
  const hc = V(0, 2.24, .25 - RC), hs = new THREE.Shape();   // the cheeks: round the wheel in front, square behind on the beam
  hs.moveTo(.09, 2.335); hs.lineTo(hc.z, 2.335); hs.quadraticCurveTo(hc.z + .072, 2.335, hc.z + .072, hc.y);
  hs.absarc(hc.z, hc.y, .072, 0, -Math.PI / 2, true); hs.lineTo(.12, hc.y - .072); hs.quadraticCurveTo(.09, hc.y - .072, .09, hc.y - .04); hs.lineTo(.09, 2.335);
  const hp = pulley(M, .05); hp.position.copy(hc); g.add(hp);
  housing(M, g, hs, 'high cheeks', hc);
  for (const s of [1, -1]) bolt(g, [s * .0365, 2.3, .11], [s, 0, 0], M.chrome, .0065);
  rod(g, [0, hc.y + RC, .13], [0, hc.y + RC, hc.z], .0035, M.cable, 8, true);
  cableArc(M, g, hc, RC, 0, 90);
  const high = V(0, hc.y, hc.z + RC);
  // —— the low pulley, on a short floor beam, its cable rising inside the front to the top ——
  const lc = V(0, .17, .065 - RC), ls = roundRectShape(-.05, .07, .088, .245, .04);
  const zEnd = seat === 'pulldown' ? .66 : seat === 'row' ? 1.95 : .09;    // a floor beam out front: the low pulley, any seat
  block(g, [-.03, .012, -.3], [.03, .072, zEnd], M.steel);
  endCap(g, [0, .042, zEnd], 'z', .06, .06, M.plastic);
  const lp = pulley(M, .05); lp.position.copy(lc); g.add(lp);
  housing(M, g, ls, 'low cheeks', lc);
  rod(g, [0, lc.y, lc.z - RC], [0, 2.25, lc.z - RC], .0035, M.cable, 8, true);
  cableArc(M, g, lc, RC, 180, 360);
  const low = V(0, lc.y, lc.z + RC);
  // —— the stack, the rods' top bracket, its cable up into the frame ——
  const ZS = -.46, Y0 = .072, ws = weightStack(M, { n: 15, w: .32, d: .14, t: .025, rodX: .12, rodTop: 2.19 - Y0, pinAt: 5 });
  ws.group.position.set(0, Y0, ZS); g.add(ws.group); moving(ws.lift, 'towerStackLift');
  block(g, [-.34, 2.19, ZS - .03], [.34, 2.25, ZS + .03], M.steel);
  const stackCable = moving(cableLine(), 'towerStackCable'); g.add(stackCable);
  const setLift = m => {
    ws.lift.position.y = Math.min(.5, Math.max(0, m));
    stackCable.userData.update(V(0, Y0 + ws.top + ws.lift.position.y, ZS), V(0, 2.19, ZS));
  };
  setLift(0);
  // —— the seat ——
  let seatTop = null, seatZ = null, thighPad = null, footPlate = null;
  const ud = {};
  if (seat === 'pulldown') {
    seatTop = .5; seatZ = .42; thighPad = V(0, .65, .13);
    block(g, [-.03, .072, seatZ - .03], [.03, .4, seatZ + .03], M.steel);
    block(g, [-.12, .4, seatZ - .13], [.12, .412, seatZ + .13], M.steel, .003);
    const sp = pad(M, .36, .34, .076, { rc: .07, re: .024 }); sp.position.set(0, seatTop, seatZ); g.add(sp);
    // thigh rollers on a bar across, on a post rising between the knees
    const ry = thighPad.y + .05;
    block(g, [-.025, .072, thighPad.z - .025], [.025, ry, thighPad.z + .025], M.steel);
    endCap(g, [0, ry, thighPad.z], 'y', .05, .05, M.plastic);
    rod(g, [-.29, ry, thighPad.z], [.29, ry, thighPad.z], .0125, M.chrome, 16);
    for (const s of [1, -1]) { const ro = roller(M, .05, .22); ro.position.set(s * .15, ry, thighPad.z); g.add(ro); }
    const pp = pin(M, .06); pp.position.set(0, .52, thighPad.z + .02); g.add(pp);
  } else if (seat === 'row') {
    seatTop = .42; seatZ = 1.15;
    const FX = .13, tilt = 20, fp = V(0, .3, .33);
    footPlate = fp.clone(); Object.assign(ud, { footX: FX, footTilt: tilt, seatFront: .8 });
    for (const s of [1, -1]) block(g, [s * .2 - .03, 0, 1.87], [s * .2 + .03, .012, 1.93], M.rubber, .004);
    block(g, [-.24, .012, 1.87], [-.03, .072, 1.93], M.steel); block(g, [.03, .012, 1.87], [.24, .072, 1.93], M.steel);
    for (const z of [.95, 1.78]) block(g, [-.03, .072, z - .03], [.03, .308, z + .03], M.steel);
    block(g, [-.05, .308, .85], [.05, .338, 1.9], M.steel, .004);
    const sp = pad(M, .3, 1.15, .07, { rc: .06 }); sp.position.set(0, seatTop, 1.375); g.add(sp);
    // the foot plates, split for the cable, leaning back; a cross bar on the floor behind them carries them
    block(g, [-.26, .012, .16], [-.03, .072, .22], M.steel); block(g, [.03, .012, .16], [.26, .072, .22], M.steel);
    for (const s of [1, -1]) {
      const plate = new THREE.Group(); plate.position.set(s * FX, fp.y, fp.z); plate.rotation.x = -tilt * D2R; g.add(plate);
      block(plate, [-.09, -.15, -.016], [.09, .15, -.006], M.steel, .003);
      block(plate, [-.085, -.14, -.006], [.085, .14, 0], M.rubber, .003);
      block(plate, [-.09, -.15, -.006], [.09, -.13, .03], M.steel, .004);
      plate.updateMatrix();
      for (const y of [-.1, .08]) beam(g, [s * FX, .072, .19], V(0, y, -.036).applyMatrix4(plate.matrix), .04, .04, M.steel, .005);
    }
  }
  g.userData = { high, low, seatTop, seatZ, thighPad, footPlate, seat: seatTop == null ? null : V(0, seatTop, seatZ), ...ud, setLift };
  return shadows(g);
}

// —————————————————————————— cable attachments ——————————————————————————

/** The swivel eye and the carabiner that clips a cable on, standing on (0, y, 0). Returns the hook (the carabiner's top). */
function clip(M, g, y) {
  put(g, cylY(.0095, .022, 20), M.chrome, 0, y + .011, 0);
  const eyeY = y + .022 + .011;
  put(g, geo('eye', () => new THREE.TorusGeometry(.0105, .0034, 10, 32)), M.chrome, 0, eyeY, 0);
  const cy = eyeY + .0105 + .019;
  const cb = put(g, geo('carabiner', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => {
    const a = i / 24 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    return V(0, Math.sign(s) * Math.pow(Math.abs(s), .8) * .024, Math.sign(c) * Math.pow(Math.abs(c), .8) * .013 + (c > 0 ? .002 : 0));
  }), true), 64, .0036, 8, true)), M.chrome, 0, cy, 0);
  cb.rotation.y = 0;
  return V(0, cy + .024 + .0036, 0);
}

/**
 * A cable attachment, held at the origin (the middle of where the hands go), its grip line along x, the cable's end
 * clipped on above (+y) at userData.hook. kind: 'lat' (a 1.2 m lat bar, the ends bent down 20°, rubber grips on them),
 * 'bar' (a 0.5 m straight pushdown bar on a swivel), 'vbar' (a close-grip row handle: two parallel grips 0.13 m apart,
 * along z), 'handle' (a single D handle), 'rope' (a triceps rope: two strands with rubber end stops; it isn't rigid:
 * userData.update(hook, handL, handR), points in the attachment's parent's frame, lays each strand from the hook to
 * that hand). userData: hook, gripHalf (each hand's x).
 */
export function cableAttachment(kind = 'bar') {
  const g = new THREE.Group(), M = finishes();
  let hook, gripHalf = 0;
  if (kind === 'lat') {
    const tilt = 20 * D2R, xb = .3, xe = .6, drop = (xe - xb) * Math.tan(tilt), xg = .46, yb = (xg - xb) * Math.tan(tilt);
    put(g, geo('lat bar', () => bentRodGeo([[-xe, yb - drop, 0], [-xb, yb, 0], [xb, yb, 0], [xe, yb - drop, 0]], .0127, .05, 220, 18)), M.chrome);
    for (const s of [1, -1]) {
      const u = V(s * Math.cos(tilt), -Math.sin(tilt), 0), at = d => V(s * xb, yb, 0).addScaledVector(u, d / Math.cos(tilt));
      rod(g, at(.05), at(.27), .0165, M.rubber, 24);
      const end = V(s * xe, yb - drop, 0); rod(g, end.clone().addScaledVector(u, -.004), end.clone().addScaledVector(u, .006), .0145, M.plastic, 20);
    }
    put(g, cylX(.019, .07, 24), M.chrome, 0, yb, 0);
    hook = clip(M, g, yb + .016); gripHalf = xg;
  } else if (kind === 'bar') {
    put(g, cylX(.0127, .5, 24), M.chrome);
    for (const s of [1, -1]) {
      put(g, cylX(.01275, .15, 24, true), M.knurl, s * .135, 0, 0);
      put(g, cylX(.0145, .012, 20), M.plastic, s * .254, 0, 0);
    }
    put(g, cylX(.02, .06, 24), M.chrome);
    hook = clip(M, g, .017); gripHalf = .13;
  } else if (kind === 'vbar') {
    const ya = .15, gx = .065;
    for (const s of [1, -1]) {
      rod(g, [0, ya, 0], [s * gx, .012, 0], .0095, M.chrome, 16);
      put(g, cylZ(.0095, .14, 16), M.chrome, s * gx, 0, 0);
      put(g, cylZ(.0165, .11, 24), M.rubber, s * gx, 0, 0);
      for (const e of [1, -1]) put(g, cylZ(.0115, .008, 16), M.plastic, s * gx, 0, e * .073);
    }
    put(g, geo('vbar web', () => new THREE.SphereGeometry(.016, 16, 12)), M.chrome, 0, ya, 0);
    hook = clip(M, g, ya + .008); gripHalf = gx;
  } else if (kind === 'handle') {
    put(g, geo('d loop', () => bentRodGeo([[-.068, 0, 0], [-.068, .03, 0], [0, .125, 0], [.068, .03, 0], [.068, 0, 0]], .006, .022, 120, 12)), M.chrome);
    put(g, cylX(.006, .145, 12), M.chrome);
    put(g, cylX(.017, .118, 28), M.rubber);
    for (const s of [1, -1]) put(g, cylX(.0105, .006, 16), M.chrome, s * .062, 0, 0);
    hook = clip(M, g, .118); gripHalf = 0;
  } else if (kind === 'rope') {
    // a three-strand twisted rope in two lengths from a chrome ferrule. The ferrule, each strand and each end stop is a
    // part of its own that moves as a whole (userData.moving): a strand turns, and stretches or shortens a little along
    // its length, to run from the ferrule through the fist, the end stop just below the fist
    const HEAD = .105, FIST = .048, LS = .35;   // hook to the strands' top; the fist's half width; a strand's length at rest
    const rope = new THREE.MeshStandardMaterial({ name: 'rope', color: '#121214', roughness: .78, metalness: 0 });
    const plies = geo('rope plies', () => {
      const parts = [];
      for (let k = 0; k < 3; k++) {
        const pts = Array.from({ length: 70 }, (_, i) => { const t = i / 69, a = k * 2.094 + t * LS / .034 * Math.PI * 2; return V(Math.cos(a) * .0058, -t * LS, Math.sin(a) * .0058); });
        parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 110, .0068, 7, false));
      }
      return parts;
    });
    const stop = lathe('rope stop', [[.006, .004], [.017, .002], [.021, -.004], [.0225, -.012], [.0225, -.04], [.02, -.048], [.012, -.052], [0, -.0525]], 28);
    const part = name => { const o = moving(new THREE.Group(), name); g.add(o); return o; };
    const head = part('ropeHead');
    put(head, cylY(.0175, .045, 24), M.chrome, 0, -.0225 - .062, 0);
    const hk = clip(M, head, -.062); head.children.forEach(o => { o.position.y -= hk.y; });   // the hook at the head's origin
    const strands = {};
    for (const side of ['L', 'R']) {
      const body = part('ropeStrand' + side), end = part('ropeStop' + side);
      for (const p of plies) put(body, p, rope);
      put(end, stop, M.rubber);
      strands[side] = { body, end };
    }
    const tmp = new THREE.Matrix4(), DOWN = V(0, -1, 0);
    // lay the rope: the ferrule hangs from the hook towards the hands, each strand runs from it to a hand
    g.userData.update = (hk, hL, hR) => {
      g.updateMatrix(); tmp.copy(g.matrix).invert();
      const H = v3(hk).clone().applyMatrix4(tmp), A = v3(hL).clone().applyMatrix4(tmp), B = v3(hR).clone().applyMatrix4(tmp);
      const mid = V().addVectors(A, B).multiplyScalar(.5), dn = V().subVectors(mid, H).normalize();
      head.position.copy(H); head.quaternion.setFromUnitVectors(DOWN, dn);
      const top = H.clone().addScaledVector(dn, HEAD);
      for (const [side, P] of [['L', A], ['R', B]]) {
        const { body, end } = strands[side], d = V().subVectors(P, top), len = Math.max(.02, d.length()) + FIST;
        d.normalize();
        body.position.copy(top); body.quaternion.setFromUnitVectors(DOWN, d); body.scale.set(1, len / LS, 1);
        end.position.copy(top).addScaledVector(d, len); end.quaternion.copy(body.quaternion);
      }
    };
    hook = V(0, HEAD + Math.sqrt((LS - FIST) ** 2 - .026 ** 2), 0);   // the strands at their own length, hands ±.026 apart
    g.userData.update(hook, V(.026, 0, 0), V(-.026, 0, 0));
    gripHalf = .026;
  } else throw new Error(`cableAttachment: no kind "${kind}" (lat, bar, vbar, handle, rope)`);
  Object.assign(g.userData, { hook, gripHalf, kind });
  return shadows(g);
}

/**
 * A thin black cable (3.5 mm radius). userData.update(a, b), points in its parent's frame, stretches it from a to b
 * (by its own transform: it can go to Blender as a prop and stretch there too).
 */
export function cableLine() {
  const g = new THREE.Group(), M = finishes();
  put(g, geo('cable', () => new THREE.CylinderGeometry(.0035, .0035, 1, 10, 1, true).translate(0, .5, 0)), M.cable);
  g.userData.update = (a, b) => {
    const d = V().subVectors(v3(b), v3(a)), len = Math.max(1e-4, d.length());
    g.position.copy(v3(a)); g.quaternion.setFromUnitVectors(_Y, d.divideScalar(len)); g.scale.set(1, len, 1);
  };
  g.userData.update(V(0, 1, 0), V(0, 0, 0));
  return shadows(g);
}

// —————————————————————————— leg machines ——————————————————————————

/**
 * A seated leg extension ('extension') or seated leg curl ('curl'): a seat (top 0.5 m) and a reclined backrest, side
 * handles, a lever on an axis along x at the knee carrying a foam roller (in front of the shins for the extension;
 * behind the ankles for the curl, with a thigh hold-down pad), its pivot hub with a yellow knee-alignment dot, a small
 * weight stack at the user's left rear. The user faces +z; origin on the floor below the knee pivot.
 * userData: seatTop, knee (the pivot), roller (its centre at angle 0), arm (pivot to roller), setAngle(deg), angle:
 * 0 is the lever hanging straight down (knee bent 90°); positive swings the roller forwards and up (extension) or back
 * and under (curl; its start, legs out straight, is about −90). thighPad (curl: the pad's underside, its middle),
 * handles (the left grip's middle; the right one mirrors it).
 */
export function legMachine({ kind = 'extension' } = {}) {
  const g = new THREE.Group(), M = finishes(), curl = kind === 'curl';
  if (kind !== 'extension' && !curl) throw new Error(`legMachine: no kind "${kind}" (extension, curl)`);
  const KY = .56, SEAT = .5, knee = V(0, KY, 0), SX = .45, SZ = -.75;   // the knee's pivot; the stack's middle (behind the cam)
  // —— base: a floor frame, the pivot's upright on its left rail, the stack's rail at the back ——
  for (const x of [.4, -.26]) {
    block(g, [x - .03, .012, -.8], [x + .03, .072, .26], M.steel);
    endCap(g, [x, .042, .26], 'z', .06, .06, M.plastic); endCap(g, [x, .042, -.8], '-z', .06, .06, M.plastic);
    for (const z of [.2, -.74]) block(g, [x - .028, 0, z - .03], [x + .028, .0125, z + .03], M.rubber, .004);
  }
  block(g, [-.23, .012, .17], [.37, .072, .23], M.steel);
  block(g, [-.23, .012, -.78], [.37, .072, -.72], M.steel);
  block(g, [.43, .012, -.78], [SX + .19, .072, -.72], M.steel);
  endCap(g, [SX + .19, .042, -.75], 'x', .06, .06, M.plastic);
  block(g, [SX + .15 - .028, 0, -.78], [SX + .15 + .028, .0125, -.72], M.rubber, .004);
  block(g, [-.03, .012, -.72], [.03, .072, -.3], M.steel);
  // —— the seat on its post, the backrest reclined 15° behind it on a beam that runs down into the seat's ——
  block(g, [-.03, .072, -.47], [.03, .372, -.41], M.steel);
  block(g, [-.03, .372, -.64], [.03, .412, -.1], M.steel);
  endCap(g, [0, .392, -.1], 'z', .06, .04, M.plastic);
  const gus = new THREE.Shape(); gus.moveTo(0, 0); gus.lineTo(.09, 0); gus.lineTo(0, -.09); gus.lineTo(0, 0);
  put(g, sidePlate('leg gusset', gus, .006), M.steel, 0, .372, -.41);
  block(g, [-.13, .412, -.46], [.13, .418, -.12], M.steel, .002);
  const sp = pad(M, .34, .42, .07, { rc: .07, re: .024 }); sp.position.set(0, SEAT, -.27); g.add(sp);
  const rec = 15 * D2R, up = V(0, Math.cos(rec), -Math.sin(rec)), nrm = V(0, Math.sin(rec), Math.cos(rec));
  const b0 = V(0, .52, -.535), bc = b0.clone().addScaledVector(up, .28);
  const bk = pad(M, .34, .56, .07, { rc: .07, re: .024 }); bk.position.copy(bc); bk.rotation.x = Math.PI / 2 - rec; g.add(bk);
  const bb = b0.clone().addScaledVector(nrm, -.112), pb1 = bb.clone().addScaledVector(up, .5);
  beam(g, bb.clone().addScaledVector(up, -.12), pb1, .06, .06, M.steel, .006);
  const cap = endCap(g, [0, 0, 0], 'y', .06, .06, M.plastic); cap.position.copy(pb1).addScaledVector(up, .0035); cap.quaternion.setFromUnitVectors(_Y, up);
  for (const k of [.12, .42]) bolt(g, bb.clone().addScaledVector(nrm, -.03).addScaledVector(up, k), nrm.clone().negate(), M.chrome, .0065);
  // side handles: out from under the seat, up, a rubber grip along z beside each hip
  const HZ = [-.385, -.255];
  for (const s of [1, -1]) {
    put(g, geo('leg handle ' + s, () => bentRodGeo([[s * .03, .392, -.375], [s * .235, .392, -.375], [s * .235, .52, -.465], [s * .235, .52, HZ[1] + .006]], .0125, .04, 80, 16)), M.steel);
    rod(g, [s * .235, .52, HZ[0]], [s * .235, .52, HZ[1]], .0175, M.rubber, 24);
    put(g, cylZ(.0145, .008, 20), M.plastic, s * .235, .52, HZ[1] + .004);
  }
  // —— the pivot: an upright on the left, the axle, the hub; outside it the cam, its knee-alignment dot ——
  block(g, [.37, .072, -.07], [.43, curl ? .8 : .62, -.01], M.steel);
  endCap(g, [.4, curl ? .8 : .62, -.04], 'y', .06, .06, M.plastic);
  rod(g, [.24, KY, 0], [.5, KY, 0], .0125, M.chrome, 16);
  put(g, cylX(.06, .04, 36), M.steel, .348, KY, 0);
  const RCAM = .081;   // the cam's groove, where its cable runs
  put(g, lathe('leg cam', [[.012, -.02], [.079, -.02], [.085, -.015], [.085, -.007], [RCAM, -.004], [RCAM, .004], [.085, .007], [.085, .015], [.079, .02], [.012, .02]], 64, 'x'), M.steel, .45, KY, 0);
  put(g, lathe('knee dot', [[.0135, -.0012], [.026, -.0012], [.026, .0012], [.0135, .0012]], 40, 'x'), M.yellow, .4712, KY, 0);   // round the axle's end
  put(g, cylX(.0125, .006, 6), M.chrome, .243, KY, 0);
  // —— the lever: hangs from the axle, an L at its foot, the roller across in front of (or behind) the shins ——
  const lever = moving(new THREE.Group(), 'lever'); lever.position.copy(knee); g.add(lever);
  const drop = curl ? .4 : .37, off = curl ? -.085 : .095, sgn = curl ? -1 : 1;
  put(lever, cylX(.045, .05, 32), M.steel, .29, 0, 0);
  put(lever, cylX(.011, .002, 20), M.yellow, .2645, 0, 0);
  block(lever, [.265, -drop - .025, -.025], [.315, -.03, .025], M.steel);
  block(lever, [.265, -drop - .025, Math.min(0, off) - .025], [.315, -drop + .025, Math.max(0, off) + .025], M.steel);
  rod(lever, [.315, -drop, off], [-.215, -drop, off], .0125, M.chrome, 16);
  const ro = roller(M, .055, .36); ro.position.set(0, -drop, off); lever.add(ro);
  const pp = pin(M, .05); pp.rotation.y = Math.PI / 2; pp.position.set(.3, -drop * .62, 0); lever.add(pp);
  // —— curl: the thigh hold-down pad, on an arm from the upright ——
  let thighPad = null;
  if (curl) {
    thighPad = V(0, .65, -.13);
    block(g, [-.02, .72, thighPad.z - .025], [.4, .76, thighPad.z + .025], M.steel);
    block(g, [.37, .62, thighPad.z - .03], [.43, .8, -.07], M.steel);
    const tp = pad(M, .32, .13, .06, { rc: .045, re: .02 }); tp.rotation.x = Math.PI; tp.position.set(0, thighPad.y, thighPad.z); g.add(tp);
    endCap(g, [-.02, .74, thighPad.z], '-x', .04, .05, M.plastic);
    const p2 = pin(M, .05); p2.rotation.y = Math.PI / 2; p2.position.set(.43, .7, thighPad.z); g.add(p2);
  }
  // —— the stack at the left rear in a frame of its own. Its cable goes up into a pulley box under the frame's top
  // and on inside the frame; it comes out of the floor rail beside the pivot and winds onto the cam's groove as the
  // lever works (from behind, under the cam, for the extension; up its back for the curl) ——
  const ws = weightStack(M, { n: 10, w: .26, d: .12, t: .022, rodX: .1, rodTop: 1.23, pinAt: 4 });
  ws.group.position.set(SX, .072, SZ); g.add(ws.group); moving(ws.lift, 'legStackLift');
  for (const s of [1, -1]) block(g, [SX + s * .17 - .02, .072, SZ - .03], [SX + s * .17 + .02, 1.302, SZ + .03], M.steel);
  block(g, [SX - .19, 1.302, SZ - .03], [SX + .19, 1.362, SZ + .03], M.steel);
  for (const s of [1, -1]) endCap(g, [SX + s * .19, 1.332, SZ], s > 0 ? 'x' : '-x', .06, .06, M.plastic);
  const route = new THREE.Group(); route.position.x = SX; g.add(route);   // the plane of the stack's middle and the cam
  const TOPY = 1.2, RP = .046, B = V(0, KY, 0), RB = RCAM + .0035;
  block(route, [-.04, TOPY, SZ - .045], [.04, 1.302, SZ + .045], M.steel, .004);
  put(route, cylY(.009, .006, 16), M.plastic, 0, TOPY - .003, SZ);
  const fairlead = z => block(route, [-.026, .064, z - .012], [.012, .08, z + .012], M.plastic, .003);   // on the rail's outer edge
  const tip = (a, dir) => {   // the cable's end fitting, at angle a (degrees) round the cam, pointing on along the wrap
    const p = V(0, B.y + RB * Math.sin(a * D2R), B.z + RB * Math.cos(a * D2R));
    rod(route, p, p.clone().addScaledVector(dir, .016), .0055, M.chrome, 12);
  };
  if (!curl) {
    const G = V(0, B.y - RB - RP, -.13);   // a guide wheel behind the pivot's upright, on a bracket off its side
    const gw = pulley(M, .05); gw.position.copy(G); route.add(gw);
    block(route, [-.02, G.y - .045, G.z - .05], [-.014, G.y + .03, -.03], M.steel, .002);
    rod(route, [-.02, G.y, G.z], [.016, G.y, G.z], .0065, M.chrome, 12);
    bolt(route, [.016, G.y, G.z], [1, 0, 0], M.chrome, .0065);
    rod(route, [0, .078, G.z - RP], [0, G.y, G.z - RP], .0035, M.cable, 8, true);
    fairlead(G.z - RP);
    cableArc(M, route, G, RP, 90, 180);
    rod(route, [0, G.y + RP, G.z], [0, B.y - RB, 0], .0035, M.cable, 8, true);
    cableArc(M, route, B, RB, -90, 60);
    tip(60, V(0, .5, -.866));
  } else {
    rod(route, [0, .078, -RB], [0, B.y, -RB], .0035, M.cable, 8, true);
    fairlead(-RB);
    cableArc(M, route, B, RB, 60, 180);
    tip(60, V(0, -.5, .866));
  }
  const sc = moving(cableLine(), 'legStackCable'); g.add(sc);
  const angle0 = curl ? -90 : 0;   // where the lever rests, the stack down: hanging (extension), legs out straight (curl)
  const setAngle = deg => {
    lever.rotation.x = -sgn * deg * D2R;
    ws.lift.position.y = Math.min(.2, Math.max(0, (deg - angle0) * D2R * RB));   // the cable wound onto the cam
    sc.userData.update(V(SX, .072 + ws.top + ws.lift.position.y, SZ), V(SX, TOPY, SZ));
    g.userData.angle = deg;
  };
  const roller0 = V(0, KY - drop, off);
  g.userData = { seatTop: SEAT, knee, roller: roller0, arm: roller0.distanceTo(knee), thighPad, handles: V(.235, .52, (HZ[0] + HZ[1]) / 2), setAngle, angle: 0, kind };
  setAngle(angle0);
  return shadows(g);
}
