"""Shapes the training mannequins' bodies in Blender with MPFB (the MakeHuman Plugin For Blender) for make_bodies.py
to finish. make_bodies.sh --blender runs it, in a private Blender profile with MPFB installed:

    blender -b --factory-startup -P make_bodies_blender.py -- OUT_DIR [female|male ...] [--muscle .9 --shape PART/TARGET=W ...]

The Blender route, for when Blender is at hand and the body should go further than MakeHuman's targets take it in
make_bodies.py: MPFB builds the human from the same sliders and part targets (BUILDS, RACE and SHAPES, with the same
command-line overrides, are read from make_bodies.py), and the shape can then be worked on here with all of Blender
(MPFB's other targets, a sculpt, a shape key of your own) before it is handed on. Add that work in shape() below.

For each body it writes OUT_DIR/<sex>.npy: every vertex of MakeHuman's base mesh (helpers included, in their order),
shaped, in MakeHuman's own units and axes (decimetres; y up, the figure facing +z). make_bodies.py --shaped OUT_DIR
does the rest exactly as on the Python route (the rig and skin weights, the egg head, subdivision, the carved
anatomy, the GLB), so both routes make the same kind of body and body.js treats them alike.

MPFB loads MakeHuman's files into Blender's axes, x, -z, y, times its scale factor; this script undoes exactly that,
and checks itself first: the unshaped mesh must come back as MakeHuman's base.obj, or it stops.
"""
import bpy, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import make_bodies as mb   # the builds, the part targets and the command line, shared with the Python route

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if not argv: sys.exit('make_bodies_blender.py: give the output folder after --, e.g. -- .frameai-tools/shaped female')
OUT, jobs = argv[0], mb.parse(argv[1:])[0]

import addon_utils
addon_utils.enable('bl_ext.user_default.mpfb', default_set=False, handle_error=None)
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
from bl_ext.user_default.mpfb.services.locationservice import LocationService

SCALE = .1
TARGETS = LocationService.get_mpfb_data('targets')
BASE, _ = mb.read_obj(LocationService.get_mpfb_data(os.path.join('3dobjs', 'base.obj')))


def to_mh(co):
    """Blender coordinates (MPFB's) → MakeHuman's."""
    return np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1) / SCALE


def coords(obj, key=None):
    """The mesh's vertices (or a shape key's), as an array."""
    data = (key.data if key else obj.data.vertices)
    co = np.zeros(len(data) * 3); data.foreach_get('co', co)
    return co.reshape(-1, 3)


def shape(body, sex, b, parts):
    """The body's shape beyond the sliders: MakeHuman's part targets, as make_bodies.py applies them. Further work on
    the shape (a sculpt, more targets, a shape key) goes here, before the shape is read back."""
    for name, w in parts.items():
        path = os.path.join(TARGETS, name + '.target.gz')
        if not os.path.isfile(path): print('  (no target', name + ')'); continue
        TargetService.load_target(body, path, weight=w, name=name.replace('/', '-'))


os.makedirs(OUT, exist_ok=True)
for sex, b, parts in jobs:
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    macro = dict(b); macro['race'] = dict(mb.RACE)
    # no helpers masked or dropped, the feet left where MakeHuman has them: the vertices stay one for one with base.obj
    body = HumanService.create_human(mask_helpers=False, detailed_helpers=True, extra_vertex_groups=True,
                                     feet_on_ground=False, scale=SCALE, macro_detail_dict=macro)
    keys = body.data.shape_keys
    basis = to_mh(coords(body, keys.reference_key) if keys else coords(body))
    if basis.shape != BASE.shape or np.abs(basis - BASE).max() > 1e-4:
        sys.exit(f'make_bodies_blender.py: MPFB\'s mesh does not map back onto base.obj ({basis.shape} vs {BASE.shape}, '
                 f'off by up to {np.abs(basis - BASE).max() if basis.shape == BASE.shape else "?"}); its axes or scale have changed')
    shape(body, sex, b, parts)
    # every shape key, mixed at its weight (MPFB's macro targets and the parts'), read back as one shape
    mix = body.shape_key_add(name='frameai-mix', from_mix=True)
    P = to_mh(coords(body, mix))
    np.save(os.path.join(OUT, sex + '.npy'), P)
    print(f'SHAPED {sex}: {len(P)} vertices → {os.path.join(OUT, sex + ".npy")}')
