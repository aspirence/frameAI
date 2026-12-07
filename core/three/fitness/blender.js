// A film handed to Blender: everything core/three/fitness/blender/render.py needs to draw the same frames with Cycles.
// A demo sets window.BLENDER = blenderHooks({ ... }) and core/three/fitness/blender/export.mjs reads it:
//   scene()   the set, the kit and the moving props as one GLB (base64), and the lights and the world (as three.js has them)
//   body()    the figure: its rest shape (carved), skin weights, clothing, crease shading, fibres and muscle regions
//   frame(t)  one frame: the skinning matrices, the camera, the muscles at work, where each prop and piece of kit is
//             (those not in the frame are left out), and the shot it belongs to
// Kit is what comes and goes with the shots but stands still within one (a bench, a cable tower): render.py draws it
// into each shot's plate. Props move every frame (a barbell, a cable, a machine's lever): it draws them with the figure.
// Blender does the rest: the same skinning (in numpy), the same clothing edges and muscle colours (in its shader nodes),
// lit by the same lights. Positions are three.js's (metres, y up); render.py turns them into Blender's (z up).
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MUSCLES } from './mannequin.js';
import { TONES } from './body.js';

/** A typed array as base64 (in chunks: a body is several megabytes). */
export function b64(a) {
  const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
const arr = a => ({ dtype: a.constructor.name.replace('Array', '').toLowerCase(), data: b64(a) });   // float32, uint32, uint16, uint8
const lin = c => [c.r, c.g, c.b];   // three.js keeps colours linear, as Blender wants them

/**
 * The set (every visible mesh in `set`, placed as it stands in the world; an instanced mesh becomes one mesh per
 * instance, keeping its colour), the props and the kit (each in its own frame, named prop_<name>, for render.py to
 * place frame by frame; a prop or kit inside another goes on its own, not as part of the other), as a GLB in base64.
 * A mesh's userData goes along (as glTF extras, which Blender keeps as custom properties): userData.cameraOnly = true
 * makes it a thing the camera sees but light passes through (render.py), for a ceiling that three.js's environment
 * light, unblocked, shines through.
 */
export async function sceneGLB(set, props = {}, kit = {}) {
  const root = new THREE.Group(), M = new THREE.Matrix4(), col = new THREE.Color();
  const own = { ...kit, ...props }, owned = new Set(Object.values(own));
  const inOwned = (o, stop = null) => { for (let p = o; p && p !== stop; p = p.parent) if (owned.has(p)) return true; return false; };
  set.updateMatrixWorld(true);
  for (const o of owned) o.updateWorldMatrix(true, true);
  let k = 0;
  set.traverse(o => {
    if (!o.isMesh || !o.visible || inOwned(o)) return;
    const place = (mesh, m) => { mesh.matrixAutoUpdate = false; mesh.matrix.copy(m); mesh.name = `set_${k++}_${o.name || o.type}`; mesh.userData = { ...o.userData }; root.add(mesh); };
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) {
        let mat = o.material;
        if (o.instanceColor) { mat = o.material.clone(); o.getColorAt(i, col); mat.color.multiply(col); }
        o.getMatrixAt(i, M);
        place(new THREE.Mesh(o.geometry, mat), new THREE.Matrix4().multiplyMatrices(o.matrixWorld, M));
      }
    } else place(new THREE.Mesh(o.geometry, o.material), o.matrixWorld);
  });
  for (const [name, o] of Object.entries(own)) {
    const g = new THREE.Group(); g.name = 'prop_' + name;
    const inv = new THREE.Matrix4().copy(o.matrixWorld).invert();
    o.traverse(c => {
      if (!c.isMesh || (c !== o && inOwned(c.parent, o)) || (c !== o && owned.has(c))) return;
      for (let p = c; p && p !== o; p = p.parent) if (!p.visible) return;   // hidden by design inside it (its own visibility is the frame's)
      const m = new THREE.Mesh(c.geometry, c.material); m.matrixAutoUpdate = false; m.matrix.multiplyMatrices(inv, c.matrixWorld);
      m.name = `${name}_${c.name || 'part'}`; m.userData = { ...c.userData }; for (const key of Object.keys(m.userData)) if (typeof m.userData[key] === 'function' || m.userData[key]?.isVector3) delete m.userData[key];
      g.add(m);
    });
    root.add(g);
  }
  const glb = await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: true });
  return b64(new Uint8Array(glb));
}

/** The lights, the environment's strength and the background, as three.js has them (render.py converts them). */
export function lightsOf(scene) {
  const L = [], v = () => new THREE.Vector3();
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isLight || !o.visible) return;
    const pos = o.getWorldPosition(v()).toArray(), base = { name: o.name, color: lin(o.color), intensity: o.intensity, pos };
    if (o.isSpotLight) L.push({ type: 'spot', ...base, target: o.target.getWorldPosition(v()).toArray(), angle: o.angle, penumbra: o.penumbra, decay: o.decay, distance: o.distance, shadow: o.castShadow });
    else if (o.isPointLight) L.push({ type: 'point', ...base, decay: o.decay, distance: o.distance, shadow: o.castShadow });
    else if (o.isDirectionalLight) L.push({ type: 'sun', ...base, target: o.target.getWorldPosition(v()).toArray(), shadow: o.castShadow });
    else if (o.isHemisphereLight) L.push({ type: 'hemi', ...base, ground: lin(o.groundColor) });
    else if (o.isAmbientLight) L.push({ type: 'ambient', ...base });
  });
  return {
    lights: L,
    environment: scene.environment ? scene.environmentIntensity ?? 1 : 0,
    background: scene.background?.isColor ? lin(scene.background) : [0, 0, 0],
  };
}

/**
 * The environment light as a panorama in Blender's own layout (float RGBA, rows from the bottom, the middle column
 * facing +x, a quarter of the way across facing +y): makeEnv() (default three.js's RoomEnvironment, which the demos
 * light with) drawn into a cube map from the origin, as PMREMGenerator.fromScene does, then unwrapped.
 */
export function envPanorama(renderer, makeEnv = () => new RoomEnvironment(), w = 512) {
  const env = makeEnv(), cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  const tm = renderer.toneMapping, before = renderer.getRenderTarget();
  renderer.toneMapping = THREE.NoToneMapping;
  new THREE.CubeCamera(.1, 100, cubeRT).update(renderer, env);
  const h = w / 2, out = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { cube: { value: cubeRT.texture } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform samplerCube cube; varying vec2 vUv;
      void main() {
        float phi = 3.14159265 - 6.28318531 * vUv.x, el = (vUv.y - .5) * 3.14159265;
        vec3 b = vec3(cos(el) * cos(phi), cos(el) * sin(phi), sin(el));   // the direction in Blender's axes (z up)
        gl_FragColor = vec4(textureCube(cube, vec3(b.x, b.z, -b.y)).rgb, 1.);
      }` }));
  const qs = new THREE.Scene(); qs.add(quad);
  renderer.setRenderTarget(out); renderer.render(qs, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1));
  const px = new Float32Array(w * h * 4); renderer.readRenderTargetPixels(out, 0, 0, w, h, px);
  renderer.setRenderTarget(before); renderer.toneMapping = tm;
  cubeRT.dispose(); out.dispose(); quad.geometry.dispose(); quad.material.dispose();
  if (!px.some(v => v > 0)) throw new Error('the panorama read back empty (no float render targets here?)');
  return { width: w, height: h, ...arr(px) };
}
/** envPanorama, or null where it can't be made (some software WebGL can't read float pixels): render.py then lights
 * the room with a soft grey from everywhere instead. */
export function envPanoramaOrNull(renderer, ...a) {
  try { return envPanorama(renderer, ...a); } catch (e) { console.warn('blender.js: no environment panorama:', e.message); return null; }
}

/** The figure (a loadBody body): what render.py builds its mesh and shader from. */
export function bodyData(fig) {
  const geo = fig.mesh.geometry, at = geo.attributes, u = fig.skin.userData, o = fig.opts;
  const color = c => lin(new THREE.Color(c));
  // the weights as floats (the GLB stores them as normalized integers; getComponent undoes that)
  const sw = at.skinWeight, weights = new Float32Array(sw.count * 4);
  for (let i = 0; i < sw.count; i++) for (let k = 0; k < 4; k++) weights[i * 4 + k] = sw.getComponent(i, k);
  return {
    count: at.position.count,
    position: arr(at.position.array), index: arr(geo.index.array),
    skinIndex: arr(new Uint16Array(at.skinIndex.array)), skinWeight: arr(weights),
    cloth: arr(fig.clothD), clothBand: arr(fig.clothBand), cavity: arr(at._cavity.array), fib: arr(at.aFib.array),
    maskIds: arr(fig.masks.ids), maskWts: arr(fig.masks.wts),
    bones: fig.mesh.skeleton.bones.length, muscles: MUSCLES,
    skin: color(o.skin || '#a9afb6'), clothColor: color(o.cloth || '#f07a1c'), highlight: color(o.highlight || '#ff4a1c'),
    // the real-looking person: their folder (export.mjs copies its files along) and colours
    ...(o.person ? { person: { dir: o.person, tone: TONES[o.skinTone], hair: o.hairColor || '#1c1410', wear: { ...(o.shoes ? { shoe: o.shoes } : {}), ...(o.socks ? { sock: o.socks } : {}) } } } : {}),
    // the shader's settings (body.js skinMaterial), so Blender's version can match it
    shade: { glow: u.uGlow.value, fiber: u.uFiber.value, fibStep: u.uFibStep.value, cavity: u.uCavity.value, clothRough: u.uClothRough.value, glowOver: u.uGlowOver.value },
  };
}

/** Whether o shows: it and everything it hangs from visible. */
const shows = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
/**
 * One frame, after the demo has posed everything for time t: per bone, the matrix taking a rest vertex to where it
 * is now in the world (three.js's skinning, with the figure's own placing folded in); the camera; the muscles at work;
 * and the world matrix of each prop (and piece of kit) that shows in it.
 */
export function frameData(fig, camera, props = {}, extra = {}) {
  fig.root.updateMatrixWorld(true); camera.updateMatrixWorld(true);
  for (const o of Object.values(props)) o.updateWorldMatrix(true, false);   // placed after the figure was posed: without this, they'd be a frame behind it
  const mesh = fig.mesh, sk = mesh.skeleton; sk.update();
  const out = new Float32Array(sk.bones.length * 16), M = new THREE.Matrix4();
  const W = new THREE.Matrix4().multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse);
  for (let i = 0; i < sk.bones.length; i++) { M.fromArray(sk.boneMatrices, i * 16).premultiply(W).multiply(mesh.bindMatrix); M.toArray(out, i * 16); }
  const st = fig.muscleState();
  return {
    bones: b64(out), camera: camera.matrixWorld.toArray(), fov: camera.fov, act: st.act, col: st.col,
    props: Object.fromEntries(Object.entries(props).filter(([, o]) => shows(o)).map(([k, o]) => [k, o.matrixWorld.toArray()])), ...extra,
  };
}

/**
 * window.BLENDER for a demo: set, the scene, the figure, the camera, the props (that move), the kit (that comes and goes
 * with the shots), update(t) that poses them, extra(t) (more for each frame: focus, and shot, the shot it belongs to:
 * a new shot is a cut, with its own still camera and plate the quick way), and tune: the film's adjustments to
 * Blender's look (render.py --tune; e.g. FILM.blender = { key: 1.6, env: .55 }).
 */
export function blenderHooks({ set, scene, fig, camera, renderer, props = {}, kit = {}, update, extra = () => ({}), tune = null }) {
  const all = { ...kit, ...props };
  return {
    scene: async () => ({ glb: await sceneGLB(set, props, kit), statics: Object.keys(kit), ...lightsOf(scene), env: scene.environment && renderer ? envPanoramaOrNull(renderer) : null, tune }),
    body: () => bodyData(fig),
    frame: t => { update(t); return frameData(fig, camera, all, extra(t)); },
  };
}
