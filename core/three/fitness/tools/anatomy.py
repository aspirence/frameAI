"""The muscles of the training mannequin, as a sculpted anatomy figure shows them: each muscle a rounded mass of its
own, meeting the next in a crease. make_bodies.py measures them on the subdivided mesh and stores them with the body
(how far each vertex moves in along its normal, < 0 out); body.js carves them in as deep as the film asks
(figure.definition: 1 as built, 2 twice as deep), before it works out the normals, so the light finds every mass.

Each muscle is drawn as the line down its middle, a list of points on the body, in one or more cells (its heads, its
bundles: the deltoid's three, the latissimus' upper and lower fibres). Every vertex belongs to the cell whose line is
nearest (measured across the surface, in the plane the skin makes there), so the cells tile the body like a mosaic and
two neighbours meet halfway between their lines. Away from that boundary a vertex stands at its cell's height there
(drawn along the line from point to point, so a muscle can be fuller at its belly and thin out to its ends); towards
it, it drops on a quarter ellipse, steep at the crease and round on top, over the cell's rounding R. Against another
muscle (or the same muscle on the other side) it drops all the way; against another cell of its own muscle only by the
muscle's `inner` share, so the heads read as one muscle. The two drops are reckoned apart (each from the nearest cell
of its kind), so neither jumps where the second nearest cell changes from one kind to the other. A cell with no height
is a flat plate: a tendon or a bone under the skin (the back of the elbow, the kneecap, the shin, the Achilles). A
cell claims nothing past its reach, nor where the skin turns away from its line or lies off its body parts, and it
fades out before those limits rather than stopping at a cliff. The crease, drawn vertex by vertex, would zigzag where
it crosses the mesh at a slant, so the distances are smoothed over each vertex's neighbours and the crease's very
bottom is rounded a little. All of it rides on a bare surface sunk SHRINK under the skin, so the muscles stand up out
of it, and nothing is carved round the armpits, which a raised arm stretches open.

A point is given on a map of its region and found on the body (the nearest vertex there):
  ('F', x, y)  the torso's front, ('B', x, y) its back: x across (the figure's left positive), y up, in the male
               figure's centimetres (scaled to this body's landmarks, so the same table fits her)
  ('S', f, y)  the torso's side: f from the back's midline (0) round to the front's (1), y as above
  ('UA' | 'FA' | 'TH' | 'CA' | 'NK', angle, share)  the upper arm's, forearm's, thigh's, calf's or neck's map: the angle
               round it in degrees (0 the outside, 90 the front, -90 the back, 180 the inside) and the share of the way
               from its upper joint to the lower (below 0: above that joint, on the torso)
Each point carries the muscle's height there (mm, his; hers are HER of it). Every muscle is drawn for the left side
and mirrored.
"""
import numpy as np
from scipy.spatial import cKDTree

SHRINK = .002                    # how far the bare surface sinks under the skin where the muscles are (m)
HER = .55                        # her muscles' heights, as a share of his
SMOOTH_R, SMOOTH_N, B0 = .004, 4, .0015   # the crease's smoothing: radius (m) and passes; its bottom's rounding (m)
T, UA, FA, TH, CA, NK = 'torso', 'upperarm', 'lowerarm', 'upperleg', 'lowerleg', 'neck'


def limb_map(P, A, B, side):
    """Each vertex's angle round the limb A→B (degrees, as above), its share of the way along, and its distance
    from the limb's axis (metres); also the limb's length."""
    ax = B - A; L = np.linalg.norm(ax); ax = ax / L
    e1 = np.array([side, 0., 0.]) - ax * (side * ax[0]); e1 /= np.linalg.norm(e1)   # outwards
    e2 = np.cross(ax, e1)                                                             # forwards on the left side
    d = P - A; along = d @ ax; r = d - np.outer(along, ax)
    return np.degrees(np.arctan2((r @ e2) * side, r @ e1)), along / L, np.linalg.norm(r, axis=1), L


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


TORSO = ('root', 'spine', 'pelvis', 'breast', 'clavicle')


def landmarks(P, N, W, names, heads):
    """What the torso's maps are placed from: heights (collarbones, waist, base of the neck, navel, the bottom of
    the breastbone, the pubis), the shoulder joint's distance from the midline, the rectus abdominis' half-width, and
    the midline's front and back (z) at each height."""
    bi = {nm: i for i, nm in enumerate(names)}
    H = lambda nm: heads[bi[nm]]
    torso = smooth(.35, .7, W[:, [i for i, nm in enumerate(names) if nm.startswith(TORSO)]].sum(1))
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; ax = np.abs(x)
    L = dict(clav=H('clavicle.L')[1], neck=H('neck01')[1], root=H('root')[1], spine02=H('spine02')[1],
             hip=H('upperleg01.L')[1], sj=H('upperarm01.L')[0])
    # the navel: the deepest point of the front's midline between the hips and the ribs
    m = (ax < .015) & (N[:, 2] > .3) & (y > L['root']) & (y < L['spine02'])
    L['navel'] = y[m][np.argmin(z[m])] if m.any() else H('spine04')[1] + .015
    L['top'] = L['navel'] + .45 * (L['clav'] - L['navel'])      # the bottom of the breastbone
    L['pubis'] = L['hip'] - .045
    band = (np.abs(y - L['navel']) < .012) & (torso > .5) & (N[:, 2] > -.2)
    L['hw'] = .45 * ax[band].max() if band.any() else .055        # the rectus abdominis' half-width at the navel
    # the midline's front and back, in 1 cm steps (where the side map's f runs from and to)
    ys = np.arange(L['root'] - .1, L['clav'] + .08, .01); zf, zb = [], []
    for yy in ys:
        mm = (np.abs(y - yy) < .006) & (ax < .03) & (torso > .3)
        zf.append(z[mm].max() if mm.any() else np.nan); zb.append(z[mm].min() if mm.any() else np.nan)
    ok = ~np.isnan(zf)
    L['ys'], L['zf'], L['zb'] = ys[ok], np.array(zf)[ok], np.array(zb)[ok]
    return L


# a muscle: (name, its body parts, the inner crease between its own cells 0..1, its cells); a cell: C(points
# [(map, a, b, height mm)], rounding R mm, weight mm (a head start over its neighbours), reach mm)
def C(pts, R=25, w=0, reach=70): return (pts, R, w, reach)


MUSCLES = [
    # —— chest, abdomen, flanks ——
    ('pectoralis', (T, UA), .3, [
        C([('F', 3, 148.5, 7), ('F', 9, 147.5, 9), ('F', 14.5, 146, 8), ('UA', 100, .04, 5)], 26),
        C([('F', 3, 140, 11), ('F', 9, 139.5, 14), ('F', 15, 141, 11), ('UA', 108, .12, 5)], 30, 4)]),
    ('rectus1', (T,), 1, [C([('F', 2.8, 131.7, 8), ('F', 3.4, 131.6, 8)], 18)]),
    ('rectus2', (T,), 1, [C([('F', 2.8, 127.2, 9), ('F', 3.4, 127.1, 9)], 18)]),
    ('rectus3', (T,), 1, [C([('F', 2.8, 122.4, 9), ('F', 3.4, 122.4, 9)], 18)]),
    ('rectus4', (T,), 1, [C([('F', 3, 117.6, 8), ('F', 3, 110, 7), ('F', 2.6, 102, 4)], 18)]),
    ('oblique', (T,), .3, [
        C([('F', 11.5, 119, 8), ('F', 12, 108, 10), ('F', 11, 100, 6)], 30),
        C([('S', .5, 128, 6), ('S', .5, 117, 10), ('S', .5, 106, 9)], 30)]),
    *[(f'serratus{i}', (T,), 1, [C([('S', .34, y + 1.2, 4), ('S', .48, y, 6), ('S', .6, y - 1.6, 4)], 10)])
      for i, y in enumerate((140, 136.3, 132.8, 129.3))],
    # —— back ——
    ('trapezius', (T, NK), .15, [
        C([('NK', -60, .8, 3), ('NK', -48, .35, 7), ('B', 6, 157, 9), ('B', 13, 154, 9), ('B', 20, 152, 6)], 30, 0, 90),
        C([('B', 5, 147, 5), ('B', 12, 148.5, 8), ('B', 18, 149.5, 6)], 18, 0, 90),
        C([('B', 3, 128, 3), ('B', 6, 135, 8), ('B', 9.5, 141.5, 7)], 18, 0, 90)]),
    ('infraspinatus', (T,), 1, [C([('B', 11.5, 142.5, 6), ('B', 15.5, 141.5, 10), ('B', 20, 142.5, 8)], 22)]),
    ('teresminor', (T, UA), 1, [C([('B', 17, 139.3, 6), ('B', 22, 140.3, 5)], 10)]),
    ('teresmajor', (T, UA), 1, [C([('B', 12.5, 135.5, 6), ('B', 17, 136.5, 9), ('B', 22, 138.5, 7), ('UA', -135, .08, 4)], 14)]),
    ('latissimus', (T, UA), .3, [
        C([('B', 8, 128, 6), ('B', 14, 130.5, 10), ('B', 20, 134, 9), ('UA', -145, .08, 4)], 28),
        C([('B', 8, 116, 6), ('B', 14, 120, 11), ('B', 19, 127, 10)], 30),
        C([('S', .25, 125, 8), ('S', .27, 113, 7)], 24)]),
    ('erector', (T,), 1, [C([('B', 3.4, 100, 6), ('B', 3.8, 108, 11), ('B', 3.5, 118, 9), ('B', 3, 128, 5)], 16)]),
    ('lumbarfascia', (T,), 1, [C([('B', 9, 103, 0), ('B', 8, 108, 0)], 10, -2, 40)]),
    # —— neck ——
    ('scm', (NK, T), 1, [C([('NK', 5, .45, 5), ('NK', 30, .05, 8), ('NK', 58, -.3, 6), ('NK', 76, -.48, 3)], 12)]),
    ('throat', (NK,), 1, [C([('NK', 90, .5, 2), ('NK', 90, .05, 2)], 14, 0, 40)]),
    # —— upper arm ——
    ('deltoid', (UA, T), .6, [
        C([('UA', 95, -.18, 7), ('UA', 78, .02, 13), ('UA', 52, .22, 11), ('UA', 20, .42, 5)], 30),
        C([('UA', 5, -.25, 7), ('UA', 5, -.05, 14), ('UA', 3, .2, 12), ('UA', 0, .42, 5)], 30),
        C([('UA', -92, -.18, 7), ('UA', -76, .02, 13), ('UA', -50, .22, 11), ('UA', -20, .42, 5)], 30)]),
    ('biceps', (UA,), .4, [
        C([('UA', 84, .3, 4), ('UA', 86, .5, 11), ('UA', 94, .72, 10), ('UA', 102, .9, 3)], 20),
        C([('UA', 122, .3, 4), ('UA', 118, .5, 11), ('UA', 110, .72, 10), ('UA', 104, .9, 3)], 20)]),
    ('brachialis', (UA,), 1, [C([('UA', 38, .55, 4), ('UA', 42, .72, 7), ('UA', 55, .9, 3)], 14)]),
    ('triceps', (UA,), .6, [
        C([('UA', -30, .3, 6), ('UA', -45, .45, 11), ('UA', -65, .6, 7)], 22),
        C([('UA', -130, .12, 6), ('UA', -126, .35, 12), ('UA', -115, .55, 9)], 24),
        C([('UA', -150, .62, 4), ('UA', -138, .76, 6)], 14)]),
    ('tricepstendon', (UA,), 1, [C([('UA', -100, .72, 0), ('UA', -100, .9, 0)], 10, -3, 40)]),
    ('coracobrachialis', (UA,), 1, [C([('UA', 158, .15, 4), ('UA', 154, .42, 5)], 12)]),
    ('elbow', (UA, FA), 1, [C([('UA', -10, .98, 0)], 10, -4, 30), C([('UA', 170, .98, 0)], 10, -4, 30)]),
    # —— forearm ——
    ('brachioradialis', (FA, UA), 1, [C([('UA', 30, .82, 3), ('FA', 72, -.05, 6), ('FA', 82, .12, 11), ('FA', 100, .35, 9), ('FA', 128, .6, 4)], 18)]),
    ('extcarpirad', (FA,), 1, [C([('FA', 40, .02, 5), ('FA', 45, .2, 9), ('FA', 55, .45, 6), ('FA', 70, .7, 2)], 14)]),
    ('extdigitorum', (FA,), 1, [C([('FA', 5, .05, 4), ('FA', 0, .25, 8), ('FA', -10, .5, 6), ('FA', -20, .8, 2)], 14)]),
    ('extcarpiuln', (FA,), 1, [C([('FA', -40, .1, 4), ('FA', -46, .32, 7), ('FA', -56, .62, 4)], 12)]),
    ('flexcarpiuln', (FA,), 1, [C([('FA', -118, .05, 5), ('FA', -124, .3, 8), ('FA', -120, .6, 5), ('FA', -110, .85, 2)], 14)]),
    ('flexors', (FA,), .5, [C([('FA', -168, .05, 6), ('FA', -174, .3, 10), ('FA', -165, .55, 6), ('FA', -150, .8, 2)], 16)]),
    ('pronator', (FA,), 1, [C([('FA', 176, 0, 4), ('FA', 160, .15, 8), ('FA', 142, .3, 4)], 12)]),
    ('wrist', (FA,), 1, [C([('FA', a, .98, 0)], 10, -3, 35) for a in (0, 90, 180, -90)]),
    # —— thigh ——
    ('vastuslat', (TH,), 1, [C([('TH', 25, .2, 6), ('TH', 28, .45, 14), ('TH', 40, .7, 13), ('TH', 55, .88, 5)], 34)]),
    ('rectusfem', (TH,), 1, [C([('TH', 85, .12, 6), ('TH', 85, .35, 13), ('TH', 88, .6, 12), ('TH', 90, .82, 5)], 26)]),
    ('vastusmed', (TH,), 1, [C([('TH', 122, .58, 5), ('TH', 128, .76, 14), ('TH', 120, .88, 8)], 24)]),
    ('sartorius', (TH,), 1, [C([('TH', 95, .02, 4), ('TH', 115, .2, 6), ('TH', 145, .45, 6), ('TH', 170, .68, 6), ('TH', -170, .9, 4)], 12, 4)]),
    ('adductors', (TH,), .5, [C([('TH', 160, .12, 7), ('TH', 166, .32, 11), ('TH', 170, .55, 6)], 28)]),
    ('gracilis', (TH,), 1, [C([('TH', -175, .25, 3), ('TH', -170, .55, 4), ('TH', -160, .85, 2)], 12)]),
    ('bicepsfem', (TH,), 1, [C([('TH', -55, .25, 6), ('TH', -62, .5, 11), ('TH', -70, .75, 8), ('TH', -75, .92, 3)], 24)]),
    ('semitend', (TH,), 1, [C([('TH', -120, .2, 6), ('TH', -120, .45, 11), ('TH', -125, .72, 8), ('TH', -135, .9, 3)], 24)]),
    ('itband', (TH,), 1, [C([('TH', 0, .45, 0), ('TH', -5, .85, 0)], 10, -6, 40)]),
    ('kneecap', (TH, CA), 1, [C([('TH', 88, .98, 0)], 10, -2, 40)]),
    # —— lower leg ——
    ('gastromed', (CA,), 1, [C([('CA', -125, .05, 6), ('CA', -122, .2, 14), ('CA', -118, .36, 10), ('CA', -112, .48, 3)], 22)]),
    ('gastrolat', (CA,), 1, [C([('CA', -60, .05, 5), ('CA', -62, .18, 12), ('CA', -65, .3, 8), ('CA', -70, .4, 3)], 20)]),
    ('soleusmed', (CA,), 1, [C([('CA', -150, .38, 4), ('CA', -150, .52, 7), ('CA', -140, .7, 3)], 16)]),
    ('soleuslat', (CA,), 1, [C([('CA', -32, .38, 4), ('CA', -32, .52, 6), ('CA', -40, .68, 2)], 14)]),
    ('achilles', (CA,), 1, [C([('CA', -90, .75, 0), ('CA', -90, .95, 0)], 10, -3, 40)]),
    ('tibialis', (CA,), 1, [C([('CA', 75, .08, 5), ('CA', 72, .3, 9), ('CA', 75, .55, 6), ('CA', 85, .8, 2)], 16)]),
    ('shin', (CA,), 1, [C([('CA', 112, .12, 0), ('CA', 112, .9, 0)], 10, -4, 40)]),
    ('peroneus', (CA,), 1, [C([('CA', 5, .1, 4), ('CA', 0, .3, 7), ('CA', -5, .55, 4), ('CA', -10, .75, 2)], 12)]),
    ('extdiglong', (CA,), 1, [C([('CA', 40, .15, 3), ('CA', 40, .4, 5), ('CA', 45, .7, 2)], 10)]),
]

# the limbs' maps: (upper joint, lower joint, the bones whose skin is the limb, the map's radius for finding points)
LIMBS = {'UA': ('upperarm01', 'lowerarm01', ('upperarm', 'shoulder01'), .05), 'FA': ('lowerarm01', 'wrist', ('lowerarm',), .04),
         'TH': ('upperleg01', 'lowerleg01', ('upperleg',), .07), 'CA': ('lowerleg01', 'foot', ('lowerleg',), .05)}
# each body part's bones: a cell claims only skin these carry (its muscle's parts, summed)
GROUPS = {T: TORSO + ('shoulder01',), UA: ('upperarm', 'shoulder01'), FA: ('lowerarm', 'wrist'), TH: ('upperleg',),
          CA: ('lowerleg',), NK: ('neck',)}


class Surface:
    """The maps: finds the vertex for a map point (the nearest vertex of that region, on its map)."""
    def __init__(self, P, N, W, names, heads, L):
        self.P, self.N, self.L = P, N, L
        bi = {nm: i for i, nm in enumerate(names)}
        self.H = lambda nm: heads[bi[nm]]
        self.wsum = lambda pats: W[:, [i for i, nm in enumerate(names) if nm.startswith(pats)]].sum(1)
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        torso = smooth(.35, .7, self.wsum(TORSO) + .8 * self.wsum('shoulder01'))
        self.sets = {}
        def mk(key, mask, uv):
            idx = np.flatnonzero(mask); self.sets[key] = (idx, cKDTree(uv[idx]))
        mk('F', (torso > .5) & (N[:, 2] > .2), np.c_[x, y])
        mk('B', (torso > .5) & (N[:, 2] < -.2), np.c_[x, y])
        for s, k in ((1, 'S+'), (-1, 'S-')):
            mk(k, (torso > .5) & (s * N[:, 0] > .35) & (s * x > .03), np.c_[z, y])
        self.limb = {}
        for code, (a, b, grp, rr) in LIMBS.items():
            for s, S in ((1, 'L'), (-1, 'R')):
                th, t, r, Ln = limb_map(P, self.H(f'{a}.{S}'), self.H(f'{b}.{S}'), s)
                m = (s * x > .01) & (self.wsum(grp) > .35) & (r < .13)
                ang = np.radians(th)
                mk(f'{code}{S}', m, np.c_[rr * np.cos(ang), rr * np.sin(ang), t * Ln])
                self.limb[f'{code}{S}'] = (rr, Ln)
        th, t, r, Ln = limb_map(P, self.H('neck01'), self.H('head'), 1)
        m = ((self.wsum('neck') > .3) | ((torso > .3) & (y > L['clav'] - .03))) & (r < .12) & (y < self.H('head')[1] + .03)
        ang = np.radians(th)
        mk('NK', m, np.c_[.06 * np.cos(ang), .06 * np.sin(ang), t * Ln]); self.limb['NK'] = (.06, Ln)
        # the male figure's centimetres → this body's metres: across, by the shoulder joints' spread (his .2486 m from the
        # midline); up, from the collarbones (his at 1.519 m) by the collarbones' height over the waist (his .511 m)
        self.sx = L['sj'] / .2486; self.hu = L['clav'] - L['root']

    def find(self, spec, side):
        m, a, b = spec[:3]
        L = self.L
        if m in ('F', 'B'):
            idx, tree = self.sets[m]; q = (side * a / 100 * self.sx, L['clav'] + (b / 100 - 1.519) * self.hu / .511)
        elif m == 'S':
            Y = L['clav'] + (b / 100 - 1.519) * self.hu / .511
            zb, zf = np.interp(Y, L['ys'], L['zb']), np.interp(Y, L['ys'], L['zf'])
            idx, tree = self.sets['S+' if side > 0 else 'S-']; q = (zb + a * (zf - zb), Y)
        else:
            key = 'NK' if m == 'NK' else f"{m}{'L' if side > 0 else 'R'}"
            # (limb_map's angle round the neck runs the other way: its 90 is the back; the table's 90 is the front)
            ang = np.radians((-a if side > 0 else 180 + a) if m == 'NK' else a); rr, Ln = self.limb[key]
            idx, tree = self.sets[key]; q = (rr * np.cos(ang), rr * np.sin(ang), b * Ln)
        return idx[tree.query(q)[1]]


def cell_distance(P, N, vi, Hs, member, reach):
    """Distance (m) of each vertex from a cell's line over the surface, and the line's height at the nearest point.
    Where a vertex's own normal turns away from the line's, where it lies far off the line's tangent plane (the far
    side of a limb) or off the cell's body parts (member, its skin weight there), it counts as farther, up to the
    cell's reach at the hard limit (inf past it): so a cell's claim fades out instead of stopping at a cliff."""
    n = len(P); D = np.full(n, np.inf, np.float32); Hh = np.zeros(n, np.float32)
    A3, Nn = P[vi], N[vi]
    segs = [(k, k + 1) for k in range(len(vi) - 1)] or [(0, 0)]
    for i, j in segs:
        a, b = A3[i], A3[j]
        lo, hi = np.minimum(a, b) - reach, np.maximum(a, b) + reach
        idx = np.flatnonzero(np.all((P > lo) & (P < hi), 1) & (member > .15))
        if not len(idx): continue
        p = P[idx]; ab = b - a; L2 = ab @ ab
        t = np.clip((p - a) @ ab / L2, 0, 1) if L2 > 1e-12 else np.zeros(len(idx))
        c = a + t[:, None] * ab
        nc = Nn[i] + t[:, None] * (Nn[j] - Nn[i]); nc /= np.linalg.norm(nc, axis=1, keepdims=True)
        d = p - c; dn = np.sum(d * nc, 1); dt = np.sqrt(np.maximum(np.sum(d * d, 1) - dn * dn, 0))
        cosn = np.sum(N[idx] * nc, 1); off = np.abs(dn) / (.5 * reach + .5 * dt)
        pen = reach * (np.clip((.6 - cosn) / .4, 0, 1) ** 2 + np.clip((off - .6) / .4, 0, 1) ** 2
                       + np.clip((.5 - member[idx]) / .35, 0, 1) ** 2)
        de = dt + pen
        de = np.where((cosn > .2) & (off < 1) & (de < reach), de, np.inf).astype(np.float32)
        better = de < D[idx]
        D[idx[better]] = de[better]; Hh[idx[better]] = (Hs[i] + t[better] * (Hs[j] - Hs[i]))
    return D, Hh


def masses(P, N, W, names, heads, sex, L, keep=False):
    """The muscles' height over the bare surface at each vertex (m), and (keep) which cell each vertex belongs to."""
    S = Surface(P, N, W, names, heads, L)
    kh = HER if sex == 'female' else 1.
    n = len(P); K = 6
    # each vertex's K nearest cells, nearest first: distance, cell, that cell's height there
    dk = np.full((n, K), np.inf, np.float32); ik = np.full((n, K), -1, np.int32); hk = np.zeros((n, K), np.float32)
    cells = []   # (muscle and side, muscle index, R, reach)
    for mi, (name, parts, inner, cl) in enumerate(MUSCLES):
        member = np.minimum(sum(S.wsum(GROUPS[p]) for p in parts), 1)
        for side in (1, -1):
            for pts, R, w, reach in cl:
                vi = np.array([S.find(p, side) for p in pts])
                Hs = np.array([p[3] for p in pts], np.float32) * 1e-3 * kh
                D, Hh = cell_distance(P, N, vi, Hs, member, reach * 1e-3)
                D = D - np.float32(w * 1e-3)
                ci = len(cells); cells.append((2 * mi + (side < 0), mi, R * 1e-3, (reach - w) * 1e-3))
                rows = np.flatnonzero(D < dk[:, -1])
                if not len(rows): continue
                cd = np.c_[dk[rows], D[rows]]; cc = np.c_[ik[rows], np.full(len(rows), ci, np.int32)]; ch = np.c_[hk[rows], Hh[rows]]
                o = np.argsort(cd, 1, kind='stable')[:, :K]
                dk[rows], ik[rows], hk[rows] = (np.take_along_axis(x, o, 1) for x in (cd, cc, ch))
    d1, id1, H1 = dk[:, 0], ik[:, 0], hk[:, 0].copy(); has = id1 >= 0; c1 = np.maximum(id1, 0)
    key = np.array([c[0] for c in cells]); mus = np.array([c[1] for c in cells])
    Rc = np.array([c[2] for c in cells], np.float32); Rch = np.array([c[3] for c in cells], np.float32)
    inner = np.array([m[2] for m in MUSCLES], np.float32)
    R1 = np.where(has, Rc[c1], 1)
    # two creases: against the nearest cell of another muscle (or the other side's), down to nothing, and against the
    # nearest other cell of the same muscle (its heads, its bundles), down by the muscle's `inner`; each one as far past
    # halfway to that cell's line (or to this cell's reach) as the rounding allows. Kept apart, neither jumps where the
    # second nearest cell changes from one kind to the other
    kk = np.where(ik >= 0, key[np.maximum(ik, 0)], -1); rr = np.arange(n)
    def first(mask):
        j = np.argmax(mask, 1); return np.where(mask[rr, j], dk[rr, j], np.inf)
    d_diff = first((ik >= 0) & (kk != kk[:, :1]))
    other = (ik >= 0) & (kk == kk[:, :1]); other[:, 0] = False; d_same = first(other)
    with np.errstate(invalid='ignore'):      # (inf - inf where no cell claims a vertex: those are set just below)
        b_d = np.maximum(np.minimum(np.minimum((d_diff - d1) / 2, R1), np.where(has, Rch[c1] - d1, 0)), 0)
        b_s = np.maximum(np.minimum((d_same - d1) / 2, R1), 0)
    b_d, b_s = np.where(has, b_d, 0), np.where(has, b_s, R1)
    # the crease's line, drawn vertex by vertex, zigzags where it crosses the mesh at a slant: smooth the distances to
    # it (and the heights) over each vertex's neighbours, then round the crease's very bottom a little (b0)
    nb_d, nb = cKDTree(P).query(P, k=9)
    wk = np.exp(-(nb_d / SMOOTH_R) ** 2) * (nb_d < 3 * SMOOTH_R); wk /= wk.sum(1, keepdims=True)
    for _ in range(SMOOTH_N):
        b_d = .4 * b_d + .6 * np.sum(wk * b_d[nb], 1); b_s = .4 * b_s + .6 * np.sum(wk * b_s[nb], 1)
        H1 = .5 * H1 + .5 * np.sum(wk * H1[nb], 1)
    # a quarter ellipse: 0 at the crease, 1 a rounding away
    qe = lambda b: np.sqrt(np.clip(1 - (1 - np.minimum((np.sqrt(b * b + B0 * B0) - B0) / R1, 1)) ** 2, 0, 1))
    h = np.where(has, H1 * qe(b_d) * (1 - inner[mus[c1]] * (1 - qe(b_s))), 0)
    return (h, id1) if keep else h


# which of the film's muscle groups (mannequin.js MUSCLES) a muscle lights up with; a tuple: one for each of its cells.
# The muscles left out (tendons, the kneecap, the shin) belong to no group, and end the groups beside them
LIGHTS = {
    'pectoralis': 'pecs', **{f'rectus{i}': 'abs' for i in (1, 2, 3, 4)}, 'oblique': 'obliques', **{f'serratus{i}': 'obliques' for i in range(4)},
    'trapezius': ('traps', 'upperBack', 'upperBack'), 'infraspinatus': 'upperBack', 'teresminor': 'upperBack', 'teresmajor': 'upperBack',
    'latissimus': 'lats', 'erector': 'lowerBack', 'lumbarfascia': 'lowerBack', 'deltoid': ('deltFront', 'deltSide', 'deltRear'),
    'biceps': 'biceps', 'brachialis': 'biceps', 'triceps': 'triceps', 'tricepstendon': 'triceps', 'coracobrachialis': 'triceps',
    **{m: 'forearms' for m in ('brachioradialis', 'extcarpirad', 'extdigitorum', 'extcarpiuln', 'flexcarpiuln', 'flexors', 'pronator')},
    'vastuslat': 'quads', 'rectusfem': 'quads', 'vastusmed': 'quads', 'sartorius': 'quads', 'adductors': 'adductors', 'gracilis': 'adductors',
    'bicepsfem': 'hamstrings', 'semitend': 'hamstrings', 'itband': 'quads',
    'gastromed': 'calves', 'gastrolat': 'calves', 'soleusmed': 'calves', 'soleuslat': 'calves', 'glutemax': 'glutes', 'glutemed': 'glutes',
    'clavicular': 'pecs', 'rhomboid': 'upperBack', 'thightop': 'quads', 'calfmid': 'calves', 'hammid': 'hamstrings',
}
# drawn only to light up: the glutes, whose shape is the body's own, and what the masses leave bare: the top of the chest,
# between the shoulder blades, between the heads of the thigh's and the calf's muscles
LIT = [
    ('glutemax', (T, TH), 0, [
        C([('B', 3.5, 99, 0), ('B', 9, 95, 0), ('TH', -42, .05, 0)], 40, 0, 90),
        C([('B', 3.2, 91, 0), ('B', 8, 88, 0), ('TH', -62, .1, 0)], 40, 0, 90)]),
    ('glutemed', (T, TH), 0, [C([('S', .42, 101, 0), ('TH', -12, -.1, 0)], 30, 0, 80)]),
    ('clavicular', (T,), 0, [C([('F', 3.5, 150.3, 0), ('F', 10, 149.8, 0), ('F', 14.5, 148.2, 0)], 12)]),
    ('rhomboid', (T,), 0, [C([('B', 3.2, 147, 0), ('B', 4.5, 141, 0), ('B', 3.2, 133, 0)], 20)]),
    ('thightop', (TH, T), 0, [C([('TH', 62, .06, 0), ('TH', 58, .3, 0), ('TH', 62, .5, 0)], 24), C([('TH', 88, .0, 0), ('TH', 90, .2, 0)], 26), C([('TH', 112, .28, 0), ('TH', 114, .52, 0)], 22)]),
    ('hammid', (TH,), 0, [C([('TH', -90, .14, 0), ('TH', -92, .6, 0)], 26)]),
    ('calfmid', (CA,), 0, [C([('CA', -92, .08, 0), ('CA', -92, .4, 0)], 16), C([('CA', -92, .42, 0), ('CA', -92, .6, 0)], 24)]),
]
FILL = .012                      # a gap between two muscles of one group is filled in up to about twice this (m)
EDGE = .04                       # a group's weight runs from 0 to 1 over this much of the skin (m), .36 at its edge


def regions(P, N, W, names, heads, groups, L=None):
    """The muscle groups' regions, for lighting them up: each vertex's three strongest groups (their index in `groups`,
    0 for none), their weights (0..1: .36 on the group's edge, rising inwards, so the edge can be drawn between
    vertices), and the fibre coordinate (m): how far the vertex lies to one side of its muscle's line, so lines of equal
    value run along the muscle. A group ends halfway to the nearest muscle of another group, or a little past its own
    muscle's rounding where it has no neighbour."""
    L = L or landmarks(P, N, W, names, heads); S = Surface(P, N, W, names, heads, L)
    # on the torso the skin's direction is taken over some 4 cm, so a breast or a rib doesn't bend the regions' edges
    u = np.flatnonzero(S.wsum(TORSO) > .6)[::9]; d, i = cKDTree(P[u]).query(P, k=28); w = np.exp(-(d / .03) ** 2)
    Nt = np.einsum('nk,nkd->nd', w, N[u][i]); Nt /= np.maximum(np.linalg.norm(Nt, axis=1, keepdims=True), 1e-9)
    k = smooth(.6, .9, S.wsum(TORSO))[:, None]; N = N + (Nt - N) * k; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    n = len(P); G = len(groups); far = .09
    D = np.full((n, G + 1), far, np.float32); E = np.zeros((n, G), np.float32)     # distance (the last: no group), room left
    best = np.full(n, np.inf, np.float32); fib = np.zeros(n, np.float32)
    for name, parts, _, cl in MUSCLES + LIT:
        if name in ('scm', 'throat'): continue
        member = np.minimum(sum(S.wsum(GROUPS[p]) for p in parts), 1); to = LIGHTS.get(name)
        for side in (1, -1):
            for k, (pts, R, w, reach) in enumerate(cl):
                vi = np.array([S.find(p, side) for p in pts]); g = groups.index(to[k] if isinstance(to, tuple) else to) if to else G
                d, _ = cell_distance(P, N, vi, np.zeros(len(vi), np.float32), member, reach * 1e-3); d = d - np.float32(w * 1e-3)
                D[:, g] = np.minimum(D[:, g], d)
                if g == G: continue
                E[:, g] += np.where(np.isfinite(d), np.exp(np.minimum((R * 1.1 + 4) * 1e-3 - d, .06) / FILL), 0)      # (a soft maximum over the group's cells)
                idx = np.flatnonzero(d < best)
                if not len(idx): continue
                best[idx] = d[idx]; a3, n3 = P[vi], N[vi]; q = np.full(len(idx), np.inf); f = np.zeros(len(idx))
                for i in range(max(1, len(vi) - 1)):      # the side of the line's nearest stretch
                    ab = a3[min(i + 1, len(vi) - 1)] - a3[i]; l2 = max(ab @ ab, 1e-9); r = P[idx] - a3[i]
                    t = np.clip(r @ ab / l2, 0, 1); r = r - t[:, None] * ab; dd = np.sum(r * r, 1); m = dd < q
                    q[m] = dd[m]; f[m] = (r @ np.cross(n3[i], ab / np.sqrt(l2)))[m]
                fib[idx] = f * side
    near = np.sort(D, 1)[:, :2]; other = np.where(D[:, :G] <= near[:, :1], near[:, 1:], near[:, :1])     # the nearest of another group
    B = np.clip(np.minimum((other - D[:, :G]) / 2, FILL * np.log(np.maximum(E, 1e-3))), -.03, .04)
    nb_d, nb = cKDTree(P).query(P, k=9); wk = np.exp(-(nb_d / .008) ** 2); wk /= wk.sum(1, keepdims=True)
    for _ in range(5): B = np.einsum('nk,nkg->ng', wk, B[nb])
    wt = np.clip(.36 + B / EDGE, 0, 1); wt[:, 0] = 0
    ids = np.argsort(-wt, 1)[:, :3]; wts = np.take_along_axis(wt, ids, 1)
    return np.where(wts > 0, ids, 0), wts, fib


def carve(P, N, W, names, heads, sex):
    """How far each vertex moves in along its normal (m; < 0 out): the bare surface's sink (none on the head, the hands
    and the feet, which have no muscles drawn) less the muscles' height, and nothing round the armpits."""
    L = landmarks(P, N, W, names, heads)
    up = masses(P, N, W, names, heads, sex, L)
    bi = {nm: i for i, nm in enumerate(names)}
    wsum = lambda pat: W[:, [i for i, nm in enumerate(names) if nm.startswith(pat)]].sum(1)
    bare = smooth(.3, .7, wsum(('head', 'finger', 'metacarpal', 'wrist', 'foot', 'toe')))
    shrink = SHRINK * (1 - bare) * (.6 if sex == 'female' else 1.)
    H = lambda nm: heads[bi[nm]]
    fade = np.ones(len(P))      # the armpits: a ball's worth round the hollow under each shoulder joint
    for side, Ls in ((1, 'L'), (-1, 'R')):
        a = H(f'upperarm01.{Ls}'); s = abs(a[0]) / .25
        vault = a + np.array([-side * .035, -.075, -.005]) * s
        fade *= smooth(.035 * s, .075 * s, np.linalg.norm(P - vault, axis=1))
    return (shrink - up) * fade
