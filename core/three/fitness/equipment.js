// Gym kit for the training mannequin, built in code: hex dumbbells (and, later, benches and cable machines).
// Every piece is centred where a hand holds it, with its long axis along z, so it can be parented to a hand
// joint of the mannequin (mannequin.j.handL / handR) as it is.
import * as THREE from 'three';

const rubber = c => new THREE.MeshStandardMaterial({ color: c, roughness: .62, metalness: 0 });
const chrome = () => new THREE.MeshStandardMaterial({ color: '#c8ccd2', roughness: .26, metalness: .95 });

/**
 * A hex dumbbell. kg sets its size (2–40). head: the colour of the rubber heads; ring: an optional coloured band
 * on each head (an accent colour). Returns a group centred on the grip, axis along z.
 */
export function dumbbell({ kg = 8, head = '#18181b', ring = null } = {}) {
  const g = new THREE.Group();
  const R = .036 + Math.sqrt(kg) * .0085, Lh = .045 + kg * .0021, grip = .125;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.0128, .0128, grip + Lh * 1.6, 20), chrome());
  handle.rotation.x = Math.PI / 2; g.add(handle);
  const hm = rubber(head);
  for (const s of [1, -1]) {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(R, R, Lh, 6, 1), hm);
    h.rotation.x = Math.PI / 2; h.rotation.y = Math.PI / 6; h.position.z = s * (grip / 2 + Lh / 2); g.add(h);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .006, 20), chrome());
    cap.rotation.x = Math.PI / 2; cap.position.z = s * (grip / 2 + Lh + .002); g.add(cap);
    if (ring) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.004, R * 1.004, Lh * .16, 6, 1), rubber(ring));
      r.rotation.x = Math.PI / 2; r.rotation.y = Math.PI / 6; r.position.z = s * (grip / 2 + Lh * .5); g.add(r);
    }
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.radius = R;
  return g;
}
