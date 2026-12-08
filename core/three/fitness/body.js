// The realistic training mannequin: MakeHuman's body (core/assets/fitness/<sex>.glb, built by tools/make_bodies.py),
// skinned to MakeHuman's skeleton, drawn as a smooth grey figure. Clothing and the glowing muscles are painted by
// one shader, from regions this file measures on the body itself, so "long leggings", "a crop top" or "no top" is a
// change of numbers here, not new geometry. Same interface as mannequin.js (the code-built figure):
//
//   const m = await loadBody({ sex: 'female', skin: '#a9afb6', cloth: '#f07a1c', highlight: '#ff3a14', definition: 1 });
//   scene.add(m.root);
//   m.setPose(pose);                        // the poses of motions.js (degrees; see setPose below)
//   m.setMuscles({ deltFront: 1 });         // glow strength 0..1 in the highlight colour,
//   m.setMuscles({ quads: ['#2bd96b', 1] }) // or a colour of its own
//
// The detail of a fitness model's figure comes with the GLB: the muscles' masses and the creases between them
// (tools/anatomy.py, stored as _CARVE, carved in at load as deep as `definition` asks, never under the clothes) and how
// far each point sits in a hollow (_CAVITY carved, _CAVITY0 smooth; mixed to match the carve), which shades the creases
// like soft contact shadow. A working muscle is painted, not lit: its mask's colour, matte, with the fibres running
// along it as darker stripes; muscles helping at under half strength fade out, so only the movers read. glowOver: 1
// (uGlowOver) shows them through the clothes too, for anatomy charts (the gym's thumbnails) or a woman's chest workout;
// 0 (the default) keeps them under the clothes.
//
// Units are metres; the figure stands on y = 0 and faces +z. Every bone rests unrotated (make_bodies.py), so the
// body's own axes are the world's in the rest pose: x to the figure's left, y up, z forward.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MUSCLES } from './mannequin.js';

const MID = Object.fromEntries(MUSCLES.map((m, i) => [m, i]));
const D = Math.PI / 180;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Clothing per sex: the regions are measured from the skeleton (see clothAt). */
const CLOTHES = {
  female: { top: 'bra', shorts: { to: .6, waist: .05 } },     // a cropped sports bra with wide straps; shorts to a third of the thigh, the waistband under the navel
  male: { top: null, shorts: { to: .45, waist: .07 } },       // shorts to mid-thigh, the quads bare below them
};

/** The person's skin tones: what the skin picture's colours are multiplied by. */
export const TONES = { light: [1.75, 2.05, 2.35], medium: [1, 1, 1], dark: [.46, .4, .37] };

function skinMaterial(o) {
  const u = {
    uGlow: { value: .3 }, uFiber: { value: .45 }, uFibStep: { value: .007 }, uCavity: { value: .32 },
    uGlowOver: { value: o.glowOver ?? 0 },   // 1: the muscles show through the clothes (an anatomy chart; loadBody's glowOver)
    uCloth: { value: new THREE.Color(o.cloth || '#f07a1c') }, uClothRough: { value: .78 },
    // the body's landmarks for the clothing (set by loadBody): bust height, collarbones, knees, hips; the waist (root),
    // the shorts' leg (share of the thigh left bare), their waistband and the shoulder joints' x; then 1 for a bra or 2
    // for a tank top, 1 for shorts
    uReal: { value: o.person ? 1 : 0 },      // 1: the person's own colour at each point (_skin), times uTone
    uTone: { value: new THREE.Vector3(...(TONES[o.skinTone] || TONES.medium)) },
    uLandA: { value: new THREE.Vector4() }, uLandB: { value: new THREE.Vector4() }, uWear: { value: new THREE.Vector2() },
  };
  const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(o.skin || '#a9afb6'), roughness: .5, metalness: 0, clearcoat: .18, clearcoatRoughness: .55 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aGlow; attribute float aGlowI; attribute float aOffArm; attribute float aFib; attribute float _cavity; attribute vec3 aRestN; attribute vec4 _skin; out vec3 vSkin;\nout vec4 vGlow; out float vGlowI; out float vOffArm; out float vFib; out float vCav; out vec3 vRest; out vec3 vRestN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = _skin.rgb; vGlow = aGlow; vGlowI = aGlowI; vOffArm = aOffArm; vFib = aFib; vCav = _cavity; vRest = position; vRestN = aRestN;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        in vec4 vGlow; in float vGlowI; in float vOffArm; in float vFib; in float vCav; in vec3 vRest; in vec3 vRestN;
        uniform float uGlow; uniform float uGlowOver; uniform float uFiber; uniform float uFibStep; uniform vec3 uCloth; uniform float uClothRough; uniform float uCavity;
        in vec3 vSkin; uniform float uReal; uniform vec3 uTone;
        uniform vec4 uLandA; uniform vec4 uLandB; uniform vec2 uWear;
        // the clothing as a signed distance (metres, > 0 inside) on the rest pose, so hems run smooth however big the
        // mesh's triangles are. They keep off the arms and the hands hanging beside them (vOffArm < 0 there)
        float hole(vec2 q, vec2 r, float e) {   // how far q lies outside a rounded hole (half-sizes r) that runs on past q's axes
          q = max(q, 0.); float k = pow(pow(q.x / r.x, e) + pow(q.y / r.y, e), 1. / e);
          return length(q) < 1e-5 ? -min(r.x, r.y) : length(q) * (1. - 1. / k);
        }
        float clothAt(vec3 p, vec3 n) {
          float nip = uLandA.x, clavY = uLandA.y, kneeY = uLandA.z, hipY = uLandA.w, ax = abs(p.x), d = -.02;
          if (uWear.y > .5) {
            // the leg's hem curves: higher on the outside of the thigh, lower behind, under the glutes
            vec3 nn = normalize(n); float out_ = nn.x * sign(p.x);
            float hem = kneeY + uLandB.y * (hipY - kneeY) + .026 * smoothstep(-.7, 1.1, out_) - .012 * smoothstep(.2, .8, -nn.z);
            float waist = uLandB.x + uLandB.z - .022 * smoothstep(.2, .8, nn.z) * (1. - smoothstep(.03, .14, ax));   // dips in front
            d = max(d, min(min(p.y - hem, waist - p.y), vOffArm));
          }
          if (uWear.x > .5) {
            // a top: what lies between its neckline and its armholes, two rounded holes that leave a strap over the
            // shoulder between them, down to its hem (the band under the bust, or a tank top's hip)
            float s = uLandB.w, fr = smoothstep(-.35, .25, normalize(n).z), yS = clavY + .05;
            float neck = hole(vec2(ax, yS - p.y), vec2(.5 * s, yS - mix(clavY - .05, nip + .052, fr)), 2.6);
            float arm = hole(vec2(s + .035 - ax, yS - p.y), vec2(.035 + .2 * s, yS - nip - .012), 2.4);
            float hem = uWear.x > 1.5 ? uLandB.x + .02 : nip - .066;
            d = max(d, min(min(min(neck, arm), p.y - hem), min(vOffArm, clavY + .115 - p.y)));
          }
          return d;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float vCloth = clothAt(vRest, vRestN);
        float aa = max(fwidth(vCloth), 1e-5);
        float cloth = smoothstep(-aa, aa, vCloth);
        // where a working muscle is (its region's edge kept crisp): the main movers in full, a helper (under about half
        // strength) not at all, so the eye goes to the muscle the move is for and no colour is left half mixed
        float hw = smoothstep(.24, .48, vGlow.a) * smoothstep(.5, .8, vGlowI) * mix(1. - cloth, 1., uGlowOver);
        // fibres along the muscle, faded out where they would be finer than a pixel or where aFib jumps (a seam)
        float ph = vFib / uFibStep + sin(vRest.x * 95. + vRest.z * 60. + vRest.y * 40.) * .35;
        float fib = mix(.5, .5 + .5 * sin(ph * 6.2832), 1. - smoothstep(.25, .6, fwidth(ph)));
        // the muscle drawn as on an anatomy chart: its colour, striped darker along the fibres
        vec3 hc = vGlow.rgb * (1. - uFiber * (1. - fib));
        if (uReal > .5) { diffuseColor.rgb = pow(max(vSkin, 0.), vec3(2.2)) * uTone; hc = mix(diffuseColor.rgb, hc * clamp(dot(diffuseColor.rgb / uTone, vec3(.2126, .7152, .0722)) * 4.5, .35, 1.3), .85); }
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, uCloth, cloth), hc, hw);
        // the grooves between muscles a shade darker, the bulges lighter (fabric smooths over them)
        diffuseColor.rgb *= 1. - uCavity * clamp(vCav, -.6, 1.) * (1. - .75 * cloth);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, uClothRough, cloth), .66, hw);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= (1. - cloth) * (1. - hw);   // cloth and the lit muscles are matte, so their colour stays deep')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow.rgb * hw * uGlow * vGlowI;   // brighter as the lift peaks');
  };
  mat.userData = u;
  return mat;
}

/**
 * Loads a body. Options: sex 'female' | 'male'; skin, cloth, highlight (colours); definition (how deeply the lines
 * between muscles are carved: 0 smooth, 1 as built, 2 a fitness model's, 3 shredded); top 'bra' | 'tank' | null and shorts
 * { to: share of the thigh left bare above the knee, waist: how far above the hips the waistband sits }, both
 * defaulting to CLOTHES; person (the folder of a real-looking person made by make_people.py --skin, such as './assets/man/':
 * their own skin, face and shoes; skinTone 'light' | 'medium' | 'dark'); url (another GLB built by make_bodies.py, e.g. a build with more muscle).
 */
export async function loadBody(o = {}) {
  const sex = o.sex === 'male' ? 'male' : 'female';
  if (o.person) o = { cloth: '#1b1c20', ...o, skinTone: TONES[o.skinTone] ? o.skinTone : 'medium' };
  const gltf = await new GLTFLoader().loadAsync(o.url || (o.person ? o.person + 'body.glb' : `/core/assets/fitness/${sex}.glb`));
  const mesh = gltf.scene.getObjectByProperty('type', 'SkinnedMesh');
  const geo = mesh.geometry; geo.computeVertexNormals();
  // (the smooth surface's normals are kept as aRestN: the clothing's hems and the muscles' regions are measured on
  // them, so a groove never puts a kink in a hem)
  geo.setAttribute('aRestN', geo.attributes.normal.clone());
  if (!geo.attributes._skin) geo.setAttribute('_skin', new THREE.BufferAttribute(new Uint8Array(geo.attributes.position.count * 4), 4, true));
  if (!geo.attributes._cavity) geo.setAttribute('_cavity', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count), 1));   // an older GLB
  const bones = Object.fromEntries(mesh.skeleton.bones.map(b => [b.name, b]));
  const root = new THREE.Group(); root.add(gltf.scene);
  mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = false;   // casts on the floor; on itself the cavity and AO shade it, softly, as studio light does
  const skin = skinMaterial(o); mesh.material = skin;

  // —— rest landmarks: bone heads in body space ——
  gltf.scene.updateMatrixWorld(true);
  const rest = {}; for (const [n, b] of Object.entries(bones)) rest[n] = b.getWorldPosition(new THREE.Vector3());
  const R = n => rest[n];

  // —— regions, measured on the rest pose from smooth quantities only (positions, normals, and skin weights summed
  // over groups of bones), so their edges run smoothly across the mesh. Clothing is a signed distance (metres, > 0
  // inside; the shader draws the hem where it crosses 0). Each muscle has a weight 0..1, of which a vertex keeps its
  // three strongest, and a vertex has a fibre coordinate (aFib) whose lines run along its muscle's fibres ——
  const pos = geo.attributes.position, nor = geo.attributes.aRestN, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const N = pos.count, names = mesh.skeleton.bones.map(b => b.name);
  const GROUPS = {
    arm: /^(upperarm|lowerarm|wrist|finger|metacarpal)/, upperArm: /^upperarm/, shoulder: /^(shoulder01|clavicle)/,
    fore: /^lowerarm/, hand: /^(wrist|finger|metacarpal)/, torso: /^(root|spine|breast|clavicle)/, pelvis: /^pelvis/,
    thigh: /^upperleg/, shin: /^lowerleg/, neck: /^neck/, foot: /^(foot|toe)/, head: /^head/,
  };
  const GN = Object.keys(GROUPS), inGroup = names.map(nm => GN.map(g => GROUPS[g].test(nm)));
  const gw = Object.fromEntries(GN.map(g => [g, 0]));
  const aOffArm = new Float32Array(N), aFib = new Float32Array(N), mIds = new Uint8Array(N * 3), mWts = new Float32Array(N * 3);
  const cl = { ...CLOTHES[sex], ...(o.top !== undefined ? { top: o.top } : {}), ...(o.shorts ? { shorts: { ...CLOTHES[sex].shorts, ...o.shorts } } : {}) };
  const p = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const hipY = R('upperleg01_L').y, kneeY = R('lowerleg01_L').y, clavY = R('clavicle_L').y, rootY = R('root').y;
  const shoulderX = R('upperarm01_L').x;
  // the chest's most forward point (the bust, or the pecs) sets the height of the bra and the chest muscles
  let nip = R('spine01').y - .08, nz = -1;
  for (let i = 0; i < N; i++) {
    p.fromBufferAttribute(pos, i); const ax = Math.abs(p.x);
    if (ax > .04 && ax < .13 && p.y > R('spine02').y && p.y < clavY && p.z > nz) { nz = p.z; nip = p.y; }
  }
  // the clothing's signed distance (> 0 inside), as the shader's clothAt works it out: keep the two in step. With `out`,
  // also how far in from a band's edge the point is (out.band: the shorts' waistband, the bra's underband; 1 elsewhere),
  // which Blender draws the bands from
  const hole = (x, y, rx, ry, e) => {
    x = Math.max(x, 0); y = Math.max(y, 0); const l = Math.hypot(x, y);
    return l < 1e-5 ? -Math.min(rx, ry) : l * (1 - 1 / ((x / rx) ** e + (y / ry) ** e) ** (1 / e));
  };
  const clothAt = (q, m, offArm, out) => {
    const ax = Math.abs(q.x); let d = -.02, band = 1;
    if (cl.shorts) {
      const hem = kneeY + cl.shorts.to * (hipY - kneeY) + .026 * smooth(-.7, 1.1, m.x * (Math.sign(q.x) || 1)) - .012 * smooth(.2, .8, -m.z);
      const waist = rootY + cl.shorts.waist - .022 * smooth(.2, .8, m.z) * (1 - smooth(.03, .14, ax));   // dips in front
      const ds = Math.min(q.y - hem, waist - q.y, offArm);
      d = Math.max(d, ds); if (ds > 0) band = Math.min(band, waist - q.y);
    }
    if (cl.top) {
      const fr = smooth(-.35, .25, m.z), yS = clavY + .05, s = shoulderX, hem = cl.top === 'tank' ? rootY + .02 : nip - .066;
      const neck = hole(ax, yS - q.y, .5 * s, yS - (clavY - .05 + fr * (nip + .052 - clavY + .05)), 2.6);
      const arm = hole(s + .035 - ax, yS - q.y, .035 + .2 * s, yS - nip - .012, 2.4);
      const db = Math.min(neck, arm, q.y - hem, offArm, clavY + .115 - q.y);
      d = Math.max(d, db); if (db > 0) band = Math.min(band, q.y - hem);
    }
    if (out) out.band = band;
    return d;
  };
  const segT = (x, A, B) => { a.subVectors(B, A); return b.subVectors(x, A).dot(a) / a.lengthSq(); };
  // fibres: round a limb (its lines run along it), or along a direction in the plane of the body (across, up)
  const limb = {};
  for (const [L, s] of [['L', 1], ['R', -1]]) for (const [k, A, B, r] of [['ua', 'upperarm01_', 'lowerarm01_', .045], ['fa', 'lowerarm01_', 'wrist_', .035], ['th', 'upperleg01_', 'lowerleg01_', .07], ['sh', 'lowerleg01_', 'foot_', .05]]) {
    const ax = new THREE.Vector3().subVectors(R(B + L), R(A + L)).normalize();
    const e1 = new THREE.Vector3(s, 0, 0).addScaledVector(ax, -s * ax.x).normalize();   // outwards: the seam is on the inside
    limb[k + L] = { o: R(A + L), ax, e1, e2: new THREE.Vector3().crossVectors(ax, e1), r };
  }
  const FIB = { deltFront: 'ua', deltSide: 'ua', deltRear: 'ua', biceps: 'ua', triceps: 'ua', elbows: 'ua', forearms: 'fa', grip: 'fa',
    quads: 'th', hamstrings: 'th', adductors: 'th', hips: 'th', calves: 'sh', knees: 'sh',
    pecs: [1, .25], abs: [0, 1], obliques: [.6, .8], lats: [.55, .83], traps: [.95, -.3], upperBack: [1, -.15], lowerBack: [0, 1],
    glutes: [.75, -.65], neck: [.3, 1] };
  const fibreAt = (m, L, ax) => {
    const f = FIB[MUSCLES[m]] || [0, 1];
    if (Array.isArray(f)) return -f[1] * ax + f[0] * p.y;
    const l = limb[f + L]; b.subVectors(p, l.o);
    return Math.atan2(b.dot(l.e2), b.dot(l.e1)) * l.r;
  };
  const mw = new Float32Array(MUSCLES.length), pr = new THREE.Vector3();
  // the places the body can rest on (setPose's support): which vertices are the soles, the knees, the back…, each also
  // by side (solesL, handsR, …)
  const REG = {};
  for (const k of ['soles', 'heels', 'toes', 'knees', 'shins', 'hands', 'forearms', 'thighsBack', 'butt', 'back', 'upperBack', 'backside', 'head', 'lap'])
    for (const s of ['', 'L', 'R']) REG[k + s] = [];
  const footY = R('foot_L').y, footZ = R('foot_L').z, toeZ = R('toe1-1_L').z, rootZ = R('root').z;
  for (let i = 0; i < N; i++) {
    p.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i);
    for (const g of GN) gw[g] = 0;
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k); if (!w) continue;
      const ig = inGroup[si.getComponent(i, k)]; for (let q = 0; q < GN.length; q++) if (ig[q]) gw[GN[q]] += w;
    }
    const side = Math.sign(p.x) || 1, ax = Math.abs(p.x), L = side > 0 ? 'L' : 'R';
    {
      const add = k => { REG[k].push(i); REG[k + L].push(i); };
      if (gw.foot > .5) {
        if (p.y < footY * .4) { add('soles'); if (p.z < footZ + .02) add('heels'); }
        if (p.z > toeZ - .005) add('toes');
      }
      if (gw.shin + gw.thigh > .5 && p.distanceTo(R('lowerleg01_' + L)) < .075 && n.z > .25) add('knees');
      if (gw.shin > .5 && n.z > .4) add('shins');
      if (gw.hand > .5) add('hands');
      if (gw.fore > .5) add('forearms');
      if (gw.thigh > .5 && n.z < -.35 && p.y > kneeY + .08) add('thighsBack');
      const butt = gw.torso + gw.pelvis + gw.thigh > .5 && n.z < -.3 && p.y < rootY + .03 && p.y > hipY - .13 && p.z < rootZ;
      const back = gw.torso > .5 && n.z < -.45 && p.y > rootY + .02 && p.y < clavY + .03;
      if (butt) add('butt');
      if (back) { add('back'); if (p.y > nip) add('upperBack'); }
      if (butt || back) add('backside');
      if (gw.head > .5) add('head');
      // the lap: the front of the hips, where a bar rests in a hip thrust
      if (gw.torso + gw.pelvis + gw.thigh > .5 && n.z > .35 && p.y < rootY + .02 && p.y > hipY - .1 && ax < .19) add('lap');
    }
    // clothing is drawn by the shader (clothAt); it needs only how far a vertex is from being the arm's
    aOffArm[i] = (.5 - gw.arm) * .06;
    // muscles
    mw.fill(0);
    const shoulder = gw.upperArm + gw.shoulder;
    if (shoulder > .02) {
      const t = segT(p, R('upperarm01_' + L), R('lowerarm01_' + L));
      // the deltoid: a cap over the shoulder, its three heads by the angle round the upper arm (0 straight out to the
      // side, 90° to the front), reaching furthest down the arm at the side, where it inserts
      const l = limb['ua' + L], th = Math.atan2(n.dot(l.e2) * side, n.dot(l.e1)) / D;
      const cap = smooth(-.26, -.08, t) * (1 - smooth(.26 + .2 * Math.cos(th * D) ** 2, .36 + .2 * Math.cos(th * D) ** 2, t))
        * smooth(.2, .6, shoulder) * smooth(shoulderX - .055, shoulderX - .025, ax);
      mw[MID.deltFront] = cap * smooth(35, 60, th) * (1 - smooth(130, 160, th));
      // (the side head also by where the point is, not only which way it faces: at the front of the armpit the
      // surface turns sideways again, and that is not the deltoid)
      pr.subVectors(p, l.o); pr.addScaledVector(l.ax, -pr.dot(l.ax));
      const thp = Math.atan2(pr.dot(l.e2) * side, pr.dot(l.e1)) / D;
      mw[MID.deltSide] = cap * smooth(-62, -36, th) * (1 - smooth(52, 78, th)) * (1 - smooth(68, 95, Math.abs(thp)));
      mw[MID.deltRear] = cap * smooth(-160, -130, th) * (1 - smooth(-58, -32, th));
      const ua = smooth(.3, .7, gw.upperArm);
      mw[MID.biceps] = ua * smooth(.28, .45, t) * (1 - smooth(.86, .97, t)) * smooth(-.05, .45, n.z);
      mw[MID.triceps] = ua * smooth(.12, .3, t) * (1 - smooth(.85, .96, t)) * smooth(-.05, .45, -n.z);
    }
    if (gw.upperArm + gw.fore > .02) mw[MID.elbows] = (1 - smooth(.035, .06, p.distanceTo(R('lowerarm01_' + L)))) * .95 * smooth(.3, .7, gw.upperArm + gw.fore);
    if (gw.fore > .02) mw[MID.forearms] = smooth(.3, .7, gw.fore) * (1 - smooth(.6, .85, segT(p, R('lowerarm01_' + L), R('wrist_' + L)))) * .95;
    mw[MID.grip] = smooth(.3, .7, gw.hand) * .9;
    const tg = smooth(.3, .7, gw.torso + gw.pelvis), fz = n.z;
    if (tg > 0) {
      mw[MID.pecs] = tg * smooth(nip - .05, nip - .01, p.y) * (1 - smooth(clavY - .03, clavY, p.y)) * smooth(.2, .5, fz) * (1 - smooth(.13, .17, ax));
      mw[MID.abs] = tg * smooth(rootY + .03, rootY + .08, p.y) * (1 - smooth(nip - .1, nip - .06, p.y)) * smooth(.45, .75, fz) * (1 - smooth(.07, .1, ax));
      mw[MID.obliques] = tg * smooth(rootY + .04, rootY + .1, p.y) * (1 - smooth(nip - .12, nip - .07, p.y)) * smooth(.06, .1, ax) * smooth(.2, .6, n.x * side) * smooth(-.4, 0, fz);
      mw[MID.lats] = tg * smooth(rootY + .14, rootY + .22, p.y) * (1 - smooth(nip - .02, nip + .04, p.y)) * smooth(.05, .09, ax) * smooth(.05, .4, -fz + .3 * n.x * side);
      mw[MID.lowerBack] = tg * smooth(rootY + .02, rootY + .06, p.y) * (1 - smooth(rootY + .17, rootY + .23, p.y)) * smooth(.4, .7, -fz) * (1 - smooth(.06, .09, ax));
      mw[MID.glutes] = tg * (1 - smooth(rootY + .02, rootY + .07, p.y)) * smooth(hipY - .14, hipY - .08, p.y) * smooth(.1, .45, -fz);
    }
    const tgn = smooth(.3, .7, gw.torso + gw.neck);
    mw[MID.traps] = tgn * smooth(clavY - .12, clavY - .05, p.y) * smooth(.05, .35, -fz + n.y) * (1 - smooth(.13, .17, ax));
    // the upper back as an anatomy chart draws it: the trapezius' diamond, widest across the shoulder blades, narrowing
    // up into the neck and down to a point between the shoulder blades (the rhomboids beneath it)
    {
      const yLow = nip - .11, yMid = clavY - .05, yTop = clavY + .02;
      const half = p.y < yMid ? .115 * smooth(yLow, yMid, p.y) ** 1.6 : .115 - .06 * smooth(yMid, yTop, p.y);
      mw[MID.upperBack] = Math.max(tg, tgn) * smooth(.35, .65, -fz) * (1 - smooth(half - .016, half + .004, ax))
        * smooth(yLow, yLow + .02, p.y) * (1 - smooth(yTop - .01, yTop + .02, p.y));
    }
    const lg = smooth(.3, .7, gw.thigh + gw.pelvis);
    if (lg > 0) {
      const t = segT(p, R('upperleg01_' + L), R('lowerleg01_' + L)), along = smooth(.08, .2, t) * (1 - smooth(.88, .98, t));
      mw[MID.quads] = lg * along * smooth(-.1, .35, n.z + .25 * n.x * side);
      mw[MID.hamstrings] = lg * along * smooth(.1, .45, -n.z);
      mw[MID.adductors] = lg * smooth(.02, .12, t) * (1 - smooth(.5, .65, t)) * smooth(.35, .7, -n.x * side);
      mw[MID.glutes] = Math.max(mw[MID.glutes], lg * (1 - smooth(.04, .14, t)) * smooth(.1, .45, -n.z));
      mw[MID.hips] = lg * (1 - smooth(.03, .07, p.distanceTo(R('upperleg01_' + L)) - .06)) * .6;
    }
    if (gw.shin > .02) mw[MID.calves] = smooth(.3, .7, gw.shin) * smooth(.04, .12, segT(p, R('lowerleg01_' + L), R('foot_' + L))) * (1 - smooth(.5, .66, segT(p, R('lowerleg01_' + L), R('foot_' + L)))) * smooth(-.05, .4, -n.z);
    if (gw.shin + gw.thigh > .02) mw[MID.knees] = (1 - smooth(.04, .07, p.distanceTo(R('lowerleg01_' + L)))) * .95 * smooth(.3, .7, gw.shin + gw.thigh);
    mw[MID.neck] = smooth(.3, .7, gw.neck) * .8;
    // keep the three strongest
    for (let k = 0; k < 3; k++) {
      let best = 0, id = 0;
      for (let m = 1; m < mw.length; m++) if (mw[m] > best) { best = mw[m]; id = m; }
      mIds[i * 3 + k] = id; mWts[i * 3 + k] = best; if (id) mw[id] = 0;
      if (k === 0) aFib[i] = fibreAt(id, L, ax);
    }
  }
  // (a sample of each place is enough to find where it touches down)
  for (const k in REG) { const a = REG[k], st = Math.ceil(a.length / 160); REG[k] = Int32Array.from(a.filter((_, q) => q % st === 0)); }
  // the muscles' definition (make_bodies.py, anatomy.py): each vertex moves along its normal, out on a muscle's mass
  // and in at the creases between muscles, as far as the film asks (definition 0 smooth, 1 as built, 2 twice as deep,
  // ...), except under the clothes, where the fabric lies smooth over them; then the normals for the light, and the
  // cavity shading to match, mixed from its measures on the smooth figure and on the carved one
  const def = o.definition ?? 1, carve = geo.attributes._carve;
  if (carve) {
    const c1 = geo.attributes._cavity, c0 = geo.attributes._cavity0, cav = new Float32Array(N), q = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      p.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i);
      const k = def * (1 - smooth(-.012, .004, clothAt(p, n, aOffArm[i]))); q[i] = -carve.getX(i) * k;
      cav[i] = Math.max(-1, Math.min(1, c0.getX(i) + k * (c1.getX(i) - c0.getX(i))));
    }
    for (let i = 0; i < N; i++) pos.setXYZ(i, pos.getX(i) + nor.getX(i) * q[i], pos.getY(i) + nor.getY(i) * q[i], pos.getZ(i) + nor.getZ(i) * q[i]);
    geo.computeVertexNormals();
    geo.setAttribute('_cavity', new THREE.BufferAttribute(cav, 1));
    geo.deleteAttribute('_cavity0'); geo.deleteAttribute('_carve');
  }
  geo.setAttribute('aOffArm', new THREE.BufferAttribute(aOffArm, 1));
  // the clothing at each vertex (the shader's signed distance, > 0 inside), for renderers that can't run the shader (Blender)
  const clothD = new Float32Array(N), clothBand = new Float32Array(N), cb = {};
  for (let i = 0; i < N; i++) { p.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i); clothD[i] = clothAt(p, n, aOffArm[i], cb); clothBand[i] = cb.band; }
  skin.userData.uLandA.value.set(nip, clavY, kneeY, hipY);
  skin.userData.uLandB.value.set(rootY, cl.shorts ? cl.shorts.to : 0, cl.shorts ? cl.shorts.waist : 0, shoulderX);
  skin.userData.uWear.value.set(cl.top === 'tank' ? 2 : cl.top ? 1 : 0, cl.shorts ? 1 : 0);
  geo.setAttribute('aFib', new THREE.BufferAttribute(aFib, 1));
  const glow = new Float32Array(N * 4), aGlow = new THREE.BufferAttribute(glow, 4), glowI = new Float32Array(N), aGlowI = new THREE.BufferAttribute(glowI, 1);
  geo.setAttribute('aGlow', aGlow); geo.setAttribute('aGlowI', aGlowI);

  // —— rest frames: each limb bone's "canonical" frame maps mannequin.js's rest limb (hanging straight down, the
  // hinge along +x, the front along +z) onto this body's rest pose, so mannequin.js's angles mean the same here ——
  const frame = (down, xRef, zRef) => {
    const y = down.clone().negate().normalize(), m = new THREE.Matrix4();
    if (zRef) { const z = zRef.clone().addScaledVector(y, -zRef.dot(y)).normalize(); m.makeBasis(new THREE.Vector3().crossVectors(y, z), y, z); }
    else { const x = xRef.clone().addScaledVector(y, -xRef.dot(y)).normalize(); m.makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)); }
    return new THREE.Quaternion().setFromRotationMatrix(m);
  };
  const dir = (from, to) => new THREE.Vector3().subVectors(R(to), R(from)).normalize();
  const C = {};
  for (const L of ['L', 'R']) {
    const up = dir('upperarm01_' + L, 'lowerarm01_' + L), fo = dir('lowerarm01_' + L, 'wrist_' + L);
    const hinge = new THREE.Vector3().crossVectors(fo, up).normalize();
    C['upperarm01_' + L] = frame(up, hinge);
    C['lowerarm01_' + L] = frame(fo, hinge);
    const hand = dir('wrist_' + L, 'finger3-1_' + L), knuckles = dir('finger5-1_' + L, 'finger2-1_' + L);
    C['wrist_' + L] = frame(hand, null, knuckles);
    const th = dir('upperleg01_' + L, 'lowerleg01_' + L), sh = dir('lowerleg01_' + L, 'foot_' + L), X = new THREE.Vector3(1, 0, 0);
    C['upperleg01_' + L] = frame(th, X);
    C['lowerleg01_' + L] = frame(sh, X);
  }
  const Cinv = Object.fromEntries(Object.entries(C).map(([k, q]) => [k, q.clone().invert()]));

  // —— the grip: a point in each fist where a handle sits (its axis along the knuckles), and the fingers' curl ——
  const j = { ...bones };
  const curl = [];
  for (const L of ['L', 'R']) {
    const s = L === 'L' ? 1 : -1, wr = R('wrist_' + L), k3 = R('finger3-1_' + L);
    const palm = new THREE.Vector3(-s, 0, 0).applyQuaternion(C['wrist_' + L]);
    const grip = new THREE.Object3D(); grip.name = 'hand' + L;
    grip.position.copy(wr).lerp(k3, .82).addScaledVector(palm, .028).sub(wr);
    grip.quaternion.copy(C['wrist_' + L]);
    bones['wrist_' + L].add(grip); j['hand' + L] = grip;
    for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) {
      const bn = `finger${f}-${k}_${L}`, nx = k < 3 ? `finger${f}-${k + 1}_${L}` : null; if (!bones[bn]) continue;
      const fd = nx ? dir(bn, nx) : dir(`finger${f}-${k - 1}_${L}`, bn);
      const axis = new THREE.Vector3().crossVectors(fd, palm).normalize();
      curl.push({ bone: bones[bn], axis, deg: f === 1 ? [18, 30, 38][k - 1] : [72, 88, 62][k - 1] });
    }
  }
  /** Closes the hands (0 open .. 1 a fist round a handle). */
  function setGrip(g = 1) { for (const c of curl) c.bone.quaternion.setFromAxisAngle(c.axis, c.deg * g * D); }

  // —— posing (mannequin.js's pose format) ——
  const qE = (x = 0, y = 0, z = 0, order = 'YXZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * D, y * D, z * D, order));
  const DOWN = new THREE.Vector3(0, -1, 0), UPY = new THREE.Vector3(0, 1, 0), X1 = new THREE.Vector3(1, 0, 0), Z1 = new THREE.Vector3(0, 0, 1);
  const aimQ = (s, f = 0, ab = 0, tw = 0) => {
    const F = Math.min(f, 176) * D, A = ab * D;
    const v = new THREE.Vector3(s * Math.sin(A), -Math.cos(A) * Math.cos(F), Math.cos(A) * Math.sin(F)).normalize();
    return new THREE.Quaternion().setFromUnitVectors(DOWN, v).multiply(new THREE.Quaternion().setFromAxisAngle(UPY, s * tw * D));
  };
  const I = new THREE.Quaternion(), tmpQ = new THREE.Quaternion(), pw = new THREE.Quaternion();
  const spine = ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'].filter(k => bones[k]), neck = ['neck01', 'neck02', 'neck03'].filter(k => bones[k]);
  const rootRest = bones.root.position.clone();
  const ankleRest = new THREE.Vector3().addVectors(R('foot_L'), R('foot_R')).multiplyScalar(.5);
  /** Gives a bone the world rotation W (body space) whatever its parents do. */
  function setWorld(bone, W) {
    bone.parent.updateWorldMatrix(true, false);
    bone.parent.getWorldQuaternion(pw); root.getWorldQuaternion(tmpQ);
    bone.quaternion.copy(pw.invert().multiply(tmpQ).multiply(W));
  }
  // a body with helper bones (make_people.py helpers) bends and turns without pinching: the half-way bones turn half as
  // far as their limb, and the upper arm only swings, its turn taken up along its length
  const halves = []; for (const L of ['L', 'R']) for (const k of ['upperarm', 'lowerarm', 'upperleg', 'lowerleg']) if (bones[`${k}H_${L}`]) halves.push([bones[`${k}H_${L}`], bones[`${k}01_${L}`], k === 'lowerarm' && bones['upperarmT_' + L]]);
  function untwist(L) {
    const up = bones['upperarm01_' + L], q = up.quaternion, d = dir('upperarm01_' + L, 'lowerarm01_' + L), k = q.x * d.x + q.y * d.y + q.z * d.z;
    const tw = new THREE.Quaternion(d.x * k, d.y * k, d.z * k, q.w); if (tw.lengthSq() < 1e-9) return; tw.normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    q.multiply(tw.clone().invert()); bones['upperarmT_' + L].quaternion.copy(tw); bones['upperarmM_' + L].quaternion.copy(I).slerp(tw, .5);
  }
  // palms flat and facing down, fingers ahead (pose.hands = 'floor'): the hand's frame as mannequin.js's angles see it
  const FLAT = {};
  for (const [s, L] of [[1, 'L'], [-1, 'R']])
    FLAT[L] = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, s, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-s, 0, 0)));
  /**
   * pose: { hips: [lean forward, turn, tilt], chest, neck, head: same; shoulderL/R: [flex, abduct, twist];
   *   elbowL/R: bend; wristL/R: [flex, twist, deviate]; hipL/R: [flex, abduct, twist]; kneeL/R: bend; ankleL/R: toes up;
   *   valgus: how far the shins angle out from the knees (both legs; with the hips drawn in, knees together, feet apart);
   *   grip: 0..1 (default 1, a closed hand); hands: 'floor' lays the palms flat, facing down, fingers ahead, whatever
   *   the arms do (push-ups, planks, dips off a bench; the wrist's twist still turns the forearm);
   *   feet: 'floor' keeps the soles flat on the ground (the default, except with support), 'free' turns them with the
   *   shins (ankle then counts from square to the shin);
   *   shrug: degrees the collarbones lift (a shrug, an upright row's top);
   *   seat: [x, y, z] for the hips (seated moves); otherwise the feet stay planted on the floor: plant 'L' or 'R' keeps
   *   that foot where it stands and lets the other step (a lunge), else the two share the move;
   *   support: the body rests on something other than its feet (a bench, the floor, a bar; see support below);
   *   root: [x, y, z] extra offset }   (degrees and metres, as in mannequin.js)
   */
  function setPose(p = {}) {
    poseJoints(p);
    if (p.support) support(p);
    else if (p.seat) bones.root.position.set(p.seat[0], p.seat[1], p.seat[2]);
    else {
      // keep the feet where they stand: move the body so the ankles return to their place on the floor
      const fa = bones['foot_L'].getWorldPosition(a), fb = bones['foot_R'].getWorldPosition(b);
      root.worldToLocal(fa); root.worldToLocal(fb);
      if (p.plant === 'L' || p.plant === 'R') {
        const f = p.plant === 'L' ? fa : fb, f0 = R('foot_' + p.plant);
        bones.root.position.x -= f.x - f0.x; bones.root.position.z -= f.z - f0.z;
      } else {
        bones.root.position.x -= (fa.x + fb.x) / 2 - ankleRest.x;
        bones.root.position.z -= (fa.z + fb.z) / 2 - ankleRest.z;
      }
      bones.root.position.y -= Math.min(fa.y, fb.y) - ankleRest.y;
    }
    if (p.root) bones.root.position.add(a.set(p.root[0], p.root[1], p.root[2]));
    root.updateMatrixWorld(true);
  }
  /** The joints of a pose, the body standing where it rests (root at its rest place). */
  function poseJoints(p) {
    const Wh = qE(...(p.hips || []));
    bones.root.quaternion.copy(Wh); bones.root.position.copy(rootRest);
    const c = qE(...(p.chest || [])), step = I.clone().slerp(c, 1 / spine.length);
    for (const k of spine) bones[k].quaternion.copy(step);
    const Wc = Wh.clone().multiply(c);
    const nq = I.clone().slerp(qE(...(p.neck || [])), 1 / neck.length);
    for (const k of neck) bones[k].quaternion.copy(nq);
    bones.head.quaternion.copy(qE(...(p.head || [])));
    // a shrug lifts the collarbones (the arms keep their angles; their joints ride up with them). An arm raised high
    // lifts its collarbone as well, as the shoulder blade turns up with the arm (none below 60° from hanging, some 9° at
    // shoulder height, 28° overhead): without it the skin between the back and a raised arm stretches flat
    for (const [s, L] of [[1, 'L'], [-1, 'R']]) if (bones['clavicle_' + L]) {
      const [f = 0, ab = 0] = p['shoulder' + L] || [], elev = Math.acos(Math.cos(ab * D) * Math.cos(Math.min(f, 176) * D)) / D;
      const lift = Math.min(28, Math.max(0, (elev - 60) * .3)) - (bones['upperarmT_' + L] ? Math.max(0, 45 - elev) * .2 : 0);
      bones['clavicle_' + L].quaternion.setFromAxisAngle(Z1, s * ((p.shrug ?? 0) + lift) * D);
    }
    const freeFeet = p.feet ? p.feet === 'free' : !!p.support;
    for (const [s, L] of [[1, 'L'], [-1, 'R']]) {
      const Ws = Wc.clone().multiply(aimQ(s, ...(p['shoulder' + L] || [])));
      const We = Ws.clone().multiply(qE(-(p['elbow' + L] ?? 0), 0, 0, 'XYZ'));
      const [wf = 0, wt = 0, wd = 0] = p['wrist' + L] || [];
      const Ww = p.hands === 'floor' ? FLAT[L].clone() : We.clone().multiply(qE(-wf, s * wt, s * wd));
      setWorld(bones['upperarm01_' + L], Ws.clone().multiply(Cinv['upperarm01_' + L]));
      if (bones['upperarmT_' + L]) untwist(L);
      setWorld(bones['lowerarm01_' + L], We.clone().multiply(Cinv['lowerarm01_' + L]));
      // the forearm turns along its length, most of it near the wrist, so the wrist itself never twists hard
      const foreAxis = new THREE.Vector3(0, -1, 0).applyQuaternion(C['lowerarm01_' + L]);
      bones['lowerarm02_' + L].quaternion.setFromAxisAngle(foreAxis, -s * wt * .6 * D);
      setWorld(bones['wrist_' + L], Ww.multiply(Cinv['wrist_' + L]));
      const Wl = Wh.clone().multiply(aimQ(s, ...(p['hip' + L] || [])));
      const Wk = Wl.clone().multiply(qE(p['knee' + L] ?? 0, 0, s * (p.valgus ?? 0), 'XYZ'));
      setWorld(bones['upperleg01_' + L], Wl.clone().multiply(Cinv['upperleg01_' + L]));
      const Wsh = Wk.clone().multiply(Cinv['lowerleg01_' + L]);
      setWorld(bones['lowerleg01_' + L], Wsh);
      // the foot: flat on the floor and facing ahead, or square to the shin; then any toes-up angle
      const toes = p['ankle' + L] || 0, up = new THREE.Quaternion().setFromAxisAngle(X1, -toes * D);
      setWorld(bones['foot_' + L], freeFeet ? Wsh.multiply(up) : up);
    }
    for (const [h, kid, t] of halves) h.quaternion.copy(I).slerp(t ? t.quaternion.clone().invert().multiply(kid.quaternion) : kid.quaternion, .5);
    setGrip(p.grip ?? 1);
    root.updateMatrixWorld(true);
  }

  // —— support: resting on a bench, the floor, a bar … ——
  //   support: { rest: [[place, height], …], pin: { place: [x, z] }, free: [angle, …], start }
  //   rest: each place's lowest point sits at that height (metres above the floor); the first one sets how high the body is.
  //     A height can also be a tilted surface, { tilt, at: [x, y, z] }: a plane through that point, raised by tilt degrees
  //     towards −z (an incline bench's back pad: tilt 30 at its hinge); 'lowest' is then measured square to it.
  //     Places: soles, heels, toes, knees, shins, hands, forearms, thighsBack, butt, back, upperBack, backside (back and
  //     butt), head, lap (the front of the hips), each also by side (handsL, kneesR, …), and grip, gripL, gripR (the
  //     middle of the fists, on a bar).
  //   pin: where a place's middle stays, in the figure's own frame ([x, z]; null leaves one free): planted hands and feet
  //     don't slide through a rep. 'start' keeps it where the move's first pose (support.start) has it.
  //   free: the angles setPose may change to make all that true, as little as it can: pitch (the hips' lean), roll, turn,
  //     chest, neck, hip, knee, shoulder, elbow, abduct (both sides), or one side (hipL, kneeR, shoulderL, …).
  const DOF = { pitch: [['hips', 0]], turn: [['hips', 1]], roll: [['hips', 2]], chest: [['chest', 0]], neck: [['neck', 0]],
    hip: [['hipL', 0], ['hipR', 0]], knee: [['kneeL'], ['kneeR']], shoulder: [['shoulderL', 0], ['shoulderR', 0]],
    elbow: [['elbowL'], ['elbowR']], abduct: [['hipL', 1], ['hipR', 1]] };
  for (const L of ['L', 'R']) Object.assign(DOF, { ['hip' + L]: [['hip' + L, 0]], ['knee' + L]: [['knee' + L]], ['shoulder' + L]: [['shoulder' + L, 0]], ['elbow' + L]: [['elbow' + L]] });
  const withDofs = (p, free, d) => {
    const q = { ...p };
    free.forEach((k, c) => {
      if (!DOF[k]) throw new Error(`setPose: support can't change "${k}"`);
      for (const [key, i] of DOF[k]) {
        if (i == null) q[key] = (q[key] ?? 0) + d[c];
        else { const v = (q[key] || [0, 0, 0]).slice(); v[i] = (v[i] ?? 0) + d[c]; q[key] = v; }
      }
    });
    return q;
  };
  const lp = new THREE.Vector3(), toFig = new THREE.Matrix4();
  /** Where a place of the body is now, in the figure's own frame: its lowest point's height, and its middle. */
  const UP = new THREE.Vector3(0, 1, 0);
  function place(name, nrm = UP) {
    if (name.startsWith('grip')) {
      const g = name === 'grip' ? [j.handL, j.handR] : [j['hand' + name.slice(4)]];
      let x = 0, z = 0, low = Infinity;
      for (const o of g) { o.getWorldPosition(lp); root.worldToLocal(lp); x += lp.x; z += lp.z; low = Math.min(low, lp.dot(nrm)); }
      return { low, x: x / g.length, z: z / g.length };
    }
    const ids = REG[name]; if (!ids) throw new Error(`setPose: no place called "${name}"`);
    toFig.copy(root.matrixWorld).invert().multiply(mesh.matrixWorld);
    let low = Infinity, x = 0, z = 0;
    for (let q = 0; q < ids.length; q++) { mesh.getVertexPosition(ids[q], lp).applyMatrix4(toFig); const h = lp.dot(nrm); if (h < low) low = h; x += lp.x; z += lp.z; }
    return { low, x: x / ids.length, z: z / ids.length };
  }
  /** A rest's surface as a plane n·x = d (a height is a level plane). */
  const surface = h => {
    if (typeof h === 'number') return { n: UP, d: h };
    const t = (h.tilt || 0) * D, n = new THREE.Vector3(0, Math.cos(t), Math.sin(t)), at = h.at || [0, 0, 0];
    return { n, d: n.x * at[0] + n.y * at[1] + n.z * at[2] };
  };
  const solveLin = (M, g) => {   // M x = g, small and dense (Gaussian elimination, partial pivoting)
    const n = g.length, A = M.map((r, i) => [...r, g[i]]);
    for (let c = 0; c < n; c++) {
      let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
      [A[c], A[piv]] = [A[piv], A[c]];
      if (Math.abs(A[c][c]) < 1e-12) continue;
      for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; }
    }
    const x = new Array(n).fill(0);
    for (let c = n - 1; c >= 0; c--) { if (Math.abs(A[c][c]) < 1e-12) continue; let s = A[c][n]; for (let k = c + 1; k < n; k++) s -= A[c][k] * x[k]; x[c] = s / A[c][c]; }
    return x;
  };
  const pinsAtStart = new WeakMap();
  function support(p) {
    const S = p.support, free = S.free || [];
    if (!S.rest?.length) throw new Error('setPose: support needs rest: [[place, height], …]');
    const rest = S.rest.map(([k, h]) => [k, surface(h)]);
    let pin = S.pin || {};
    if (Object.values(pin).includes('start')) {
      if (!S.start) throw new Error("setPose: a 'start' pin needs support.start (the move's first pose)");
      const key = JSON.stringify([S.rest, pin]);
      let byKey = pinsAtStart.get(S.start); if (!byKey) pinsAtStart.set(S.start, byKey = new Map());
      let at = byKey.get(key);
      if (!at) {
        const fixed = Object.fromEntries(Object.entries(pin).filter(([, v]) => v !== 'start'));
        setPose({ ...S.start, support: { ...S, pin: fixed, start: null } });
        at = Object.fromEntries(Object.keys(pin).filter(k => pin[k] === 'start').map(k => { const P = place(k); return [k, [P.x, P.z]]; }));
        byKey.set(key, at);
      }
      pin = { ...pin, ...at };
    }
    const pk = Object.keys(pin);
    let t = [0, 0, 0];
    // with the angles changed by d: pose; move the body so the first rest place lies on its surface and the first pin is
    // in place (three equations, three unknowns); say how far the other places are from where they should be
    const evalAt = d => {
      poseJoints(free.length ? withDofs(p, free, d) : p);
      const [k0, s0] = rest[0], n0 = s0.n, M = [[n0.x, n0.y, n0.z]], g = [s0.d - place(k0, n0).low];
      const v0 = pk.length ? pin[pk[0]] : [null, null], P0 = pk.length ? place(pk[0]) : null;
      if (v0[0] != null) { M.push([1, 0, 0]); g.push(v0[0] - P0.x); } else { M.push([1, 0, 0]); g.push(0); }
      if (v0[1] != null) { M.push([0, 0, 1]); g.push(v0[1] - P0.z); } else { M.push([0, 0, 1]); g.push(0); }
      t = solveLin(M, g);
      const r = [];
      for (let q = 1; q < rest.length; q++) { const [k, sf] = rest[q]; r.push(place(k, sf.n).low + sf.n.x * t[0] + sf.n.y * t[1] + sf.n.z * t[2] - sf.d); }
      for (let q = 1; q < pk.length; q++) {
        const P = place(pk[q]), v = pin[pk[q]];
        if (v[0] != null) r.push(P.x + t[0] - v[0]);
        if (v[1] != null) r.push(P.z + t[2] - v[1]);
      }
      return r;
    };
    let d = free.map(() => 0), r = evalAt(d);
    // the angles by damped Gauss-Newton: few unknowns, a few steps (each measures the body afresh)
    for (let it = 0; it < 14 && free.length && r.some(x => Math.abs(x) > 3e-4); it++) {
      const h = .35, J = free.map((_, c) => { const d2 = d.slice(); d2[c] += h; return evalAt(d2).map((x, i) => (x - r[i]) / h); });
      const n = free.length, M = [], g = [];
      for (let u = 0; u < n; u++) {
        g.push(-J[u].reduce((s, x, i) => s + x * r[i], 0)); M.push([]);
        for (let v = 0; v < n; v++) M[u].push(J[u].reduce((s, x, i) => s + x * J[v][i], 0));
      }
      const lam = 1e-3 * Math.max(1e-9, ...M.map((row, u) => row[u]));
      M.forEach((row, u) => { row[u] += lam; });
      const step = solveLin(M, g).map(x => Math.max(-20, Math.min(20, x)));
      const before = r.reduce((s, x) => s + x * x, 0);
      let k = 1, d1, r1;
      for (let back = 0; back < 4; back++, k /= 2) {   // halve a step that makes things worse
        d1 = d.map((x, c) => x + step[c] * k); r1 = evalAt(d1);
        if (r1.reduce((s, x) => s + x * x, 0) <= before) break;
      }
      d = d1; r = r1;
    }
    bones.root.position.add(a.set(t[0], t[1], t[2]));
  }

  const highlight = new THREE.Color(o.highlight || '#ff4a1c');
  const act = new Float32Array(MUSCLES.length), col = new Float32Array(MUSCLES.length * 3), c = new THREE.Color();
  /** muscles: { name: strength } in the highlight colour, or { name: [colour, strength] }; groups left out go dark. */
  function setMuscles(map = {}) {
    act.fill(0);
    for (let m = 1; m < MUSCLES.length; m++) {
      const v = map[MUSCLES[m]]; if (v == null) continue;
      c.copy(Array.isArray(v) ? c.set(v[0]) : highlight); act[m] = Array.isArray(v) ? v[1] ?? 1 : v;
      col[m * 3] = c.r; col[m * 3 + 1] = c.g; col[m * 3 + 2] = c.b;
    }
    // each vertex: how much of it lies in working muscles (their regions' weights summed: the shader cuts the edge
    // there), how hard the strongest of them works there (a helper muscle shows as a lighter tint, and where two
    // regions overlap the harder-working one shows), and their colours mixed by strength (the highlight where none
    // works, so the colour never fades through black at an edge)
    for (let i = 0; i < N; i++) {
      let cov = 0, top = 0, wmax = 0, g = 0, r = 0, gg = 0, bb = 0;
      for (let k = 0; k < 3; k++) {
        const m = mIds[i * 3 + k], w0 = mWts[i * 3 + k]; if (!(act[m] > 0) || !(w0 > 0)) continue;
        const w = w0 * act[m];
        cov += w0; top = Math.max(top, w); wmax = Math.max(wmax, w0);
        g += w; r += w * col[m * 3]; gg += w * col[m * 3 + 1]; bb += w * col[m * 3 + 2];
      }
      const q = i * 4;
      if (g > 0) { glow[q] = r / g; glow[q + 1] = gg / g; glow[q + 2] = bb / g; } else { glow[q] = highlight.r; glow[q + 1] = highlight.g; glow[q + 2] = highlight.b; }
      glow[q + 3] = Math.min(1, cov); glowI[i] = wmax > 0 ? Math.min(1, top / wmax) : 0;
    }
    aGlow.needsUpdate = true; aGlowI.needsUpdate = true;
  }

  setPose({});
  const height = pos.array.reduce((m, v, i) => (i % 3 === 1 ? Math.max(m, v) : m), 0);
  // what another renderer needs to draw the same figure (core/three/fitness/blender.js): the muscles' regions (three per
  // vertex: ids into MUSCLES and weights), the clothing, the colours, and the muscles working now with their colours
  const muscleState = () => ({ act: Array.from(act), col: Array.from(col), highlight: [highlight.r, highlight.g, highlight.b] });
  // where a place of the body is (setPose's places: soles, knees, grip, butt …), in the figure's own frame: its lowest
  // point and its middle (for lining kit up with the body: a machine's pivot at the knees, a bar in the hands)
  const placeOf = (name, nrm) => { root.updateMatrixWorld(true); return place(name, nrm); };
  return { root, j, bones, mesh, setPose, setMuscles, setGrip, placeOf, skin, cloth: skin, height, hipY: rest.root.y, rest,
    masks: { ids: mIds, wts: mWts }, clothD, clothBand, muscleState, opts: o };
}
