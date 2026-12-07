// The dark gym: a wood-slat wall with a dumbbell rack, a black wall with a plate tree,
// downlights in the ceiling throwing warm pools, a rubber floor. Colours come from the film's settings
// (FILM.set in film.js), so "make it a blue gym" or "a white wall" is a change of settings, not of code.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { dumbbell } from '/core/three/fitness/equipment.js';

export function makeGym(scene, renderer, set, accent) {
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = set.ambient ?? .18;
  scene.background = new THREE.Color(set.bg || '#0c0c0d');
  scene.fog = new THREE.Fog(set.bg || '#0c0c0d', 7, 16);
  const G = new THREE.Group(); scene.add(G);
  const mat = (color, rough = .7, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  const WALL_Z = -2.25;

  // floor and ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), mat(set.floor || '#1c1c1e', .58));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; G.add(floor);
  floor.name = 'floor'; floor.userData.surface = 'rubber';   // Blender gives it a rubber floor's flecks (render.py)
  const CEIL = set.ceiling ?? 3.1;
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), mat(set.ceilingColor || '#1e1c1a', .9)); ceil.rotation.x = Math.PI / 2; ceil.position.y = CEIL; G.add(ceil);
  ceil.name = 'ceiling'; ceil.userData.cameraOnly = true;   // in Blender the room's light from above comes through it, as here

  // back wall: wood slats on the left, a black wall on the right
  const back = box(14, CEIL, .1, mat(set.wall || '#141416', .85)); back.position.set(0, CEIL / 2, WALL_Z - .06); back.receiveShadow = true; G.add(back);
  const slatW = .036, gap = .016, x0 = -4.2, x1 = set.woodTo ?? .05, n = Math.floor((x1 - x0) / (slatW + gap));
  const WOOD_TOP = set.woodTop ?? 2.4;   // the slats stop short of the ceiling: above them the wall is dark (the anatomy thumbnails sit there)
  const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(slatW, WOOD_TOP, .04), mat(set.wood || '#8b5a2b', .55), n);
  const M = new THREE.Matrix4(), col = new THREE.Color(), wood = new THREE.Color(set.wood || '#8b5a2b');
  for (let i = 0; i < n; i++) {
    M.makeTranslation(x0 + i * (slatW + gap), WOOD_TOP / 2, WALL_Z);
    slats.setMatrixAt(i, M);
    col.copy(wood).offsetHSL(0, 0, ((i * 7919) % 13) / 13 * .06 - .03); slats.setColorAt(i, col);
  }
  slats.receiveShadow = true; slats.name = 'slats'; slats.userData.surface = 'wood'; G.add(slats);
  const backing = box(x1 - x0 + .1, WOOD_TOP, .02, mat('#0d0907', .9)); backing.position.set((x0 + x1) / 2, WOOD_TOP / 2, WALL_Z - .03); G.add(backing);

  // dumbbell rack: a black frame, two tiers of hex dumbbells lying end on, lightest on the left, so the room shows
  // rows of hexagons (their chrome handles hidden behind the heads)
  const rackM = mat('#111113', .45, .6);
  const rack = new THREE.Group(); rack.position.set(set.rackX ?? -1.3, 0, WALL_Z + .32); G.add(rack);
  for (const [y, z, tilt, kg0] of [[.42, .1, .22, 14], [.74, -.08, .3, 2]]) {
    const rail = box(2.3, .03, .26, rackM); rail.position.set(0, y, z); rail.rotation.x = tilt; rail.castShadow = true; rack.add(rail);
    for (let i = 0; i < 12; i++) {
      const d = dumbbell({ kg: kg0 + i, ring: set.rackRing ?? null });
      d.rotation.x = tilt; d.position.set(-1.05 + i * .19, y + .015 + d.userData.radius, z); rack.add(d);
    }
  }
  for (const x of [-1.12, 1.12]) for (const z of [.18, -.16]) { const leg = box(.04, .8, .04, rackM); leg.position.set(x, .4, z); rack.add(leg); }

  // plate tree on the right
  const tree = new THREE.Group(); tree.position.set(set.treeX ?? 1.0, 0, WALL_Z + .3); G.add(tree);
  const post = box(.07, 1.3, .07, rackM); post.position.y = .65; tree.add(post);
  const plateM = mat('#303036', .4, .2), rimM = mat(accent || '#f07a1c', .45), hubM = mat('#b9bcc2', .28, .9);
  const counts = {};
  for (const [y, r] of [[.33, .225], [.33, .225], [.68, .2], [.68, .2], [1.0, .17]]) {
    const z = (counts[y] = (counts[y] ?? -1) + 1) * .055 + .07;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .045, 48), plateM); p.rotation.x = Math.PI / 2; p.position.set(0, y, z);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(r - .012, .014, 10, 64), plateM); lip.position.set(0, y, z + .012);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r * .72, .007, 8, 64), rimM); rim.position.set(0, y, z + .024);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .056, 24), hubM); hub.rotation.x = Math.PI / 2; hub.position.set(0, y, z + .004);
    for (const o of [p, lip, rim, hub]) { o.castShadow = true; tree.add(o); }
  }

  // lights: warm downlights in the ceiling for the room (the glowing discs are in shot); the figure has its own,
  // near white, so its grey stays grey: a key from above, in front on the camera's left (it models the body: lit
  // on one side, turning into shade on the other), a soft front light from the right, cool rims behind it
  const lightCol = new THREE.Color(set.light || '#ffe2bd'), figCol = new THREE.Color(set.figureLight || '#f3f5fa');
  const disc = new THREE.Mesh(new THREE.CircleGeometry(.055, 32), new THREE.MeshBasicMaterial({ color: '#fff6e8' }));
  for (const x of [-1.25, 0, 1.25]) for (const z of [-1.45, .6]) {
    const d = disc.clone(); d.rotation.x = Math.PI / 2; d.position.set(x, CEIL - .01, z); G.add(d);
  }
  const spot = (x, y, z, tx, ty, tz, inten, angle, pen, c = lightCol, shadow = false) => {
    const s = new THREE.SpotLight(c, inten, 0, angle, pen, 2); s.position.set(x, y, z); s.target.position.set(tx, ty, tz);
    G.add(s, s.target);
    if (shadow) { s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -.00015; s.shadow.radius = 6; s.shadow.camera.near = .5; s.shadow.camera.far = 9; }
    return s;
  };
  const key = spot(-1.3, CEIL - .05, 1.25, 0, 1.0, 0, set.key ?? 34, .6, .85, figCol, true); key.name = 'key';
  spot(-1.4, 3.0, -1.3, 0, 1.25, 0, set.rim ?? 34, .5, .9, new THREE.Color('#d6e4ff')).name = 'rim';
  spot(1.5, 3.0, -1.25, 0, 1.25, 0, set.rim ?? 34, .5, .9, new THREE.Color('#d6e4ff')).name = 'rim';
  for (const x of [-1.25, 0, 1.25]) spot(x, CEIL - .05, -1.45, x * 1.02, .4, WALL_Z + .1, set.wash ?? 34, .55, .7).name = 'wash';   // pools of light down the wall
  spot(0, CEIL - .05, .6, 0, 0, .3, set.pool ?? 12, .6, .9).name = 'pool';                                                       // the floor pool under the figure
  spot(tree.position.x + .3, CEIL - .05, -.6, tree.position.x, .6, tree.position.z, set.wash ?? 34, .32, .8).name = 'tree';         // the plate tree
  spot(1.1, 1.7, 3.3, 0, .85, 0, set.front ?? 9, .42, 1, figCol).name = 'front';                                                        // a soft front light: the whole figure lit, head to feet
  const fill = new THREE.HemisphereLight('#c9d6e8', '#1a120c', set.fill ?? .3); G.add(fill);

  return { group: G, key, wallZ: WALL_Z };
}

// The light photo studio: a seamless cyclorama (the floor curving up into the wall, no corner to see), one warm light
// grey, lit like a product shoot: a big soft key from the front left that models the muscles, a fill from the right,
// a rim from behind, and a wash keeping the wall even. FILM.set: look 'studio', and its colours (wall, floor) and
// lights (key, front, rim, wash, fill, ambient) if the defaults won't do.
export function makeStudio(scene, renderer, set, accent) {
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = set.ambient ?? .55;
  const wallC = new THREE.Color(set.studioWall || '#e4e0da');
  scene.background = wallC.clone(); scene.fog = null;
  const G = new THREE.Group(); scene.add(G);
  // the cyc: a profile in (z, y), floor → cove → wall, swept along x
  const WALL_Z = set.wallZ ?? -3.2, R = 1.4, X = 9, prof = [];
  for (let z = 7; z > WALL_Z + R; z -= .5) prof.push([z, 0]);
  for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI / 2; prof.push([WALL_Z + R - Math.sin(a) * R, R - Math.cos(a) * R]); }
  for (let y = R + .5; y <= 7; y += .5) prof.push([WALL_Z, y]);
  const nx = 2, pos = [], idx = [];
  for (const [z, y] of prof) for (let k = 0; k <= nx; k++) pos.push(-X + 2 * X * k / nx, y, z);
  for (let i = 0; i < prof.length - 1; i++) for (let k = 0; k < nx; k++) {
    const a = i * (nx + 1) + k, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const cyc = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: wallC, roughness: .92, metalness: 0, side: THREE.DoubleSide }));
  cyc.receiveShadow = true; cyc.name = 'cyclorama'; G.add(cyc);

  const white = new THREE.Color(set.studioLight || '#fffdfa');
  const spot = (name, p, tgt, inten, angle, pen, shadow = false, c = white) => {
    const s = new THREE.SpotLight(c, inten, 0, angle, pen, 2); s.position.set(...p); s.target.position.set(...tgt); s.name = name;
    G.add(s, s.target);
    if (shadow) { s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -.00015; s.shadow.radius = 9; s.shadow.camera.near = .5; s.shadow.camera.far = 12; }
    return s;
  };
  const key = spot('key', [-2.2, 3.4, 2.6], [0, .9, 0], set.key ?? 46, .62, 1, true);
  spot('front', [2.4, 1.9, 3.2], [0, .9, 0], set.front ?? 16, .6, 1);
  spot('rim', [1.8, 3.2, -1.9], [0, 1.1, 0], set.rim ?? 26, .55, .9, false, new THREE.Color('#f4f7ff'));
  spot('wash', [0, 4.2, 1.2], [0, .6, WALL_Z + .2], set.wash ?? 30, .9, 1);
  G.add(new THREE.HemisphereLight('#ffffff', '#cfc6bb', set.fill ?? .5));
  return { group: G, key, wallZ: WALL_Z };
}
