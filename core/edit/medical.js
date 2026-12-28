// Medical B-roll for core/edit/broll.js: six kinds drawn as the scenes of frameAI's medical styles, ported from their demos
// (styles/<slug>/demo/index.html, from doorlessai/explainer-video, MIT: core/explainer/LICENSE) onto three.js and the explainer
// runtime's motion helpers. Each kind keeps its style's look (background, materials, light, lettering) and takes fields that make
// it show what the speaker says (plugin/skills/edit/broll.md, "Medical and health videos"):
//   anatomy    Anatomy Orbit       a body that turns, the named organ, bone or joint in gold, labelled
//   bloodflow  Bloodflow Anatomy   an opened vessel with red cells flowing: normal, narrowed, blocked, high pressure, a valve
//   cells      Clinical Cells      a sheet of cells: healthy, immune cells at work, bacteria, a virus, an infection, cancer
//   cell       Glowing Cell        one cell close up: membrane, nucleus, DNA, mitochondria, energy, insulin letting sugar in
//   tissue     Tissue Cutaway      skin, a lining or a joint cut away: healthy, inflamed, a wound, healing, worn cartilage
//   procedure  Clinical Procedure  the steps of a test, scan, surgery or treatment on the operating field, with the style's rail
// draw(ctx, w, h, t, it, abs) draws item it at t seconds into it on a canvas w × h and returns the text it wrote, as boxes
// ({s, x, y, w, h}), so the edit's checks see the labels. Nothing here invents a claim: every label is the item's own text (or the
// plain name of what is shown, in the item's language), no numbers or doses are drawn, and nothing is gory.
import * as THREE from '/node_modules/three/build/three.module.js';
import { TAU, clamp, lerp, smoothstep, createRng, noise2D } from '/core/explainer/runtime/motion.js';

const { sin, cos, PI, abs, pow, exp, sqrt, max, min } = Math;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const bell = x => exp(-x * x);
const ease = k => { k = clamp(k); return k * k * (3 - 2 * k); };
const C = hex => new THREE.Color(hex);

// —— one renderer for every kind, drawn into the B-roll's own 2D canvas ——
let GL = null;
function gl(w, h) {
  if (!GL) {
    GL = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    GL.setPixelRatio(1); GL.shadowMap.enabled = true; GL.shadowMap.type = THREE.PCFShadowMap;
  }
  if (GL.domElement.width !== w || GL.domElement.height !== h) GL.setSize(w, h, false);
  GL.setRenderTarget(null); GL.setClearColor(0, 0); GL.toneMapping = THREE.NoToneMapping; GL.toneMappingExposure = 1;
  GL.outputColorSpace = THREE.SRGBColorSpace;
  return GL;
}
function plate(ctx, scene, camera, w, h, tone) {
  const r = gl(w, h);
  if (tone) { r.toneMapping = tone[0]; r.toneMappingExposure = tone[1]; }
  r.render(scene, camera); ctx.drawImage(r.domElement, 0, 0, w, h);
}
const screen = (v, cam, w, h) => { const p = v.clone().project(cam); return [(1 + p.x) * w / 2, (1 - p.y) * h / 2]; };

// —— text: drawn and recorded (top-left boxes) for core/edit/check.mjs ——
const FAM = { sans: 'Inter', round: 'DMSans', serif: 'Bodoni', mono: 'JetMono' }, FALL = ', Deva, Inter, sans-serif';
function writer(ctx, out) {
  return (s, x, y, o = {}) => {
    s = String(s ?? ''); if (!s.trim()) return { width: 0, size: 0 };
    let size = o.size || 40;
    const font = px => `${o.style || ''} ${o.weight || 600} ${px.toFixed(1)}px ${o.family || FAM.sans}${FALL}`;
    ctx.save(); ctx.globalAlpha *= clamp(o.alpha ?? 1); ctx.font = font(size);
    ctx.letterSpacing = `${(o.track || 0) * size}px`;
    let m = ctx.measureText(s);
    if (o.maxWidth && m.width > o.maxWidth) { size *= o.maxWidth / m.width; ctx.font = font(size); ctx.letterSpacing = `${(o.track || 0) * size}px`; m = ctx.measureText(s); }
    ctx.textAlign = o.align || 'left'; ctx.textBaseline = o.baseline || 'alphabetic';
    const passes = o.halo ? o.halo : [null];
    for (const blur of passes) {
      if (blur != null) { ctx.shadowColor = o.haloColor || '#fff'; ctx.shadowBlur = size * blur; }
      else if (o.shadow) { ctx.shadowColor = o.shadow; ctx.shadowBlur = o.shadowBlur ?? size * .18; ctx.shadowOffsetY = o.shadowY ?? 0; }
      if (o.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = o.strokeWidth || size * .06; ctx.strokeStyle = o.stroke; ctx.strokeText(s, x, y); }
      ctx.fillStyle = o.color || '#fff'; ctx.fillText(s, x, y);
    }
    ctx.restore();
    const left = o.align === 'center' ? x - m.width / 2 : o.align === 'right' ? x - m.width : x;
    const top = o.baseline === 'middle' ? y - size * .55 : o.baseline === 'top' ? y : y - size * .82;
    if ((o.alpha ?? 1) > .05) out.push({ s, x: left, y: top, w: m.width, h: size * 1.08 });
    return { width: m.width, size };
  };
}
// words in lines of at most maxW at size px (the size shrinks until it fits in n lines)
function lines(ctx, s, maxW, px, n, family, weight) {
  for (let i = 0; i < 24; i++) {
    ctx.font = `${weight || 600} ${px}px ${family || FAM.sans}${FALL}`;
    const ws = String(s).split(/\s+/).filter(Boolean), out = []; let cur = '';
    for (const w of ws) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
    if (cur) out.push(cur);
    if (out.length <= n && out.every(l => ctx.measureText(l).width <= maxW)) return { px, lines: out };
    px *= .92;
  }
  return { px, lines: [String(s)] };
}
// the part of the canvas text may use: it.safe ([x0, y0, x1, y1], 0–1, set by page.js for the layout), else a margin
function safeOf(it, w, h) {
  const [x0, y0, x1, y1] = it.safe || [.06, .06, .94, .94];
  return { l: w * x0, t: h * y0, r: w * x1, b: h * y1, w: w * (x1 - x0), h: h * (y1 - y0) };
}
const tall = (w, h) => h > w * 1.15;

// —— names for what's shown, when the item gives no label of its own: the speaker's language (en, hi) ——
const NAMES = {
  en: { brain: 'Brain', thyroid: 'Thyroid', lungs: 'Lungs', lung: 'Lung', heart: 'Heart', liver: 'Liver', gallbladder: 'Gallbladder', stomach: 'Stomach',
    pancreas: 'Pancreas', spleen: 'Spleen', kidneys: 'Kidneys', kidney: 'Kidney', intestines: 'Small intestine', colon: 'Large intestine',
    appendix: 'Appendix', bladder: 'Bladder', uterus: 'Uterus', prostate: 'Prostate', esophagus: 'Food pipe', trachea: 'Windpipe', spine: 'Spine',
    back: 'Lower back', neck: 'Neck', knee: 'Knee', hip: 'Hip', shoulder: 'Shoulder', elbow: 'Elbow', wrist: 'Wrist', ankle: 'Ankle', ribs: 'Ribs',
    pelvis: 'Pelvis', skull: 'Skull', blood: 'Red blood cells', plaque: 'Plaque', clot: 'Clot', pressure: 'High pressure', valve: 'Valve',
    cells: 'Cells', immune: 'White blood cell', bacteria: 'Bacteria', virus: 'Virus', cancer: 'Cancer cells', membrane: 'Cell membrane',
    nucleus: 'Nucleus', dna: 'DNA', mitochondria: 'Mitochondria', energy: 'Energy', insulin: 'Insulin', glucose: 'Glucose',
    epidermis: 'Epidermis', dermis: 'Dermis', fat: 'Fat', lining: 'Lining', cartilage: 'Cartilage', bone: 'Bone', fluid: 'Joint fluid',
    inflamed: 'Inflammation', wound: 'Wound', scab: 'Scab' },
  hi: { brain: 'दिमाग', thyroid: 'थायरॉइड', lungs: 'फेफड़े', lung: 'फेफड़ा', heart: 'दिल', liver: 'लिवर', gallbladder: 'पित्ताशय', stomach: 'पेट',
    pancreas: 'पैंक्रियास', spleen: 'तिल्ली', kidneys: 'किडनी', kidney: 'किडनी', intestines: 'छोटी आंत', colon: 'बड़ी आंत', appendix: 'अपेंडिक्स',
    bladder: 'मूत्राशय', uterus: 'गर्भाशय', prostate: 'प्रोस्टेट', esophagus: 'भोजन नली', trachea: 'सांस नली', spine: 'रीढ़', back: 'कमर',
    neck: 'गर्दन', knee: 'घुटना', hip: 'कूल्हा', shoulder: 'कंधा', elbow: 'कोहनी', wrist: 'कलाई', ankle: 'टखना', ribs: 'पसलियां', pelvis: 'कूल्हे की हड्डी',
    skull: 'खोपड़ी', blood: 'लाल रक्त कोशिकाएं', plaque: 'प्लाक', clot: 'थक्का', pressure: 'हाई ब्लड प्रेशर', valve: 'वाल्व', cells: 'कोशिकाएं',
    immune: 'सफेद रक्त कोशिका', bacteria: 'बैक्टीरिया', virus: 'वायरस', cancer: 'कैंसर कोशिकाएं', membrane: 'कोशिका झिल्ली', nucleus: 'केंद्रक',
    dna: 'डीएनए', mitochondria: 'माइटोकॉन्ड्रिया', energy: 'ऊर्जा', insulin: 'इंसुलिन', glucose: 'शुगर', epidermis: 'ऊपरी परत',
    dermis: 'भीतरी त्वचा', fat: 'चर्बी', lining: 'अंदरूनी परत', cartilage: 'कार्टिलेज', bone: 'हड्डी', fluid: 'जोड़ का द्रव',
    inflamed: 'सूजन', wound: 'घाव', scab: 'पपड़ी' },
};
const nameOf = (it, key) => (NAMES[it.lang] || NAMES.en)[key] || NAMES.en[key] || key;

// —— shared geometry: a surface swept along a spline with elliptical sections (from Clinical Cells' sweep) ——
// rows are [x, y, z, rx, ry?]; frame 'y' keeps sections level (for upright shapes), 'x' upright along x, else they follow the curve
function sweep(rows, o = {}) {
  const { steps = rows.length * 10, sides = 32, frame, sculpt } = o;
  const axis = new THREE.CatmullRomCurve3(rows.map(r => V(r[0], r[1], r[2])), false, 'catmullrom', .5);
  const width = new THREE.CatmullRomCurve3(rows.map(r => V(r[3], r[4] ?? r[3], 0)), false, 'catmullrom', .5);
  const F = frame ? null : axis.computeFrenetFrames(steps, false);
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, c = axis.getPoint(u), wd = width.getPoint(u);
    let N, B;
    if (frame === 'y') { N = V(1, 0, 0); B = V(0, 0, 1); }
    else if (frame === 'x') { N = V(0, 1, 0); B = V(0, 0, 1); }
    else { N = F.normals[i]; B = F.binormals[i]; }
    for (let j = 0; j <= sides; j++) {
      const a = TAU * j / sides, off = N.clone().multiplyScalar(max(.0005, wd.x) * cos(a)).addScaledVector(B, max(.0005, wd.y) * sin(a));
      const p = c.clone().add(off);
      if (sculpt) sculpt(p, off, u, a);
      pos.push(p.x, p.y, p.z); uv.push(u, j / sides);
      if (i < steps && j < sides) { const k = i * (sides + 1) + j, q = k + sides + 1; idx.push(k, k + 1, q, q, k + 1, q + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// a displaced sphere (Glowing Cell's sculpt): fn moves each point
function sculpted(detail, fn) {
  const g = new THREE.SphereGeometry(1, detail, detail / 2), a = g.attributes.position, p = V();
  for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); fn(p); a.setXYZ(i, p.x, p.y, p.z); }
  g.computeVertexNormals(); return g;
}
const fold = (p, k, ph) => (sin(k * (p.x + .47 * p.y) + ph) * cos(k * (p.z - .36 * p.y)) + sin(k * (p.y - .68 * p.z) + ph * 2) * cos(k * (p.x + .64 * p.z)) + cos(k * (p.x - .8 * p.y + p.z) + ph)) * .38;
const lobe = (detail, relief, ph) => sculpted(detail, p => p.multiplyScalar(1 + relief * (fold(p, 3, ph) + .44 * fold(p, 7, ph) + .2 * fold(p, 15, ph) + .09 * fold(p, 31, ph))));
function dataTex(n, paint, srgb) {
  const d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = paint(i, j), k = 4 * (i + j * n); d[k] = clamp(v[0], 0, 255); d[k + 1] = clamp(v[1], 0, 255); d[k + 2] = clamp(v[2], 0, 255); d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
function add(parent, obj, x = 0, y = 0, z = 0) { obj.position.set(x, y, z); parent.add(obj); return obj; }
const group = (p, ...xyz) => add(p, new THREE.Group(), ...xyz);
function mesh(p, g, m, ...xyz) { return add(p, new THREE.Mesh(g, m), ...xyz); }
const UNIT = new THREE.SphereGeometry(1, 40, 28);
function oval(p, m, x, y, z, a, b, c, rz = 0, rx = 0, ry = 0) { const o = mesh(p, UNIT, m, x, y, z); o.scale.set(a, b, c); o.rotation.set(rx, ry, rz); return o; }
function tube(p, m, pts, r, n = 48, sides = 12) { return mesh(p, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(a => V(...a))), n, r, sides), m); }
// thin edge-lit glass (Tissue Cutaway's shell): tint and edge reflection kept apart
function shell(tint, alpha, edge = 1) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: { tint: { value: C(tint) }, base: { value: alpha }, edge: { value: edge }, fade: { value: 1 } },
    vertexShader: `varying vec3 N, E;
      void main(){ vec4 point=vec4(position,1.); vec3 n=normal;
        #ifdef USE_INSTANCING
          point=instanceMatrix*point; mat3 m=mat3(instanceMatrix); n=m*(n/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
        #endif
        vec4 p=modelViewMatrix*point; E=-p.xyz; N=normalMatrix*n; gl_Position=projectionMatrix*p; }`,
    fragmentShader: `varying vec3 N, E; uniform vec3 tint; uniform float base, edge, fade;
      void main(){ vec3 n=normalize(N), e=normalize(E); float f=pow(max(0.,1.-abs(dot(n,e))),2.65); vec3 r=reflect(-e,n);
        float box=smoothstep(.94,.996,abs(r.x))*.65+pow(max(0.,dot(r,normalize(vec3(-.5,.8,.32)))),18.);
        float s=clamp(edge*(1.85*f+box),0.,1.); gl_FragColor=vec4(mix(tint,vec3(.93,1.,1.),s),mix(base,1.,s)*fade);
        #include <colorspace_fragment>
      }`,
  });
}
// a leader: a dark keyline under a light line, ending in a dot (Anatomy Orbit, Clinical Cells) or an arrow (Bloodflow Anatomy)
function leader(ctx, pts, u, o = {}) {
  const { dark = 'rgba(14,30,37,.56)', light = '#f4ffff', dot = '#155d5a', arrow = false, alpha = 1 } = o;
  if (alpha <= 0 || pts.length < 2) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.lineJoin = ctx.lineCap = 'round';
  const [x, y] = pts.at(-1), [a, b] = pts.at(-2), ang = Math.atan2(y - b, x - a);
  for (const [col, lw] of [[dark, 5.6 * u], [light, 2.5 * u]]) {
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0] - (i === pts.length - 1 && arrow ? 18 * u * cos(ang) : 0), p[1] - (i === pts.length - 1 && arrow ? 18 * u * sin(ang) : 0)) : ctx.moveTo(...p));
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
  }
  if (arrow) {
    ctx.translate(x, y); ctx.rotate(ang);
    for (const [col, lw] of [[light, 6 * u], [dark, 0]]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-26 * u, -12 * u); ctx.lineTo(-21 * u, 0); ctx.lineTo(-26 * u, 12 * u); ctx.closePath();
      if (lw) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); } else { ctx.fillStyle = '#101010'; ctx.fill(); } }
  } else if (dot) {
    ctx.beginPath(); ctx.arc(x, y, 10 * u, 0, TAU); ctx.fillStyle = dot; ctx.fill(); ctx.lineWidth = 3.5 * u; ctx.strokeStyle = light; ctx.stroke();
  }
  ctx.restore();
}
// how far a label is in: fades in after `at` and out before the end of the insert
const shown = (t, at, dur, d = .3) => smoothstep(at, at + d, t) * (1 - smoothstep(dur - .3, dur - .05, t));

// ═════════════════════════ anatomy · Anatomy Orbit (styles/anatomy-orbit) ═════════════════════════
// A whole body in the style's ivory, red and pink, lit from above left with the key and rim turning with the lens. The named
// structure turns gold (the style's amber to highlight) while everything else dissolves, as the demo dissolves its superficial
// layers; the camera orbits it on an orthographic lens. One halo title, a teal leader and a dot, on the slate-to-blue-grey ground.
// Body units: y up (the crown at 4.7, the soles at -8.3), x is the body's own left, z its front: an anterior view shows the body's
// left on the right of the screen, as anatomy atlases do.
function grainTex(fibre) {   // the demo's longitudinal grain (fibres) and pores, shared by colour and relief
  const n = 256, rng = createRng(fibre ? 71 : 85), streak = Array.from({ length: n }, () => rng() - .5);
  return dataTex(n, (x, y) => {
    const u = x / n * TAU, v = y / n * TAU, a = v + .019 * sin(2 * u + 3 * v) + .009 * sin(u - 13 * v);
    const seam = pow(.5 + .5 * cos(32 * a + .82 * sin(9 * v + u)), 6);
    const k = fibre ? 216 + 16 * sin(17 * a + u) + 13 * sin(69 * a + 2 * u) - 35 * seam + 10 * cos(141 * a) + 54 * streak[(n + Math.floor(a * n / TAU)) % n] + 14 * rng()
      : 238 + 9 * rng() + 4 * sin(5 * u + cos(v * 6)) * cos(v * 7) + 3 * sin(29 * v - 23 * u);
    return [k, k, k];
  });
}
let ANA = null;
function anatomyScene() {
  if (ANA) return ANA;
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-5, 5, 5, -5, .1, 80);
  const key = new THREE.DirectionalLight(0xfff2e1, 2.76), rim = new THREE.DirectionalLight(0xd8ebff, 2.12), fill = new THREE.DirectionalLight(0xffded0, .39);
  const aim = new THREE.Object3D(); key.target = rim.target = fill.target = aim;
  scene.add(aim, key, rim, fill, new THREE.HemisphereLight(0xe8efff, 0xe5b29c, .83));
  const fibres = grainTex(true), pores = grainTex(false);
  const mats = [];
  const surface = (color, muscle = false, isBone = false) => {
    const m = new THREE.MeshPhongMaterial({ color, map: muscle ? fibres : pores, bumpMap: muscle ? fibres : pores, bumpScale: muscle ? .9 : .35,
      specular: muscle ? 0x4a3028 : 0x36302b, shininess: muscle ? 32 : 24, side: THREE.DoubleSide, transparent: true });
    m.userData.base = C(color); m.userData.bone = isBone; mats.push(m); return m;
  };
  const body = group(scene), parts = {};
  // part(name, centre, radius, ...meshes): what can be named and lit, with where the camera goes for it
  const part = (name, c, r, kind, ...ms) => { (parts[name] ||= { name, c: V(...c), r, kind, meshes: [] }).meshes.push(...ms); return ms[0]; };
  const ivory = () => surface(0xf4e5ca, false, true), cart = () => surface(0xf6f1e9, false, true);
  const S = [-1, 1];

  // the skeleton: spine, skull, ribs, pelvis and the long bones, in the demo's ivory
  const spineZ = y => y > 2.9 ? -.3 - .1 * (y - 2.9) : y > .2 ? -.52 - .1 * sin((y - .2) / 2.7 * PI) : -.42 - .06 * sin((y + 2) / 2.2 * PI);
  const spine = [];
  for (let i = 0; i < 26; i++) {
    const y = 3.55 - i * .222, r = .075 + .05 * (i / 25);
    spine.push(oval(body, ivory(), 0, y, spineZ(y), r * 1.25, .085, r * 1.05));
    if (i < 25) spine.push(oval(body, cart(), 0, y - .11, spineZ(y - .11), r * 1.1, .03, r * .95));
  }
  part('spine', [0, .6, -.5], 2.4, 'bone', ...spine);
  part('neck', [0, 3.25, -.3], .45, 'joint', ...spine.slice(0, 9));
  part('back', [0, -1.25, -.45], .6, 'joint', ...spine.slice(36, 48));
  const skull = mesh(body, sculpted(48, p => { p.y *= 1.12; p.z *= 1.15; if (p.y < -.3) p.z *= 1 - .25 * (-.3 - p.y); }), ivory(), 0, 4.08, .02);
  skull.scale.setScalar(.56); part('skull', [0, 4.08, 0], .62, 'bone', skull);
  oval(body, ivory(), 0, 3.48, .2, .3, .14, .3);   // jaw
  const ribs = [];
  for (let i = 0; i < 12; i++) for (const s of S) {
    const y = 2.55 - i * .16, z0 = spineZ(y), reach = i < 7 ? 1 : .75 - .06 * (i - 7), wid = .55 + .5 * sin(PI * clamp((i + 2) / 12)) ;
    ribs.push(tube(body, ivory(), [[s * .08, y, z0], [s * wid * .8, y - .05, z0 + .15], [s * wid, y - .25, .1], [s * wid * .85 * reach, y - .42, .45 * reach], [s * .2 * (2 - reach), y - .5 - .2 * (1 - reach), .6 * reach]], .028, 32, 8));
  }
  ribs.push(oval(body, ivory(), 0, 1.75, .62, .1, .55, .04));   // breastbone
  part('ribs', [0, 1.6, .1], 1.25, 'bone', ...ribs);
  const pelvis = [];
  for (const s of S) {
    pelvis.push(oval(body, ivory(), s * .5, -1.85, -.12, .42, .32, .1, s * .35, .2, s * .55));
    pelvis.push(tube(body, ivory(), [[s * .52, -2.12, .1], [s * .3, -2.35, .32], [s * .02, -2.42, .36]], .07, 16, 8));
  }
  pelvis.push(oval(body, ivory(), 0, -2.05, -.42, .2, .3, .1, 0, -.3));   // sacrum
  part('pelvis', [0, -2.05, 0], .9, 'bone', ...pelvis);
  const bone = (pts, r) => tube(body, ivory(), pts, r, 40, 12);
  for (const s of S) {
    const side = s > 0 ? 'left' : 'right';
    const clav = bone([[s * .1, 2.78, .4], [s * .6, 2.82, .3], [s * 1.12, 2.7, .02]], .045);
    const hum = bone([[s * 1.25, 2.42, -.05], [s * 1.35, 1.6, -.08], [s * 1.45, .78, -.08]], .07);
    const head = oval(body, cart(), s * 1.22, 2.45, -.02, .15, .15, .15);
    const fore = [bone([[s * 1.45, .72, -.05], [s * 1.52, -.1, .05], [s * 1.58, -.82, .12]], .045), bone([[s * 1.52, .7, -.12], [s * 1.62, -.1, -.04], [s * 1.68, -.82, .05]], .04)];
    const hand = oval(body, ivory(), s * 1.66, -1.08, .1, .13, .24, .06);
    const fem = bone([[s * .5, -2.3, .02], [s * .48, -3.8, .08], [s * .46, -5.18, .06]], .09);
    const fhead = oval(body, cart(), s * .42, -2.28, .04, .14, .14, .14);
    const pat = oval(body, cart(), s * .46, -5.3, .2, .1, .12, .05);
    const tib = [bone([[s * .45, -5.45, .06], [s * .47, -6.8, .04], [s * .5, -8.0, 0]], .075), bone([[s * .6, -5.5, -.04], [s * .62, -6.8, -.06], [s * .62, -7.95, -.05]], .035)];
    const foot = oval(body, ivory(), s * .52, -8.2, .22, .14, .07, .34);
    part('shoulder', [s * 1.2, 2.42, 0], .42, 'joint', clav, hum, head); parts.shoulder.side ||= {}; parts.shoulder.side[side] = [clav, hum, head];
    part('elbow', [s * 1.47, .75, -.06], .32, 'joint', hum, ...fore); (parts.elbow.side ||= {})[side] = [hum, ...fore];
    part('wrist', [s * 1.62, -.88, .1], .28, 'joint', ...fore, hand); (parts.wrist.side ||= {})[side] = [...fore, hand];
    part('hip', [s * .45, -2.28, .03], .42, 'joint', fem, fhead, pelvis[s > 0 ? 2 : 0]); (parts.hip.side ||= {})[side] = [fem, fhead, pelvis[s > 0 ? 2 : 0]];
    part('knee', [s * .46, -5.3, .07], .42, 'joint', fem, pat, ...tib); (parts.knee.side ||= {})[side] = [fem, pat, ...tib];
    part('ankle', [s * .5, -8.02, .05], .32, 'joint', ...tib, foot); (parts.ankle.side ||= {})[side] = [...tib, foot];
  }

  // the organs, where they sit in the body, in the style's tissue colours (Clinical Cells' palette for the abdomen)
  const brain = [];
  for (const s of S) brain.push(mesh(body, lobe(64, .08, 3 + s), surface(0xe6b4ae), s * .19, 4.12, .02));
  brain.forEach(m => m.scale.set(.34, .36, .5));
  brain.push(oval(body, surface(0xd99c96), 0, 3.82, -.28, .27, .14, .17), tube(body, surface(0xd9a39b), [[0, 3.95, -.05], [0, 3.72, -.12], [0, 3.48, -.2]], .07, 12, 10));
  part('brain', [0, 4.05, 0], .55, 'organ', ...brain);
  const thy = [oval(body, surface(0xb5504a, true), -.11, 2.98, .3, .06, .12, .05), oval(body, surface(0xb5504a, true), .11, 2.98, .3, .06, .12, .05), oval(body, surface(0xb5504a, true), 0, 2.93, .33, .07, .035, .035)];
  part('thyroid', [0, 2.96, .3], .22, 'organ', ...thy);
  part('trachea', [0, 2.6, .12], .5, 'organ', tube(body, surface(0xe9d3c4), [[0, 3.35, .16], [0, 2.7, .14], [0, 2.05, .1]], .065, 24, 12));
  part('esophagus', [0, 2.2, -.05], .6, 'organ', tube(body, surface(0xd99892, true), [[0, 3.35, -.02], [0, 2.6, -.12], [.03, 1.4, -.18], [.15, .75, -.05], [.3, .58, .05]], .055, 36, 10));
  const lung = s => mesh(body, sweep([[s * .42, 2.62, -.02, .04, .04], [s * .5, 2.35, -.02, .22, .24], [s * .57, 1.85, 0, .36 + (s < 0 ? .03 : 0), .42],
    [s * .62, 1.25, .02, .42 + (s < 0 ? .04 : 0), .5], [s * .63, .8, .02, .42 + (s < 0 ? .04 : 0), .5], [s * .6, .55, 0, .08, .12]], { frame: 'y', sides: 36, steps: 60,
    sculpt: (p, off) => { if (s > 0 && p.x < .38 && p.y < 1.45 && p.y > .7 && p.z > 0) p.x += .12 * bell((p.y - 1.05) / .3); p.addScaledVector(off, .03 * noise2D(p.x * 5, p.y * 5 + p.z * 3, 9)); } }), surface(0xe8a39b));
  const lungs = [lung(-1), lung(1)];
  part('lungs', [0, 1.55, 0], 1.25, 'organ', ...lungs); parts.lungs.side = { right: [lungs[0]], left: [lungs[1]] };
  const heart = group(body, .12, 1.12, .3); heart.rotation.set(-.25, 0, .55);
  const hm = surface(0xa83a2c, true);
  const hb = mesh(heart, sculpted(48, p => { const k = (1 - p.y) / 2; p.x *= .95 - .35 * k * k; p.z *= .9 - .3 * k * k; p.y *= 1.1; }), hm); hb.scale.set(.36, .44, .32);
  oval(heart, hm, -.1, .26, .05, .2, .18, .2);
  const vessels = [tube(body, surface(0xb41f28, true), [[.04, 1.42, .28], [.06, 1.85, .22], [.2, 2.0, .02], [.25, 1.75, -.25], [.2, 1.1, -.35], [.15, .2, -.33]], .07, 40, 12),
    tube(body, surface(0x414396, true), [[.14, 1.38, .42], [.02, 1.72, .3], [-.1, 1.8, .22]], .06, 16, 10), tube(body, surface(0x414396, true), [[-.2, 2.05, .1], [-.2, 1.6, .16], [-.13, 1.3, .2]], .06, 16, 10)];
  part('heart', [.1, 1.2, .3], .5, 'organ', hb, heart.children[1], ...vessels);
  const liver = mesh(body, sweep([[-.95, .3, .05, .05, .05], [-.82, .3, .1, .4, .4], [-.52, .33, .16, .44, .42], [-.18, .4, .24, .3, .3], [.15, .47, .27, .17, .18], [.45, .52, .22, .04, .05]],
    { frame: 'x', sides: 40, steps: 60, sculpt: (p, off, u, a) => { if (sin(a) < 0) p.y += .12 * sin(a) * sin(PI * u); } }), surface(0x9f4225, true));
  part('liver', [-.35, .35, .2], .65, 'organ', liver);
  part('gallbladder', [-.42, -.05, .44], .22, 'organ', oval(body, surface(0x72752b), -.42, -.05, .42, .08, .15, .08, .4));
  const stomach = mesh(body, sweep([[.42, .66, .02, .17], [.55, .42, .12, .24], [.48, .08, .22, .24], [.25, -.12, .3, .17], [0, -.06, .32, .11], [-.13, .03, .3, .08], [-.2, -.05, .25, .07]], { sides: 32, steps: 70 }), surface(0xf2aca3, true));
  part('stomach', [.3, .2, .2], .5, 'organ', stomach);
  part('spleen', [.86, .34, -.3], .3, 'organ', oval(body, surface(0x922e48, true), .86, .34, -.3, .12, .26, .16, -.5));
  part('pancreas', [.25, -.08, -.12], .55, 'organ', mesh(body, sweep([[-.22, -.2, -.02, .11, .09], [.08, -.13, -.1, .085, .07], [.42, 0, -.17, .07, .06], [.72, .16, -.25, .035, .035]], { frame: 'x', sides: 28, steps: 40,
    sculpt: (p, off) => p.addScaledVector(off, .25 * noise2D(p.x * 30, p.y * 30 + p.z * 20, 4)) }), surface(0xebc184)));
  const kid = s => oval(body, surface(0x8f3b37, true), s * .5, s < 0 ? -.58 : -.44, -.42, .12, .24, .1, -s * .2);
  const kidneys = [kid(-1), kid(1)];
  for (const s of S) tube(body, surface(0xe3c3a5), [[s * .42, s < 0 ? -.68 : -.55, -.38], [s * .3, -1.4, -.3], [s * .14, -2.05, .2]], .02, 24, 6);
  part('kidneys', [0, -.5, -.42], .75, 'organ', ...kidneys); parts.kidneys.side = { right: [kidneys[0]], left: [kidneys[1]] };
  const colonPath = [[-.7, -1.55, .15], [-.75, -.95, .12], [-.68, -.38, .2], [-.3, -.42, .34], [.2, -.48, .36], [.68, -.28, .18], [.76, -.8, .08], [.74, -1.35, .06], [.45, -1.82, .12], [.1, -1.95, -.05], [0, -2.3, -.28]];
  const colon = mesh(body, sweep(colonPath.map(p => [...p, .16]), { sides: 28, steps: 160, sculpt: (p, off, u) => p.addScaledVector(off, -.22 * pow(.5 + .5 * cos(u * 90), 4)) }), surface(0xd99892, true));
  part('colon', [0, -1.05, .15], 1.05, 'organ', colon);
  part('appendix', [-.66, -1.78, .14], .25, 'organ', tube(body, surface(0xd99892, true), [[-.7, -1.62, .14], [-.66, -1.78, .16], [-.6, -1.93, .14]], .03, 12, 8));
  const smallPath = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j <= 8; j++) { const k = j / 8, x = (i % 2 ? .42 - .84 * k : -.42 + .84 * k); smallPath.push([x, -.72 - i * .17 - .06 * sin(k * PI), .27 + .05 * sin(i * 2 + k * 5)]); }
  part('intestines', [0, -1.15, .27], .7, 'organ', tube(body, surface(0xe3a29a, true), smallPath, .075, 260, 12));
  part('bladder', [0, -2.15, .3], .3, 'organ', oval(body, surface(0xe2b8a6), 0, -2.15, .3, .22, .19, .2));
  part('uterus', [0, -1.98, .05], .3, 'organ', oval(body, surface(0xc77a77, true), 0, -1.98, .06, .16, .21, .12)).visible = false;
  part('prostate', [0, -2.42, .16], .2, 'organ', oval(body, surface(0xc98a7a, true), 0, -2.42, .16, .08, .06, .07)).visible = false;

  // the body round it all: thin edge-lit glass, so the parts read in place
  const skin = shell('#a9c7e6', .045, .9), torso = [[0, -2.7, 0, .95, .6], [0, -2.2, 0, 1.05, .66], [0, -1.4, .02, .95, .62], [0, -.6, .02, .9, .6], [0, .2, 0, 1, .63], [0, 1.0, 0, 1.12, .67], [0, 1.8, 0, 1.2, .64], [0, 2.4, -.03, 1.28, .56], [0, 2.75, -.05, .9, .42], [0, 2.95, -.08, .36, .33], [0, 3.4, -.08, .3, .3]];
  const shellMs = [mesh(body, sweep(torso, { frame: 'y', sides: 48, steps: 80 }), skin), oval(body, skin, 0, 4.05, .03, .62, .74, .66)];
  for (const s of S) {
    shellMs.push(tube(body, skin, [[s * 1.15, 2.5, -.04], [s * 1.38, 1.5, -.06], [s * 1.5, .7, -.05], [s * 1.6, -.4, .06], [s * 1.68, -1.2, .1]], .26, 48, 20));
    shellMs.push(tube(body, skin, [[s * .5, -2.2, .02], [s * .5, -3.8, .06], [s * .47, -5.3, .08], [s * .5, -6.8, .02], [s * .52, -8.1, .02]], .4, 60, 22));
  }
  shellMs.forEach(m => { m.renderOrder = 10; });
  ANA = { scene, cam, key, rim, fill, aim, body, parts, mats, skin };
  return ANA;
}
const ORGAN_ALIAS = { lung: 'lungs', kidney: 'kidneys', intestine: 'intestines', gut: 'intestines', bowel: 'colon', 'large intestine': 'colon', 'small intestine': 'intestines',
  'lower back': 'back', backbone: 'spine', windpipe: 'trachea', 'food pipe': 'esophagus', womb: 'uterus', bones: 'spine', skeleton: 'spine', head: 'brain', chest: 'lungs', belly: 'stomach', abdomen: 'stomach' };
function drawAnatomy(ctx, w, h, t, it, out) {
  const A = anatomyScene(), u = min(w, h) / 1080 * (it.ts || 1), T = writer(ctx, out), sf = safeOf(it, w, h), P = tall(w, h), dur = it.dur || 4;
  const key0 = ORGAN_ALIAS[String(it.organ || '').toLowerCase()] || String(it.organ || 'heart').toLowerCase(), key = A.parts[key0] ? key0 : 'heart';
  let part = A.parts[key];
  // a pair (knees, shoulders) with no side named: both, framed together
  if (part.side && !part.side[it.side] && part.kind === 'joint') part = { ...part, c: V(0, part.c.y, part.c.z), r: part.r + abs(part.c.x) * 1.1 };
  // the ground: slate to blue-grey, a soft white glow behind the subject
  const bg = ctx.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#303842'); bg.addColorStop(.5, '#717C8C'); bg.addColorStop(1, '#B6C3D8');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w / 2, h * .55, 24 * u, w / 2, h * .55, max(w, h) * .55); glow.addColorStop(0, '#e6f1ff37'); glow.addColorStop(1, '#e6f1ff00');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
  // what's lit: the part (one side of a pair, if the item says which), the rest dissolving
  const lit = new Set(it.side && part.side?.[it.side] ? part.side[it.side] : part.meshes);
  const f = smoothstep(.15, .75, t);
  A.parts.uterus.meshes[0].visible = key === 'uterus'; A.parts.prostate.meshes[0].visible = key === 'prostate';
  const amber = C(0xffaf11), hi = C(0xffe955);
  const boneish = part.kind !== 'organ';
  A.body.traverse(o => {
    if (!o.isMesh || o.material === A.skin) return;
    const m = o.material, on = lit.has(o);
    if (on) { m.color.copy(m.userData.base).lerp(amber, .72 * f).lerp(hi, .25 * f * (.5 + .5 * sin(t * 4))); m.emissive.setRGB(.2 * f, .09 * f, 0); m.opacity = 1; m.depthWrite = true; o.renderOrder = 2; }
    else {
      const isBone = m.userData.bone;
      const keep = boneish ? (isBone ? .42 : .1) : (isBone ? .28 : .14);
      m.color.copy(m.userData.base).lerp(C(0xc9d3df), .45 * f); m.emissive.setRGB(0, 0, 0); m.opacity = lerp(1, keep, f); m.depthWrite = m.opacity > .9; o.renderOrder = m.opacity > .9 ? 0 : 5;
    }
  });
  A.skin.uniforms.fade.value = 1 - .4 * f;
  // the pin: the part's centre (one side's own centre for a pair)
  let pc = part.c.clone();
  if (it.side && part.side?.[it.side]) {
    if (part.kind === 'joint') pc.x = (it.side === 'left' ? 1 : -1) * abs(part.c.x);   // the body's own left is +x
    else { pc = V(); const ms = part.side[it.side]; ms.forEach(m => pc.add(new THREE.Box3().setFromObject(m).getCenter(V()))); pc.divideScalar(ms.length); }
  }
  // the lens: from the whole torso in to the part, orbiting from one side to the other
  const go = ease(clamp((t - .05) / .9)), orbit = ease(clamp(t / dur));
  const back = part.c.z < -.35 && key !== 'kidneys' && key !== 'pancreas' && key !== 'spleen';
  const yaw = (back ? PI : 0) + lerp(-.5, .42, orbit) * (it.turn ?? 1), pitch = .1 + .05 * sin(orbit * PI);
  const span0 = 3.2, span1 = max(.9, part.r * (P ? 2.6 : 2.2));
  const span = lerp(span0, span1, go), c = V(0, .9, 0).lerp(pc, go);
  const eye = V(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
  A.cam.position.copy(c).addScaledVector(eye, 20); A.cam.lookAt(c);
  // the subject a little below the middle, under the title
  const ar = w / h, half = span, shiftY = half * (P ? .16 : .1);
  Object.assign(A.cam, { left: -half * ar, right: half * ar, top: half + shiftY, bottom: -half + shiftY, near: .1, far: 60 }); A.cam.updateProjectionMatrix(); A.cam.updateMatrixWorld();
  A.aim.position.copy(c);
  for (const [lamp, dx, dy, dz] of [[A.key, -6.3, 6.5, 8], [A.rim, 6, 3.4, -5.1], [A.fill, 4, -3.7, 6]]) lamp.position.set(dx, dy, dz).applyQuaternion(A.cam.quaternion).add(c);
  if (part.kind === 'organ' && key === 'heart') { const beat = 1 + .035 * pow(max(0, sin(t * TAU * 1.1)), 6); part.meshes[0].parent.scale.setScalar(beat); }
  plate(ctx, A.scene, A.cam, w, h);
  const [px, py] = screen(pc, A.cam, w, h);
  if (it.pain) {   // where it hurts: gold rings that open out from the spot
    for (let i = 0; i < 3; i++) { const k = ((t * .9 + i / 3) % 1), r = (30 + 140 * k) * u * (part.r > .5 ? 1.3 : 1);
      ctx.save(); ctx.globalAlpha = f * (1 - k) * .9; ctx.strokeStyle = '#ffcf3a'; ctx.lineWidth = 7 * u * (1 - k) + 2 * u; ctx.shadowColor = '#fff3b0'; ctx.shadowBlur = 18 * u;
      ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.stroke(); ctx.restore(); }
  }
  // the title: the demo's halo, light geometric type in dark ink with a white glow
  const a = shown(t, .45, dur), label = it.label || nameOf(it, it.side && part.side ? (key === 'lungs' ? 'lung' : key === 'kidneys' ? 'kidney' : key) : key);
  const x = P ? w / 2 : sf.l + 10 * u, align = P ? 'center' : 'left';
  const fl = lines(ctx, label, P ? sf.w * .92 : sf.w * .5, (P ? 112 : 96) * u, 2, FAM.round, 500);
  const top = sf.t + fl.px * .95;
  fl.lines.forEach((l, i) => T(l, x, top + i * fl.px * 1.05, { size: fl.px, family: FAM.round, weight: 500, align, color: '#090e13', halo: [.28, .16, .085], alpha: a }));
  const ly = top + (fl.lines.length - 1) * fl.px * 1.05 + fl.px * .4;
  const pins = [[px, py]];
  if (part.side && !it.side && part.kind === 'organ') { pins.length = 0; for (const sd of ['right', 'left']) { const q = V(); part.side[sd].forEach(m => q.add(new THREE.Box3().setFromObject(m).getCenter(V()))); pins.push(screen(q.divideScalar(part.side[sd].length), A.cam, w, h)); } }
  if (a > 0) for (const [qx, qy] of pins) leader(ctx, P ? [[x, ly], [x, ly + (qy - ly) * .35], [qx, qy]] : [[x + 10 * u, ly], [x + 10 * u, qy], [qx, qy]], u, { alpha: a * f });
}

// ═════════════════════════ bloodflow · Bloodflow Anatomy (styles/bloodflow-anatomy) ═════════════════════════
// The demo's last shot: a vessel cut open along its length on the charcoal-to-cobalt plate, its wall in three bands (the pale
// lining, the rose media, the outer coat), red discs with a dimpled centre and a rolled rim tumbling up through it, lit in display
// space by the style's own shader. state: normal, narrow (fatty plaque on the wall, the cells squeeze through), blocked (plaque and a
// clot: the cells pile up behind it), pressure (the wall pushed out with every beat, the cells hurried), valve (a vein's two leaflets
// open, then close against backflow). A tall frame runs the vessel up the frame; a wide one runs it across.
function finish(hex, gloss, detail = '') {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { base: { value: C(hex).convertLinearToSRGB() }, shine: { value: gloss } },
    vertexShader: `varying vec3 P,N,E; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); P=position; N=normalMatrix*normal; E=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 P,N,E; uniform vec3 base; uniform float shine;
      float hash(vec2 a){ vec3 q=fract(a.xyx*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float grain(vec2 p){ vec2 a=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(a),hash(a+vec2(1.,0.)),f.x),mix(hash(a+vec2(0.,1.)),hash(a+1.),f.x),f.y); }
      void main(){ vec3 n=normalize(N), eye=isOrthographic?vec3(0.,0.,1.):normalize(E); if(dot(n,eye)<0.) n=-n;
        vec3 key=normalize(vec3(-.57,.71,.82)); float k=dot(n,key); float edge=pow(1.-clamp(dot(n,eye),0.,1.),2.);
        float spec=max(0.,dot(n,normalize(key+eye))); float rim=max(0.,dot(n,normalize(vec3(.94,-.23,.33))));
        vec3 c=base*(vec3(.32,.21,.26)+vec3(.75,.85,.82)*smoothstep(-.46,.95,k));
        c+=shine*(.40*pow(spec,16.)+.67*pow(spec,72.)+.37*pow(rim,19.))*vec3(1.,.91,.88); c+=edge*vec3(.115,.073,.089);
        float alpha=1.; ${detail} gl_FragColor=vec4(c,alpha); }`,
  });
}
const RED_SURFACE = `float r=length(P.xy); float well=1.-smoothstep(.39,.63,r); float ridge=exp(-pow(abs(r-.57)*9.,2.));
  float soft=max(dot(n,normalize(vec3(-.71,.17,.73))),0.); float glint=pow(soft,16.)+.61*pow(spec,52.);
  c=base*(.41+.48*smoothstep(-.42,.93,k)+.015*well-.20*ridge); c+=vec3(1.,.77,.70)*shine*(.61*glint+.24*pow(rim,9.)); c*=1.-.29*smoothstep(.88,1.,r);`;
// a grid surface that can be moved each frame: point(u, v) → [x, y, z]
function grid(cols, rows, point, wrap = false) {
  const stride = wrap ? cols : cols + 1, n = (rows + 1) * stride, pos = new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3), idx = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < (wrap ? cols : cols); i++) { const a = j * stride + i, b = j * stride + (i + 1) % stride; idx.push(a, b, a + stride, b, b + stride, a + stride); }
  const g = new THREE.BufferGeometry(), uv = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i < stride; i++) uv.push(i / cols, j / rows);
  g.setAttribute('position', pos); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.update = f => { for (let j = 0; j <= rows; j++) for (let i = 0; i < stride; i++) pos.setXYZ(j * stride + i, ...f(i / cols, j / rows)); pos.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); };
  g.update(point); return g;
}
const discGeo = n => { const g = grid(n, n / 2, (u, v) => { const a = TAU * u, b = PI * (v - .5), r = cos(b); return [r * cos(a), r * sin(a), sin(b) * (.125 + .68 * r * r)]; }, true); return g; };
let BF = null;
const EXTENT = 306;
function bloodScene() {
  if (BF) return BF;
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 3000), root = group(scene);
  const inside = finish('#75101C', .08, `c=vec3(.12,.009,.026)+base*pow(abs(n.x),1.8); c*=.91+.15*grain(P.xy*vec2(.64,.043)+grain(P.xy*.1)); c+=vec3(.09,.012,.016)*(1.-smoothstep(0.,74.,abs(P.y)));`);
  const media = finish('#BD6661', .13, `vec2 tissue=P.xy+grain(P.xy*.37); c*=.74+.32*grain(tissue*vec2(2.7,.39))+.17*grain(tissue*2.9);`);
  const lining = finish('#F3AA96', .18), vein = finish('#445698', .27), artery = finish('#81413E', .2, `c*=.8+.25*grain(P.xy*vec2(1.3,.2));`);
  const cusp = finish('#E3D3ED', .22, `float light=abs(dot(n,normalize(vec3(.4,.7,.58)))); float depth=smoothstep(-52.,0.,P.z); c=mix(vec3(.39,.17,.24),base,.15+.46*depth+.27*abs(n.z)); c+=.14*pow(light,5.)+.036*(grain(P.zy*vec2(1.7,.15))-.5); c+=vec3(.27,.24,.23)*smoothstep(-4.,1.8,P.z);`);
  const pearl = finish('#FFF2F2', .28), red = finish('#DF0710', .72, RED_SURFACE), leuko = finish('#665095', .14, `c*=.63+.31*grain(P.xy*9.+P.z);`);
  const fatty = finish('#E9C46A', .35, `c*=.78+.3*grain(P.xy*.35+P.z*.2)+.12*grain(P.xy*1.7);`), clotM = finish('#5A0A14', .25, `c*=.7+.4*grain(P.xy*.5+P.z*.3);`), fibrin = finish('#F1E2D6', .3);
  const back = mesh(root, grid(96, 120, () => [0, 0, 0]), inside);
  const bands = [];
  for (const side of [-1, 1]) for (const [r0, r1, depth, m] of [[-.25, 2.6, 1.9, lining], [2.6, 11, 1.8, media], [11, 17, 3.4, null]]) {
    const o = mesh(root, grid(14, 120, () => [0, 0, 0]), m || artery); o.userData = { side, r0, r1, depth, outer: !m }; bands.push(o);
  }
  const plaques = [];
  for (const side of [-1, 1]) for (const [dy, s] of [[0, 1], [-38, .6], [36, .55]]) { const p = mesh(root, lobe(48, .12, 5 + side + dy), fatty); p.userData = { side, dy, s }; plaques.push(p); }
  const clot = group(root);
  mesh(clot, lobe(56, .16, 11), clotM).scale.set(26, 30, 22);
  for (let i = 0; i < 9; i++) { const a = i * 2.1; tube(clot, fibrin, [[-30 * cos(a), -22 * sin(a * 1.3), 8 * sin(a)], [0, 4 * cos(a), 14], [30 * cos(a + 1), 22 * sin(a * .7), 6 * cos(a)]], .9, 20, 5); }
  const disc = discGeo(48), rng = createRng(77100);
  const cells = Array.from({ length: 64 }, (_, i) => {
    const white = i % 29 === 8, m = mesh(root, white ? UNIT : disc, white ? leuko : red);
    return { m, white, x: rng() * 2 - 1, z: -6 - 16 * rng(), phase: rng(), r: white ? 11 : 9 + rng() * 3.4, spin: rng() * TAU };
  });
  // sugar in the blood (glucose): small bright beads carried in the plasma between the cells
  const beadM = finish('#EAFBFF', .9, `c=base*(.75+.35*smoothstep(-.4,.9,k))+.35*pow(spec,20.);`);
  const sugar = Array.from({ length: 46 }, () => ({ m: mesh(root, new THREE.IcosahedronGeometry(1, 2), beadM), x: rng() * 2 - 1, z: -2 - 18 * rng(), phase: rng(), r: 2.6 + rng() * 1.4 }));
  const leaves = [];
  for (const side of [-1, 1]) { const patch = mesh(root, grid(32, 38, () => [0, 0, 0]), cusp), edge = mesh(root, grid(12, 32, () => [0, 0, 0], true), pearl); leaves.push({ side, patch, edge }); }
  BF = { scene, cam, root, back, bands, plaques, clot, cells, sugar, leaves, vein, artery };
  return BF;
}
function drawBloodflow(ctx, w, h, t, it, out) {
  const B = bloodScene(), u = min(w, h) / 1080 * (it.ts || 1), T = writer(ctx, out), sf = safeOf(it, w, h), P = tall(w, h) || h > w * .98, dur = it.dur || 4;
  const state = ['narrow', 'blocked', 'pressure', 'valve'].includes(it.state) ? it.state : 'normal', isVein = it.vessel === 'vein' || state === 'valve';
  // the plate: charcoal to cobalt
  const g = ctx.createLinearGradient(0, 0, 0, h);
  [[0, '#101012'], [.15, '#10162D'], [.37, '#101E50'], [.53, '#102469'], [.78, '#193293'], [1, '#213EB2']].forEach(([k, c]) => g.addColorStop(k, c));
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const beat = pow(max(0, sin(t * TAU * 1.15)), 3), swell = state === 'pressure' ? 1 + .1 * beat : 1;
  const sinus = y => (state === 'valve' ? 48 + 8 * bell((y - 17) / 35) : 48) * swell;
  const narrowK = state === 'narrow' ? ease(clamp(t / .9)) : state === 'blocked' ? 1 : 0;
  // the open half-vessel and its cut wall
  B.back.geometry.update((uu, v) => { const y = lerp(-EXTENT, EXTENT, v), a = PI * (uu - .5), r = sinus(y); return [r * sin(a), y, -r * cos(a)]; });
  for (const o of B.bands) { const { side, r0, r1, depth } = o.userData; o.material = o.userData.outer ? (isVein ? B.vein : B.artery) : o.material;
    o.geometry.update((uu, v) => { const y = lerp(-EXTENT, EXTENT, v); return [side * (sinus(y) + lerp(r0, r1, uu)), y, depth * sin(uu * PI)]; }); }
  for (const p of B.plaques) { const { side, dy, s } = p.userData; p.visible = narrowK > 0; const k = narrowK * s;
    p.position.set(side * (sinus(dy) - 10 * k), dy, -14); p.scale.set(30 * k + .01, 62 * s, 30 * k + .01); }
  B.clot.visible = state === 'blocked'; B.clot.position.set(0, 14, -6); B.clot.scale.setScalar(ease(clamp((t - .2) / .8)) * .95 + .05);
  // the leaflets of a vein's valve: open while the cells pass, then their free edges meet
  const open = state === 'valve' ? smoothstep(.05, .9, t) * (1 - smoothstep(dur * .62, dur * .62 + .8, t)) : 0;
  const leaflet = (side, uu, v) => { const a = uu * 1.21, y = lerp(-35 + (56 + 11 * open) * v, 27 + 2 * open, uu * uu) + 3.6 * v * sin(PI * uu), base = sinus(y) + .35;
    const reach = 1 - (1 - uu * uu) * pow(v, 1.86) * (1 - .62 * open) - .09 * sin(PI * v) * (1 - uu); return [side * base * cos(a) * reach, y, -base * sin(a) + 1.8 * cos(a)]; };
  for (const L of B.leaves) { L.patch.visible = L.edge.visible = state === 'valve';
    if (state === 'valve') { L.patch.geometry.update((uu, v) => leaflet(L.side, uu, v)); L.edge.geometry.update((uu, v) => { const [x, y, z] = leaflet(L.side, 0, v); return [x + 1.09 * cos(TAU * uu), y, z + 1.09 * sin(TAU * uu)]; }); } }
  // the cells: up the vessel, squeezed where it narrows, piled behind a clot, hurried under pressure, held back by a closed valve
  const speed = state === 'pressure' ? 175 : state === 'blocked' ? 70 : 105, gap = y => sinus(y) - 8 - (state === 'blocked' ? 44 : 26) * narrowK * bell(y / (state === 'blocked' ? 45 : 60));
  const up = B.cells.filter(c => c.phase < .62).sort((a, b) => b.phase - a.phase);
  B.cells.forEach(c => {
    let y;
    const s0 = lerp(-EXTENT - 40, EXTENT + 40, c.phase);
    if (state === 'blocked') {
      const k = up.indexOf(c);
      y = k >= 0 ? min(s0 + speed * t, -24 - Math.floor(k / 3) * 17) : s0 + speed * 1.4 * t;
    } else if (state === 'valve') {
      const shut = 1 - open; y = s0 + speed * t * (1 - .85 * smoothstep(dur * .6, dur * .75, t)); if (y > -30 && y < 40 && shut > .5) y = -30 - (c.phase * 40);
      y = ((y + EXTENT + 40) % (2 * EXTENT + 80) + 2 * EXTENT + 80) % (2 * EXTENT + 80) - EXTENT - 40;
    } else {
      let s = ((s0 + speed * t + EXTENT + 40) % (2 * EXTENT + 80)) - EXTENT - 40;
      y = s + (state === 'narrow' ? 26 * narrowK * Math.tanh(s / 45) : 0);
    }
    const room = max(4, gap(y) - c.r), x = c.x * room, wob = sin(c.spin + t * 2 + y * .03);
    c.m.position.set(x + 3 * wob, y, c.z + 4 * cos(c.spin + y * .035));
    c.m.rotation.set(.69 * sin(c.spin + .021 * y + t), .78 * cos(.032 * y + c.spin), c.spin + .008 * y);
    const fadeEnd = 1 - smoothstep(EXTENT - 30, EXTENT + 30, abs(y));
    c.m.scale.setScalar(c.r * fadeEnd + .01);
    if (c.white) c.m.scale.multiplyScalar(1);
  });
  B.sugar.forEach(g => { g.m.visible = !!it.sugar; if (!it.sugar) return;
    const y = ((lerp(-EXTENT - 40, EXTENT + 40, g.phase) + speed * 1.05 * t + EXTENT + 40) % (2 * EXTENT + 80)) - EXTENT - 40;
    g.m.position.set(g.x * max(4, gap(y) - 6) + 5 * sin(t * 3 + g.phase * 9), y, g.z); g.m.scale.setScalar(g.r * (1 - smoothstep(EXTENT - 30, EXTENT + 30, abs(y))) + .01); });
  // the lens: the vessel up a tall frame (left of centre, the label on the right), across a wide one
  B.root.rotation.z = P ? 0 : -PI / 2;
  const s = P ? w / 272 : h / 300, cxs = P ? w * .3 : w * .5, cys = P ? h * .5 : h * .6;
  const dx = w / (2 * s), dy = h / (2 * s);
  Object.assign(B.cam, { left: -dx, right: dx, top: dy, bottom: -dy }); B.cam.position.set((w / 2 - cxs) / s, (cys - h / 2) / s, 900); B.cam.lookAt((w / 2 - cxs) / s, (cys - h / 2) / s, 0);
  B.cam.updateProjectionMatrix(); B.cam.updateMatrixWorld();
  plate(ctx, B.scene, B.cam, w, h);
  // what the label points at
  const W = (x, y, z) => B.root.localToWorld(V(x, y, z));
  const lead = cell => screen(cell.m.getWorldPosition(V()), B.cam, w, h);
  // the bead the sugar label points at: near the middle of the frame, in the open (not behind a red cell)
  const clear = g => { const p = g.m.position, near = min(...B.cells.map(c => Math.hypot(c.m.position.x - p.x, c.m.position.y - p.y) - c.r));
    return abs(p.y - 30) + 20 * abs(g.x) + (near < 6 ? 400 : 0) + (g.m.scale.x < 1 ? 999 : 0); };
  const target = state === 'narrow' ? screen(W(sinus(0) - 28, 0, -4), B.cam, w, h) : state === 'blocked' ? screen(W(0, 14, 10), B.cam, w, h)
    : state === 'pressure' ? screen(W(sinus(60) + 6, 60, 0), B.cam, w, h) : state === 'valve' ? screen(W(...leaflet(1, .078, .76)), B.cam, w, h)
    : it.sugar ? lead(B.sugar.slice().sort((a, b) => clear(a) - clear(b))[0])
    : lead(B.cells.filter(c => !c.white).sort((a, b) => abs(a.m.position.y - 30) - abs(b.m.position.y - 30))[0]);
  if (state === 'pressure') {   // the push on the wall, with every beat: arrows outward on both sides
    for (const side of [-1, 1]) for (const yy of [-120, 0, 120]) {
      const [ax, ay] = screen(W(side * (sinus(yy) - 30), yy, 0), B.cam, w, h), [bx, by] = screen(W(side * (sinus(yy) + 4 + 14 * beat), yy, 0), B.cam, w, h);
      leader(ctx, [[ax, ay], [bx, by]], u * (P ? 1.2 : 1.8), { arrow: true, light: '#FFFFFF', dark: '#101010', alpha: shown(t, .3, dur) * (.55 + .45 * beat) });
    }
  }
  const a = shown(t, .35, dur), key = { normal: 'blood', narrow: 'plaque', blocked: 'clot', pressure: 'pressure', valve: 'valve' }[state];
  const label = it.label || nameOf(it, key), notes = [].concat(it.note || []).filter(Boolean);
  const lx = P ? w * .57 : sf.l + 12 * u, colW = P ? sf.r - lx : sf.w * .62;
  const fl = lines(ctx, label, colW, (P ? 62 : 58) * u, 3, FAM.sans, 700);
  const ly = P ? h * .4 : sf.t + fl.px;
  leader(ctx, [[P ? lx - 22 * u : lx + 30 * u, P ? ly - fl.px * .3 : ly + fl.px * .4 + (fl.lines.length - 1) * fl.px * 1.08], [target[0] + (P ? 26 : 0) * u, P ? ly - fl.px * .3 : target[1] - 30 * u], target], u * 1.3, { arrow: true, light: '#FFFFFF', dark: '#101010', alpha: a });
  fl.lines.forEach((l, i) => T(l, lx, ly + i * fl.px * 1.08, { size: fl.px, weight: 700, color: '#FFFFFF', stroke: '#170D1A', strokeWidth: 2 * u, shadow: '#020312', shadowBlur: 4 * u, alpha: a }));
  let ny = ly + fl.lines.length * fl.px * 1.08 + 26 * u;
  const na = shown(t, .8, dur);
  for (const n of notes.slice(0, 2)) { const nl = lines(ctx, n, colW, 44 * u, 3, FAM.sans, 600);
    nl.lines.forEach(l => { T(l, lx, ny, { size: nl.px, weight: 600, color: '#DCF3FF', shadow: '#020312', shadowBlur: 4 * u, alpha: na }); ny += nl.px * 1.25; }); ny += 12 * u; }
}

// ═════════════════════════ cells · Clinical Cells (styles/clinical-cells) ═════════════════════════
// The demo's acinus: a sheet of rounded cells in wet, warm tissue (violet nuclei near the base, gold granules), under a warm key,
// a cool back light and a lower bounce, on the cool blue ground with its soft white centre. One white bold label at a time with a
// fine leader over a dark wash. show: cells (healthy tissue), immune (a white blood cell that reaches out and swallows a germ),
// bacteria (rods that drift and divide), virus (spiked particles that land on the cells), infection (germs among the cells and a
// white blood cell arriving), cancer (a cluster of larger, darker cells crowding out and dividing among normal ones).
function tile(x, y, period, seed) {
  const u = x / 256, v = y / 256, row = b => lerp(noise2D(u * period, b, seed), noise2D((u - 1) * period, b, seed), smoothstep(0, 1, u));
  return lerp(row(v * period), row((v - 1) * period), smoothstep(0, 1, v));
}
let PORES = null;
function poresTex() {   // a height field and a slower mottling field in separate channels (the demo's)
  if (PORES) return PORES;
  const rng = createRng(3719);
  PORES = dataTex(256, (x, y) => { const gr = tile(x, y, 46, 29); return [106 + gr * 45 + tile(x, y, 115, 7) * 49 + rng() * 43, 128 + tile(x, y, 17, 51) * 76 + gr * 47, 128 + tile(x, y, 7, 112) * 115]; });
  return PORES;
}
function tissueFinish(shader) {   // the demo's grazing sheen and its soft roll-off of the brightest reflections
  shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    #ifdef USE_BUMPMAP
      vec2 variation = texture2D(bumpMap, vBumpMapUv).gb - 0.5;
      diffuseColor.rgb *= 1.0 + bumpScale * (variation.x * vec3(1.05,1.43,1.28) + variation.y * vec3(0.26,0.7,0.95));
    #endif`).replace('#include <opaque_fragment>', `float grazing = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
    float facing = smoothstep(-0.55, 0.94, dot(normal, vec3(0.74,0.65,0.16)));
    outgoingLight += grazing * grazing * (0.075 * diffuseColor.rgb + facing * vec3(0.095,0.125,0.16));
    vec3 hot = max(outgoingLight - 0.68, 0.0); outgoingLight = min(outgoingLight, vec3(0.68)) + 0.32 * (1.0 - exp(-hot / 0.32));
    #include <opaque_fragment>`);
}
function wet(color, shine = 105, gloss = .052, bump = .13) {
  const m = new THREE.MeshPhongMaterial({ color, shininess: shine, specular: new THREE.Color(gloss, gloss, gloss), bumpMap: bump ? poresTex() : null, bumpScale: bump });
  m.onBeforeCompile = tissueFinish; m.customProgramCacheKey = () => 'wet'; return m;
}
let CL = null;
function cellsScene() {
  if (CL) return CL;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(23, 1, 1, 4000), root = group(scene), rng = createRng(3719);
  const key = new THREE.DirectionalLight(0xfff4ec, 2.33); key.position.set(-256, 350, 435);
  const edge = new THREE.DirectionalLight(0xdcefff, 2.55); edge.position.set(4, 2.3, -3.2);
  const fill = new THREE.DirectionalLight(0xffcab9, .44); fill.position.set(2, -1.4, 1.2);
  scene.add(key, edge, fill, new THREE.HemisphereLight(0xfffaff, 0x975654, 1.02));
  const cyto = wet(0xf6af99, 88, .036, .33), nuc = wet(0x865172, 122, .047, .29), nucleolus = wet(0x592849, 94, .032, 0), granule = wet(0xffbd57, 133, .056, 0);
  const lumen = wet(0x93392f, 72, .03, 0), dark = wet(0x5e2440, 110, .05, .3), pale = wet(0xf3dfe6, 120, .05, .4), germ = wet(0x8a8f3a, 140, .07, .2), viral = wet(0xd69336, 115, .072, 0);
  const glint = new THREE.MeshPhongMaterial({ color: 0xffef9f, emissive: 0xc27c19, shininess: 125 });
  mesh(root, UNIT, lumen, 0, 0, -40).scale.set(900, 900, 20);
  // the sheet: rounded cells packed in a honeycomb, each with its nucleus, nucleolus and a few granules
  const cellGeo = sculpted(40, p => { p.multiplyScalar(1 + .05 * fold(p, 3, 2)); }), cells = [];
  for (let j = -6; j <= 6; j++) for (let i = -5; i <= 5; i++) {
    const x = i * 36 + (j & 1) * 18 + (rng() - .5) * 5, y = j * 31 + (rng() - .5) * 5, r = 15 + rng() * 3;
    const c = group(root, x, y, 0);
    const body = mesh(c, cellGeo, cyto); body.scale.set(r * 1.1, r, r * .62); body.rotation.z = rng() * PI;
    const n = oval(c, nuc, (rng() - .5) * 5, (rng() - .5) * 5, 6, r * .42, r * .38, r * .3, rng() * PI);
    oval(c, nucleolus, n.position.x - 1.5, n.position.y + 1, 10, 2.6, 2.2, 1.6);
    for (let k = 0; k < 3; k++) { const a = rng() * TAU; oval(c, granule, cos(a) * r * .7, sin(a) * r * .7, 5, 1.6 + rng(), 1.6 + rng(), 1.3); }
    cells.push({ c, body, n, x, y, r, d: Math.hypot(x, y) });
  }
  // a white blood cell (ruffled, pale) with an arm it reaches out
  const wbc = group(root), wbcBody = mesh(wbc, lobe(56, .1, 13), pale); wbcBody.scale.set(26, 26, 22);
  oval(wbc, nuc, -4, 3, 10, 9, 7, 6, .5); oval(wbc, nuc, 6, -3, 10, 7, 6, 5, -.4);
  const arm = oval(wbc, pale, 0, 0, 4, 1, 1, 1);
  // germs: rods (bacteria) and spiked spheres (viruses)
  const rod = new THREE.CapsuleGeometry(5, 17, 8, 16), bugs = [];
  for (let i = 0; i < 9; i++) { const g = group(root); const a = mesh(g, rod, germ), b = mesh(g, rod, germ); bugs.push({ g, a, b, x: (rng() - .5) * 220, y: (rng() - .5) * 300, ang: rng() * PI, ph: rng() }); }
  const virusGeo = new THREE.IcosahedronGeometry(8, 2), spike = new THREE.CylinderGeometry(.8, .8, 5, 6), knob = new THREE.SphereGeometry(1.7, 8, 6), viruses = [];
  for (let i = 0; i < 10; i++) {
    const g = group(root); mesh(g, virusGeo, viral);
    const pts = virusGeo.attributes.position; for (let k = 0; k < pts.count; k += 9) { const p = V().fromBufferAttribute(pts, k).normalize();
      const s = mesh(g, spike, glint); s.position.copy(p.clone().multiplyScalar(9.5)); s.quaternion.setFromUnitVectors(V(0, 1, 0), p); const kn = mesh(g, knob, glint); kn.position.copy(p.clone().multiplyScalar(12)); }
    viruses.push({ g, ph: rng(), from: V((rng() - .5) * 300, (rng() - .5) * 360, 70 + 40 * rng()), to: cells[(i * 17 + 5) % cells.length] });
  }
  // cancer: a cluster of bigger, darker, irregular cells that grows
  const lumpGeo = lobe(40, .16, 21), cancer = [];
  for (let i = 0; i < 11; i++) { const a = i * 2.4, d = i ? 18 + 7 * sqrt(i) * 2.2 : 0; const g = group(root, cos(a) * d, sin(a) * d, 4 + (11 - i));
    const b = mesh(g, lumpGeo, cyto.clone()); b.material.color.set(0xe08a86); b.scale.set(22, 20, 15); oval(g, dark, 0, 0, 7, 11, 10, 8, a); cancer.push({ g, at: i * .26 }); }
  const particle = oval(root, germ, 0, 0, 0, 5, 3, 3);
  CL = { scene, cam, root, cells, wbc, wbcBody, arm, bugs, viruses, cancer, particle, key };
  return CL;
}
function identify(ctx, T, u, sf, P, text, tx, ty, at, alpha, low) {   // the demo's label: white bold type over a dark wash, a fine leader to the subject
  if (alpha <= 0) return;
  const size = (P ? 64 : 56) * u, x = P ? (sf.l + sf.r) / 2 : sf.l + 12 * u, y = low ? sf.b - size * .9 : sf.t + size * 1.1;
  const fl = lines(ctx, text, P ? sf.w - 36 * u : sf.w * .5, size, 2, FAM.sans, 800);
  ctx.save(); ctx.globalAlpha = alpha;
  const mid = P ? x : x + 148 * u, wash = ctx.createRadialGradient(mid, y, 0, mid, y, (P ? 545 : 495) * u);
  wash.addColorStop(0, 'rgba(27,20,31,0.57)'); wash.addColorStop(.54, 'rgba(29,21,32,0.24)'); wash.addColorStop(1, 'rgba(24,23,36,0)');
  ctx.fillStyle = wash; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore();
  const align = P ? 'center' : 'left';
  fl.lines.forEach((l, i) => T(l, x, y + (low ? -(fl.lines.length - 1 - i) : i) * fl.px * 1.1, { size: fl.px, align, weight: 800, baseline: 'middle', color: '#ffffff', shadow: 'rgba(12,12,21,0.92)', shadowBlur: 7 * u, stroke: 'rgba(27,14,20,0.52)', strokeWidth: 2.2 * u, alpha }));
  const sy = low ? y - fl.px * .85 - (fl.lines.length - 1) * fl.px * 1.1 : y + fl.px * .8 + (fl.lines.length - 1) * fl.px * 1.1;
  const sx = P ? x : x + 40 * u;
  leader(ctx, [[sx, sy], [sx, sy + (low ? -60 : 60) * u], [tx, ty]], u, { dark: 'rgba(39,19,23,0.64)', light: '#fff', dot: '#fff', alpha });
}
function drawCells(ctx, w, h, t, it, out) {
  const S = cellsScene(), u = min(w, h) / 1080 * (it.ts || 1), T = writer(ctx, out), sf = safeOf(it, w, h), P = tall(w, h), dur = it.dur || 4;
  const show = ['immune', 'bacteria', 'virus', 'infection', 'cancer'].includes(it.show) ? it.show : 'cells', k = clamp(t / dur);
  const bg = ctx.createRadialGradient(w * .39, h * .34, 0, w * .42, h * .28, Math.hypot(w, h) * .71);
  bg.addColorStop(0, '#f1faff'); bg.addColorStop(.46, '#cce6f8'); bg.addColorStop(1, '#8db6df'); ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  // the sheet breathes; the cancer cluster pushes its neighbours aside
  const grow = show === 'cancer' ? ease(clamp(t / (dur * .85))) : 0;
  S.cells.forEach((c, i) => { const s = 1 + .012 * sin(t * 3.2 + i); c.c.scale.setScalar(s * (1 - grow * bell(c.d / 70)));
    const push = grow * 22 * bell(c.d / 110); c.c.position.set(c.x + (c.d ? c.x / c.d : 0) * push, c.y + (c.d ? c.y / c.d : 0) * push, 0); });
  S.cancer.forEach(({ g, at }) => { g.visible = show === 'cancer'; const s = ease(clamp((t - at * dur / 4) / .5)); g.scale.setScalar(.01 + s * (1 + .04 * sin(t * 4 + at * 9))); });
  // germs
  const germs = show === 'bacteria' || show === 'infection', gk = ease(clamp(t / .6));
  S.bugs.forEach((b, i) => {
    b.g.visible = germs && (show === 'bacteria' || i < 6);
    const split = show === 'bacteria' && i < 4 ? smoothstep(.25 + i * .1, .7 + i * .08, k) : 0;
    b.g.position.set(b.x + 18 * sin(t * .7 + i), b.y + 14 * cos(t * .6 + i * 2), 28 + 4 * sin(t + i)); b.g.rotation.set(.4 * sin(t + i), .3, b.ang + .2 * t);
    b.a.position.set(-split * 17, 0, 0); b.b.position.set(split * 17, 0, 0); b.b.visible = split > .02;
    b.a.rotation.z = b.b.rotation.z = PI / 2; b.a.scale.set(1, 1 - .25 * split * (1 - split) * 4, 1);
    b.g.scale.setScalar(gk);
  });
  S.viruses.forEach((v, i) => { v.g.visible = show === 'virus' || (show === 'infection' && i < 3);
    const land = ease(clamp((k - v.ph * .35) / .45)), to = V(v.to.c.position.x + 6, v.to.c.position.y + 8, 14);
    v.g.position.copy(v.from).lerp(to, land); v.g.rotation.set(t * .8 + i, t * .5, i); });
  // the white blood cell: comes in, reaches out to a germ and swallows it
  const immune = show === 'immune' || show === 'infection';
  S.wbc.visible = S.particle.visible = immune;
  if (immune) {
    const come = ease(clamp(t / (dur * .45))), reach = smoothstep(.35, .6, k), take = smoothstep(.55, .9, k);
    const prey = V(40, -20, 30);
    S.wbc.position.set(lerp(-210, -10, come), lerp(120, 10, come), 36);
    S.wbcBody.scale.set(26 + 3 * sin(t * 2), 26 - 2 * sin(t * 2), 22);
    const d = prey.clone().sub(S.wbc.position), len = d.length();
    const armLen = len * reach * (1 - take * .9);
    S.arm.position.copy(d.clone().normalize().multiplyScalar(18 + armLen / 2)); S.arm.scale.set(max(.01, armLen / 2 + 6 * reach), 7 * reach + .01, 6 * reach + .01);
    S.arm.rotation.set(0, 0, Math.atan2(d.y, d.x));
    S.particle.position.copy(prey).lerp(S.wbc.position, take); S.particle.scale.set(5 * (1 - .8 * take), 3 * (1 - .8 * take), 3); S.particle.rotation.z = t;
  }
  // the lens: a slow arc down onto the sheet
  const span = (P ? 230 : 330) * lerp(1.12, 1, ease(k)), target = V(show === 'immune' ? 10 : 0, 0, 0);
  S.cam.aspect = w / h; const dist = span / (2 * S.cam.aspect * Math.tan(S.cam.fov * PI / 360)) * (P ? 1 : 1);
  const yaw = lerp(-.18, .16, k), pitch = lerp(-.3, -.18, k);
  S.cam.position.set(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)).multiplyScalar(dist).add(target); S.cam.lookAt(target); S.cam.rotateZ(lerp(.05, -.03, k));
  S.cam.updateProjectionMatrix(); S.cam.updateMatrixWorld();
  plate(ctx, S.scene, S.cam, w, h);
  // the labels: the subject, and a second one (the other actor) low in the frame
  const near = list => list.filter(o => o.visible).sort((a, b) => a.getWorldPosition(V()).lengthSq() - b.getWorldPosition(V()).lengthSq())[0];
  const pick = show === 'cancer' ? S.cancer[0].g : show === 'immune' || show === 'infection' ? S.wbc : show === 'bacteria' ? near(S.bugs.map(b => b.g)) : show === 'virus' ? near(S.viruses.map(v => v.g)) : S.cells[60].c;
  const [tx, ty] = screen(pick.getWorldPosition(V()), S.cam, w, h);
  const keyName = show === 'cells' ? 'cells' : show === 'infection' ? 'immune' : show;
  identify(ctx, T, u, sf, P, it.label || nameOf(it, keyName), tx, ty, .4, shown(t, .4, dur), false);
  if (it.label2) {
    const other = show === 'infection' || show === 'immune' ? S.particle : S.cells[30].c, [ox, oy] = screen(other.getWorldPosition(V()), S.cam, w, h);
    identify(ctx, T, u, sf, P, it.label2, ox, oy, .9, shown(t, 1.1, dur), true);
  }
}

// ═════════════════════════ cell · Glowing Cell (styles/glowing-cell) ═════════════════════════
// The demo's light and lens: a pale cell whose membrane is a refracting film over the fluid behind it, a lobed nucleus seen through
// it, gold clusters on its surface, mist at several depths, and a thin-lens blur with contact shading and halation from the same
// exposure. One regular serif label at a time with a fine projected leader. part: cell (the whole cell turning), membrane, nucleus,
// dna (the nucleus opened to its double helix), mitochondria (the folded inner ridges, in the demo's bright-field light), energy
// (a mitochondrion releasing ATP), insulin (insulin docks on a receptor on the surface, then sugar passes into the cell).
const NOISE_GL = `uniform sampler2D field; float tex(vec2 p){ return texture2D(field,p/256.).r-.5; }
float grain3(vec3 p){ return tex(p.xy+p.z*.31)+tex(p.yz-p.x*.41)+tex(p.zx+p.y*.57); }`;
const QUAD_VS = `varying vec2 coord; void main(){ coord=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const SURFACE_VS = `varying vec3 eye, N, local, tint; uniform vec3 dye;
void main(){ vec4 p=vec4(position,1.); vec3 n=normal; tint=dye;
  #ifdef USE_INSTANCING
    mat3 im=mat3(instanceMatrix); n=im*(n/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2]))); p=instanceMatrix*p;
  #endif
  #ifdef USE_INSTANCING_COLOR
    tint*=instanceColor;
  #endif
  local=p.xyz; N=normalMatrix*n; eye=-(modelViewMatrix*p).xyz; gl_Position=projectionMatrix*vec4(-eye,1.); }`;
const SURFACE_FS = `varying vec3 eye,N,local,tint; uniform float wet, grain, glow, haze, distanceToSubject, seconds; uniform vec3 rim,transmission; uniform vec3 water;
uniform vec2 res; uniform sampler2D under; ${NOISE_GL}
void main(){ vec3 V=normalize(eye); vec3 n=normalize(N);
  float mottling=grain3(local*6.)*.62+grain3(local*24.)*.29+grain3(local*77.)*.14;
  vec3 perturb=vec3(tex(local.yz*31.),tex(local.xz*34.),tex(local.xy*29.)); n=normalize(n+grain*perturb);
  vec3 L=normalize(vec3(-.48,.77,.44)); vec3 H=normalize(V+L); float lambert=dot(n,L); float incidence=clamp(dot(n,V),0.,1.);
  float edge=pow(1.-incidence,2.); float back=clamp(dot(n,normalize(vec3(.48,.73,-.65))),0.,1.); float spec=max(0.,dot(H,n));
  float fog=1.-exp(-haze*max(0.,eye.z-distanceToSubject-.55)); vec3 col;
  #ifdef FILM
    vec2 uv=gl_FragCoord.xy/res; vec3 R=reflect(-V,n); float ripples=grain3(local*3.+seconds*.046)*.58+mottling;
    float band=R.x*.48+R.y*.79+.19*ripples; float glint=smoothstep(.81,.99,cos(9.*band+2.*R.z+1.3*ripples));
    float shoulder=smoothstep(.26,.88,1.-incidence+.08*ripples); vec2 warp=(n.xy*(.24+2.35*edge+.14*ripples)+perturb.xy*.09)*22./res;
    vec3 behind=texture2D(under,uv-warp).rgb; vec3 pearl=mix(tint,rim,smoothstep(-.14,.68,-n.y+.38*R.x+.13*ripples));
    float sky=smoothstep(.46,.98,R.y+.19*ripples); float density=clamp(.024+shoulder*.73+.04*ripples+sky*.072,.012,.89);
    float stripe=pow(max(0.,1.-abs(band+.12)),28.);
    col=mix(behind,pearl*(.56+.28*lambert+.18*ripples+.26*glint),density);
    col+=wet*(vec3(.73,.91,1.)*(.39*pow(spec,148.)+.064*sky*glint+edge*(.13+.48*glint)+back*back*.23)+rim*shoulder*(.15+.54*stripe+.17*glint));
    col+=transmission*(.27+.73*shoulder)*max(0.,n.y*.87-n.x*.56);
  #else
    float wrap=smoothstep(-.62,1.,lambert); float shine=pow(spec,24.)*.093+pow(spec,165.)*.72; float fill=.365+.68*wrap+.11*n.y+.145*mottling;
    col=tint*fill+vec3(.018,.009,.023); col+=transmission*max(0.,1.-fill); col+=wet*(shine*vec3(1.,.93,.89)+pow(back,3.)*vec3(.51,.73,.81));
    float grazing=pow(1.-incidence,1.6)*(.56+.44*max(0.,lambert)); col+=rim*(grazing+.52*pow(max(0.,dot(n,normalize(vec3(-.48,.92,.06)))),5.)); col+=tint*glow*(.94+.26*mottling);
  #endif
  gl_FragColor=vec4(mix(col,water,fog),1.); }`;
let GC = null;
function cellScene() {
  if (GC) return GC;
  const rgb = hex => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace), uni = value => ({ value }), r = createRng('cytosol');
  const field = new THREE.DataTexture(Uint8Array.from({ length: 256 * 256 }, () => r() * 256), 256, 256, THREE.RedFormat);
  field.wrapS = field.wrapT = THREE.RepeatWrapping; field.minFilter = THREE.LinearMipMapLinearFilter; field.magFilter = THREE.LinearFilter; field.generateMipmaps = true; field.needsUpdate = true;
  const plateRT = new THREE.WebGLRenderTarget(4, 4, { depthTexture: new THREE.DepthTexture(4, 4) });
  const compRT = new THREE.WebGLRenderTarget(4, 4, { depthTexture: new THREE.DepthTexture(4, 4), generateMipmaps: true, minFilter: THREE.LinearMipMapLinearFilter });
  const res = new THREE.Vector2(4, 4);
  const U = { res: uni(res), seconds: uni(0), field: uni(field), zenith: uni(rgb(0)), base: uni(rgb(0)), light: uni(rgb(0)), pool: uni(new THREE.Vector2()), water: uni(rgb(0)), haze: uni(0),
    lowerPlane: uni(V(0, -2, 0)), upperPlane: uni(V(0, -2, 0)), distanceToSubject: uni(0), focal: uni(0), aperture: uni(0), under: uni(plateRT.texture), underZ: uni(plateRT.depthTexture) };
  const quad = (fs, uniforms, depthWrite = false) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD_VS, fragmentShader: fs, depthWrite, depthTest: depthWrite, depthFunc: THREE.AlwaysDepth })); m.frustumCulled = false; return m; };
  const liquid = quad(`varying vec2 coord; uniform vec3 zenith, base, light; uniform vec3 lowerPlane,upperPlane; uniform float seconds; uniform vec2 pool,res; ${NOISE_GL}
    float shadow(vec3 plane){ float d=(dot(plane.xy,vec2(coord.x,1.))-coord.y)*res.y/1080.; return plane.z*smoothstep(-.033,.022,d)*(1.-smoothstep(.028,.21,d)); }
    void main(){ vec2 p=(coord-pool)*res/1080.; vec2 s=p*3.+vec2(seconds*.047,0.); float cloud=.42*tex(s)+.24*tex(s*2.)+.12*tex(s*5.)+.04*tex(s*14.);
      float scatter=exp(-3.25*dot(p,p)); vec3 c=mix(base,zenith,smoothstep(-.19,1.18,coord.y)); c=mix(c,light,clamp(scatter*(1.+cloud*.64),0.,1.));
      c*=1.-shadow(upperPlane)-shadow(lowerPlane); gl_FragColor=vec4(c+cloud*.093,1.); }`, U);
  liquid.renderOrder = -10;
  const transfer = quad(`varying vec2 coord; uniform sampler2D under, underZ; void main(){ gl_FragColor=texture2D(under,coord); gl_FragDepth=texture2D(underZ,coord).r; }`, U, true);
  transfer.layers.set(1); transfer.renderOrder = -10;
  const lens = quad(`varying vec2 coord; uniform sampler2D source,depthMap; uniform float focal,aperture; uniform vec2 res;
    float zAt(vec2 p){ return 15./(60.-59.75*texture2D(depthMap,p).r); }
    void main(){ float z=zAt(coord); float blur=clamp(aperture*abs(1.-focal/z)-.6,0.,19.); float level=max(0.,log2(max(1.,blur*.57)));
      vec3 c=textureLod(source,coord,level).rgb; float ao=0.; vec2 axis=vec2(1.,0.);
      for(int i=0;i<10;i++){ float f=(float(i)+.5)*.1; vec2 offset=axis/res; float diff=z-zAt(coord+offset*(2.+f*f*31.));
        ao+=smoothstep(.012,.072,diff)*(1.-smoothstep(.22,1.25,diff)); c+=textureLod(source,coord+offset*(sqrt(f)*blur),level).rgb; axis=mat2(-.73737,.67549,-.67549,-.73737)*axis; }
      c/=11.; c*=1.-.056*ao*(1.-smoothstep(1.,9.,blur)); vec3 halo=textureLod(source,coord,4.5).rgb; c+=max(halo-.72,vec3(0.))*.18;
      vec2 p=coord-.5; c*=1.012-.29*dot(p,p); float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))); gl_FragColor=vec4(c+(grain-.5)*.021,1.); }`,
    { ...U, source: uni(compRT.texture), depthMap: uni(compRT.depthTexture) });
  const lensScene = new THREE.Scene(); lensScene.add(lens); const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const material = (hex, wetv = .65, grain = .16, glow = 0, { film = false, rim = 0x19202b, transmission = 0 } = {}) => new THREE.ShaderMaterial({
    defines: film ? { FILM: 1 } : {}, vertexShader: SURFACE_VS, fragmentShader: SURFACE_FS,
    uniforms: { ...U, dye: uni(rgb(hex)), wet: uni(wetv), grain: uni(grain), glow: uni(glow), rim: uni(rgb(rim)), transmission: uni(rgb(transmission)) } });
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, .25, 60), root = group(scene);
  const solid = (p, geo, m, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => { const o = mesh(p, geo, m, x, y, z); o.scale.set(sx, sy, sz); if (m.defines?.FILM) o.layers.set(1); return o; };
  const bead = new THREE.IcosahedronGeometry(1, 1), bubble = new THREE.SphereGeometry(1, 16, 12), lobule = lobe(32, .12, 91), hull = lobe(144, .078, 57);
  const film = material(0x759cae, .82, .065, 0, { film: true, rim: 0xffd4b2 }), pin = material(0xffffff, .64, .23, .34);
  const batch = (parent, geo, m) => { const list = []; return { put(hex, x, y, z, s, b = 1) { list.push([hex, x, y, z, s, b]); }, build() {
    const o = new THREE.InstancedMesh(geo, m, list.length), d = new THREE.Object3D();
    list.forEach(([hex, x, y, z, s, b], i) => { d.position.set(x, y, z); d.scale.setScalar(s); d.updateMatrix(); o.setMatrixAt(i, d.matrix); o.setColorAt(i, rgb(hex).multiplyScalar(b)); });
    parent.add(o); return o; } }; };
  const marker = (parent, x, y, z, rr, seed) => { const g = createRng(seed), c = batch(parent, lobule, pin); c.put(0xe8b850, x, y, z, rr);
    for (let j = 0; j < 12; j++) { const a = j * 2.4, hh = (j - 5.5) / 6, s = sqrt(1 - hh * hh); c.put(j % 3 ? 0xf9e5a1 : 0xfff5cd, x + rr * s * cos(a), y + rr * hh, z + rr * s * sin(a), rr * (.37 + g() * .31)); }
    return c.build(); };
  // mist at many depths
  const xyz = []; for (let i = 0; i < 420; i++) xyz.push(22 * r() - 11, 16 * r() - 8, 5 - 14 * r());
  const dust = new THREE.BufferGeometry(); dust.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  const mist = new THREE.Points(dust, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: `uniform float seconds; varying float density; void main(){ vec3 a=position; a.xy+=.32*vec2(sin(seconds*.44+a.y),cos(seconds*.39+a.z))+vec2(.09,.06)*seconds;
      vec4 p=modelViewMatrix*vec4(a,1.); gl_Position=projectionMatrix*p; density=fract(19.*abs(position.x)); gl_PointSize=clamp((21.+125.*density*density)/max(.5,-p.z),1.,65.); }`,
    fragmentShader: `varying float density; void main(){ float f=length(gl_PointCoord-.5); gl_FragColor=vec4(.79,.99,1.,(.16+.33*density)*(1.-smoothstep(.03,.49,f))); }` }));
  mist.frustumCulled = false; scene.add(mist, liquid, transfer);
  // the cell: film, nucleus (opaque, or a film of its own when opened to show the DNA), flecks, gold clusters, mitochondria
  const cell = group(root);
  solid(cell, hull, film, 0, 0, 0, 2.25, 1.61, 1.86);
  const nucMat = material(0x53627b, .27, .095, 0, { rim: 0xc3e0fa, transmission: 0x4a240f }), nucFilm = material(0x8aa6c8, .5, .08, 0, { film: true, rim: 0xc3e0fa });
  const nucleus = group(cell, .3, .02, .02); nucleus.scale.set(1.18, 1.08, 1.18);
  const nparts = [[-.39, -.17, -.04, .66, .74, .61, -.43, 7], [.37, .16, .15, .56, .92, .55, -.32, 11], [.83, .23, .24, .38, .5, .46, .36, 5]].map(([x, y, z, a, b, c, rz, ph]) => { const o = solid(nucleus, lobe(80, .14, ph), nucMat, x, y, z, a, b, c); o.rotation.z = rz; return o; });
  const nshell = solid(nucleus, lobe(80, .06, 3), nucFilm, .25, .05, .1, 1.15, 1.05, .85); nshell.visible = false;
  const helix = group(nucleus, .25, .05, .1);
  const strandA = material(0xe8b850, .7, .1, .5), strandB = material(0x41a8b8, .7, .1, .5);
  const hp = (ph) => Array.from({ length: 60 }, (_, i) => { const k = i / 59, a = k * TAU * 3 + ph; return [(k - .5) * 1.6, .18 * cos(a), .18 * sin(a)]; });
  tube(helix, strandA, hp(0), .03, 160, 8); tube(helix, strandB, hp(PI), .03, 160, 8);
  for (let i = 0; i < 36; i++) { const k = (i + .5) / 36, a = k * TAU * 3, p0 = V((k - .5) * 1.6, .18 * cos(a), .18 * sin(a)), p1 = V((k - .5) * 1.6, -.18 * cos(a), -.18 * sin(a));
    const c = mesh(helix, new THREE.CylinderGeometry(.012, .012, .36, 5), i % 2 ? strandA : strandB); c.position.copy(p0.clone().add(p1).multiplyScalar(.5)); c.quaternion.setFromUnitVectors(V(0, 1, 0), p1.clone().sub(p0).normalize()); }
  helix.visible = false;
  const flecks = batch(cell, bead, material(0xffffff, .59, .19));
  for (let i = 0; i < 196; i++) { const hh = 2 * r() - 1, k = sqrt(1 - hh * hh), a = TAU * r(), s = 1 - .19 * r(); flecks.put(i % 4 ? 0x699d9a : 0xd9ba98, 2.16 * k * cos(a) * s, 1.54 * hh * s, 1.8 * k * sin(a) * s, .005 + .014 * r()); }
  flecks.build();
  const receptors = [];
  for (let i = 0; i < 18; i++) { const hh = (i - 8.5) / 9, k = sqrt(1 - hh * hh), a = i * 2.39996; receptors.push(marker(cell, 2.24 * k * cos(a), 1.62 * hh, 1.85 * k * sin(a), .03 + r() * .03, i + 57)); }
  const dock = V(-1.55, .95, 1.05), dockN = dock.clone().normalize(); receptors.push(marker(cell, dock.x, dock.y, dock.z, .07, 301));
  const folds = material(0xb2dade, .53, .12, .04), matrixMat = material(0x36565c, .71, .18), shellMat = material(0x84a6b1, .36, .058, 0, { film: true, rim: 0x78919a, transmission: 0x54838c });
  const mito = sculpted(64, p => { p.y += .63 * p.x * p.x; }), organelles = [];
  for (const [x, y, z, s, a] of [[-.9, -1.0, 1.25, .62, .05], [-1.32, .64, .4, .46, -.84], [1.42, -.65, .32, .47, -.64], [-.41, -1.17, .2, .44, -.32], [1.1, .9, .43, .5, .33]]) {
    const g = group(cell, x, y, z); g.scale.setScalar(s); g.rotation.z = a;
    solid(g, mito, matrixMat, 0, 0, 0, .47, .18, .17); solid(g, mito, shellMat, 0, 0, 0, .51, .22, .205);
    const ridge = []; for (let j = 0; j <= 56; j++) { const q = (j - 28) / 33, b = .68 * sin(j * TAU / 8); ridge.push([q * .46, .113 * q * q + .16 * b, .167 * sqrt(max(.04, 1 - q * q - b * b))]); }
    tube(g, folds, ridge, .015, 100, 6); organelles.push(g);
  }
  // the moving things: insulin (a gold cluster), sugar (bright beads), ATP (the demo's red molecule)
  const cargo = group(root); marker(cargo, 0, 0, 0, .085, 147);
  const ionMat = material(0xe7ffff, 1, .01, 1.14), sugar = Array.from({ length: 14 }, () => solid(root, bubble, ionMat, 0, 0, 0, .04));
  const product = () => { const g = group(root), atoms = batch(g, bubble, material(0xffffff, .57, .12, .12, { rim: 0x3d0804 })), red = 0xe91e0c;
    for (let i = 0; i < 3; i++) { const x = .101 * i, y = .052 * (i % 2); atoms.put(0xff6624, x, y, 0, .048); atoms.put(red, x + .051, y * .5, 0, .04); atoms.put(red, x, y + .045 * cos(i * 3), .049, .041); atoms.put(red, x, y + .045 * cos(i * 3), -.048, .042); }
    for (const [n, x, y] of [[5, -.086, -.006], [5, -.159, .077], [6, -.188, .159]]) for (let j = 0; j < n; j++) { const a = j * TAU / n; atoms.put(j % 2 ? 0xf0461a : 0xc81709, x + .051 * cos(a), y + .051 * sin(a), .024 * sin(a * 2), .039); }
    atoms.build(); return g; };
  const atp = [product(), product(), product()];
  const hd = V(-.8, .35, .55).normalize(), hullAt = V(hd.x * 2.25, hd.y * 1.61, hd.z * 1.86).multiplyScalar(1 / Math.hypot(hd.x, hd.y, hd.z) * .985);
  GC = { hullAt, scene, cam, root, cell, nucleus, nparts, nshell, helix, organelles, receptors, dock, dockN, cargo, sugar, atp, U, plateRT, compRT, res, lensScene, flat, rgb };
  return GC;
}
function drawCell(ctx, w, h, t, it, out) {
  const G = cellScene(), u = min(w, h) / 1080 * (it.ts || 1), T = writer(ctx, out), sf = safeOf(it, w, h), P = tall(w, h), dur = it.dur || 4, k = clamp(t / dur);
  const part = ['membrane', 'nucleus', 'dna', 'mitochondria', 'energy', 'insulin'].includes(it.part) ? it.part : (it.part === 'glucose' || it.part === 'receptor' ? 'insulin' : it.part === 'atp' ? 'energy' : 'cell');
  const r = gl(w, h), U = G.U;
  if (G.res.x !== w || G.res.y !== h) { G.res.set(w, h); G.plateRT.setSize(w, h); G.compRT.setSize(w, h); }
  G.cam.aspect = w / h; G.cam.updateProjectionMatrix();
  U.seconds.value = t; U.lowerPlane.value.set(0, -2, 0); U.upperPlane.value.set(0, -2, 0);
  const water = (top, bottom, hot, x, y, fog, density) => { U.zenith.value = G.rgb(top); U.base.value = G.rgb(bottom); U.light.value = G.rgb(hot); U.pool.value.set(x, y); U.water.value = G.rgb(fog); U.haze.value = density; };
  const track = (target, span, yaw, pitch, roll, focus, aperture) => {
    const d = span / (2 * Math.tan(16 * PI / 180) * min(1, G.cam.aspect)), dir = V(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
    G.cam.position.copy(target).addScaledVector(dir, d); G.cam.up.set(0, 1, 0); G.cam.lookAt(target); G.cam.rotateZ(roll); G.cam.updateMatrixWorld();
    U.distanceToSubject.value = d; U.focal.value = d - focus; U.aperture.value = aperture * d; };
  const bright = part === 'mitochondria' || part === 'energy';
  if (bright) water(0x82acb6, 0x9bc2cf, 0xd5f6fc, .43 + .08 * k, .55, 0xa9cdd6, .19); else water(0x01444b, 0x59a598, 0xb2ded0, .7 - .17 * k, .92, 0x0e4141, .133);
  G.cell.rotation.set(.15 * cos(t * .6), -.47 + .5 * k + (part === 'insulin' ? .35 : 0), .07 + .1 * sin(t * .72));
  G.cell.scale.set(1 + .014 * sin(t * 2), 1 - .018 * sin(t * 2), 1);
  const open = part === 'dna' ? smoothstep(.2, 1.2, t) : 0;
  G.nparts.forEach(o => { o.visible = open < .5; }); G.nshell.visible = open >= .5; G.helix.visible = open > .05; G.helix.scale.setScalar(.02 + .98 * open);
  G.helix.rotation.set(.3, t * .6, .2);
  G.organelles.forEach((m, i) => { m.rotation.x = .13 * sin(t + i * 3); });
  // insulin comes in and docks; then sugar goes through the membrane
  const dockW = G.cell.localToWorld(G.dock.clone()), out1 = G.cell.localToWorld(G.dock.clone().multiplyScalar(1.6));
  const come = ease(clamp(t / (dur * .42)));
  G.cargo.visible = part === 'insulin'; G.cargo.position.copy(out1).lerp(dockW, come).add(V(0, .5 * (1 - come), .6 * (1 - come))); G.cargo.rotation.set(t, t * .32, 0);
  G.sugar.forEach((s, i) => { s.visible = part === 'insulin'; const q = clamp((t - dur * .45 - i * .14) / 1.4);
    const near = G.cell.localToWorld(G.dock.clone().multiplyScalar(1.35 + .1 * sin(i * 3)).add(V(.25 * sin(i * 7.1), .25 * cos(i * 3.3), .2 * sin(i)))), inside = G.cell.localToWorld(G.dock.clone().multiplyScalar(.55).add(V(.3 * sin(i * 5), .3 * cos(i * 2), 0)));
    s.position.copy(near).lerp(inside, ease(q)); s.scale.setScalar(.045 * (q > 0 || t < dur * .45 ? 1 : 1) * (part === 'insulin' ? 1 : 0) + .0001); });
  const hero = G.organelles[0], heroW = hero.getWorldPosition(V());
  G.atp.forEach((g, i) => { g.visible = part === 'energy'; const dt = t - .5 - i * .7, q = clamp(dt / 2.4); g.scale.setScalar(.42 * smoothstep(0, .3, dt) * (1 - smoothstep(.8, 1, q)) + .0001);
    g.position.copy(heroW).add(V((i - 1) * .18 + .25 * q, .12 + .32 * q, .25 + .15 * q)); g.rotation.set(.2 + q * 2.8, i * .37 + q * .78, .12 - q * 2.33); });
  // the lens for each part
  let target = V(0, 0, 0), span = P ? 6.2 : 4.6, focus = 1.6, ap = 2.4, label = 'cell', pin = G.cell;
  if (part === 'membrane') { target = G.cell.localToWorld(G.hullAt.clone().multiplyScalar(.9)); span = P ? 2.4 : 1.9; focus = 0; label = 'membrane'; pin = null; }
  if (part === 'nucleus' || part === 'dna') { target = G.nucleus.getWorldPosition(V()); span = (P ? 3.6 : 2.9) * lerp(1.15, 1, ease(k)); focus = 1.1; label = part === 'dna' ? 'dna' : 'nucleus'; pin = part === 'dna' ? G.helix : G.nucleus; }
  if (part === 'mitochondria' || part === 'energy') { target = heroW.clone().add(V(0, part === 'energy' ? .25 : 0, 0)); span = (P ? 1.5 : 1.2) * lerp(1.2, 1, ease(k)); focus = .2; ap = 1.98; label = part === 'energy' ? 'energy' : 'mitochondria'; pin = part === 'energy' ? G.atp[0] : hero; }
  if (part === 'insulin') { target = dockW.clone().lerp(V(), .1); span = P ? 2.6 : 2.1; focus = .8; label = 'insulin'; pin = G.cargo; }
  track(target, span, .23 - .43 * k, .06 + .08 * k, -.06 + .12 * k, focus, ap);
  G.cam.layers.set(0); r.setRenderTarget(G.plateRT); r.render(G.scene, G.cam);
  G.cam.layers.set(1); r.setRenderTarget(G.compRT); r.render(G.scene, G.cam);
  r.setRenderTarget(null); r.render(G.lensScene, G.flat); G.cam.layers.set(0);
  ctx.drawImage(r.domElement, 0, 0, w, h);
  // the label: regular serif, a fine leader from a small dot on the subject
  const pinAt = pin ? pin.getWorldPosition(V()) : G.cell.localToWorld(G.hullAt.clone());
  const draw = (text, wp, a, low) => {
    if (a <= 0) return;
    const [x, y] = screen(wp, G.cam, w, h), size = (P ? 64 : 54) * u, fl = lines(ctx, text, sf.w * (P ? .8 : .45), size, 2, FAM.serif, 600);
    const bx = clamp(x + (x < w / 2 ? 60 : -60) * u, sf.l, sf.r), by = low ? sf.b - fl.px * (fl.lines.length - .2) : clamp(y - h * .16, sf.t + fl.px, sf.b - fl.px * 2);
    const right = x > w / 2, align = right ? 'right' : 'left', ax = right ? min(bx, sf.r) : max(bx, sf.l);
    ctx.save(); ctx.globalAlpha = a; ctx.lineWidth = 2 * u; ctx.strokeStyle = ctx.fillStyle = '#f0f8ff'; ctx.shadowBlur = 5 * u; ctx.shadowColor = '#051621';
    ctx.beginPath(); ctx.arc(x, y, 4 * u, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ax + (right ? -12 : 12) * u, by + fl.px * .35); ctx.lineTo(ax + (right ? -12 : 12) * u + (right ? -1 : 1) * 1, by + fl.px * .35); ctx.stroke(); ctx.restore();
    fl.lines.forEach((l, i) => T(l, ax, by + i * fl.px * 1.1, { size: fl.px, family: FAM.serif, weight: 600, align, color: '#f0f8ff', shadow: '#051621', shadowBlur: 6 * u, alpha: a }));
  };
  draw(it.label || nameOf(it, label), pinAt, shown(t, .45, dur));
  if (part === 'insulin' && it.label2) draw(it.label2, G.sugar[3].getWorldPosition(V()), shown(t, dur * .55, dur), true);
}

// ═════════════════════════ tissue · Tissue Cutaway (styles/tissue-cutaway) ═════════════════════════
// The demo's microscopy shot: a cut block of tissue on the grey-green cyclorama under a high, soft key; a row of cells on a wavy
// basement membrane, connective tissue in rose and gold bands with pale fibres, a red vessel with tumbling discs, gold fat deeper
// down; one small white label in the style's own place. layer: skin (layers of cells under a flat outer layer), lining (cells with
// beating cilia, the demo's own), joint (bone, cartilage and the fluid between). state: healthy, inflamed (the vessel widens and
// white cells leave it, the tissue swells and warms), wound (a gap through the outer layers under an amber scab), healing (the gap
// closes as new cells fill it), worn (a joint's cartilage thinned and rough). names: true labels the layers (or a list of names).
let TC = null;
function tissueScene() {
  if (TC) return TC;
  const rng = createRng('nasal-section'), range = (a, b) => lerp(a, b, rng());
  const studio = (key, fill, rim) => { const s = new THREE.Scene(); s.add(new THREE.HemisphereLight(0xfff9f1, 0xffcfcb, fill));
    add(s, new THREE.DirectionalLight(0xfff6e8, key), -4, 6, 4); add(s, new THREE.DirectionalLight(0xc9ffff, rim), 3, 4, -4); return s; };
  const pores = dataTex(256, (x, y) => { const l = 144 + noise2D(x * .14, y * .18) * 23 + noise2D(x * .64, y * .6) * 20 + range(-27, 27); return [l, l, l]; }); pores.repeat.set(2, 3);
  const profile = (rows, t) => { const k = min(rows.length - 2, Math.floor(t)), f = t - k;
    return rows[k].map((b, j) => { const a = rows[max(0, k - 1)][j], c = rows[k + 1][j], d = rows[min(k + 2, rows.length - 1)][j]; return b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); }); };
  const cyclorama = rows => { const map = dataTex(256, (i, j) => { const x = i / 255, y = 1 - j / 255, gr = noise2D(x * 13, y * 8, 51) * 3 + noise2D(x * 37, y * 24, 78) * 1.5 + noise2D(i, j, 92) * 1.7;
    const sample = row => profile(row, x * (row.length - 1)), top = sample(rows[0]), mid = sample(rows[1]), low = sample(rows[2]), v = clamp(y + .024 * noise2D(4 * x, 3 * y, 91));
    return profile([top, mid, low], 2 * v).map(c => c + gr); }, true); map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping; return map; };
  const scene = studio(2.273, 2.232, 1.83);
  scene.background = cyclorama([[[137, 160, 163], [165, 189, 187], [175, 196, 193], [142, 166, 166]], [[107, 129, 133], [138, 162, 162], [140, 166, 161], [101, 124, 126]], [[76, 91, 96], [90, 116, 117], [99, 123, 123], [77, 94, 99]]]);
  const material = (color, o = {}) => new THREE.MeshPhongMaterial({ color, ...o });
  const field = (p, m, n, geom = new THREE.SphereGeometry(1, 12, 8)) => { const c = add(p, new THREE.InstancedMesh(geom, m, n)); c.frustumCulled = false; return c; };
  const dummy = new THREE.Object3D();
  const place = (batch, i, pt, x, y = x, z = x, a = 0, b = 0, c = 0) => { dummy.position.copy(pt); dummy.scale.set(max(1e-7, x), max(1e-7, y), max(1e-7, z)); dummy.rotation.set(a, b, c); dummy.updateMatrix(); batch.setMatrixAt(i, dummy.matrix); };
  const ridge = (x, z = 0) => .31 + .214 * sin(.96 * x + .32 * z) + .126 * sin(1.81 * x - 1.13 * z) + .027 * sin(5.1 * x + z);
  // the cut connective tissue: rose and gold bands distorted along the grain, pale septa between them
  const fascia = dataTex(384, (x, y) => { const warp = 38 * noise2D(x * .012, y * .012, 28) + 13 * noise2D(x * .05, y * .036, 82), bands = noise2D(x * .014, (y + warp) * .046, 22);
    const st = noise2D(x * .34, y * .23, 54) * 15 + noise2D(x * 2, y * 2, 14) * 12, gold = smoothstep(.04, .28, bands), border = bell((bands - .09) / .116);
    return [254 + st, 210 + st + 38 * gold + 42 * border, 211 + st - 117 * gold + 51 * border]; }, true);
  fascia.repeat.set(2.53, 1.43);
  const stromaMat = material(0xffffff, { map: fascia, bumpMap: pores, bumpScale: .029, side: THREE.DoubleSide });
  const soft = { root: group(scene), joint: group(scene) };
  const R = soft.root;
  const stromaGeo = grid(112, 24, () => [0, 0, 0]);
  const stroma = mesh(R, stromaGeo, stromaMat);
  const membrane = tube(R, material('#FFF2DA', { shininess: 35 }), Array.from({ length: 81 }, (_, j) => { const x = j * .2 - 8; return [x, ridge(x) - .404, .038]; }), .04, 160);
  // cells: rounded columns with a broader top (a lining), or layers that flatten towards the surface (skin)
  const column = new THREE.SphereGeometry(1, 12, 12), vx = column.attributes.position;
  for (let i = 0; i < vx.count; i++) { const y = vx.getY(i), wd = 1 + .18 * y + .68 * y * y; vx.setX(i, vx.getX(i) * wd - .23 * sin(3 * y)); vx.setZ(i, vx.getZ(i) * wd); }
  column.computeVertexNormals();
  const cellSkin = material('#FFBEB5', { shininess: 23, specular: 0x40221f, bumpMap: pores, bumpScale: .004 });
  const NX = 84, NZ = 12, columns = field(R, cellSkin, NX * NZ * 3, column), nuclei = field(R, material('#B86A7D', { shininess: 25 }), NX * 3);
  const hairs = field(R, material('#FFE5D9', { shininess: 39 }), NX * NZ * 4, new THREE.CylinderGeometry(.28, 1, 1, 5));
  const keratin = field(R, material('#F6E6D2', { shininess: 30, specular: 0x302018 }), NX * NZ, new THREE.SphereGeometry(1, 10, 6));
  const cellsAt = []; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) cellsAt.push({ i, j, x: (i - 41.5) * .154 + range(-.014, .014), z: -j * .184, lean: .087 * sin(i * .89) + .053 * cos(i * 1.4), h: range(.351, .411), pale: rng() < .165, d: range(.017, .238), tint: [range(.86, 1.24), range(.84, 1.32)], ph: range(0, TAU) });
  const lobules = field(R, material('#FFEC65', { shininess: 19, specular: 0x684032 }), 420), lob = Array.from({ length: 420 }, () => ({ x: range(-6.2, 6.2), d: range(0, 1), z: range(-.067, -.025), sx: range(.14, .328), sy: range(.067, .194), a: range(-.59, .59) }));
  lob.forEach((l, i) => lobules.setColorAt(i, new THREE.Color().setRGB(1, range(.92, 1.16), range(.72, 1.63))));
  const fibre = material('#FFF3E4', { transparent: true, opacity: .73, depthWrite: false });
  for (let i = 0; i < 90; i++) { const x = range(-6, 5.64), depth = range(.706, 2.4), slope = range(-.315, .315), span = range(.5, 1.48);
    tube(R, fibre, Array.from({ length: 10 }, (_, j) => { const uu = j / 9, X = x + span * uu; return [X, ridge(X) - depth + slope * uu + .051 * sin(i + j * .682), .065 + .012 * sin(j)]; }), range(.004, .015), 16, 5); }
  const vesselPath = [[-7, -1.39, .47], [-4.15, -1.04, .498], [-2, -1.44, .546], [.24, -1.19, .588], [1.54, -.89, .53], [3.67, -1.25, .512], [6.96, -1.48, .461]];
  const vessel = new THREE.CatmullRomCurve3(vesselPath.map(a => V(...a)));
  const vInner = tube(R, material('#771E37', { side: THREE.BackSide, bumpMap: pores, bumpScale: .014 }), vesselPath, .295, 148, 28), vGlass = tube(R, shell('#BC314B', .175, .604), vesselPath, .304, 148, 36);
  const disc = UNIT.clone(), dp = disc.attributes.position; for (let i = 0; i < dp.count; i++) { const r2 = dp.getX(i) ** 2 + dp.getY(i) ** 2; dp.setZ(i, dp.getZ(i) * (.172 + .93 * r2)); } disc.computeVertexNormals();
  const blood = field(R, material('#DB3545', { specular: 0x762e29, shininess: 38 }), 40, disc);
  const whites = field(R, material('#EFE4F0', { shininess: 40, bumpMap: pores, bumpScale: .01 }), 14, sculpted(20, p => p.multiplyScalar(1 + .12 * fold(p, 4, 3))));
  const scab = mesh(R, lobe(48, .16, 23), material('#B8732F', { shininess: 18, bumpMap: pores, bumpScale: .03 }));
  // a joint: two bone ends capped with cartilage, the fluid between them
  const J = soft.joint, ivoryJ = material('#F1E3C6', { side: THREE.DoubleSide, bumpMap: pores, bumpScale: .05, shininess: 14, map: dataTex(128, (x, y) => { const v = 225 + 25 * noise2D(x * .2, y * .2, 4) - 40 * pow(.5 + .5 * noise2D(x * .5, y * .5, 9), 6); return [v, v * .97, v * .9]; }) });
  const cartM = material('#DCEBF0', { side: THREE.DoubleSide, shininess: 90, specular: 0x9fb6c0, bumpMap: pores, bumpScale: .006 }), chondro = material('#B9A5C6', { shininess: 30 });
  const boneLow = mesh(J, grid(96, 1, () => [0, 0, 0]), ivoryJ), boneHigh = mesh(J, grid(96, 1, () => [0, 0, 0]), ivoryJ);
  const cartLow = mesh(J, grid(96, 1, () => [0, 0, 0]), cartM), cartHigh = mesh(J, grid(96, 1, () => [0, 0, 0]), cartM);
  const fluid = mesh(J, grid(96, 1, () => [0, 0, 0]), shell('#C2EFED', .2, .5));
  const chondros = field(J, chondro, 220), cho = Array.from({ length: 220 }, () => ({ x: range(-6, 6), d: range(.15, .85), up: rng() < .5 }));
  const bits = field(J, cartM, 30);
  TC = { scene, R, J, ridge, stromaGeo, stroma, columns, nuclei, hairs, keratin, cellsAt, lobules, lob, vessel, vInner, vGlass, blood, whites, scab, place,
    boneLow, boneHigh, cartLow, cartHigh, fluid, chondros, cho, bits, cellSkin, membrane, cam: new THREE.PerspectiveCamera(29, 1, .025, 100) };
  return TC;
}
function drawTissue(ctx, w, h, t, it, out) {
  const X = tissueScene(), u = min(w, h) / 1080 * (it.ts || 1), T = writer(ctx, out), sf = safeOf(it, w, h), Pt = tall(w, h), dur = it.dur || 4, k = clamp(t / dur);
  const layer = ['lining', 'joint'].includes(it.layer) ? it.layer : 'skin';
  const state = ['inflamed', 'wound', 'healing', 'worn'].includes(it.state) ? it.state : 'healthy';
  const { ridge, place } = X;
  X.R.visible = layer !== 'joint'; X.J.visible = layer === 'joint';
  const labelsAt = [];   // [name key, world point]
  if (layer !== 'joint') {
    const inflame = state === 'inflamed' ? ease(clamp(t / (dur * .6))) : 0, swell = 1 + .08 * inflame;
    const heal = state === 'healing' ? ease(clamp((t - .3) / (dur * .85))) : 0, gapW = state === 'wound' ? 1.05 : state === 'healing' ? 1.05 * (1 - heal) : 0;
    const gapAt = x => gapW > 0 ? smoothstep(gapW, gapW * .55, abs(x)) : 0;   // 1 inside the cut
    const skin = layer === 'skin', fatTop = skin ? 2.5 : .62, fatBot = skin ? 4.6 : 4.16;
    X.stromaGeo.update((uu, v) => { const x = uu * 16 - 8, cut = gapAt(x); return [x, (ridge(x) - .374 - 6 * v) * swell - cut * .6 * max(0, 1 - v * 4), -.067]; });
    X.stroma.material.color.setRGB(1, 1 - .12 * inflame, 1 - .16 * inflame);
    // the cells: a lining's columns with cilia, or skin's layers flattening upward, with a keratin layer on top
    let n = 0, nn = 0, hh = 0, kk = 0;
    const m = X.hairs.instanceMatrix.array;
    for (const c of X.cellsAt) {
      const y0 = ridge(c.x, c.z) * swell, cut = gapAt(c.x), grow = state === 'healing' ? smoothstep(.2, 1, heal * 1.4 - abs(c.x) / gapW * .5) : 1;
      const rows = skin ? 3 : 1;
      for (let r = 0; r < rows; r++) {
        if (n >= X.columns.count) break;
        const hgt = skin ? c.h * (r === 0 ? .55 : r === 1 ? .38 : .22) : c.h, base = skin ? y0 - .394 + [0, .5, .82][r] * .9 : y0 - .394;
        const flat = skin ? [1, 1.25, 1.6][r] : 1, s = cut > .5 ? 0 : 1;
        const sz = (gapW > 0 && abs(c.x) < gapW ? grow : 1) * s;
        place(X.columns, n, V(c.x + (skin ? (r % 2) * .07 : 0), base + hgt, c.z), (c.pale ? .115 : .102) * flat * sz, hgt * sz, .12 * flat * sz, 0, 0, skin ? 0 : c.lean);
        X.columns.setColorAt(n, new THREE.Color().setRGB(1, (c.pale ? 1.54 : c.tint[0]) * (1 - .1 * inflame), (c.pale ? 1.49 : c.tint[1]) * (1 - .14 * inflame)));
        if (c.j === 0 && nn < X.nuclei.count) { place(X.nuclei, nn, V(c.x + (skin ? (r % 2) * .07 : c.d * c.lean), base + hgt * (skin ? 1 : 1) - (skin ? 0 : c.d), .098), .04 * flat * sz, (skin ? .05 : .08) * sz, .035 * sz, 0, 0, c.lean); nn++; }
        n++;
      }
      if (skin && kk < X.keratin.count) { const s = cut > .5 ? 0 : 1; place(X.keratin, kk++, V(c.x + .03, y0 + .53, c.z), .11 * s, .022 * s, .11 * s, 0, 0, .05 * sin(c.ph)); }
      if (!skin) for (let q = 0; q < 4 && hh < X.hairs.count; q++, hh++) {
        const base = y0 + 2 * c.h - .436, len = .2, rr = .007, a = .214 + .434 * sin(c.x * 5.4 + c.z * 2.77 + q - 7.6 * t), cc = cos(a), sn = sin(a), kx = 16 * hh, x = c.x - .28 * c.lean + (q - 1.5) * .03;
        m[kx] = rr * cc; m[kx + 1] = -rr * sn; m[kx + 2] = 0; m[kx + 3] = 0; m[kx + 4] = len * sn; m[kx + 5] = len * cc; m[kx + 6] = 0; m[kx + 7] = 0; m[kx + 8] = 0; m[kx + 9] = 0; m[kx + 10] = rr; m[kx + 11] = 0;
        m[kx + 12] = x + len * sn * .5; m[kx + 13] = base + len * cc * .5; m[kx + 14] = c.z; m[kx + 15] = 1;
      }
    }
    for (; n < X.columns.count; n++) place(X.columns, n, V(), 0); for (; nn < X.nuclei.count; nn++) place(X.nuclei, nn, V(), 0); for (; kk < X.keratin.count; kk++) place(X.keratin, kk, V(), 0);
    for (; hh < X.hairs.count; hh++) { const kx = 16 * hh; for (let q = 0; q < 16; q++) m[kx + q] = 0; m[kx + 15] = 1; }
    X.columns.instanceMatrix.needsUpdate = X.nuclei.instanceMatrix.needsUpdate = X.keratin.instanceMatrix.needsUpdate = X.hairs.instanceMatrix.needsUpdate = true;
    if (X.columns.instanceColor) X.columns.instanceColor.needsUpdate = true;
    X.lob.forEach((l, i) => place(X.lobules, i, V(l.x, (ridge(l.x) - lerp(fatTop, fatBot, l.d)) * swell, l.z), l.sx, l.sy, .079, 0, 0, l.a)); X.lobules.instanceMatrix.needsUpdate = true;
    // the vessel: wider and brighter when inflamed, white cells leaving it upward
    const vr = 1 + .45 * inflame; X.vInner.scale.set(1, 1, 1); X.vInner.material.color.set(inflame ? '#9A2340' : '#771E37');
    for (let i = 0; i < X.blood.count; i++) { const q = (i / X.blood.count + t * (.044 + .03 * inflame)) % 1, p = X.vessel.getPointAt(q); p.y = p.y * swell + .069 * sin(i * 65 + q * 31) * vr; p.z += .073 * cos(i * 27);
      const s = .147 + .014 * cos(i * 23); place(X.blood, i, p, s, s, s, .91 * sin(i * 71 + 1.64 * t), .74 * cos(i * 41 + t), i); }
    X.blood.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < X.whites.count; i++) { const leave = inflame * clamp((t / dur) * 1.6 - i * .06), q = (i + .5) / X.whites.count, p = X.vessel.getPointAt(.15 + .7 * q);
      p.y = p.y * swell + leave * (1.1 + .35 * sin(i * 3)); p.x += .2 * sin(i * 5) * leave; place(X.whites, i, p, state === 'inflamed' ? .16 : 0); }
    X.whites.instanceMatrix.needsUpdate = true;
    X.scab.visible = gapW > .02; X.scab.position.set(0, ridge(0) + .32, .05); X.scab.scale.set(gapW * .95, .3, .3);
    const yTop = ridge(-3.2) * swell;
    if (skin) labelsAt.push(['epidermis', V(-3.2, yTop + .1, .1)], ['dermis', V(-3.2, (ridge(-3.2) - 1.4) * swell, .1)], ['fat', V(-3.2, (ridge(-3.2) - 3.2) * swell, .1)]);
    else labelsAt.push(['lining', V(-3.2, yTop + .1, .1)], ['dermis', V(-3.2, (ridge(-3.2) - 1.5) * swell, .1)]);
    labelsAt.main = state === 'wound' || state === 'healing' ? V(0, ridge(0) + .3, .1) : state === 'inflamed' ? X.vessel.getPointAt(.5) : V(.4, ridge(.4) + .2, .1);
  } else {
    const worn = state === 'worn' ? ease(clamp(t / (dur * .7))) : 0, open = .55 + .08 * sin(t * 1.3);
    const surf = x => .18 * sin(.4 * x) + .05 * sin(1.3 * x), thick = x => .55 * (1 - worn * .75 * smoothstep(-1, 2.5, x)) + worn * .08 * noise2D(x * 4, 1, 7);
    const yl = x => surf(x) - open / 2, yh = x => surf(x) + open / 2;
    X.boneLow.geometry.update((uu, v) => { const x = uu * 14 - 7; return [x, lerp(yl(x) - thick(x), -6, v), 0]; });
    X.cartLow.geometry.update((uu, v) => { const x = uu * 14 - 7; return [x, lerp(yl(x), yl(x) - thick(x), v), .01]; });
    X.cartHigh.geometry.update((uu, v) => { const x = uu * 14 - 7; return [x, lerp(yh(x), yh(x) + .55, v), .01]; });
    X.boneHigh.geometry.update((uu, v) => { const x = uu * 14 - 7; return [x, lerp(yh(x) + .55, 6, v), 0]; });
    X.fluid.geometry.update((uu, v) => { const x = uu * 14 - 7; return [x, lerp(yl(x), yh(x), v), .02]; });
    X.cho.forEach((c, i) => { const y = c.up ? yh(c.x) + .55 * c.d : yl(c.x) - thick(c.x) * c.d; place(X.chondros, i, V(c.x, y, .04), .05, .035, .03); }); X.chondros.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < X.bits.count; i++) { const x = 1 + (i % 10) * .3, s = worn * (.03 + .03 * ((i * 7) % 3)); place(X.bits, i, V(x + .1 * sin(t + i), yl(x) + .12 + .3 * ((i * 13) % 7) / 7 + .05 * sin(t * 1.4 + i), .1), s); }
    X.bits.instanceMatrix.needsUpdate = true;
    labelsAt.push(['bone', V(-3, -2, .1)], ['cartilage', V(-3, yl(-3) - .2, .1)], ['fluid', V(-3, surf(-3), .1)]);
    labelsAt.main = worn ? V(1.8, yl(1.8) - .1, .1) : V(0, yl(0) - .2, .1);
  }
  // the lens: across the cut face, drifting right and down a little
  const cam = X.cam; cam.aspect = w / h; cam.fov = 29;
  const span = (Pt ? 6.4 : 5.2) * (layer === 'joint' ? 1.1 : 1), target = V(lerp(-.6, .6, ease(k)), layer === 'joint' ? 0 : lerp(-.6, -.9, ease(k)), -.1);
  const d = span / (2 * Math.tan(cam.fov * PI / 360)) / min(1, cam.aspect) * (Pt ? 1 : .9), yaw = lerp(-.28, .12, k), pitch = lerp(.16, .06, k);
  cam.position.copy(target).add(V(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)).multiplyScalar(d)); cam.lookAt(target); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  plate(ctx, X.scene, cam, w, h);
  // the style's soft vignette
  ctx.save(); ctx.scale(w, h); const shade = ctx.createRadialGradient(.5, .49, .21, .5, .49, .694); shade.addColorStop(0, 'rgba(11,15,18,0)'); shade.addColorStop(1, 'rgba(28,20,23,.12)'); ctx.fillStyle = shade; ctx.fillRect(0, 0, 1, 1); ctx.restore();
  if (state === 'inflamed') { const [vx, vy] = screen(labelsAt.main, cam, w, h), g = ctx.createRadialGradient(vx, vy, 0, vx, vy, max(w, h) * .45); g.addColorStop(0, `rgba(255,90,60,${.22 * ease(k * 1.5)})`); g.addColorStop(1, 'rgba(255,90,60,0)');
    ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.restore(); }
  // labels: the main one, small and white, low on the left (the style's place), and the layers' names if asked for
  const a = shown(t, .4, dur), size = (Pt ? 50 : 44) * u;
  const main = it.label || nameOf(it, state === 'healthy' || state === 'worn' ? (layer === 'joint' ? (state === 'worn' ? 'cartilage' : 'cartilage') : layer === 'skin' ? 'epidermis' : 'lining') : state === 'healing' ? 'wound' : state);
  const mainA = it.names && !it.label && (state === 'healthy') ? 0 : a;
  const fl = lines(ctx, main, sf.w * .8, size * 1.25, 2, FAM.sans, 700), my = sf.b - fl.px * (fl.lines.length - .3);
  const [mx, my2] = screen(labelsAt.main, cam, w, h);
  leader(ctx, [[sf.l + 30 * u, my - fl.px * 1.05], [sf.l + 30 * u, my2 + (my - my2) * .5], [mx, my2]], u, { dark: 'rgba(22,21,22,.7)', light: '#fff', dot: '#fff', alpha: mainA });
  fl.lines.forEach((l, i) => T(l, sf.l + 4 * u, my + i * fl.px * 1.1, { size: fl.px, weight: 700, color: '#FFFFFF', shadow: 'rgba(22,21,22,.92)', shadowBlur: 8 * u, stroke: 'rgba(22,21,22,.55)', strokeWidth: 3 * u, track: .02, alpha: mainA }));
  if (it.names) {
    const names = Array.isArray(it.names) ? it.names : labelsAt.map(([kk]) => nameOf(it, kk));
    labelsAt.forEach(([kk, wp], i) => { if (!names[i]) return; const [x, y] = screen(wp, cam, w, h), na = shown(t, .7 + i * .3, dur), lx = sf.r - 6 * u;
      const tw = T(names[i], lx, y, { size, weight: 700, align: 'right', baseline: 'middle', color: '#FFFFFF', shadow: 'rgba(22,21,22,.92)', shadowBlur: 8 * u, stroke: 'rgba(22,21,22,.55)', strokeWidth: 3 * u, alpha: na, maxWidth: sf.w * .46 }).width;
      leader(ctx, [[lx - tw - 14 * u, y], [x + 40 * u, y]], u * .8, { dark: 'rgba(22,21,22,.6)', light: '#fff', dot: '#fff', alpha: na }); });
  }
}

// ═════════════════════════ procedure · Clinical Procedure (styles/clinical-procedure) ═════════════════════════
// The demo's operating field: a teal woven drape under an operating lamp offset from the lens, cream gloves' palette, polished
// steel catching softbox reflections, the turquoise clamp; white stage titles over a shaded margin, a small mint line with the
// procedure's name in spaced capitals, and the mint rail that fills step by step. Each step shows one instrument doing its part,
// with no blood: steps [{text, tool}] (or strings, the tool found from the words), title, at (each step's start, on the video's clock).
// tools: syringe, tube (a sample tube filling), scanner, stethoscope, scope, scalpel (a dotted line, no cut shown), suture, bandage,
// pill, cuff (a pressure cuff filling and letting air out), ecg, xray, drip, wash, clamp.
const TOOL_WORDS = [
  ['cuff', /\b(cuff|blood pressure|bp)\b|ब्लड प्रेशर|बीपी/i], ['tube', /\b(blood test|sample|blood draw|lab|sugar test|test tube)\b|ब्लड टेस्ट|खून की जांच|शुगर टेस्ट|सैंपल/i],
  ['syringe', /\b(inject|injection|vaccine|vaccinat|jab|shot|insulin shot)\w*|इंजेक्शन|टीका|वैक्सीन/i], ['scanner', /\b(scan|mri|ct|ultrasound|sonograph)\w*|स्कैन|एमआरआई|अल्ट्रासाउंड/i],
  ['xray', /x-?ray|एक्स-?रे/i], ['ecg', /\b(ecg|ekg|heart trace|electrocardio)\w*|ईसीजी/i], ['stethoscope', /\b(stethoscope|listen|auscultat)\w*|स्टेथोस्कोप/i],
  ['scope', /\b(endoscop|colonoscop|camera|scope)\w*|एंडोस्कोपी/i], ['suture', /\b(stitch|suture|close|closing)\w*|टांके|सिलाई/i],
  ['scalpel', /\b(incision|cut|surgery|operat|open)\w*|ऑपरेशन|सर्जरी|चीरा/i], ['bandage', /\b(bandage|dressing|cover|plaster)\w*|पट्टी|बैंडेज/i],
  ['pill', /\b(pill|tablet|capsule|medicine|medication|dose)\w*|दवा|गोली|टैबलेट/i], ['drip', /\b(drip|iv|saline|infusion)\b|ड्रिप|ग्लूकोज़ चढ़/i],
  ['wash', /\b(wash|clean|rinse|water|soap)\w*|धो|साफ|पानी/i], ['clamp', /\b(clamp)\w*/i]];
const toolFor = s => (TOOL_WORDS.find(([, re]) => re.test(s)) || ['tube'])[0];
let PR = null;
function procedureScene() {
  if (PR) return PR;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 70);
  const key = new THREE.DirectionalLight(0xfff3ea, 2.52); key.target.position.set(0, 0, 0); key.position.set(-5.7, 1.1, 9); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: .5, far: 26 }); key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = .009; key.shadow.bias = -.00014; key.shadow.radius = 2.5;
  const edge = new THREE.DirectionalLight(0xb8e9ff, 2.65); edge.position.set(5, 3.5, -1.4);
  const fill = new THREE.DirectionalLight(0xc6eaff, .64); fill.position.set(2, -5, 3);
  const bounce = new THREE.HemisphereLight(0xfff6f1, 0xf09b87, 1.03); bounce.position.set(0, 0, 1);
  scene.add(key, key.target, edge, fill, bounce);
  const studio = new Uint8Array(128 * 64 * 4);
  for (let i = 0; i < 128 * 64; i++) { const x = i % 128, y = Math.floor(i / 128), v = (y > 41 && y < 51) || (x % 32 < 5 && y > 12) ? 255 : y < 28 ? 36 : 12; studio.set([v * .84, v * .94, v, 255], 4 * i); }
  const env = new THREE.DataTexture(studio, 128, 64); env.mapping = THREE.EquirectangularReflectionMapping; env.needsUpdate = true;
  const M = (color, roughness = .6, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const grainT = (seed, weave) => { const r = createRng(seed); const t = dataTex(256, (x, y) => { const n = weave ? 204 + 14 * cos(PI * x) + 9 * cos(PI * y) + r() * 28 : 227 + noise2D(x / 14, y / 14, seed) * 14 + r() * 18; return [n, n, n]; }); t.repeat.set(weave ? 5 : 2, weave ? 5 : 2); return t; };
  const pores = grainT(11, false), weave = grainT(29, true);
  const mat = { skin: M(0xe7a07b, .66, { map: pores }), drape: M(0x1a505f, .95, { map: weave }), seam: M(0x2b7078, .89), glove: M(0xfffbf4, .52), steel: M(0xe0edf6, .19, { metalness: .83, envMap: env, envMapIntensity: 1.72 }),
    satin: M(0x8da6ba, .33, { metalness: .76, envMap: env }), clamp: M(0x35c7cd, .29), latch: M(0x147e8b, .36), polymer: M(0xf3f1eb, .45), rubber: M(0x2b2f36, .7), thread: M(0x382f43, .55),
    lid: M(0x773831, .7), mint: M(0x91efe0, .4, { emissive: 0x3fbfae, emissiveIntensity: .9 }), linen: M(0xaaceca, .93, { map: weave }), fabric: M(0x2b4a52, .9, { map: weave }),
    sample: M(0x7a1220, .35), fluid: M(0xcfe7ef, .2, { transparent: true, opacity: .55 }), dark: M(0x1d2226, .5), lamp: M(0xffffff, .3, { emissive: 0xeafcff, emissiveIntensity: 2 }),
    panel: M(0xcfe8f0, .5, { emissive: 0x9fd0de, emissiveIntensity: .9 }), film: M(0x0f1c22, .6), ribs: M(0xf2f7f6, .5, { emissive: 0xdfeceb, emissiveIntensity: .6 }), pad: M(0xfff7ee, .9), strip: M(0xe8c9a4, .7) };
  const glass = shell('#D4F7FF', .12, .96), water = shell('#D2F8F7', .25, 1.08);
  const cast = o => { o.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return o; };
  // the drape: a woven teal cloth with soft folds, filling the field
  const cloth = mesh(scene, grid(120, 120, (uu, v) => { const x = (uu - .5) * 24, y = (v - .5) * 30; return [x, y, .14 * sin(x * .9 + 1.3 * sin(y * .4)) + .09 * sin(y * 1.3 + x * .3) + .05 * sin(x * 3.1 + y * 2.3)]; }), mat.drape);
  cloth.receiveShadow = true;
  const patch = () => { const g = new THREE.Group(); const p = mesh(g, new THREE.BoxGeometry(5.2, 3.6, .3, 20, 14, 1), mat.skin, 0, 0, .16); p.receiveShadow = true;
    const pos = p.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); if (pos.getZ(i) > 0) pos.setZ(i, pos.getZ(i) + .25 * (1 - (x / 2.6) ** 2) * (1 - (y / 1.8) ** 2)); }
    p.geometry.computeVertexNormals(); for (const s of [-1, 1]) tube(g, mat.seam, [[-2.7, s * 1.9, .2], [2.7, s * 1.9, .2]], .05, 8, 6); return g; };
  const lathe = (p, m, pts, segs = 64) => mesh(p, new THREE.LatheGeometry(pts.map(a => new THREE.Vector2(...a)), segs), m);
  const T = {};
  T.syringe = () => { const g = new THREE.Group(), body = group(g); body.rotation.z = PI / 2;
    lathe(body, glass, [[0, -1.3], [.3, -1.3], [.3, 1.2], [.34, 1.24], [.34, 1.3], [0, 1.3]]); const liquid = lathe(body, mat.fluid, [[0, -1.25], [.27, -1.25], [.27, 1], [0, 1]]);
    lathe(body, mat.clamp, [[0, -1.3], [.14, -1.3], [.1, -1.55], [0, -1.55]]); mesh(body, new THREE.CylinderGeometry(.018, .018, 1.1, 8), mat.steel, 0, -2.05, 0);
    const plunger = group(body); mesh(plunger, new THREE.CylinderGeometry(.27, .27, .16, 32), mat.rubber); mesh(plunger, new THREE.BoxGeometry(.12, 1.7, .3), mat.polymer, 0, .9, 0); mesh(plunger, new THREE.CylinderGeometry(.42, .42, .06, 32), mat.polymer, 0, 1.78, 0);
    return { g: cast(g), act: k => { const y = lerp(.9, -1.05, ease(k)); plunger.position.y = y; liquid.scale.y = clamp((y + 1.25) / 2.25, .02, 1); liquid.position.y = -1.25 * (1 - liquid.scale.y); } }; };
  T.tube = () => { const g = new THREE.Group(), b = group(g); b.rotation.z = PI / 2 - .25;
    lathe(b, glass, [[0, -1.1], [.2, -1.05], [.24, -.9], [.24, 1.0], [0, 1.0]]); const fillM = mesh(b, new THREE.CylinderGeometry(.21, .21, 1, 32), mat.sample); mesh(b, new THREE.CylinderGeometry(.28, .28, .5, 32), new THREE.MeshStandardMaterial({ color: 0x7b4fa0, roughness: .4 }), 0, 1.2, 0);
    mesh(b, new THREE.BoxGeometry(.3, 1.2, .01), mat.pad, 0, .1, .245);
    return { g: cast(g), act: k => { const f = .05 + .8 * ease(k); fillM.scale.y = f * 1.9; fillM.position.y = -1 + f * .95; } }; };
  T.scanner = () => { const g = new THREE.Group(); const ring = mesh(g, new THREE.TorusGeometry(2.3, .62, 24, 96), mat.polymer, 0, 1.4, 1.6); ring.rotation.x = PI / 2 - .25;
    const inner = mesh(g, new THREE.TorusGeometry(1.72, .05, 8, 96), mat.mint, 0, 1.4, 1.6); inner.rotation.copy(ring.rotation);
    const table = group(g); mesh(table, new THREE.BoxGeometry(1.6, 6, .3), mat.polymer, 0, 0, .3); mesh(table, new THREE.BoxGeometry(1.3, 4.2, .45), mat.linen, 0, -.6, .65); oval(table, mat.pad, 0, 2.2, .7, .5, .35, .25);
    return { g: cast(g), act: (k, t) => { table.position.y = lerp(-4.2, -.4, ease(k)); inner.rotation.z = t * 2; } }; };
  T.stethoscope = () => { const g = new THREE.Group(); g.add(patch());
    const head = group(g, .3, -.2, .55); mesh(head, new THREE.CylinderGeometry(.62, .62, .16, 48), mat.steel).rotation.x = PI / 2; mesh(head, new THREE.TorusGeometry(.62, .05, 10, 48), mat.satin);
    tube(g, mat.rubber, [[.3, -.2, .7], [1.4, .6, 1.4], [1.2, 2.2, 1.2], [.2, 3.1, .9], [-.4, 3.6, .7]], .07, 40, 10); tube(g, mat.steel, [[-.4, 3.6, .7], [-1.0, 4.4, .6], [-1.4, 4.9, .5]], .04, 12, 8); tube(g, mat.steel, [[-.4, 3.6, .7], [.2, 4.4, .6], [.5, 4.9, .5]], .04, 12, 8);
    const ring = mesh(g, new THREE.TorusGeometry(1, .03, 8, 64), mat.mint, .3, -.2, .5);
    return { g: cast(g), act: (k, t) => { const q = (t * .9) % 1; ring.scale.setScalar(.7 + 1.6 * q); ring.material.opacity = 1 - q; ring.material.transparent = true; } }; };
  T.scope = () => { const g = new THREE.Group(); const path = new THREE.CatmullRomCurve3([V(-3.5, -3.5, .4), V(-2, -1.5, .6), V(-.5, -1.8, .7), V(.6, -.2, .7), V(.2, 1.4, .8), V(1.2, 2.5, .9)]);
    mesh(g, new THREE.TubeGeometry(path, 120, .14, 12), mat.dark); const tip = group(g); mesh(tip, new THREE.CylinderGeometry(.16, .16, .4, 16), mat.steel).rotation.x = PI / 2; const glow = oval(tip, mat.lamp, 0, 0, .22, .08, .08, .04);
    mesh(g, new THREE.BoxGeometry(1.2, .7, 2.2), mat.satin, -3.8, -3.8, .5);
    return { g: cast(g), act: (k, t) => { const q = .55 + .45 * ease(k), p = path.getPointAt(q), d = path.getTangentAt(q); tip.position.copy(p); tip.quaternion.setFromUnitVectors(V(0, 0, 1), d); glow.scale.setScalar(.08 * (1 + .2 * sin(t * 9))); } }; };
  T.scalpel = () => { const g = new THREE.Group(); g.add(patch()); const dots = [];
    for (let i = 0; i < 16; i++) { const x = -2 + i * .27, d = mesh(g, new THREE.CylinderGeometry(.045, .045, .03, 12), mat.mint, x, .15 * sin(x), .47); d.rotation.x = PI / 2; dots.push(d); }
    const knife = group(g); mesh(knife, new THREE.BoxGeometry(2.4, .28, .08), mat.satin, 1.3, 0, 0); const blade = mesh(knife, new THREE.CylinderGeometry(.22, .02, .9, 3), mat.steel, -.25, 0, 0); blade.rotation.z = PI / 2; blade.scale.z = .2;
    knife.rotation.set(0, -.5, .5);
    return { g: cast(g), act: k => { const x = lerp(-2, 2.1, ease(k)); dots.forEach((d, i) => { d.visible = -2 + i * .27 < x; }); knife.position.set(x + .55, .15 * sin(x) + .35, 1.1); } }; };
  T.suture = () => { const g = new THREE.Group(); g.add(patch()); tube(g, mat.lid, Array.from({ length: 9 }, (_, i) => [-2 + i * .5, .05 * sin(i), .47]), .03, 40, 6); const st = [];
    for (let i = 0; i < 8; i++) { const x = -1.75 + i * .5, k = group(g, x, 0, .5); tube(k, mat.thread, [[-.03, -.22, -.02], [0, 0, .06], [.03, .22, -.02]], .025, 12, 6); oval(k, mat.thread, .03, .2, .02, .05, .035, .035); st.push(k); }
    const holder = group(g); for (const s of [-1, 1]) { const j = mesh(holder, new THREE.BoxGeometry(.1, 2.6, .12), mat.steel, s * .08, 1.4, .6); j.rotation.z = -s * .05; mesh(holder, new THREE.TorusGeometry(.26, .05, 10, 28), mat.steel, s * .3, 2.9, .6); }
    holder.rotation.set(.4, 0, -.5);
    return { g: cast(g), act: k => { const x = lerp(-1.9, 2, ease(k)); st.forEach((s, i) => { const p = clamp((x - (-1.75 + i * .5)) / .25 + .5); s.visible = p > 0; s.scale.setScalar(max(.01, p)); }); holder.position.set(x, -.2, .4); } }; };
  T.bandage = () => { const g = new THREE.Group(); g.add(patch()); const b = group(g); mesh(b, new THREE.BoxGeometry(3.4, 1.1, .05), mat.strip); mesh(b, new THREE.BoxGeometry(1.2, .8, .09), mat.pad, 0, 0, .03);
    for (let i = 0; i < 14; i++) for (const s of [-1, 1]) mesh(b, new THREE.CylinderGeometry(.025, .025, .06, 6), mat.lid, s * (1.0 + (i % 7) * .1), (Math.floor(i / 7) - .5) * .4, .03).rotation.x = PI / 2;
    return { g: cast(g), act: k => { const q = ease(clamp(k * 1.6)); b.position.set(0, 0, lerp(2.6, .5, q)); b.rotation.set(.5 * (1 - q), -.3 * (1 - q), .1); } }; };
  T.pill = () => { const g = new THREE.Group(); lathe(g, mat.polymer, [[0, 0], [1.3, 0], [1.5, .12], [1.62, .45], [1.5, .45], [1.3, .15], [0, .15]]).rotation.x = PI / 2; const caps = [];
    for (let i = 0; i < 5; i++) { const c = group(g); const geo = new THREE.CapsuleGeometry(.17, .45, 6, 16); mesh(c, geo, i % 2 ? mat.polymer : new THREE.MeshStandardMaterial({ color: 0xe0b450, roughness: .35 })); caps.push({ c, x: -.7 + i * .35, y: .2 * sin(i * 2), a: i }); }
    return { g: cast(g), act: k => caps.forEach(({ c, x, y, a }) => { const q = ease(clamp(k * 1.6 - a * .12)); c.position.set(x, y, lerp(4, .35, q)); c.rotation.set(PI / 2 * q + a, a * .7, a); }) }; };
  T.cuff = () => { const g = new THREE.Group(); const arm = mesh(g, new THREE.CylinderGeometry(.8, .7, 7, 40), mat.skin, -.6, 0, .9); arm.rotation.z = PI / 2;
    const cuff = mesh(g, new THREE.CylinderGeometry(.95, .95, 2.4, 40, 1, true), mat.fabric, -.6, 0, .9); cuff.rotation.z = PI / 2; cuff.material.side = THREE.DoubleSide;
    tube(g, mat.rubber, [[.2, .9, 1.5], [1.2, 2.2, 1.2], [2.6, 2.6, .9]], .06, 30, 8); const mon = group(g, 3.2, 2.9, .8); mesh(mon, new THREE.BoxGeometry(1.8, 1.3, .5), mat.polymer); mesh(mon, new THREE.BoxGeometry(1.5, .9, .05), mat.film, 0, .05, .26);
    const bar = mesh(mon, new THREE.BoxGeometry(.18, 1, .04), mat.mint, -.5, 0, .3);
    return { g: cast(g), act: (k, t) => { const air = k < .45 ? ease(k / .45) : 1 - ease((k - .45) / .55); cuff.scale.set(1 + .14 * air, 1, 1 + .14 * air); bar.scale.y = .05 + .75 * air; bar.position.y = -.38 + .375 * bar.scale.y; } }; };
  T.ecg = () => { const g = new THREE.Group(); g.add(patch()); const pts = [[-1.4, .8], [1.4, .8], [-.6, -.9]];
    pts.forEach(([x, y], i) => { mesh(g, new THREE.CylinderGeometry(.32, .32, .05, 32), mat.pad, x, y, .5).rotation.x = PI / 2; oval(g, mat.steel, x, y, .56, .08, .08, .05);
      tube(g, new THREE.MeshStandardMaterial({ color: [0xd84b4b, 0xe8d25a, 0x4fae6a][i], roughness: .5 }), [[x, y, .58], [x * .5 + 1.5, y * .3 + 2, 1], [2.8, 3, .9]], .03, 30, 6); });
    const mon = group(g, 3.3, 3.2, .8); mesh(mon, new THREE.BoxGeometry(2.2, 1.4, .5), mat.polymer); const face = mesh(mon, new THREE.BoxGeometry(1.9, 1, .05), mat.film, 0, .05, .26);
    return { g: cast(g), face, act: () => {} }; };
  T.xray = () => { const g = new THREE.Group(); mesh(g, new THREE.BoxGeometry(4.6, 5.4, .3), mat.panel, 0, .4, .4); mesh(g, new THREE.BoxGeometry(4, 4.8, .05), mat.film, 0, .4, .58);
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) tube(g, mat.ribs, [[s * .12, 2 - i * .42, .62], [s * 1.0, 1.85 - i * .42, .62], [s * 1.55, 1.4 - i * .45, .62]], .06, 16, 6);
    tube(g, mat.ribs, [[0, 2.5, .62], [0, -1.7, .62]], .1, 8, 8);
    return { g: cast(g), act: (k) => { mat.panel.emissiveIntensity = .4 + .5 * ease(clamp(k * 2)); } }; };
  T.drip = () => { const g = new THREE.Group(); tube(g, mat.steel, [[2.2, -4, .3], [2.2, 4.5, .3]], .06, 4, 8); const bag = group(g, 1.2, 3.2, .9); mesh(bag, new THREE.BoxGeometry(1.5, 2.2, .5), glass); mesh(bag, new THREE.BoxGeometry(1.3, 1.6, .42), mat.fluid, 0, -.25, 0);
    const ch = group(g, 1.2, 1.5, .9); mesh(ch, new THREE.CylinderGeometry(.18, .18, .7, 20), glass); const drop = oval(ch, water, 0, .2, 0, .06, .09, .06);
    tube(g, mat.fluid, [[1.2, 1.1, .9], [1.0, -.5, 1], [-.8, -2, .6], [-2, -2.6, .5]], .04, 40, 6);
    return { g: cast(g), act: (k, t) => { const q = (t * 1.4) % 1; drop.position.y = .25 - .5 * q * q; drop.scale.setScalar(.06 * (q < .9 ? 1 : 0) + .001); } }; };
  T.wash = () => { const g = new THREE.Group(); g.add(patch()); const drops = Array.from({ length: 24 }, (_, i) => ({ o: oval(g, water, 0, 0, 0, .1, .1, .1), x: (i * .37) % 3.6 - 1.8, y: ((i * .61) % 2.4) - 1.2, at: (i * .137) % 1 }));
    return { g: cast(g), act: (k, t) => drops.forEach(d => { const q = clamp(((t * .5 + d.at) % 1) * 1.4); const land = q > .7 ? (q - .7) / .3 : 0; d.o.position.set(d.x, d.y, lerp(4, .48, min(1, q / .7))); d.o.scale.set(.09 * (1 + land), .09 * (1 + land), .09 * (1 - .6 * land)); }) }; };
  T.clamp = () => { const g = new THREE.Group(); tube(g, M(0xfff6e8, .45), [[-3, -1, .35], [0, 0, .45], [3, 1.2, .4]], .12, 40, 12); const clip = group(g, 0, 0, .6), jaw = group(clip);
    for (const part of [clip, jaw]) { const s = part === clip ? -1 : 1; mesh(part, new THREE.BoxGeometry(1.4, .11, .2), mat.clamp, .7, s * .12, 0); for (let j = 0; j < 12; j++) mesh(part, new THREE.BoxGeometry(.03, .05, .17), mat.clamp, .2 + .08 * j, s * .05, 0); }
    mesh(clip, new THREE.CylinderGeometry(.16, .16, .22, 24), mat.clamp).rotation.x = PI / 2; clip.rotation.z = PI / 2 + .3;
    return { g: cast(g), act: k => { jaw.rotation.z = .5 * (1 - ease(clamp(k * 1.5))); } }; };
  PR = { scene, cam, T, built: {}, mat };
  return PR;
}
function drawProcedure(ctx, w, h, t, it, out, abs) {
  const S = procedureScene(), u = min(w, h) / 1080 * (it.ts || 1), Tx = writer(ctx, out), sf = safeOf(it, w, h), P = tall(w, h), dur = it.dur || 5;
  const steps = (it.steps || []).map(s => typeof s === 'string' ? { text: s } : s).filter(s => s && (s.text || s.tool)).slice(0, 5);
  if (!steps.length) steps.push({ text: it.label || '', tool: it.tool || 'tube' });
  const n = steps.length, starts = steps.map((s, i) => it.at?.[i] != null ? it.at[i] - (abs || 0) : dur * i / n);
  const i = max(0, starts.findLastIndex(s => t >= s - .001)), st = starts[i], en = i + 1 < n ? starts[i + 1] : dur, k = clamp((t - st) / max(.3, en - st));
  // a step's tool: its own, else what its words name, else the last step's (a cuff stays on while it fills and lets air out)
  let tool = null;
  for (let j = 0; j <= i; j++) { const s = steps[j], own = s.tool && S.T[s.tool] ? s.tool : TOOL_WORDS.find(([, re]) => re.test(s.text || ''))?.[0]; if (own) tool = own; }
  if (!tool) tool = (TOOL_WORDS.find(([, re]) => re.test(`${it.title || ''} ${steps.map(s => s.text).join(' ')}`)) || ['tube'])[0];
  const tk = `${tool}`; if (!S.built[tk]) { S.built[tk] = S.T[tool](); S.scene.add(S.built[tk].g); }
  for (const [name, b] of Object.entries(S.built)) b.g.visible = name === tk;
  const b = S.built[tk], enter = ease(clamp((t - st) / .35)), leave = i + 1 < n ? 1 - ease(clamp((t - (en - .25)) / .25)) : 1;
  b.g.position.set(0, (1 - enter) * -1.5, 0); b.g.scale.setScalar(.92 + .08 * enter * leave); b.act(k, t);
  // the lens: from above, a slow push and a small orbit, the instrument a little under the middle for the title above it
  if (!b.size) { const bx = new THREE.Box3().setFromObject(b.g), sz = bx.getSize(V()); b.size = max(sz.x, sz.y * (P ? .75 : 1.3), 3); }
  const width = b.size * (P ? 1.0 : 2.1) * lerp(1.06, .96, ease(k)), height = width * h / w, distance = max(width, height) * 1.56;
  S.cam.aspect = w / h; S.cam.fov = 2 * Math.atan(.5 * height / distance) * 180 / PI;
  S.cam.rotation.set(-.32 - .1 * ease(k), .12 - .2 * ease(k), (P ? .06 : .1) - .08 * ease(k), 'YXZ');
  S.cam.position.copy(V(0, P ? 1.3 : b.size * .55, 0)).add(V(0, P ? -.9 : -.35, distance).applyQuaternion(S.cam.quaternion)); S.cam.updateProjectionMatrix(); S.cam.updateMatrixWorld();
  ctx.fillStyle = '#072A34'; ctx.fillRect(0, 0, w, h);
  plate(ctx, S.scene, S.cam, w, h, [THREE.NeutralToneMapping, 1.06]);
  if (tool === 'ecg' && b.face) {   // the trace on the monitor
    const c = b.face.getWorldPosition(V()), [cx, cy] = screen(c, S.cam, w, h), [ex] = screen(c.clone().add(V(.85, 0, 0)), S.cam, w, h), half = max(20 * u, ex - cx);
    ctx.save(); ctx.strokeStyle = '#91efe0'; ctx.lineWidth = 4 * u; ctx.shadowColor = '#91efe0'; ctx.shadowBlur = 10 * u; ctx.beginPath();
    for (let q = 0; q <= 80; q++) { const x = -1 + q / 40, ph = (x * 1.6 - t * 1.4) % 1, beat = ((ph % 1) + 1) % 1, y = beat > .4 && beat < .46 ? -1 : beat > .46 && beat < .5 ? .6 : .05 * sin(beat * 20);
      if (x * half / half > -1 + 2 * clamp(t / 1.2)) break; q ? ctx.lineTo(cx + x * half * .9, cy + y * half * .32) : ctx.moveTo(cx + x * half * .9, cy + y * half * .32); }
    ctx.stroke(); ctx.restore();
  }
  // shade behind the type, the mint line and name, the step's words, the rail
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, (P ? 975 : 850) * u); shade.addColorStop(0, 'rgba(2,22,32,.95)'); shade.addColorStop(.43, 'rgba(2,22,32,.74)'); shade.addColorStop(1, 'rgba(2,22,32,0)');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, w, h);
  const wash = ctx.createLinearGradient(0, 0, 0, h); for (const [q, v] of [[0, .31], [P ? .22 : .19, 0], [P ? .7 : .716, 0], [P ? .794 : .826, .5], [1, .7]]) wash.addColorStop(q, `rgba(2,29,39,${v})`);
  ctx.fillStyle = wash; ctx.fillRect(0, 0, w, h);
  const mint = '#91efe0', left = sf.l + 4 * u, y = sf.t + (P ? 40 : 30) * u, a = shown(t, .1, dur, .25);
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = mint; ctx.fillRect(left, y - 9 * u, 49 * u, 4 * u); ctx.restore();
  const head = `${it.title ? String(it.title).toUpperCase() + '    /    ' : ''}0${i + 1}`;
  Tx(head, left + 68 * u, y, { size: (P ? 29 : 25) * u, track: .12, color: mint, weight: 600, maxWidth: sf.w - 80 * u, alpha: a });
  const sa = a * ease(clamp((t - st) / .34)) * (i + 1 < n ? 1 - ease(clamp((t - (en - .2)) / .2)) : 1);
  const fl = lines(ctx, steps[i].text || '', sf.w - 16 * u, (P ? 94 : 72) * u, 2, FAM.sans, 800);
  fl.lines.forEach((l, j) => Tx(l, left, y + (P ? 103 : 81) * u + j * fl.px * 1.05 + 7 * u * (1 - ease(clamp((t - st) / .34))), { size: fl.px, weight: 800, track: -.02, color: '#ffffff', shadow: 'rgba(0,0,0,.5)', shadowBlur: 14 * u, alpha: sa }));
  const gap = 12 * u, total = sf.w - 8 * u - (n - 1) * gap;
  for (let j = 0; j < n; j++) { const x = left + j * (total / n + gap), ww = total / n, s0 = starts[j], e0 = j + 1 < n ? starts[j + 1] : dur;
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(222,246,245,.35)'; ctx.fillRect(x, sf.b - 13 * u, ww, 6 * u); ctx.fillStyle = mint; ctx.fillRect(x, sf.b - 13 * u, ww * clamp((t - s0) / max(.1, e0 - s0)), 6 * u); ctx.restore(); }
}

// ═════════════════════════ the kinds ═════════════════════════
const KINDS = { anatomy: drawAnatomy, bloodflow: drawBloodflow, cells: drawCells, cell: drawCell, tissue: drawTissue, procedure: drawProcedure };
export const MEDICAL_KINDS = Object.keys(KINDS);
const BASE = { anatomy: '#5d6776', bloodflow: '#101E50', cells: '#b9d8ef', cell: '#0e4141', tissue: '#7f9799', procedure: '#072A34' };
export function draw(ctx, w, h, t, it, abs) {
  const out = []; w = Math.round(w); h = Math.round(h);
  ctx.save();
  if (it.area) { ctx.fillStyle = BASE[it.kind]; ctx.fillRect(0, 0, w, h); }   // the room behind the speaker, round the part the scene keeps to
  if (it.area) { const [x0, y0, x1, y1] = it.area; ctx.translate(w * x0, h * y0); w = Math.round(w * (x1 - x0)); h = Math.round(h * (y1 - y0)); }
  // in a panel (a plate, a window, a card) the type is bigger than the panel's size alone would make it, so it reads on a phone
  if (!it.ts) it = { ...it, ts: it.ui ? clamp(it.ui * .75, 1, 1.6) : w < 1000 && h < 1500 && !it.area ? 1.3 : 1 };
  try { KINDS[it.kind](ctx, w, h, t, it, out, abs); } catch (e) { console.error(`medical B-roll ${it.kind}: ${e.stack || e}`); throw e; }
  ctx.restore();
  if (it.area) { const [x0, y0] = it.area, W0 = w / (it.area[2] - it.area[0]), H0 = h / (it.area[3] - it.area[1]); out.forEach(b => { b.x += W0 * x0; b.y += H0 * y0; }); }
  return out;
}
