// 9:16: the same film re-staged for a tall frame. The cast closes up (four or more stand in two rows), and every camera
// key is re-framed to fit the characters that key showed in 16:9, feet at about two-thirds of the frame's height.
import { kinds, height } from './engine/cast.js';
import { GROUND } from './engine/world.js';

export const FEET = .665;                 // where the feet stand, as a share of the frame's height
const FILL = .9, MAXH = .46, BACK = 170;  // the share of the width the cast fills; the tallest a character gets; how far back the back row stands

export function restage(shot, cast, v) {
  const Hu = v.H / v.u, Wu = v.W / v.u;   // the frame in world units at zoom 1 (1080 × 1920)
  const orig = shot.on, ids = Object.keys(orig).sort((a, b) => orig[a].x - orig[b].x);
  const K = id => kinds[orig[id].kind || cast[id].kind];
  const half = (id, size) => (K(id).w / 2 + 40) * size;          // half a character's width, with its arms
  const P = {};
  const pack = (row, f) => { let x = 0; row.forEach((id, i) => { if (i) x += Math.min(Math.abs(orig[id].x - orig[row[i - 1]].x), (half(row[i - 1], orig[row[i - 1]].size || 1) + half(id, orig[id].size || 1)) * f); P[id] = { x }; }); };
  if (ids.length >= 4) {      // a front row, and the others behind, in the gaps
    const front = ids.filter((_, i) => i % 2 === 0);
    pack(front, 1.02);
    ids.forEach((id, i) => { if (i % 2) { const l = P[ids[i - 1]], r = P[ids[i + 1]]; P[id] = { x: r ? (l.x + r.x) / 2 : l.x + half(ids[i - 1], 1), back: true }; } });
  } else pack(ids, .9);
  const mo = ids.reduce((s, id) => s + orig[id].x, 0) / ids.length, mp = ids.reduce((s, id) => s + P[id].x, 0) / ids.length;
  const on = {};
  for (const id of ids) {
    const o = orig[id], p = P[id];
    on[id] = { ...o, x: p.x - mp + mo, ...(p.back ? { y: GROUND - BACK, size: (o.size || 1) * .92, z: (o.z || 0) - 1 } : {}) };
  }
  const sizeOf = id => on[id].size || 1;
  // one camera key: the characters a 16:9 key [x, y, zoom] showed, fitted into the tall frame
  const seenBy = c => { const s = ids.filter(id => Math.abs(orig[id].x - c[0]) < 960 / c[2] - 60); return s.length ? s : ids; };
  const fit = (set) => {
    let l = Infinity, r = -Infinity, tall = 0;
    for (const id of set) {
      const o = on[id], w = half(id, sizeOf(id)); l = Math.min(l, o.x - w); r = Math.max(r, o.x + w);
      tall = Math.max(tall, height(o.kind || cast[id].kind) * sizeOf(id) + (GROUND - (o.y || GROUND)) + (o.float ? 70 : 0));
    }
    return { x: (l + r) / 2, z: Math.min(Wu * FILL / (r - l), MAXH * Hu / tall) };
  };
  const key = (x, z) => [x, GROUND - (FEET - .5) * Hu / z, z];
  const base = seenBy(shot.cam[0]), f0 = fit(base);
  const cam0 = key(f0.x, f0.z), z1 = f0.z * shot.cam[1][2] / shot.cam[0][2];
  const cam1 = key(f0.x + (shot.cam[1][0] - shot.cam[0][0]) * .3, z1);
  const beats = shot.beats.map(b => {
    if (!b.cam) return b;
    const set = seenBy(b.cam), same = set.length === base.length && set.every(id => base.includes(id)), f = fit(set);
    return { ...b, cam: key(same ? cam0[0] + (b.cam[0] - shot.cam[0][0]) * .25 : f.x, same ? f0.z * 1.12 : f.z) };
  });
  return { ...shot, on, cam: [cam0, cam1], beats };
}
