#!/usr/bin/env python3
"""Builds the Workout Video Style's real-looking people from MakeHuman's CC0 model files and assets, with Python alone (numpy,
scipy, Pillow).

    .venv/bin/python core/three/fitness/tools/make_people.py OUT_DIR [male|female ...]

Per person:
  · MakeHuman's base mesh with its own face, hands and head, shaped by the macro sliders and single targets (BUILDS,
    SHAPES, FACE), on the same skeleton as the mannequin (make_bodies.py), so every move fits both.
  · The skin's colour at every vertex, from MakeHuman's light and dark skins (a film mixes the two for any tone in
    between), and the muscle groups' regions from anatomy.py.
  · Trainers: MakeHuman's shoe shape with a thick sole, panels and laces of our own (trainers). Nothing of the assets'
    shoe pictures is used: they show real brands.
  · Hair: strands grown from the scalp by code (Hair), drawn as real hair by Blender.
"""
import gzip, json, os, re, sys
from collections import defaultdict
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import make_bodies as mb
from anatomy import carve, regions, smooth

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..')); TOOLS = os.path.join(ROOT, '.frameai-tools')
DATA = [os.path.join(TOOLS, 'makehuman/data')] + ([os.environ['MH_FACE']] if os.environ.get('MH_FACE') else [])
PACK = os.path.join(TOOLS, 'mh-assets/pack')
GROUPS = ['none', 'deltFront', 'deltSide', 'deltRear', 'biceps', 'triceps', 'forearms', 'grip', 'pecs', 'abs', 'obliques', 'lats', 'traps',
          'upperBack', 'lowerBack', 'glutes', 'quads', 'hamstrings', 'adductors', 'calves', 'neck', 'elbows', 'knees', 'hips', 'shoulders']   # mannequin.js MUSCLES
both = mb.both
BUILDS = {
    'male': dict(gender=1.0, age=.5, muscle=1.0, weight=.5, proportions=1.0, height=.555, cupsize=.5, firmness=.5),
    'female': dict(gender=0.0, age=.5, muscle=.72, weight=.42, proportions=.9, height=.55, cupsize=.5, firmness=.85),
}
RACE = {'male': {'caucasian': .7, 'asian': .12, 'african': .18}, 'female': {'caucasian': .72, 'asian': .16, 'african': .12}}
SHAPES = {
    'male': {'neck/measure-neck-circ-incr': .55, 'neck/measure-neck-height-decr': .25,
             'torso/torso-vshape-incr': .55, 'torso/torso-muscle-pectoral-incr': .6, 'torso/torso-muscle-dorsi-incr': .5,
             'stomach/stomach-pregnant-decr': .4, 'torso/measure-waist-circ-decr': .15,
             **both('arms/{}-upperarm-shoulder-muscle-incr', .9), **both('arms/{}-upperarm-muscle-incr', 1.), **both('arms/{}-lowerarm-muscle-incr', 1.),
             **both('legs/{}-upperleg-muscle-incr', .8), **both('legs/{}-lowerleg-muscle-incr', .8)},
    'female': {'buttocks/buttocks-volume-incr': .45, 'torso/measure-hips-circ-incr': .1, 'torso/measure-waist-circ-decr': .3, 'stomach/stomach-pregnant-decr': .5,
               **both('legs/{}-upperleg-muscle-incr', .5), **both('legs/{}-lowerleg-muscle-incr', .4),
               **both('arms/{}-upperarm-shoulder-muscle-incr', .45), **both('arms/{}-upperarm-muscle-incr', .4), **both('arms/{}-lowerarm-muscle-incr', .25),
               'breast/breast-point-decr': .9, 'breast/nipple-point-decr': 1.0, 'breast/nipple-size-decr': 1.0, 'breast/breast-trans-up': .3},
}
X = 'expression/units/caucasian/'
FACE = {   # a calm, friendly face: the hint of a smile, the brows relaxed
    'male': {X + 'mouth-corner-puller': .28, X + 'eyebrows-left-up': .12, X + 'eyebrows-right-up': .12, 'chin/chin-width-incr': .15},
    'female': {X + 'mouth-corner-puller': .3, X + 'eyebrows-left-up': .15, X + 'eyebrows-right-up': .15},
}
TRAPS = {'male': .009, 'female': .003}
THICK = {'male': .15}             # how much thicker the arms are made
SKINS = {'male': ('skins/young_caucasian_male/young_lightskinned_male_diffuse.png', 'skins/young_african_male/young_darkskinned_male_diffuse.png'),
         'female': ('skins/young_caucasian_female/young_lightskinned_female_diffuse.png', 'skins/young_african_female/young_darkskinned_female_diffuse.png')}
SHOE = 'clothes/shoes06/shoes06'
EYES = 'eyes/materials/brown_eye.png'
HEAD = {'male': {'eyes': 'eyes/high-poly/high-poly', 'brows': 'eyebrows/eyebrow001/eyebrow001'},
        'female': {'eyes': 'eyes/high-poly/high-poly', 'brows': 'eyebrows/eyebrow010/eyebrow010', 'lashes': 'eyelashes/eyelashes01/eyelashes01'}}
SHARP = (.6, .97)               # where, of the skin weight the torso and an upper arm share, the hand-over starts and ends
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


# ———————————————————————— reading MakeHuman's files ————————————————————————
def find(name):
    for d in DATA:
        p = os.path.join(d, name)
        if os.path.isfile(p): return p
    raise FileNotFoundError(name)


def read_obj(path):
    V, T, F, FT = [], [], [], []
    for line in open(path):
        s = line.split()
        if not s: continue
        if s[0] == 'v': V.append([float(x) for x in s[1:4]])
        elif s[0] == 'vt': T.append([float(x) for x in s[1:3]])
        elif s[0] == 'f': F.append([int(t.split('/')[0]) - 1 for t in s[1:]]); FT.append([int(t.split('/')[1]) - 1 for t in s[1:]])
    return np.array(V), np.array(T), F, FT


def read_mhclo(path):
    """A MakeHuman asset's binding: per vertex three base-mesh vertices, their weights and an offset; the scales; the
    base-mesh vertices it hides."""
    ref, wts, off, scale, hide, mode = [], [], [], {}, set(), None
    for line in open(path):
        s = line.split()
        if not s or s[0].startswith('#'): continue
        if s[0] in ('x_scale', 'y_scale', 'z_scale'): scale['xyz'.index(s[0][0])] = (int(s[1]), int(s[2]), float(s[3]))
        elif s[0] == 'verts': mode = 'v'
        elif s[0] == 'delete_verts': mode = 'd'
        elif mode == 'v' and re.fullmatch(r'-?\d+', s[0]):
            if len(s) >= 9: ref.append([int(x) for x in s[:3]]); wts.append([float(x) for x in s[3:6]]); off.append([float(x) for x in s[6:9]])
            else: ref.append([int(s[0])] * 3); wts.append([1, 0, 0]); off.append([0, 0, 0])
        elif mode == 'd':
            k = 0
            while k < len(s):
                if k + 2 < len(s) and s[k + 1] == '-': hide.update(range(int(s[k]), int(s[k + 2]) + 1)); k += 3
                else: hide.add(int(s[k])); k += 1
    return np.array(ref), np.array(wts), np.array(off), scale, hide


def fit(name, P):
    """An asset's vertices on the body P (every base-mesh vertex), and the base-mesh vertices it hides."""
    ref, w, off, scale, hide = read_mhclo(os.path.join(PACK, name + '.mhclo'))
    k = np.array([abs(P[scale[a][0], a] - P[scale[a][1], a]) / scale[a][2] if a in scale else 1 for a in range(3)])
    return np.einsum('nk,nkd->nd', w, P[ref]) + off * k, hide


def sample(path, uv, size=1024, mode='RGB'):
    """A skin picture's colour at each vertex (sRGB 0..1), the picture shrunk first: the vertices are millimetres apart."""
    im = np.asarray((Image.open(path).convert('RGB') if mode == 'RGB' else Image.open(path).convert('RGBA').getchannel(mode)).resize((size, size), Image.LANCZOS), float).reshape(size, size, -1) / 255
    x = np.clip(uv[:, 0], 0, 1) * size - .5; y = (1 - np.clip(uv[:, 1], 0, 1)) * size - .5
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = (x - x0)[:, None]; fy = (y - y0)[:, None]
    g = lambda a, b: im[np.clip(b, 0, size - 1), np.clip(a, 0, size - 1)]
    return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy


# ———————————————————————— trainers ————————————————————————
def tube(path, up, rw, rh, sides=6):
    """A flat cord along path (k×3): rw wide, rh high (half-sizes), `up` the way its flat side faces at each point."""
    t = unit(np.gradient(path, axis=0)); b = unit(np.cross(t, up)); u = np.cross(b, t)
    a = np.arange(sides) / sides * 2 * np.pi
    V = path[:, None] + rw * np.cos(a)[None, :, None] * b[:, None] + rh * np.sin(a)[None, :, None] * u[:, None]
    k = len(path); i = np.arange(k * sides).reshape(k, sides); j = np.roll(i, -1, 1)
    Q = np.stack([i[:-1], i[1:], j[1:], j[:-1]], -1).reshape(-1, 4)
    return V.reshape(-1, 3), Q


def trainers(SP, sf):
    """The two shoes: MakeHuman's plain shoe shape, smoothed, then our own trainer drawn on it: a thick sole standing
    proud of the upper, a rubber outsole, panels at the heel, the toe and beside the laces, and crossed laces. Returns the
    vertices, quads and, per vertex: the side (±1), the share of the way from heel to toe, how far it lies inside the
    sole, the outsole and the panels (m, < 0 outside), and 1 on the laces."""
    P, Q, _ = mb.catmull_clark(SP, sf, np.zeros((len(SP), 1))); P, Q, _ = mb.catmull_clark(P, Q.tolist(), np.zeros((len(P), 1)))
    out = []
    for side in (1, -1):
        idx = np.flatnonzero(np.sign(P[:, 0]) == side); rm = -np.ones(len(P), int); rm[idx] = np.arange(len(idx))
        p = P[idx].copy(); q = rm[Q[np.all(rm[Q] >= 0, 1)]]
        c = p[:, [0, 2]].mean(0); _, _, vt = np.linalg.svd(p[:, [0, 2]] - c, full_matrices=False); f = vt[0] * np.sign(vt[0, 1])
        l = (p[:, [0, 2]] - c) @ f; l0, Ln = l.min(), l.max() - l.min(); u = (l - l0) / Ln
        v = ((p[:, [0, 2]] - c) @ np.array([f[1], -f[0]])) * side       # across, outwards positive
        k = Ln / .29; tr = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        # level the sole: MakeHuman's foot rests a little on its toes. The lower part is stretched down to the floor (the
        # heel's bevel and the toes' spring kept), the collar stays at the ankle
        ub = np.linspace(0, 1, 25); low = np.array([p[np.abs(u - x) < .04, 1].min() for x in ub]); low = np.convolve(np.pad(low, 2, 'edge'), np.ones(5) / 5, 'valid')
        want = k * np.interp(ub, [0, .07, .75, 1], [.005, 0, 0, .014])
        p[:, 1] -= np.interp(u, ub, low - want) * (1 - smooth(.025 * k, .085 * k, p[:, 1])); p[:, 1] -= p[:, 1].min()
        ys = k * np.interp(u, [0, .2, .45, .72, .9, 1], [.034, .032, .028, .024, .026, .033])          # the sole's top edge
        n = mb.vertex_normals(p, tr); hz = n * [1, 0, 1]
        under = smooth(-.0016, .0016, ys - p[:, 1])
        p += hz * ((.0036 * under - .0009 * (1 - under) * smooth(-.008, -.001, ys - p[:, 1])) * k)[:, None]
        n = mb.vertex_normals(p, tr)
        sole = ys - p[:, 1]
        outs = k * .0085 - p[:, 1]
        h = np.clip((p[:, 1] - ys) / (.05 * k), 0, 1.5)
        heel = (.27 - .13 * np.minimum(h, 1) - u) * Ln; toe = (u - (.875 + .05 * h)) * Ln
        stay = np.minimum.reduce([.0062 * k - np.abs(np.abs(v) - .0235 * k), (u - .405) * Ln, (.705 - u) * Ln, (n[:, 1] - .25) * .02])
        panel = np.minimum(np.maximum.reduce([heel, toe, stay]), -sole)
        # the laces: crossed between two rows of eyelets over the tongue
        top = np.flatnonzero((n[:, 1] > .3) & (p[:, 1] > ys + .01 * k)); tree = cKDTree(np.c_[u[top] * Ln, v[top]])
        def on(uu, vv):
            d, i = tree.query(np.c_[uu * Ln, vv], k=6); w = 1 / (d + 1e-3); w /= w.sum(1, keepdims=True)
            return np.einsum('nk,nkd->nd', w, p[top][i]), unit(np.einsum('nk,nkd->nd', w, n[top][i]))
        rows = np.linspace(.45, .675, 6); wd = .0205 * k; t = np.linspace(0, 1, 11); LV, LQ, LU = [], [], []
        # (u runs heel to toe: the laces start at the ankle, about .45, and end over the toes)
        runs = [(rows[i], rows[i + 1], s, (i % 2 == 0) == (s > 0)) for i in range(5) for s in (1, -1)] + [(rows[-1], rows[-1], 1, False), (rows[0], rows[0], 1, False)]
        for a, b, s, over in runs:
            c0, nn = on(a + (b - a) * t, s * wd * (2 * t - 1)); e = np.sin(np.pi * t)
            c0 = c0 + nn * (k * (-.0012 + .0034 * np.minimum(1, 3 * e) + (.0016 if over else 0) * e ** 4))[:, None]
            tv, tq = tube(c0, nn, .0026 * k, .0011 * k); LQ.append(tq + sum(len(x) for x in LV)); LV.append(tv); LU.append(np.repeat(a + (b - a) * t, 6))
        lv = np.vstack(LV); m = len(p); nl = len(lv)
        far = np.full(nl, -.02)
        out.append((np.vstack([p, lv]), np.vstack([q, np.vstack(LQ) + m]), np.full(m + nl, side), np.r_[u, np.concatenate(LU)],
                    np.r_[sole, far], np.r_[outs, far], np.r_[panel, far], np.r_[np.zeros(m), np.ones(nl)]))
    base = len(out[0][0])
    return [np.vstack([out[0][0], out[1][0]]), np.vstack([out[0][1], out[1][1] + base])] + [np.concatenate([out[0][k], out[1][k]]) for k in range(2, 8)]


# ———————————————————————— hair ————————————————————————
class Hair:
    """Hair grown from the scalp. The skull is taken as an ellipsoid round a centre above and behind the eyes; a place on
    it is phi (degrees round: 0 the forehead, 90 over the ear, 180 the back) and theta (degrees up). The hairline is
    theta by phi. Each style gives every strand as K points."""
    K = 6
    LINE = {'male': ([0, 18, 34, 46, 56, 66, 74, 80, 88, 97, 106, 113, 122, 140, 160, 180], [33, 34, 37, 37, 28, 12, -10, -22, -18, -8, -10, -14, -24, -40, -47, -48]),
            'female': ([0, 20, 38, 50, 60, 70, 78, 84, 90, 98, 106, 113, 122, 140, 160, 180], [33, 33, 32, 28, 20, 8, -6, -12, -8, -6, -8, -12, -22, -38, -46, -47])}

    def __init__(self, P, N, tris, headw, eyes, ear, sex, seed=7):
        self.P, self.N, self.sex, self.rng = P, N, sex, np.random.default_rng(seed)
        h = P[headw > .9]; e = eyes.mean(0); up = h[h[:, 1] > e[1] + .045]
        self.c = np.array([0, e[1] + .02, (up[:, 2].min() + up[:, 2].max()) / 2])
        self.r = np.array([np.abs(up[:, 0]).max(), h[:, 1].max() - self.c[1], (up[:, 2].max() - up[:, 2].min()) / 2])
        q = (P - self.c) / self.r; self.q = q; rad = np.linalg.norm(q, axis=1)
        self.phi = np.degrees(np.arctan2(np.abs(q[:, 0]), q[:, 2])); self.th = np.degrees(np.arcsin(np.clip(q[:, 1] / np.maximum(rad, 1e-9), -1, 1)))
        wob = 1.6 * np.sin(q[:, 0] * 23 + 1) + 1.2 * np.sin(q[:, 0] * 51 + q[:, 2] * 17)
        # how far above the hairline a vertex lies (m), and whether it is scalp at all (not the face, the ears or inside)
        self.inn = (self.th - np.interp(self.phi, *self.LINE[sex]) + wob) * .00166
        off = cKDTree(P[ear > .5]).query(P)[0]                          # … and it keeps clear of the ears
        self.inn = np.minimum(self.inn, off - .005)
        self.scalp = (headw > .35) & (np.sum(N * q, 1) > 0) & (rad > .8) & (off > .002)
        self.cover = np.where(self.scalp, smooth(-.002, .009, self.inn), 0)
        u = np.flatnonzero(self.scalp); self.skull = (cKDTree(unit(q[u])), rad[u])
        t = tris[np.all(self.scalp[tris], 1) & (self.inn[tris].max(1) > 0)]
        self.t, self.area = t, np.linalg.norm(np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]), axis=1) / 2

    def at(self, phi, th, out=1.):
        a, b = np.radians(phi), np.radians(th)
        return self.c + self.r * out * np.array([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)])

    def roots(self, n, weight=None):
        """n places on the scalp: their point, normal and the three vertices and shares they lie between."""
        w = self.area * self.cover[self.t].mean(1) * (1 if weight is None else weight[self.t].mean(1))
        i = self.rng.choice(len(self.t), n, p=w / w.sum()); a, b = self.rng.random((2, n)); f = a + b > 1; a[f], b[f] = 1 - a[f], 1 - b[f]
        bc = np.c_[1 - a - b, a, b]; mix = lambda X: np.einsum('nk,nk...->n...', bc, X[self.t[i]])
        return mix(self.P), unit(mix(self.N)), mix

    def crop(self, n=15000, top=.026):
        """A short textured cut: long enough on top to lift and fall to one side, the sides and back faded to the skin."""
        P, N, mix = self.roots(n); phi, th, inn = mix(self.phi), mix(self.th), mix(self.inn); rng = self.rng
        side = np.interp(th, [-20, -5, 10, 26, 42, 56], [.002, .003, .005, .009, .015, .022]); back = np.interp(th, [-48, -34, -15, 8, 32, 58], [.0015, .0025, .005, .01, .016, .021])
        front = np.interp(inn, [0, .008, .022], [.45 * top, .75 * top, top])
        wf = 1 - smooth(42, 60, phi); wb = smooth(118, 145, phi); L = side * (1 - wf) * (1 - wb) + front * wf + back * wb
        L = np.where(th > 55, np.maximum(L, .8 * top), L) * (.88 + .24 * rng.random(n))
        whorl = self.at(176, 60); flow = P - whorl; flow -= N * np.sum(flow * N, 1, keepdims=True); flow = unit(flow)
        fr = (1 - smooth(50, 85, phi)) * smooth(25, 45, th)                                           # the front of the top
        flow = unit(flow + fr[:, None] * np.array([-.75, .15, -.35]))                                 # swept to the figure's right, and back
        lift = (.2 + .5 * fr) * smooth(.004, .015, L) + .3 * (1 - smooth(.004, .015, L))
        # strands gather in locks: each leans towards its lock's own direction
        cl = P[rng.choice(n, 420, replace=False)]; ci = cKDTree(cl).query(P)[1]; lean = rng.normal(0, .2, (420, 3))[ci]
        d = unit(flow * (1 - lift)[:, None] + N * lift[:, None] + lean * smooth(.005, .018, L)[:, None] + rng.normal(0, .05, (n, 3)))
        s = np.linspace(0, 1, self.K)[None, :, None]; LL = L[:, None, None]
        pull = (cl[ci] - P) * .35 * smooth(.008, .02, L)[:, None]                                      # … and its tips close up
        S = P[:, None] - N[:, None] * .0005 + d[:, None] * LL * s + (flow * .35 - N * .3 * lift[:, None])[:, None] * LL * s ** 2 + pull[:, None] * s ** 2
        return S, np.full(n, .00011)

    def tail(self, n=9000, tie=(180, 36), length=.27):
        """A ponytail: every strand runs from its root over the skull to the tie, then hangs."""
        P, N, mix = self.roots(n); rng = self.rng; tree, rad = self.skull
        a = unit((P - self.c) / self.r); b = unit((self.at(*tie) - self.c) / self.r); b = np.broadcast_to(b, a.shape)
        w = np.arccos(np.clip(np.sum(a * b, 1), -1, 1))[:, None, None]; s = np.linspace(0, 1, 12)[None, :, None]; e = s * .93
        d = unit((np.sin((1 - e) * w) * a[:, None] + np.sin(e * w) * b[:, None]) / np.maximum(np.sin(w), 1e-6))
        g, i = tree.query(d.reshape(-1, 3), k=5); r = rad[i].mean(1).reshape(n, 12, 1)
        layer = rng.random((n, 1, 1)); up = (.0008 + (.002 + .0035 * layer) * smooth(0, .25, s) + .004 * s ** 4)                # over the skin: thicker towards the tie
        S1 = self.c + self.r * d * r + unit(d / self.r) * up; S1[:, 0] = P - N * .0005
        # the tail: a bundle round a line that leaves the head up and back, then falls
        T0 = self.at(*tie) + unit(self.at(*tie) - self.c) * .012; out = unit(self.at(tie[0], tie[1] + 14) - self.c)
        t = np.linspace(0, 1, 18)[None, :, None] * (.55 + .45 * rng.random((n, 1, 1)) ** .55)
        wave = .007 * np.sin(t * 7.5 + .6) * t
        c = T0 + out * (.058 * (1 - np.exp(-t * 5))) + np.array([0, -1., 0]) * length * (t ** 1.5) * .95 + np.array([.4, 0, 1.]) * wave + np.array([0, 0, .03]) * t ** 2
        lock = rng.integers(0, 46, n); la, lr = rng.random(46) * 2 * np.pi, np.sqrt(rng.random(46))                              # its strands in locks
        x = np.c_[lr * np.cos(la), lr * np.sin(la)][lock] + rng.normal(0, .17, (n, 2)); x = x[:, None] * (1 - .12 * t)
        bun = .0085 + .0185 * np.sin(np.pi * np.minimum(t, 1) ** .6) + .004 * t
        tg = unit(np.gradient(c, axis=1)); e1 = np.array([1., 0, 0]); e2 = np.cross(tg, e1)
        S2 = c + bun * (x[..., :1] * e1 + x[..., 1:] * e2)
        return np.concatenate([S1, S2], 1), np.full(n, .00013)


# ———————————————————————— the build ————————————————————————
def build(sex, out, skin=None):
    b = BUILDS[sex]; mb.RACE.clear(); mb.RACE.update(RACE[sex])
    cfg = json.load(open(find('targets/macrodetails/macro.json'))); groups = json.load(open(find('mesh_metadata/basemesh_vertex_groups.json')))
    P, VT, F, FT = read_obj(find('3dobjs/base.obj'))
    for name, w in mb.target_stack(cfg, b) + list(SHAPES[sex].items()) + list(FACE[sex].items()):
        try: i, d = mb.read_target(find(f'targets/{name}.target.gz'))
        except FileNotFoundError: print('  (no target', name + ')'); continue
        P[i] += w * d
    P *= .1
    if sex == 'female':
        i, d = mb.read_target(find('targets/breast/nipple-point-incr.target.gz')); mag = np.linalg.norm(d, axis=1)
        tips = [i[np.argmax(np.where(np.sign(P[i, 0]) == s, mag, -1))] for s in (1, -1)]; ok = mb.group_indices(groups, 'body')
        mb.flatten_nipples(P, tips, .014, .024, .05)
        on = np.zeros(len(P), bool); on[ok] = True
        for t in tips:      # … and as a sports top holds it, round rather than pointed: laid onto a ball fitted to the breast around the tip
            d = np.linalg.norm(P - P[t], axis=1); near = on & (np.sign(P[:, 0]) == np.sign(P[t, 0])) & (P[:, 2] > P[t, 2] - .06)
            q = P[near & (d > .024) & (d < .062)]; x = np.linalg.lstsq(np.c_[2 * q, np.ones(len(q))], np.sum(q * q, 1), rcond=None)[0]
            c = x[:3]; r = np.sqrt(x[3] + c @ c); w = np.where(near, 1 - smooth(.026, .058, d), 0); P += (c + unit(P - c) * r - P) * w[:, None]
    SP, hide = fit(SHOE, P); _, _, sf, _ = read_obj(os.path.join(PACK, SHOE + '.obj'))
    g = SP[:, 1].min(); P[:, 1] -= g; SP[:, 1] -= g                       # the shoes' soles on the floor

    rig = json.load(open(find(f'rigs/standard/rig.{mb.RIG}.json')))
    def joint(s):
        if s['strategy'] == 'CUBE': return P[mb.group_indices(groups, s['cube_name'])].mean(0)
        return P[s['vertex_index']] if s['strategy'] == 'VERTEX' else P[s['vertex_indices']].mean(0)
    kids = defaultdict(list)
    for nm, s in rig.items(): kids[s.get('parent') or ''].append(nm)
    face = set(); stack = list(kids['head'])
    while stack: x = stack.pop(); face.add(x); stack += kids[x]
    names = []
    def walk(p):
        for c in sorted(kids[p]):
            if c not in face: names.append(c); walk(c)
    walk('')
    bi = {nm: i for i, nm in enumerate(names)}; parents = [bi.get(rig[nm].get('parent') or '', -1) for nm in names]
    heads = np.array([joint(rig[nm]['head']) for nm in names])
    W = np.zeros((len(P), len(names)), np.float32)
    for bone, vw in json.load(open(find('rigs/standard/weights.default.json')))['weights'].items():
        tgt = bone if bone in bi else 'head' if bone in face else ('toe1-1.' + bone[-1]) if bone.startswith('toe') else None
        if tgt is None or not vw: continue
        vw = np.array(vw); W[vw[:, 0].astype(int), bi[tgt]] += vw[:, 1]
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)

    # the head's parts, at rest on this body
    extra = {}
    for part, name in HEAD[sex].items():
        HP, _ = fit(name, P); _, t, f, ft = read_obj(os.path.join(PACK, name + '.obj')); pad = lambda q: np.array([x if len(x) == 4 else x + [-1] for x in q])
        extra.update({f'{part}_P': HP, f'{part}_uv': t, f'{part}_F': pad(f), f'{part}_FT': pad(ft)})

    # the skin: the body's faces but for the foot inside the shoe; smoothed at the crotch; two subdivisions, its picture's
    # coordinates (a mesh of their own, with seams) in step
    ok = np.zeros(len(P), bool); ok[mb.group_indices(groups, 'body')] = True
    inside = np.zeros(len(P), bool); inside[[h for h in hide if h < len(P)]] = True; inside &= P[:, 1] < .058 * (SP[:, 2].max() - SP[:, 2].min()) / .297
    foot = W[:, [i for i, nm in enumerate(names) if nm.startswith(('foot', 'toe'))]].sum(1) > .8; inside |= foot & (P[:, 1] < .055)
    sel = [k for k, f in enumerate(F) if all(ok[v] for v in f) and not all(inside[v] for v in f)]
    used = np.zeros(len(P), bool)
    for k in sel: used[F[k]] = True
    ids = np.flatnonzero(used); remap = -np.ones(len(P), int); remap[ids] = np.arange(len(ids))
    ear = np.zeros((len(P), 1))
    for s in 'lr': ear[mb.read_target(find(f'targets/ears/{s}-ear-wing-incr.target.gz'))[0]] = 1      # (the target that bends the ear moves the ear alone)
    BP, BW, Q, T, UV = P[ids], np.c_[W, ear][ids], [[remap[v] for v in F[k]] for k in sel], [FT[k] for k in sel], VT
    hip_y = heads[bi['upperleg01.L'], 1]
    mb.fair(BP, Q, (np.abs(BP[:, 0]) < .05) & (BP[:, 1] > hip_y - .15) & (BP[:, 1] < hip_y + .01) & (BP[:, 2] > heads[bi['root'], 2] - .03))
    with np.errstate(invalid='ignore', divide='ignore'):
        for _ in range(2):
            BP, q, BW = mb.catmull_clark(BP, Q, BW); UV, t, _a = mb.catmull_clark(UV, T, np.zeros((len(UV), 1))); Q, T = q.tolist(), t.tolist()
    Q, T = np.array(Q), np.array(T); BW, ear = BW[:, :-1], BW[:, -1]; uv = np.zeros((len(BP), 2)); uv[Q.ravel()] = UV[T.ravel()]
    tris = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); N = mb.vertex_normals(BP, tris)
    extra['uvt'] = UV[np.concatenate([T[:, [0, 1, 2]], T[:, [0, 2, 3]]])].astype(np.float32)     # each corner's place in the skin picture
    mb.TRAPS.update(TRAPS); BP = BP + N * mb.traps(BP, N, BW, names, heads, sex)[:, None]; N = mb.vertex_normals(BP, tris)
    groove = mb.relax(carve(BP, N, BW, names, heads, sex), Q); cav1, cav0 = mb.cavity(BP - N * groove[:, None], Q), mb.cavity(BP, Q)
    mids, mwts, fib = regions(BP, N, BW, names, heads, GROUPS)
    mids, mwts = lats(BP, N, BW, names, heads, mids, mwts); mids, mwts = slope(BP, N, BW, names, heads, mids, mwts)
    wsum = lambda pats: BW[:, [i for i, nm in enumerate(names) if nm.startswith(pats)]].sum(1)
    hw = wsum(('head', 'neck02', 'neck03'))
    hair = Hair(BP, N, tris, wsum('head'), extra['eyes_P'], ear, sex)
    strands, radius = hair.crop() if sex == 'male' else hair.tail()
    ankle = heads[bi['foot.L'], 1]; low = wsum(('lowerleg', 'foot', 'toe')) > .5
    BP = BP - N * (np.where(low, .0045 * (1 - smooth(.078, .1, BP[:, 1])), 0))[:, None]      # the foot shrinks a little inside the shoe, so it never shows through
    for Ls, sg in (('L', 1), ('R', -1)) if sex in THICK else ():      # thicker arms than MakeHuman's strongest: pushed out from the bones' line
        a, b, c = (heads[bi[f'{k}.{Ls}']] for k in ('upperarm01', 'lowerarm01', 'wrist')); on = smooth(.4, .95, wsum(('upperarm', 'lowerarm'))) * (BP[:, 0] * sg > 0)
        seg = lambda p0, p1: (BP - p0) @ (p1 - p0) / ((p1 - p0) @ (p1 - p0)); un = lambda v: v / np.linalg.norm(v); tu, tf = seg(a, b), seg(b, c)
        past = smooth(-.04, .04, (BP - b) @ un(un(b - a) + un(c - b)))[:, None]; near = (1 - past) * (a + tu[:, None] * (b - a)) + past * (b + tf[:, None] * (c - b))
        BP = BP + (BP - near) * (on * (THICK[sex] * smooth(.05, .4, tu) * (1 - smooth(.45, .95, tf))))[:, None]
    sock = np.where(low, ankle + .062 - BP[:, 1], -.02)

    # the skin's weights, crisper where the torso hands over to the upper arm, most under the armpit: the chest and the
    # back then stay with the ribs when the arm goes up, instead of stretching flat
    Ws = mb.rigid_merge(BW, names, parents); tor = [i for i, nm in enumerate(names) if nm.startswith(('root', 'pelvis', 'spine', 'neck', 'clavicle'))]
    for Ls in 'LR':
        ua = bi[f'upperarm01.{Ls}']; u = Ws[:, ua].copy(); t = Ws[:, tor].sum(1); tot = u + t; r = u / np.maximum(tot, 1e-9)
        below = 1 - smooth(-.06, .01, BP[:, 1] - heads[ua, 1]); r2 = r + (smooth(*SHARP, r) - r) * (.35 + .65 * below); on = (u > 0) & (t > 1e-6)
        Ws[on, ua] = (tot * r2)[on]; Ws[np.ix_(on, tor)] *= ((tot * (1 - r2)) / np.maximum(t, 1e-9))[on][:, None]

    names, parents, heads, Ws = helpers(BP, Ws, names, parents, heads); bi = {nm: i for i, nm in enumerate(names)}

    # the shoes, on the foot; their front third on the toes
    sv, sq = big_pieces(sf, len(SP)); VP, VQ, vs, vu, sole, outs, panel, lace = trainers(SP[sv], sq)
    SW = np.zeros((len(VP), len(names)))
    for Ls, sg in (('L', 1), ('R', -1)):
        m = vs == sg; k = smooth(.66, .8, vu[m]); SW[m, bi[f'foot.{Ls}']] = 1 - k; SW[m, bi[f'toe1-1.{Ls}']] = k
    scav = mb.cavity(VP, VQ, .004, .0012)
    # the eyes, on the head (part 3), in the colours of their picture
    EP, EQ, ET, ef = extra.pop('eyes_P'), [list(f) for f in extra.pop('eyes_F')], extra.pop('eyes_uv'), [list(f) for f in extra.pop('eyes_FT')]
    al = sample(os.path.join(PACK, EYES), ET, mode='A')[:, 0]; on = [k for k, f in enumerate(ef) if al[f].mean() > .6]; EQ, ef = [EQ[k] for k in on], [ef[k] for k in on]     # (the clear layer over the iris left out)
    for vs in ('EP', 'ET'):
        if vs == 'EP': us = np.unique(np.concatenate(EQ)); EP, EQ = EP[us], [np.searchsorted(us, f).tolist() for f in EQ]
        else: us = np.unique(np.concatenate(ef)); ET, ef = ET[us], [np.searchsorted(us, f).tolist() for f in ef]
    EP, q, _a = mb.catmull_clark(EP, EQ, np.zeros((len(EP), 1))); ET, t, _a = mb.catmull_clark(ET, ef, np.zeros((len(ET), 1))); q, t = np.array(q.tolist()), np.array(t.tolist())
    euv = np.zeros((len(EP), 2)); euv[q.ravel()] = ET[t.ravel()]; eyec = sample(os.path.join(PACK, EYES), euv); ne = len(EP); EW = np.zeros((ne, len(names))); EW[:, bi['head']] = 1
    VQ = np.vstack([VQ, q + len(VP)]); VP = np.vstack([VP, EP]); SW = np.vstack([SW, EW]); scav = np.r_[scav, np.zeros(ne)]; sole, outs, panel = (np.r_[a, np.full(ne, -.02)] for a in (sole, outs, panel)); lace = np.r_[lace, np.full(ne, 2)]
    nb, ns = len(BP), len(VP); z = np.zeros(ns); neg = np.full(nb, -.02)
    AP = np.vstack([BP, VP]); AT = np.vstack([tris, VQ[:, [0, 1, 2]] + nb, VQ[:, [0, 2, 3]] + nb]); AW = np.vstack([Ws, SW])
    order = np.argsort(-AW, axis=1); top = order[:, :4]
    tw = np.maximum(np.take_along_axis(AW, top, 1) - np.take_along_axis(AW, order[:, 4:5], 1), 0)
    tw /= np.maximum(tw.sum(1, keepdims=True), 1e-9); q = np.round(tw * 65535).astype(int); q[:, 0] += 65535 - q.sum(1)
    if skin: return pack(out, sex, skin, BP, N, AP, AT, top, q, names, parents, heads, np.r_[groove, z], np.r_[cav1, scav], np.r_[cav0, scav], extra['uvt'], eyec, strands, radius,
                         dict(part=np.r_[np.zeros(nb), 1 + lace].astype(np.uint8), sole=np.r_[neg, sole], outsole=np.r_[neg, outs], panel=np.r_[neg, panel], sock=np.r_[sock, z - .02], scalp=np.r_[hair.cover, z], headw=np.r_[hw, z],
                              mids=np.vstack([mids, np.zeros((ns, 3), int)]).astype(np.uint8), mwts=np.vstack([mwts, np.zeros((ns, 3))]), fib=np.r_[fib, z], head=bi['head']))
    mb.write_glb(f'{out}/{sex}.glb', AP, AT, top, q, [nm.replace('.', '_') for nm in names], parents, heads,
                 {'_CARVE': np.r_[groove, z], '_CAVITY': (np.r_[cav1, scav], 'i8'), '_CAVITY0': (np.r_[cav0, scav], 'i8')})
    light, dark = (np.vstack([sample(os.path.join(PACK, s), uv), np.ones((ns - ne, 3)) * .5, eyec]) for s in SKINS[sex])
    np.savez_compressed(f'{out}/{sex}.npz', light=light.astype(np.float32), dark=dark.astype(np.float32), part=np.r_[np.zeros(nb), 1 + lace].astype(np.uint8),
                        sole=np.r_[neg, sole].astype(np.float32), outsole=np.r_[neg, outs].astype(np.float32), panel=np.r_[neg, panel].astype(np.float32), sock=np.r_[sock, z - .02].astype(np.float32),
                        mids=np.vstack([mids, np.zeros((ns, 3), int)]).astype(np.uint8), mwts=np.vstack([mwts, np.zeros((ns, 3))]).astype(np.float32), fib=np.r_[fib, z].astype(np.float32),
                        scalp=np.r_[hair.cover, z].astype(np.float32), headw=np.r_[hw, z].astype(np.float32), rest=AP.astype(np.float32), head=bi['head'],
                        strands=strands.astype(np.float32), radius=radius.astype(np.float32), **extra)
    print(f'{sex}: {nb} skin and {ns} shoe vertices, {len(AT)} triangles, {AP[:, 1].max():.3f} m tall in shoes, {len(strands)} strands, GLB {os.path.getsize(f"{out}/{sex}.glb") // 1024} KB')


def pack(out, sex, skin, BP, N, AP, AT, top, q, names, parents, heads, carve, cav1, cav0, uvt, eyec, strands, radius, per):
    """The finished person, as the style carries it: body.glb (with the relief of the skin picture pressed in, and a colour
    at each point for three.js), person.npz (what render.py needs besides) and the skin picture itself. skin: a folder with
    skin.jpg, bump.png and shape.npz (disp, ref, wear) made for this body's picture coordinates."""
    S = np.load(f'{skin}/shape.npz'); nb = len(BP); P = AP.copy(); P[:nb] += N * S['disp'][:, None]; pic = Image.open(f'{skin}/skin.jpg').convert('RGB'); F = AT[:len(uvt)]
    c = sample(f'{skin}/skin.jpg', uvt.reshape(-1, 2), 2048); col = np.zeros((nb, 3)); np.add.at(col, F.ravel(), c); col /= np.maximum(np.bincount(F.ravel(), minlength=nb), 1)[:, None]
    enc = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055); ref = enc(S['ref']); k = smooth(-.004, .002, S['wear'])[:, None]; col = col * (1 - k) + ref * k
    k = (.9 * per['scalp'][:nb])[:, None]; col = col * (1 - k) + np.array([.11, .085, .07]) * k; col = np.where(per['sock'][:nb, None] > 0, .9, col)
    shoe = np.where(per['sole'][nb:, None] > 0, np.array([.92, .91, .9]), np.where(per['panel'][nb:, None] > 0, np.array([.29, .31, .34]), np.array([.14, .15, .17]))); shoe = np.where(per['outsole'][nb:, None] > 0, np.array([.2, .21, .23]), shoe)
    shoe = np.where(per['part'][nb:, None] == 2, .88, shoe); shoe[-len(eyec):] = eyec; os.makedirs(out, exist_ok=True)
    mb.write_glb(f'{out}/body.glb', P, AT, top, q, [nm.replace('.', '_') for nm in names], parents, heads, {'_CARVE': carve * .45, '_CAVITY': (cav1, 'i8'), '_CAVITY0': (cav0, 'i8'), '_SKIN': (np.vstack([col, shoe]), 'rgb')})
    f2 = lambda a: np.asarray(a, np.float16); per = {k: f2(v) if np.asarray(v).dtype.kind == 'f' else v for k, v in per.items()}
    np.savez_compressed(f'{out}/person.npz', **per, uvt=np.round(np.clip(uvt, 0, 1) * 65535).astype(np.uint16), wear=f2(S['wear']), ref=S['ref'], eyec=np.round(eyec * 255).astype(np.uint8), strands=f2(strands - heads[per['head']]), hair0=heads[per['head']], radius=radius.astype(np.float32))
    pic.save(f'{out}/skin.jpg', quality=90); Image.open(f'{skin}/bump.png').convert('L').resize((2048, 2048), Image.LANCZOS).save(f'{out}/bump.jpg', quality=88)
    print(sex, 'packed:', {n: f'{os.path.getsize(f"{out}/{n}") / 1e6:.1f} MB' for n in ('body.glb', 'person.npz', 'skin.jpg', 'bump.jpg')})


def lats(P, N, W, names, heads, mids, mwts):
    """The lats as one sheet, as an anatomy chart draws them: from the armpit round the side of the ribs, narrowing down to
    the small of the back, their inner edge a V. (regions() leaves them in pieces, with the long back muscles between.)"""
    i = {nm: k for k, nm in enumerate(names)}; low, top = heads[i['root'], 1] + .05, heads[i['clavicle.L'], 1] - .15; ax = np.abs(P[:, 0]); t = np.clip((P[:, 1] - low) / (top - low), 0, 1)
    on = W[:, [k for nm, k in i.items() if nm.startswith(('root', 'spine', 'pelvis', 'clavicle'))]].sum(1); out = -N[:, 2] + .45 * N[:, 0] * np.sign(P[:, 0])
    rise = top - .035 + .09 * smooth(.06, .19, ax)
    B = np.minimum.reduce([ax - (.022 + .075 * t ** 1.3), .075 + .42 * t - ax, (rise - P[:, 1]) * .6, P[:, 1] - low, (out - .12) * .06]); w = np.clip(.36 + B / .03, 0, 1) * smooth(.4, .8, on)
    mids, mwts, g = mids.copy(), mwts.copy(), GROUPS.index('lats'); mwts[mids == g] = 0; mids[mids == g] = 0; k = np.argmin(mwts, 1); r = np.arange(len(P)); put = w > mwts[r, k]
    mids[r[put], k[put]] = g; mwts[r[put], k[put]] = w[put]; return mids, mwts


def slope(P, N, W, names, heads, mids, mwts):
    """The upper traps as seen from the front: the slope from the neck to the shoulder, down to the collarbone (regions() stops at its ridge)."""
    i = {nm: k for k, nm in enumerate(names)}; c = heads[i['clavicle.L']]; ax = np.abs(P[:, 0]); on = W[:, [k for nm, k in i.items() if nm.startswith(('spine', 'neck', 'clavicle', 'shoulder'))]].sum(1)
    w = smooth(.2, .45, N[:, 1]) * smooth(.052, .034, P[:, 2]) * smooth(.2, .17, ax) * smooth(.035, .055, ax) * smooth(c[1] + .0, c[1] + .025, P[:, 1]) * smooth(.4, .8, on) * (P[:, 1] < c[1] + .17)
    mids, mwts, g, r = mids.copy(), mwts.copy(), GROUPS.index('traps'), np.arange(len(P)); has = mids == g; k = np.where(has.any(1), has.argmax(1), np.argmin(mwts, 1)); put = w > mwts[r, k]
    mids[r[put], k[put]] = g; mwts[r[put], k[put]] = w[put]; return mids, mwts


def helpers(P, W, names, parents, heads):
    """Bones that keep a bent or turned joint full, where plain skinning would pinch it: a half-way bone at each shoulder,
    elbow, hip and knee (body.js turns it half as far as the limb), and two along the upper arm that take up its turn, so
    the deltoid's top stays with the shoulder however the arm turns. The weights are handed out again to suit."""
    names, parents, heads, W = list(names), list(parents), [h for h in heads], W.copy(); bi = {nm: i for i, nm in enumerate(names)}
    def bone(nm, par, at): bi[nm] = len(names); names.append(nm); parents.append(bi[par]); heads.append(np.array(at))
    for L in 'LR':
        S, E = heads[bi['upperarm01.' + L]], heads[bi['lowerarm01.' + L]]
        bone('upperarmH.' + L, 'clavicle.' + L, S); bone('upperarmM.' + L, 'upperarm01.' + L, S + (E - S) * .4); bone('upperarmT.' + L, 'upperarm01.' + L, S + (E - S) * .7)
        bone('lowerarmH.' + L, 'upperarmT.' + L, E); bone('upperlegH.' + L, 'pelvis.' + L, heads[bi['upperleg01.' + L]]); bone('lowerlegH.' + L, 'upperleg01.' + L, heads[bi['lowerleg01.' + L]])
    W = np.c_[W, np.zeros((len(P), len(names) - W.shape[1]))]
    col = lambda pat, L: [i for i, nm in enumerate(names) if re.match(pat, nm) and (nm[-1] == L or nm[-2] != '.')]
    for L in 'LR':
        S, E = heads[bi['upperarm01.' + L]], heads[bi['lowerarm01.' + L]]; t = (P - S) @ (E - S) / ((E - S) @ (E - S))
        u = W[:, bi['upperarm01.' + L]].copy(); g = smooth(.12, .86, t)
        W[:, bi['upperarm01.' + L]] = u * np.maximum(1 - 2 * g, 0); W[:, bi['upperarmM.' + L]] = u * (1 - np.abs(2 * g - 1)); W[:, bi['upperarmT.' + L]] = u * np.maximum(2 * g - 1, 0)
        for half, kid, par in (('upperarmH.', r'upperarm(01|M|T)', r'(root|spine|neck|clavicle)'), ('lowerarmH.', r'lowerarm0', r'upperarm(01|M|T)'),
                               ('upperlegH.', r'upperleg01', r'(root|spine|pelvis)'), ('lowerlegH.', r'lowerleg01', r'upperleg01')):
            a, b = col(kid, L), col(par, L); A, B = W[:, a].sum(1), W[:, b].sum(1); tot = A + B; on = (A > 1e-6) & (B > 1e-6); r = A / np.maximum(tot, 1e-9)
            W[np.ix_(on, a)] *= (np.maximum(2 * r - 1, 0) * tot / np.maximum(A, 1e-9))[on][:, None]; W[np.ix_(on, b)] *= (np.maximum(1 - 2 * r, 0) * tot / np.maximum(B, 1e-9))[on][:, None]
            W[on, bi[half + L]] = ((1 - np.abs(2 * r - 1)) * tot)[on]
    return names, parents, np.array(heads), W


def big_pieces(F, n, least=300):
    """The mesh's larger pieces (the shoes, without the socks): their vertices, and the faces on those."""
    par = np.arange(n)
    def root(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for f in F:
        for v in f[1:]: par[root(v)] = root(f[0])
    rt = np.array([root(i) for i in range(n)]); keep = np.bincount(rt, minlength=n)[rt] >= least
    ids = np.flatnonzero(keep); rm = -np.ones(n, int); rm[ids] = np.arange(len(ids))
    return ids, [[int(rm[v]) for v in f] for f in F if keep[f[0]]]


if __name__ == '__main__':
    # make_people.py OUT [male|female …] [--skin DIR]: --skin packs the finished person (see pack) instead of the bare build
    args = sys.argv[1:]; skin = args.pop(args.index('--skin') + 1) if '--skin' in args else None; args = [a for a in args if a != '--skin']
    os.makedirs(args[0], exist_ok=True)
    for s in args[1:] or ['male', 'female']: build(s, args[0], skin)
