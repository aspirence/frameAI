"""The muscle definition of the training mannequin: shallow grooves where one muscle meets the next, as a fitness
model's figure shows them (the six pads of the abdominals, the deltoid's border, the split between biceps and
triceps, the sweep and the teardrop of the quadriceps, the two heads of the calf, the valley of the spine).
make_bodies.py measures them on the subdivided mesh and stores them with the body; body.js carves them in, as deep
as the film asks (figure.definition), before it works out the normals, so the light finds every groove.

Each groove is a line drawn on a map of its region, a list of points (u, v, depth mm, half-width mm):
  · the torso, front or back: (x, y) in metres, y given from landmarks so the map fits any build;
  · a limb: (angle round the limb in degrees: 0 the outside, 90 the front, -90 the back, ±180 the inside;
    share of the way from the upper joint to the lower one).
Depth and width are drawn along the line from point to point, so a groove can fade in and out. A vertex sinks
along its normal by the deepest groove near it, with a Gaussian profile across the groove.
"""
import numpy as np


def limb_map(P, A, B, side):
    """Each vertex's angle round the limb A→B (degrees, as above), its share of the way along, and its distance
    from the limb's axis (metres); also the limb's length."""
    ax = B - A; L = np.linalg.norm(ax); ax = ax / L
    e1 = np.array([side, 0., 0.]) - ax * (side * ax[0]); e1 /= np.linalg.norm(e1)   # outwards
    e2 = np.cross(ax, e1)                                                             # forwards on the left side
    d = P - A; along = d @ ax; r = d - np.outer(along, ax)
    return np.degrees(np.arctan2((r @ e2) * side, r @ e1)), along / L, np.linalg.norm(r, axis=1), L


def groove(u, v, pts, mu, mv, wrap=False):
    """Depth (metres) of one groove at each vertex. u, v: the vertices' map coordinates; mu, mv: metres per unit
    of u and of v (arrays or numbers); wrap: u is an angle in degrees (differences taken round the circle)."""
    out = np.zeros(len(u))
    for (u0, v0, d0, s0), (u1, v1, d1, s1) in zip(pts[:-1], pts[1:]):
        du = u - u0; su = u1 - u0
        if wrap: du = (du + 180) % 360 - 180; su = (su + 180) % 360 - 180
        ax, ay = du * mu, (v - v0) * mv                      # the vertex, from the segment's start, in metres
        bx, by = su * mu, (v1 - v0) * mv                     # the segment
        bb = bx * bx + by * by + 1e-12
        s = np.clip((ax * bx + ay * by) / bb, 0, 1)
        dist2 = (ax - s * bx) ** 2 + (ay - s * by) ** 2
        depth = (d0 + s * (d1 - d0)) * 1e-3; sig = (s0 + s * (s1 - s0)) * 1e-3
        out = np.maximum(out, depth * np.exp(-dist2 / (2 * sig ** 2)))
    return out


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# —— the limbs' grooves: (angle °, share along, depth mm, half-width mm) ——
UPPER_ARM = [
    # the deltoid's lower border, front to back round the insertion on the outside of the arm
    [(128, -.04, 0, 5.8), (104, .1, 2.4, 5.2), (62, .3, 2.6, 5.2), (18, .44, 2.2, 5.2), (0, .47, 1.6, 4.6),
     (-18, .44, 2.2, 5.2), (-62, .3, 2.6, 5.2), (-104, .1, 2.4, 5.2), (-128, -.04, 0, 5.8)],
    # biceps from triceps, on the outside, from under the deltoid to the elbow
    [(6, .48, 0, 4.6), (24, .62, 2.2, 5.2), (34, .82, 2, 5.2), (40, .96, 0, 4.6)],
    # and on the inside
    [(172, .22, 0, 5.8), (166, .42, 2, 5.8), (160, .74, 2, 5.8), (150, .94, 0, 5.8)],
]
THIGH = [
    # rectus femoris from vastus lateralis: the outer sweep
    [(62, .16, 0, 8.7), (58, .32, 3, 8.7), (62, .6, 3, 8.7), (76, .8, 2.2, 7.2), (86, .9, 0, 7.2)],
    # rectus femoris from vastus medialis, down to the knee
    [(100, .42, 0, 7.2), (110, .58, 2.4, 7.2), (116, .76, 2.6, 7.2), (106, .9, 1.6, 7.2), (96, .96, 0, 7.2)],
    # the sartorius: from the outside of the hip across the front to the inside of the knee, under the teardrop
    [(96, .04, 0, 8.7), (110, .2, 2.4, 8.7), (140, .45, 3, 8.7), (166, .66, 3, 8.7), (182, .86, 2, 8.7), (186, .96, 0, 8.7)],
    # the outside of the thigh: a long shallow valley along the iliotibial band
    [(2, .3, 0, 13), (-4, .5, 1.6, 13), (-10, .8, 1.6, 11.6), (-10, .95, 0, 11.6)],
    # the hamstrings' split at the back
    [(-90, .36, 0, 8.7), (-94, .55, 2, 8.7), (-95, .8, 2, 8.7), (-95, .92, 0, 8.7)],
]
CALF = [
    # the calf's two heads, at the back
    [(-90, .06, 0, 6.2), (-90, .17, 3, 6.2), (-92, .32, 2.4, 6.2), (-96, .42, 0, 6.2)],
    # their lower border, lower on the inside (the medial head) than on the outside
    [(-18, .26, 0, 7.5), (-44, .4, 2.6, 7.5), (-86, .5, 3, 7.5), (-128, .58, 3, 7.5), (-160, .46, 2.4, 7.5), (-176, .32, 0, 7.5)],
    # tibialis anterior, beside the shin bone
    [(82, .1, 0, 6.2), (76, .26, 2, 6.2), (76, .6, 2, 6.2), (80, .8, 0, 6.2)],
    # the outside: the peroneals against the soleus
    [(2, .3, 0, 6.2), (-4, .5, 2, 6.2), (-10, .74, 0, 6.2)],
]


def carve(P, N, W, names, heads, sex):
    """How deep (metres) each vertex sinks into the grooves. P, N: rest positions and unit normals; W: skin weights
    (vertex × bone); names, heads: bones and their joints (y up, the figure facing +z)."""
    bi = {nm: i for i, nm in enumerate(names)}
    H = lambda nm: heads[bi[nm]]
    wsum = lambda pat: W[:, [i for i, nm in enumerate(names) if nm.startswith(pat)]].sum(1)
    k = 1.0 if sex == 'female' else 1.3                # his definition is deeper
    out = np.zeros(len(P))
    x, y = P[:, 0], P[:, 1]; ax = np.abs(x)

    # —— the torso ——
    torso = smooth(.35, .7, wsum(('root', 'spine', 'pelvis', 'breast', 'clavicle')))
    front = torso * smooth(.15, .45, N[:, 2]); back = torso * smooth(.15, .45, -N[:, 2])
    clav = H('clavicle.L')[1]
    # the navel: the deepest point of the front's midline between the hips and the ribs
    m = (ax < .015) & (N[:, 2] > .3) & (y > H('root')[1]) & (y < H('spine02')[1])
    navel = y[m][np.argmin(P[m, 2])] if m.any() else H('spine04')[1] + .015
    top = navel + .45 * (clav - navel)                 # the bottom of the breastbone
    pubis = H('upperleg01.L')[1] - .045
    band = (np.abs(y - navel) < .012) & (torso > .5) & (N[:, 2] > -.2)
    hw = .45 * ax[band].max() if band.any() else .055  # the rectus abdominis' half-width at the navel
    tor = []
    # the linea alba down the middle, fading out below the navel
    tor.append([(0, pubis + .03, 0, 4), (0, navel - .03, 1.6, 4), (0, navel + .01, 2.4, 4), (0, top - .01, 2.4, 4), (0, top + .01, 0, 4)])
    # the tendinous intersections: three lines across the rectus, a little higher at their ends
    for f, d in ((.04, 1.6), (.4, 2.2), (.72, 2.2)):
        yy = navel + f * (top - navel); w = hw * (1 + .25 * f) - .006
        for s in (1, -1):
            tor.append([(0, yy - .003, d, 3.5), (s * w * .55, yy, d, 3.5), (s * w, yy + .006, 0, 3.5)])
    # the outer edges of the rectus (the linea semilunaris), from the ribs to the pubis
    for s in (1, -1):
        tor.append([(s * hw * 1.12, top + .01, 0, 6), (s * hw * 1.08, top - .02, 2.6, 6), (s * hw, navel, 3, 6),
                    (s * hw * .7, pubis + .05, 2, 6), (s * hw * .55, pubis + .01, 0, 6)])
        # the iliac furrow, the V from the hip bone down to the pubis
        tor.append([(s * hw * 2.05, navel - .03, 0, 7), (s * hw * 1.8, navel - .055, 3, 7), (s * .045, pubis + .005, 2.4, 7), (s * .03, pubis - .015, 0, 7)])
    if sex == 'male':
        tor.append([(0, top + .01, 0, 6), (0, top + .04, 3, 6), (0, clav - .04, 3, 6), (0, clav - .02, 0, 6)])   # between the pecs
        for s in (1, -1):    # the pectoral's lower border, out to the armpit
            tor.append([(s * .01, top + .02, 0, 6), (s * .04, top + .005, 4, 6), (s * .09, top + .01, 4, 6), (s * .14, top + .06, 3, 6), (s * .16, top + .09, 0, 6)])
    for g in tor: out = np.maximum(out, front * k * groove(x, y, g, 1, 1))
    # the back: the valley of the spine between the long back muscles
    spine = [(0, H('root')[1] - .02, 0, 8), (0, H('root')[1] + .03, 4, 8), (0, H('neck01')[1] - .1, 3.5, 8), (0, H('neck01')[1] - .03, 0, 8)]
    out = np.maximum(out, back * k * groove(x, y, spine, 1, 1))

    # —— the limbs ——
    for side, L in ((1, 'L'), (-1, 'R')):
        mine = smooth(-.01, .01, side * x)             # this side's half of the body
        for grooves, a, b, member in (
                (UPPER_ARM, 'upperarm01', 'lowerarm01', wsum('upperarm') + .7 * wsum('shoulder01')),
                (THIGH, 'upperleg01', 'lowerleg01', wsum('upperleg')),
                (CALF, 'lowerleg01', 'foot', wsum('lowerleg'))):
            # (bone names carry the side after a dot here; wsum's prefix match takes both sides, mine keeps one)
            th, t, r, Ln = limb_map(P, H(f'{a}.{L}'), H(f'{b}.{L}'), side)
            mask = mine * smooth(.25, .6, member) * (r < .12)
            for g in grooves:
                out = np.maximum(out, mask * k * groove(th, t, g, r * np.pi / 180, Ln, wrap=True))
    return out
