#!/usr/bin/env python3
"""Builds the training mannequins, core/assets/fitness/<sex>.glb, from MakeHuman's CC0 model files with Python and
numpy (and scipy) alone.

    sh core/three/fitness/tools/make_bodies.sh                        (fetches the model files, builds both bodies)
    sh core/three/fitness/tools/make_bodies.sh female --muscle .9 --shape buttocks/buttocks-volume-incr=.5
    sh core/three/fitness/tools/make_bodies.sh --blender ...          (the shape made in Blender with MPFB instead)

Per body:
  · MakeHuman's base mesh shaped by its macro targets (sex, age, muscle, weight, proportions, height and, for a woman,
    cup size and firmness: the sliders of MakeHuman and MPFB, mixed the same way), then by single parts' targets
    (SHAPES). Or, with --shaped, the shape as make_bodies_blender.py left it.
  · MakeHuman's skeleton (the rig "default_no_toes") fitted to that shape, with MakeHuman's skin weights: two bones in
    each upper arm and forearm, so a forearm can turn without pinching the wrist, and finger bones for a grip.
  · The helper geometry (eyeballs, teeth, tongue, joint markers) removed, no nipples, and in place of the head a
    mannequin's smooth egg on the neck (egg_head).
  · Two levels of Catmull-Clark subdivision, the skin weights carried through.
  · The upper trapezius' bulk (traps), which no MakeHuman target gives: the slope from the neck down to the shoulders.
  · The muscles (anatomy.py): each muscle a rounded mass meeting the next in a crease, stored as how far each vertex
    moves along its normal, kept apart from the shape so a film can ask for more or less definition (body.js carves it
    in), and the cavity shading measured to match.
  · A GLB with the mesh, its skin (four bones a vertex, once the bones no pose turns have given their weight to their
    parents: rigid_merge) and those per-vertex values. body.js draws the skin, the clothing and the muscles.
Every bone rests unrotated (its frame lines up with the world), so a pose is a rotation in plain body axes.
"""
import argparse, gzip, json, os, re, struct, sys
from collections import defaultdict
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from anatomy import carve, smooth

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
MACROS = ['gender', 'age', 'muscle', 'weight', 'proportions', 'height', 'cupsize', 'firmness']
# the builds: MakeHuman's macro sliders, 0..1 (0.5 is average; gender 0 = female, 1 = male; age 0.5 = 25 years)
BUILDS = {
    'female': dict(gender=0.0, age=0.5, muscle=1.0, weight=0.38, proportions=1.0, height=0.55, cupsize=0.9, firmness=0.9),
    'male': dict(gender=1.0, age=0.5, muscle=1.0, weight=0.46, proportions=1.0, height=0.6, cupsize=0.5, firmness=0.5),
}
RACE = {'asian': 0.33, 'caucasian': 0.34, 'african': 0.33}
RIG = 'default_no_toes'
# the bones body.js turns (and the pelvis, whose weights its regions read): every other bone rides on its parent, so
# its skin moves exactly as its parent's does and its weight can be its parent's (rigid_merge)
POSED = re.compile(r'^(root|pelvis|spine0[1-5]|neck0[1-3]|head|clavicle|upperarm01|lowerarm0[12]|wrist|upperleg01|lowerleg01|foot|finger[1-5]-[1-3])(\.|$)')
both = lambda name, w: {name.format(s): w for s in 'lr'}
# then MakeHuman's own targets for single parts (targets/<part>/<name>, weight 0..1), the sculpting a fitness
# model's look needs: for her an athlete's hourglass (shoulders square enough to carry the arms, a slim waist, hips
# a little wider, round glutes, strong thighs) and a bust as a sports bra holds it (full, lifted, no nipples); for him
# an anatomy figure's build: a deep V from broad shoulders and wide lats to a narrow waist, big deltoids, a full chest,
# heavy arms and thick forearms, full thighs. (Not the neck's targets: they reshape the jaw the egg is cut from and tear
# the neck open under it. The neck shows short and thick because the egg sits low on it, over the traps' slope.)
SHAPES = {
    'female': {
        'buttocks/buttocks-volume-incr': .8, 'torso/measure-hips-circ-incr': .3,
        'torso/measure-waist-circ-decr': .55, 'stomach/stomach-pregnant-decr': .7,
        'torso/measure-shoulder-dist-decr': .1, 'torso/measure-underbust-circ-decr': .45,
        'neck/measure-neck-circ-decr': .8, 'neck/measure-neck-height-incr': .25,
        'legs/measure-thigh-circ-incr': .4, **both('legs/{}-upperleg-muscle-incr', 1.0), **both('legs/{}-lowerleg-muscle-incr', .8),
        'legs/measure-calf-circ-incr': .3,
        **both('arms/{}-upperarm-shoulder-muscle-incr', .8), **both('arms/{}-upperarm-muscle-incr', .7),
        **both('arms/{}-lowerarm-muscle-incr', .5), 'arms/measure-upperarm-circ-incr': .2,
        'breast/breast-point-decr': .9, 'breast/nipple-point-decr': 1.0, 'breast/nipple-size-decr': 1.0,
        'breast/breast-trans-up': .4, 'breast/breast-volume-vert-up': .5, 'breast/breast-dist-decr': .4,
    },
    'male': {
        'torso/torso-vshape-incr': .9, 'torso/torso-muscle-pectoral-incr': .7, 'torso/torso-muscle-dorsi-incr': 1.0,
        'torso/measure-shoulder-dist-incr': .35, 'torso/measure-waist-circ-decr': .35, 'stomach/stomach-pregnant-decr': .5,
        **both('arms/{}-upperarm-shoulder-muscle-incr', 1.0), **both('arms/{}-upperarm-muscle-incr', 1.0),
        **both('arms/{}-lowerarm-muscle-incr', 1.0), 'arms/measure-upperarm-circ-incr': .5,
        **both('arms/{}-lowerarm-scale-horiz-incr', .7), **both('arms/{}-lowerarm-scale-depth-incr', .6),
        **both('legs/{}-upperleg-muscle-incr', 1.0), **both('legs/{}-upperleg-scale-horiz-incr', .25),
        **both('legs/{}-lowerleg-muscle-incr', .6),
    },
}
# the mannequin's head, an egg, set low on the neck so the neck shows short and thick, as a strong figure's does: its
# centre from the head bone's joint, its half-sizes across, up, down and front to back, how much narrower it gets
# towards the chin, and its forward tilt (degrees, the chin forward)
EGG = {'female': dict(at=(0, .013, .016), rx=.077, up=.111, down=.099, rz=.0945, taper=.22, tilt=10),
       'male': dict(at=(0, .016, .018), rx=.078, up=.118, down=.105, rz=.102, taper=.2, tilt=9)}


# ———————————————————————— reading MakeHuman's files ————————————————————————
def read_obj(path):
    V, F = [], []
    with open(path) as f:
        for line in f:
            if line.startswith('v '): V.append([float(x) for x in line.split()[1:4]])
            elif line.startswith('f '): F.append([int(t.split('/')[0]) - 1 for t in line.split()[1:]])
    return np.array(V), F


def read_target(path):
    """A target: lines 'vertex dx dy dz' (MakeHuman's units, decimetres)."""
    with gzip.open(path, 'rt') as f:
        rows = [l.split() for l in f if l.strip() and not l.lstrip().startswith('#')]
    return np.array([int(r[0]) for r in rows], dtype=int), np.array([[float(x) for x in r[1:4]] for r in rows]).reshape(-1, 3)


def group_indices(groups, name):
    return np.concatenate([np.arange(a, b + 1) for a, b in groups[name]])


# ———————————————————————— the macro targets ————————————————————————
def components(cfg, macro, value):
    """A slider's value as weights of the targets on either side of it (macro.json's 'parts')."""
    out = []
    for p in cfg['macrotargets'][macro]['parts']:
        if p['lowest'] < value < p['highest']:
            k = (value - p['lowest']) / (p['highest'] - p['lowest'])
            if p['low']: out.append((p['low'], 1 - k))
            if p['high']: out.append((p['high'], k))
    return out


def target_stack(cfg, b, cutoff=0.01):
    c = {m: components(cfg, m, b[m]) for m in MACROS}
    T = []
    for race, rw in RACE.items():
        for a, aw in c['age']:
            for g, gw in c['gender']:
                T.append((f'macrodetails/{race}-{g}-{a}', rw * gw * aw))
    for g, gw in c['gender']:
        for a, aw in c['age']:
            for m, mw in c['muscle']:
                for w, ww in c['weight']:
                    base = gw * aw * mw * ww
                    T.append((f'macrodetails/universal-{g}-{a}-{m}-{w}', base))
                    for h, hw in c['height']:
                        T.append((f'macrodetails/height/{g}-{a}-{m}-{w}-{h}', base * hw))
                    if a != 'baby':
                        for p, pw in c['proportions']:
                            T.append((f'macrodetails/proportions/{g}-{a}-{m}-{w}-{p}', base * pw))
                    if g == 'female' and a != 'baby':   # breasts have no male counterpart, so no gender weight here
                        for cu, cw in c['cupsize']:
                            for f, fw in c['firmness']:
                                if (cu, f) != ('averagecup', 'averagefirmness'):
                                    T.append((f'breast/female-{a}-{m}-{w}-{cu}-{f}', aw * mw * ww * cw * fw))
    return [(n, w) for n, w in T if w > cutoff]


# ———————————————————————— mesh tools ————————————————————————
def boundary_loops(F):
    count = defaultdict(int)
    for f in F:
        for i in range(len(f)): a, b = f[i], f[(i + 1) % len(f)]; count[(min(a, b), max(a, b))] += 1
    nxt = {}
    for f in F:
        for i in range(len(f)):
            a, b = f[i], f[(i + 1) % len(f)]
            if count[(min(a, b), max(a, b))] == 1: nxt[b] = a   # walked the other way round, the hole's own outline
    loops, seen = [], set()
    for s in nxt:
        if s in seen: continue
        loop, c = [s], nxt[s]; seen.add(s)
        while c != s and c in nxt and len(loop) < 10000: loop.append(c); seen.add(c); c = nxt[c]
        loops.append(loop)
    return loops


def neighbours(n, F):
    pairs = set()
    for f in F:
        for i in range(len(f)): a, b = f[i], f[(i + 1) % len(f)]; pairs.add((a, b)); pairs.add((b, a))
    e = np.array(sorted(pairs))
    return e[:, 0], e[:, 1], np.bincount(e[:, 0], minlength=n).astype(float)


def drop_vertices(P, W, F, drop):
    keep = ~drop; remap = -np.ones(len(P), int); remap[keep] = np.arange(keep.sum())
    return P[keep], W[keep], [[remap[v] for v in f] for f in F if all(keep[v] for v in f)]


def largest_piece(P, W, F):
    """Keeps the largest connected piece of the mesh (and drops vertices no face uses)."""
    parent = np.arange(len(P))
    def find(x):
        while parent[x] != x: parent[x] = parent[parent[x]]; x = parent[x]
        return x
    for f in F:
        r0 = find(f[0])
        for v in f[1:]:
            r = find(v)
            if r != r0: parent[r] = r0
    used = np.zeros(len(P), bool)
    for f in F: used[f] = True
    roots = np.array([find(v) for v in range(len(P))])
    big = np.bincount(roots[used]).argmax()
    return drop_vertices(P, W, F, ~(used & (roots == big)))


def fair(P, F, region):
    """Re-solves the region's vertices as the smoothest surface (bi-Laplacian) that meets the rest of the mesh
    smoothly: a feature inside it (a nose, an ear) is replaced by the surface around it, carried on."""
    from scipy.sparse import coo_matrix, diags, identity
    from scipy.sparse.linalg import spsolve
    n = len(P); ia, ib, cnt = neighbours(n, F)
    A = coo_matrix((np.ones(len(ia)), (ia, ib)), shape=(n, n)).tocsr()
    L = diags(1 / cnt) @ A - identity(n)
    M = (L @ L).tocsr()
    r, f = np.where(region)[0], np.where(~region)[0]
    Mrr, Mrf = M[r][:, r].tocsc(), M[r][:, f]
    for k in range(3): P[r, k] = spsolve(Mrr, -(Mrf @ P[f, k]))


class Egg:
    """A smooth egg: an ellipsoid whose lower half narrows (taper), tilted forward about x."""
    def __init__(self, centre, rx, up, down, rz, taper, tilt):
        t = np.radians(tilt)
        self.c, self.rx, self.up, self.down, self.rz, self.taper = np.asarray(centre, float), rx, up, down, rz, taper
        self.R = np.array([[1, 0, 0], [0, np.cos(t), np.sin(t)], [0, -np.sin(t), np.cos(t)]])   # columns: across, up, front

    def F(self, p):
        """< 0 inside, 0 on the surface."""
        q = (p - self.c) @ self.R
        k = np.clip(-q[:, 1] / self.down, 0, 1); s = 1 - self.taper * k * k
        ry = np.where(q[:, 1] > 0, self.up, self.down)
        return (q[:, 0] / (self.rx * s)) ** 2 + (q[:, 1] / ry) ** 2 + (q[:, 2] / (self.rz * s)) ** 2 - 1

    def hit(self, d):
        """Where rays from the centre along the unit vectors d meet the surface."""
        lo, hi = np.zeros(len(d)), np.full(len(d), .4)
        for _ in range(42):
            mid = (lo + hi) / 2; out = self.F(self.c + d * mid[:, None]) > 0
            hi = np.where(out, mid, hi); lo = np.where(out, lo, mid)
        return self.c + d * ((lo + hi) / 2)[:, None]

    def snap(self, p):
        d = p - self.c
        return self.hit(d / np.linalg.norm(d, axis=1, keepdims=True))


# the bulk over the shoulder line that MakeHuman's targets leave out: a strong figure's upper trapezius, from the back
# of the neck out to the point of the shoulder, so the neck rises out of a slope instead of a flat shoulder line
# (metres at its most)
TRAPS = {'female': .006, 'male': .02}


def traps(P, N, W, names, heads, sex):
    """How far each vertex moves out along its normal for the upper trapezius: most along a line just under the skin
    from the back of the neck to the top of the shoulder, falling away from it over some 5 cm; only where the skin faces
    up or back (not the throat, the collarbones or the chest), not on the arm, and not up under the head."""
    bi = {nm: i for i, nm in enumerate(names)}
    wsum = lambda pats: W[:, [i for i, nm in enumerate(names) if nm.startswith(pats)]].sum(1)
    n0 = heads[bi['neck01']]; h = TRAPS[sex]
    keep = ((1 - smooth(.2, .6, wsum(('upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal')))) * (1 - smooth(.3, .7, wsum('head')))
            * (1 - smooth(n0[1] + .055, n0[1] + .09, P[:, 1])) * smooth(-.25, .35, N[:, 1] - N[:, 2]))
    out = np.zeros(len(P))
    for s, Ls in ((1, 'L'), (-1, 'R')):
        sh = heads[bi[f'upperarm01.{Ls}']]
        a = n0 + np.array([s * .03, .04, -.035]); b = sh + np.array([-s * .04, .06, -.015])
        ab = b - a; t = np.clip((P - a) @ ab / (ab @ ab), 0, 1)
        d = np.linalg.norm(P - (a + t[:, None] * ab), axis=1)
        out += h * smooth(-.2, .3, t) * (1 - smooth(.45, 1, t)) * np.exp(-(d / .05) ** 2)
    return out * keep


def rigid_merge(W, names, parents):
    """The skin weights with each bone a pose never turns (shoulder01 on the collarbone, the upper arm's and the leg's
    second bones, the breasts, the toes, the hand's metacarpals) given to the nearest ancestor that does turn. Nothing
    moves differently (such a bone's skinning matrix is its parent's), and a vertex then spreads over fewer bones: round
    the shoulder up to eight overlap, and the GLB keeps four."""
    W = W.copy()
    for i, nm in enumerate(names):
        j = i
        while j >= 0 and not POSED.match(names[j]): j = parents[j]
        if 0 <= j != i: W[:, j] += W[:, i]; W[:, i] = 0
    return W


def flatten_nipples(P, tips, r0=.012, r1=.02, r2=.042):
    """A sports bra's smooth front: round each nipple tip, the surface within r1 is laid onto a quadric fitted to the
    breast around it (r1..r2), blended in from r0. The tips are vertex indices (MakeHuman's nipple targets name them)."""
    for t in tips:
        d = np.linalg.norm(P - P[t], axis=1)
        ring = np.flatnonzero((d > r1) & (d < r2) & (P[:, 2] > P[t, 2] - .05) & (np.sign(P[:, 0]) == np.sign(P[t, 0])))
        c = P[ring].mean(0); _, _, vt = np.linalg.svd(P[ring] - c)
        nrm = vt[2] * np.sign(vt[2, 2]); e1 = vt[0]; e2 = np.cross(nrm, e1)
        def local(X): q = X - c; return q @ e1, q @ e2, q @ nrm
        u, v, h = local(P[ring])
        A = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v], 1)
        coef = np.linalg.lstsq(A, h, rcond=None)[0]
        disc = np.flatnonzero((d < r1) & (np.sign(P[:, 0]) == np.sign(P[t, 0])))
        u, v, h = local(P[disc])
        fit = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v], 1) @ coef
        k = np.clip((d[disc] - r0) / (r1 - r0), 0, 1); w = 1 - k * k * (3 - 2 * k)
        P[disc] += np.outer((fit - h) * w, nrm)


def ring_neighbours(F, verts, n):
    """The vertices sharing a face with any of verts."""
    mark = np.zeros(n, bool); mark[verts] = True; out = set()
    for f in F:
        if any(mark[v] for v in f): out.update(f)
    return np.array(sorted(out - set(np.flatnonzero(mark))), int)


def quad_sphere(n):
    """Directions over the unit sphere from a cube's six faces, n × n quads each (equal-angle spacing), quads facing out."""
    t = np.tan(np.linspace(-1, 1, n + 1) * np.pi / 4)
    pts, quads = [], []
    for axis in range(3):
        for sign in (1, -1):
            u, v = np.meshgrid(t, t, indexing='ij')
            p = np.zeros((n + 1, n + 1, 3)); p[..., axis] = sign; p[..., (axis + 1) % 3] = u; p[..., (axis + 2) % 3] = v
            idx = sum(len(x) for x in pts) + np.arange((n + 1) ** 2).reshape(n + 1, n + 1)
            q = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
            pts.append(p.reshape(-1, 3)); quads.append(q if sign > 0 else q[:, ::-1])
    P, Q = np.vstack(pts), np.vstack(quads)
    uniq, inv = np.unique(np.round(P * 1e6).astype(np.int64), axis=0, return_inverse=True)   # the shared edges, merged
    P = uniq / 1e6
    return P / np.linalg.norm(P, axis=1, keepdims=True), inv.reshape(-1)[Q]


def egg_head(P, W, F, head, egg, axis, n=12):
    """A mannequin's head, made as one is: a closed egg set on the neck. Everything inside the egg or carried by the
    head bone goes (the face, the ears, the inside of the mouth); the neck's new edge is carried on up, along the
    neck, until it is well inside the egg, so no gap shows where the two meet. Returns the mesh and, per vertex, 1
    where it lies on the egg (put back onto it after subdivision)."""
    P, W, F = drop_vertices(P, W, F, (egg.F(P) < 0) | (W[:, head] > .5))
    P, W, F = largest_piece(P, W, F)
    loops = boundary_loops(F)
    if len(loops) != 1: raise RuntimeError(f'the head cut left {len(loops)} openings, not one round the neck')
    loop = np.array(loops[0]); m = len(loop); n0 = len(P)
    head_row = np.zeros((1, W.shape[1])); head_row[0, head] = 1
    # the collar: three rows up the neck's line from the edge, each column as far as 2 cm inside the egg
    steps = np.linspace(0, .12, 241)
    inside = np.array([egg.F(P[loop] + axis * t) < -.35 for t in steps])      # (steps, m)
    reach = steps[np.argmax(inside, 0)] + .006
    rows = [loop]
    for k in (1, 2, 3):
        P = np.vstack([P, P[loop] + axis * (reach * k / 3)[:, None]]); W = np.vstack([W, W[loop] * (1 - k / 3) + head_row * k / 3])
        rows.append(np.arange(len(P) - m, len(P)))
    F = F + [[rows[k][i], rows[k][(i + 1) % m], rows[k + 1][(i + 1) % m], rows[k + 1][i]] for k in range(3) for i in range(m)]
    # the cut is ragged (it follows the mesh): the neck's top rows and the collar's lower ones are faired smooth
    near = ring_neighbours(F, loop, len(P)); near = near[near < n0]
    near2 = ring_neighbours(F, np.concatenate([loop, near]), len(P)); near2 = near2[near2 < n0]
    region = np.zeros(len(P), bool); region[np.concatenate([loop, near, near2, rows[1], rows[2]])] = True
    fair(P, F, region)
    # the egg
    D, Q = quad_sphere(n); base = len(P)
    P = np.vstack([P, egg.hit(D)]); W = np.vstack([W, np.repeat(head_row, len(D), 0)])
    F = F + (Q + base).tolist()
    on = np.zeros(len(P)); on[base:] = 1
    return P, W, F, on


def catmull_clark(V, F, A):
    """One level of Catmull-Clark on a polygon mesh; A (per-vertex values) follows the same rules as the positions."""
    n = len(V)
    fsz = np.array([len(f) for f in F]); nf = len(F)
    fid = np.repeat(np.arange(nf), fsz); C = np.concatenate([np.asarray(f) for f in F])
    start = np.repeat(np.cumsum(fsz) - fsz, fsz); size = np.repeat(fsz, fsz); local = np.arange(len(C)) - start
    nxt = start + (local + 1) % size; prv = start + (local - 1) % size
    key = np.minimum(C, C[nxt]) * n + np.maximum(C, C[nxt])
    uk, einv, ecnt = np.unique(key, return_inverse=True, return_counts=True)
    E0, E1 = uk // n, uk % n; ne = len(uk); bnd = ecnt == 1
    out = []
    for X in (V, A):
        FP = np.zeros((nf, X.shape[1])); np.add.at(FP, fid, X[C]); FP /= fsz[:, None]
        ES = np.zeros((ne, X.shape[1])); np.add.at(ES, einv, FP[fid])
        mid = (X[E0] + X[E1]) / 2
        EP = np.where(bnd[:, None], mid, (X[E0] + X[E1] + ES) / 4)
        vf = np.bincount(C, minlength=n).astype(float)
        VF = np.zeros((n, X.shape[1])); np.add.at(VF, C, FP[fid])
        val = (np.bincount(E0, minlength=n) + np.bincount(E1, minlength=n)).astype(float)
        VR = np.zeros((n, X.shape[1])); np.add.at(VR, E0, mid); np.add.at(VR, E1, mid)
        NV = (VF / vf[:, None] + 2 * VR / val[:, None] + (val - 3)[:, None] * X) / val[:, None]
        bc = np.bincount(E0[bnd], minlength=n) + np.bincount(E1[bnd], minlength=n)
        BM = np.zeros((n, X.shape[1])); np.add.at(BM, E0[bnd], mid[bnd]); np.add.at(BM, E1[bnd], mid[bnd])
        isb = bc > 0; NV[isb] = BM[isb] / 4 + X[isb] / 2
        out.append(np.vstack([NV, EP, FP]))
    # each n-gon becomes n quads: corner, next edge, face centre, previous edge
    Q = np.stack([C, n + einv, np.full(len(C), n + ne) + fid, n + einv[prv]], 1)
    return out[0], Q, out[1]


def relax(X, Q, n=6, lam=.6):
    """A per-vertex value averaged a little with its neighbours', n times (Q: the mesh's quads): the grooves' depths,
    measured vertex by vertex, fray into teeth where a crease narrower than about two quads crosses them at a slant
    (the back's and shoulders' quads are 6-9 mm, and a raised arm stretches them further); this smooths them at the
    mesh's own spacing, so a crease stays as crisp as the mesh can carry and no crisper."""
    e = np.unique(np.sort(np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]]), 1), axis=0)
    cnt = np.maximum(np.bincount(e.ravel(), minlength=len(X)), 1).astype(float)
    for _ in range(n):
        X = (1 - lam) * X + lam * (np.bincount(e[:, 0], X[e[:, 1]], len(X)) + np.bincount(e[:, 1], X[e[:, 0]], len(X))) / cnt
    return X


def vertex_normals(P, tris):
    Nf = np.cross(P[tris[:, 1]] - P[tris[:, 0]], P[tris[:, 2]] - P[tris[:, 0]])
    N = np.zeros_like(P)
    for c in range(3): np.add.at(N, tris[:, c], Nf)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def cavity(P, Q, sigma=.012, depth=.0025):
    """Per vertex, how far the surface dips below its surroundings (> 0 in a groove between muscles, < 0 on a bulge),
    -1..1 with depth metres as 1: the height over a smoothed copy of the surface (a Gaussian of radius sigma, by heat
    diffusion along the surface, so the mesh's density doesn't matter and a thigh never sees the other), less that
    height's own average around (twice as wide), which takes out the limbs' overall roundness. Q: the mesh's quads.
    body.js shades with it so the anatomy reads as on a sculpted figure."""
    from scipy.sparse import coo_matrix, diags, identity
    from scipy.sparse.linalg import splu
    n = len(P)
    e = np.unique(np.sort(np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]]), 1), axis=0)
    w = 1 / np.maximum(np.sum((P[e[:, 0]] - P[e[:, 1]]) ** 2, 1), 1e-10)   # 1/length²: the Laplacian in metres
    A = coo_matrix((np.concatenate([w, w]), (np.concatenate([e[:, 0], e[:, 1]]), np.concatenate([e[:, 1], e[:, 0]]))), shape=(n, n)).tocsr()
    Lap = A - diags(np.asarray(A.sum(1)).ravel())
    def blur(X, s, steps=4):                    # heat flow for time s²/2, in implicit steps: a Gaussian of radius s
        lu = splu((identity(n) - (s * s / 2 / steps) * Lap).tocsc())
        for _ in range(steps): X = lu.solve(X)
        return X
    N = vertex_normals(P, np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]))
    h = np.sum((P - blur(P.copy(), sigma)) * N, 1)
    return np.clip((blur(h.copy(), 2 * sigma) - h) / depth, -1, 1)


# ———————————————————————— GLB ————————————————————————
def write_glb(path, P, tris, joints, weights, names, parents, heads, attrs={}):
    """attrs: extra per-vertex values by attribute name (GLTFLoader gives them lowercased): name → array, stored as
    floats, or (array, 'i8') as bytes for values -1..1, or (n×3 array, 'rgb') for colours 0..1."""
    blob = bytearray(); views, accs = [], []

    def add(arr, ctype, typ, target=None, normalized=False, minmax=False):
        while len(blob) % 4: blob.append(0)
        data = arr.tobytes(); views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), **({'target': target} if target else {})})
        blob.extend(data)
        a = {'bufferView': len(views) - 1, 'componentType': ctype, 'count': len(arr), 'type': typ}
        if normalized: a['normalized'] = True
        if minmax: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accs.append(a); return len(accs) - 1
    pos = add(P.astype(np.float32), 5126, 'VEC3', 34962, minmax=True)
    jnt = add(joints.astype(np.uint8), 5121, 'VEC4', 34962)
    wgt = add(weights.astype(np.uint16), 5123, 'VEC4', 34962, normalized=True)
    extra = {}
    for name, a in attrs.items():
        if isinstance(a, tuple) and a[1] == 'rgb': extra[name] = add(np.c_[np.round(np.clip(a[0], 0, 1) * 255), np.zeros(len(a[0]))].astype(np.uint8), 5121, 'VEC4', 34962, normalized=True)
        elif isinstance(a, tuple): extra[name] = add(np.round(np.clip(a[0], -1, 1) * 127).astype(np.int8), 5120, 'SCALAR', 34962, normalized=True)
        else: extra[name] = add(np.asarray(a, np.float32), 5126, 'SCALAR', 34962)
    idx = add(tris.astype(np.uint16 if len(P) < 65536 else np.uint32).reshape(-1), 5123 if len(P) < 65536 else 5125, 'SCALAR', 34963)
    ibm = np.stack([np.array([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [-h[0], -h[1], -h[2], 1]], np.float32) for h in heads])
    ibm_a = add(ibm.reshape(len(names), 16), 5126, 'MAT4')
    nodes = []
    for i, (nm, par, h) in enumerate(zip(names, parents, heads)):
        t = h - (heads[par] if par >= 0 else 0)
        nodes.append({'name': nm, 'translation': [float(x) for x in t]})
    for i, par in enumerate(parents):
        if par >= 0: nodes[par].setdefault('children', []).append(i)
    nodes.append({'name': 'body', 'mesh': 0, 'skin': 0})
    roots = [i for i, p in enumerate(parents) if p < 0]
    gltf = {'asset': {'version': '2.0', 'generator': 'frameAI make_bodies.py (MakeHuman CC0 assets)'},
            'scene': 0, 'scenes': [{'nodes': roots + [len(nodes) - 1]}], 'nodes': nodes,
            'meshes': [{'name': 'body', 'primitives': [{'attributes': {'POSITION': pos, 'JOINTS_0': jnt, 'WEIGHTS_0': wgt, **extra}, 'indices': idx}]}],
            'skins': [{'joints': list(range(len(names))), 'inverseBindMatrices': ibm_a, 'skeleton': roots[0]}],
            'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    while len(blob) % 4: blob.append(0)
    js = json.dumps(gltf, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(blob)


# ———————————————————————— the build ————————————————————————
def build(sex, b, shape, data, out, shaped=None):
    cfg = json.load(open(os.path.join(data, 'targets/macrodetails/macro.json')))
    groups = json.load(open(os.path.join(data, 'mesh_metadata/basemesh_vertex_groups.json')))
    P, F = read_obj(os.path.join(data, '3dobjs/base.obj'))

    if shaped:
        # the shape from Blender and MPFB (make_bodies_blender.py): every base-mesh vertex, in MakeHuman's units and axes
        S = np.load(shaped)
        if S.shape != P.shape: sys.exit(f'make_bodies.py: {shaped} has {S.shape[0]} vertices; the base mesh has {len(P)}')
        P = S.astype(float)
    else:
        # shape: the macro targets, mixed, then the single parts' targets
        for name, w in target_stack(cfg, b) + list(shape.items()):
            path = os.path.join(data, 'targets', name + '.target.gz')
            if not os.path.isfile(path): print('  (no target', name + ')'); continue
            i, d = read_target(path); P[i] += w * d          # (the average build's own target is empty)
    P = P * 0.1                                              # decimetres → metres
    body = group_indices(groups, 'body')
    P[:, 1] -= P[body, 1].min()                              # feet on the floor (y up, the figure faces +z)
    # a mannequin has no nipples: the tips are where MakeHuman's nipple target moves the most
    i, d = read_target(os.path.join(data, 'targets/breast/nipple-point-incr.target.gz'))
    mag = np.linalg.norm(d, axis=1)
    flatten_nipples(P, [i[np.argmax(np.where(np.sign(P[i, 0]) == s, mag, -1))] for s in (1, -1)])

    # the skeleton, fitted to the shape: each joint is the centre of a helper cube, a vertex or the mean of some
    rig = json.load(open(os.path.join(data, f'rigs/standard/rig.{RIG}.json')))
    def joint(s):
        if s['strategy'] == 'CUBE': return P[group_indices(groups, s['cube_name'])].mean(0)
        if s['strategy'] == 'VERTEX': return P[s['vertex_index']]
        if s['strategy'] == 'MEAN': return P[s['vertex_indices']].mean(0)
        raise ValueError('unknown joint strategy ' + s['strategy'])
    kids = defaultdict(list)
    for nm, s in rig.items(): kids[s.get('parent') or ''].append(nm)
    face = set(); stack = list(kids['head'])
    while stack: x = stack.pop(); face.add(x); stack += kids[x]      # the face's bones go into the head
    names = []
    def walk(p):
        for c in sorted(kids[p]):
            if c not in face: names.append(c); walk(c)
    walk('')
    bi = {nm: i for i, nm in enumerate(names)}
    parents = [bi.get(rig[nm].get('parent') or '', -1) for nm in names]
    heads = np.array([joint(rig[nm]['head']) for nm in names])

    # skin weights: MakeHuman's, with the face's bones folded into the head and the toes into the one toe bone
    W = np.zeros((len(P), len(names)), np.float32)
    for bone, vw in json.load(open(os.path.join(data, 'rigs/standard/weights.default.json')))['weights'].items():
        tgt = bone if bone in bi else 'head' if bone in face else ('toe1-1.' + bone[-1]) if bone.startswith('toe') else None
        if tgt is None: print('  (weights of', bone, 'dropped)'); continue
        if not vw: continue                              # a bone that moves no vertex
        vw = np.array(vw); W[vw[:, 0].astype(int), bi[tgt]] += vw[:, 1]

    # keep the body: drop the helpers (eyeballs, teeth, tongue, joint markers)
    keep = np.zeros(len(P), bool); keep[body] = True
    remap = -np.ones(len(P), int); remap[body] = np.arange(len(body))
    F = [[remap[v] for v in f] for f in F if all(keep[v] for v in f)]
    P, W = P[body], W[body]
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)

    # the mannequin's head: an egg on the neck, in place of MakeHuman's head (see egg_head)
    e = EGG[sex]
    egg = Egg(heads[bi['head']] + np.array(e['at']), e['rx'], e['up'], e['down'], e['rz'], e['taper'], e['tilt'])
    up = heads[bi['head']] - heads[bi['neck01']]
    P, W, F, on = egg_head(P, W, F, bi['head'], egg, up / np.linalg.norm(up))
    # what tight shorts press flat: the crotch
    ax = np.abs(P[:, 0]); hip_y = heads[bi['upperleg01.L'], 1]
    fair(P, F, (ax < .055) & (P[:, 1] > hip_y - .15) & (P[:, 1] < hip_y + .01) & (P[:, 2] > heads[bi['root'], 2] - .03))

    # smooth surface: two levels of Catmull-Clark (fine enough to carve the anatomy into), the egg's own vertices
    # put back onto it (subdivision shrinks a surface a little)
    P, Q, WA = catmull_clark(P, F, np.hstack([W, on[:, None]]))
    P, Q, WA = catmull_clark(P, Q.tolist(), WA)
    W, on = WA[:, :-1], WA[:, -1]
    P[on > .999] = egg.snap(P[on > .999])
    tris = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])

    # the muscles (anatomy.py): how far each vertex moves in along its normal, into a crease between two muscles (less
    # than nothing on a muscle's mass, which rises), smoothed at the mesh's spacing (relax). body.js carves it in, scaled
    # by the film's figure.definition; the cavity shading is measured both ways to match
    N = vertex_normals(P, tris)
    P = P + N * traps(P, N, W, names, heads, sex)[:, None]          # the upper trapezius' bulk (see traps)
    N = vertex_normals(P, tris)
    groove = relax(carve(P, N, W, names, heads, sex), Q)
    cav1, cav0 = cavity(P - N * groove[:, None], Q), cavity(P, Q)

    # the four strongest bones per vertex (once the bones that ride on others have given their weight to them), less
    # the fifth's weight (so a vertex's weights don't jump where its fourth and fifth bones change places), in
    # 1/65535ths summing to 65535: a bone that swings far (an arm raised overhead moves the upper back's few per cent of
    # upper-arm weight by tens of centimetres) would crumple the skin in steps of 1/255 into millimetre terraces
    Ws = rigid_merge(W, names, parents)
    order = np.argsort(-Ws, axis=1); top = order[:, :4]
    tw = np.maximum(np.take_along_axis(Ws, top, 1) - np.take_along_axis(Ws, order[:, 4:5], 1), 0)
    tw /= np.maximum(tw.sum(1, keepdims=True), 1e-9); q = np.round(tw * 65535).astype(int)
    q[:, 0] += 65535 - q.sum(1)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    # bone names without dots: three.js drops dots from node names (upperleg01.L would arrive as upperleg01L)
    write_glb(out, P, tris, top, q, [nm.replace('.', '_') for nm in names], parents, heads,
              {'_CARVE': groove, '_CAVITY': (cav1, 'i8'), '_CAVITY0': (cav0, 'i8')})
    print(f'{sex}: {len(P)} vertices, {len(tris)} triangles, {len(names)} bones '
          f'→ {os.path.relpath(out, ROOT)} ({os.path.getsize(out) // 1024} KB)')


def parse(argv=None):
    """The command line (make_bodies_blender.py reads the same one): the bodies to build, each as (sex, build, shapes),
    and the options."""
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('sex', nargs='*', choices=['female', 'male'], help='which bodies (both if none given)')
    ap.add_argument('--data', default=os.path.join(ROOT, '.frameai-tools/makehuman/data'), help="MakeHuman's model files (make_bodies.sh fetches them)")
    ap.add_argument('--out', default=os.path.join(ROOT, 'core/assets/fitness'), help='folder for <sex>.glb')
    ap.add_argument('--shaped', metavar='DIR', help='take each body\'s shape from DIR/<sex>.npy (make_bodies_blender.py)')
    for m in MACROS: ap.add_argument('--' + m, type=float, help=f'override the build\'s {m} (0..1)')
    ap.add_argument('--shape', action='append', default=[], metavar='PART/TARGET=W',
                    help='a single part\'s target and its weight, e.g. buttocks/buttocks-volume-incr=0.6 (0 removes one of SHAPES)')
    a = ap.parse_args(argv)
    jobs = []
    for sex in a.sex or ['female', 'male']:
        b = dict(BUILDS[sex]); b.update({m: getattr(a, m) for m in MACROS if getattr(a, m) is not None})
        shape = dict(SHAPES[sex]); shape.update({k: float(v) for k, v in (x.split('=') for x in a.shape)})
        jobs.append((sex, b, {k: w for k, w in shape.items() if w}))
    return jobs, a


if __name__ == '__main__':
    jobs, a = parse()
    if not os.path.isfile(os.path.join(a.data, '3dobjs/base.obj')):
        sys.exit(f"make_bodies.py: MakeHuman's model files aren't in {a.data}; run sh core/three/fitness/tools/make_bodies.sh")
    for sex, b, shape in jobs:
        build(sex, b, shape, a.data, os.path.join(a.out, sex + '.glb'), a.shaped and os.path.join(a.shaped, sex + '.npy'))
