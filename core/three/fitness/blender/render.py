"""Draws a fitness film's frames with Blender's Cycles, from what export.mjs wrote (the set, the figure, every frame).

    python render.py --data DIR [--out DIR/frames] [--frames 0:360] [--still 24,96] [--samples 8] [--plate-samples 24]
                     [--full] [--device auto|cpu|gpu] [--fstop 0.8] [--resume] [--keep] [--tune key=1.3,front=.5,env=.7]
                     [--stride 2 --offset 0] [--threads 4] [--plate-only] [--every] [--tag w1]

Run it with the Python that has Blender's bpy module (render.sh finds it: .frameai-tools/blender/venv; setup.sh deps blender
installs it, with numpy and Pillow). Writes one PNG per frame (00000.png …) into --out; render.sh lays the overlay over
them and makes the film.

Two ways to draw the film:
  · the quick way (the default, for a computer without a graphics card, as in a Claude chat): in each shot (the page's
    cuts: frames.json's shot) the camera stands still in Blender. The shot's empty room is drawn once (plateNNN.png),
    with the kit that stands still through the shot (a bench, a cable tower); then each frame draws only the figure and
    what moves with it (a barbell, a cable, a machine's lever), with few samples, denoised. Without a graphics card
    nearly all of the time goes into those samples, so none are spent on the room: the camera sees the plate on its
    surfaces (over_plate) and a ray ends there, and the figure's shadows on it are worked out apart (shade). The room
    still lights, shades and reflects as always. The page's slow push-in and sway are done afterwards in 2D, on a
    frame drawn a little larger than the film for that. So frames of a shot with the same pose
    need one picture between them, and a rep goes down as it went up and then starts again (motions.js repOf): about
    half of a film's frames have a picture of their own, a quarter with one shot per exercise. --every draws them all.
  · --full: every frame drawn whole, with the page's moving camera (for a graphics card).
For the quick way to be right, the figure must not change the room outside what is drawn: so only the lights that cast
shadows on the page (castShadow; in the gym, the key) throw the figure's shadow, as three.js does. The room's own
shadows stay, from every light.

What it does, so the frames match the three.js film they came from:
  · the set and the props: scene.glb through Blender's glTF importer (its materials become Principled BSDFs); a
    mesh's userData comes as custom properties: cameraOnly (seen, but light passes through), surface ('rubber' or
    'wood': a procedural texture on its plain colour). A prop (or piece of kit) is shown in a frame only if the frame
    places it;
  · the lights: three.js's, converted (a spot of I candela with decay 2 is a Cycles spot of 4πI watts; a hemisphere light
    and the environment, from its panorama, become the world's light), with soft shadows;
  · the figure: a mesh built from body.json, skinned each frame in numpy with three.js's own matrices (so it deforms
    exactly as on the page), and a shader made of nodes that redoes body.js's: the clothing's edge from its signed
    distance (with stitching and a woven texture), the creases darkened, the working muscles in their colour with
    fibres running along them;
  · the camera: three.js's, with its field of view and its focus;
  · Khronos PBR Neutral tone mapping, as the page's renderer uses.
--tune (and the film's own, from the page: FILM.blender) adjusts the look: a light's name on the page (key, front, rim,
…), env or hemi multiply that light; exposure adds stops; coat, sss, rough set the skin's clear coat, subsurface and
roughness; cavity multiplies how dark the creases between muscles are; fibers presses the muscles' fibres into the
bare skin (0 none, .5 clear); cloth multiplies the clothing's colour, sheen
sets its sheen. (The figure's own settings don't touch the empty gym, so changing them keeps the plate.)
Positions arrive in three.js's axes (y up) and are turned into Blender's (z up): (x, y, z) → (x, -z, y).
"""
import argparse, hashlib, json, math, os, sys, time, warnings
import numpy as np
import bpy
from mathutils import Matrix, Vector

ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
ap.add_argument('--data', required=True, help='the folder export.mjs wrote')
ap.add_argument('--out', help='where the frames go (default DATA/frames)')
ap.add_argument('--frames', help='a range a:b (default all)')
ap.add_argument('--still', help='only these frames, e.g. 24,96')
ap.add_argument('--samples', type=int, default=8, help='Cycles samples per pixel for a frame, at most (adaptive; denoised)')
ap.add_argument('--plate-samples', type=int, default=24, help='the quick way: samples for the empty gym, drawn once')
ap.add_argument('--full', action='store_true', help='draw every frame whole, with the moving camera (slow without a graphics card)')
ap.add_argument('--device', default='auto', choices=['auto', 'cpu', 'gpu'])
ap.add_argument('--fstop', type=float, default=0, help='the camera aperture (lower: a softer background); 0, the default: from each shot, so all of the figure is sharp')
ap.add_argument('--resume', action='store_true', help='skip frames already written (and keep a plate drawn the same way)')
ap.add_argument('--keep', action='store_true', help='the quick way: keep each frame\'s box as drawn, in OUT/box (checking)')
ap.add_argument('--tune', default='', help='adjustments k=v,… (see above)')
ap.add_argument('--bounces', type=int, default=0, help='light bounces at most (default: 4 the quick way, 6 with --full)')
ap.add_argument('--fast-gi', action='store_true', help='Cycles\' quicker, rougher bounced light (for a slow computer)')
ap.add_argument('--every', action='store_true', help='the quick way: draw every frame, also those that look the same (checking)')
ap.add_argument('--stride', type=int, default=1, help='draw every stride-th picture of those asked for, from --offset (several workers at once)')
ap.add_argument('--offset', type=int, default=0)
ap.add_argument('--threads', type=int, default=0, help='CPU threads for Cycles (default: all)')
ap.add_argument('--plate-only', action='store_true', help='the quick way: draw the plate and stop (before starting workers)')
ap.add_argument('--tag', default='', help='a name for this worker in the log')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
A = ap.parse_args(argv)
DATA = os.path.abspath(A.data); OUT = os.path.abspath(A.out or os.path.join(DATA, 'frames'))
os.makedirs(OUT, exist_ok=True)
SC = json.load(open(os.path.join(DATA, 'scene.json')))
BODY = json.load(open(os.path.join(DATA, 'body.json')))
PERSON = BODY.get('person')             # the real-looking person (figure.look 'real'): their colours; their files are in DATA/person
FR = json.load(open(os.path.join(DATA, 'frames.json')))
TUNE = {**(SC.get('tune') or {}), **{k.strip(): float(v) for k, v in (kv.split('=') for kv in A.tune.split(',') if kv.strip())}}
FIGURE_ONLY = ('coat', 'sss', 'rough', 'cavity', 'cloth', 'sheen', 'stain', 'tint', 'glow', 'pores', 'fiber', 'skinrough', 'skincoat', 'skinsss')   # settings of the figure's shader alone (not the room's)
NF = len(FR)
DT = {'float32': np.float32, 'uint32': np.uint32, 'uint16': np.uint16, 'uint8': np.uint8, 'int32': np.int32}
def body_arr(k): m = BODY[k]; return np.fromfile(os.path.join(DATA, m['file']), DT[m['dtype']])
NB = BODY['bones']
BONES = np.fromfile(os.path.join(DATA, 'bones.bin'), np.float32).reshape(NF, NB, 4, 4).transpose(0, 1, 3, 2)   # column-major → rows
C4 = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]], float)   # three.js axes → Blender's
def v3(p): return (p[0], -p[2], p[1])
def mat(m16): return np.array(m16, float).reshape(4, 4).T
t_start = time.time()
def with_nodes(idb):   # a world or material's node tree (Blender 5 always gives one; older ones want use_nodes, now deprecated)
    if idb.node_tree is None:
        with warnings.catch_warnings():
            warnings.simplefilter('ignore', DeprecationWarning); idb.use_nodes = True
    return idb.node_tree
def say(s): print(f'[blender{" " + A.tag if A.tag else ""} {time.time() - t_start:6.1f}s] {s}', flush=True)
W, H = SC['width'], SC['height']
QUICK = not A.full
BASE = 0   # the frame whose camera sets the lens (the film's field of view is the same throughout)
# the shots (the page's cuts): the quick way, each has its own still camera, at its first frame's (the widest view: the
# page pushes in from it), and its own plate
SHOT = [fr.get('shot', 0) for fr in FR]
SHOT_BASE = {}
for f_, s_ in enumerate(SHOT): SHOT_BASE.setdefault(s_, f_)
def frames_of(s): return [f for f in range(NF) if SHOT[f] == s]
def pictures(want):
    """The frames asked for, in groups that share a picture: the quick way, a shot's frames with the figure, its lit muscles
    and what it holds all in the same place (to half a millimetre). [[0, 58], [1, 57, 59], …]"""
    if not QUICK or A.every: return [[f] for f in want]
    groups, seen = [], {}
    for f in want:
        fr = FR[f]; names = sorted(fr['props'])
        v = np.concatenate([BONES[f].ravel(), fr['act'], fr['col'], [fr.get('over', 0)], *(fr['props'][n] for n in names)])
        like = seen.setdefault((SHOT[f], *names), [])
        g = next((g for u, g in like if np.abs(u - v).max() < 5e-4), None)
        if g is None: g = []; like.append((v, g)); groups.append(g)
        g.append(f)
    return groups

# ——— the quick way's 2D camera: per frame, the zoom and shift that turn the still camera's view into the page's ———
def proj(cam16, fov, P):
    """Points (three.js world) as the page's camera sees them: pixels from the middle of a frame H tall (y down)."""
    Mi = np.linalg.inv(mat(cam16)); pc = P @ Mi[:3, :3].T + Mi[:3, 3]
    fpx = (H / 2) / math.tan(math.radians(fov) / 2)
    return np.stack([fpx * pc[:, 0] / -pc[:, 2], -fpx * pc[:, 1] / -pc[:, 2]], 1)
if QUICK:
    PL = np.array([(x, y, 0.) for x in (-.5, 0, .5) for y in (.2, 1., 1.8)])   # the plane the figure stands in
    MOVES = []
    for f_, fr in enumerate(FR):   # each frame's view as a zoom and shift of its shot's still view
        b_ = FR[SHOT_BASE[SHOT[f_]]]
        q = proj(b_['camera'], b_['fov'], PL); qm = q.mean(0)
        r_ = proj(fr['camera'], fr['fov'], PL); rm = r_.mean(0)
        s = ((q - qm) * (r_ - rm)).sum() / ((q - qm) ** 2).sum()
        MOVES.append((s, rm - s * qm))
    need = 1.
    for s, t in MOVES:   # how much bigger than the film the still view must be for every frame's view to fit inside it
        for cx in (-W / 2, W / 2):
            for cy in (-H / 2, H / 2):
                need = max(need, abs((cx - t[0]) / s) / (W / 2), abs((cy - t[1]) / s) / (H / 2))
    OVER = need * 1.01 + .004
    BW, BH = int(math.ceil(W * OVER / 2)) * 2, int(math.ceil(H * OVER / 2)) * 2
else:
    BW, BH = W, H
FPX = (H / 2) / math.tan(math.radians(FR[BASE]['fov']) / 2)   # the still view's focal length in pixels (the film's)

# ——————————————————————————————— the scene ———————————————————————————————
bpy.ops.wm.read_factory_settings(use_empty=True)
import addon_utils
addon_utils.enable('io_scene_gltf2', default_set=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(DATA, 'scene.glb'))
props = {o.name[5:].split('.')[0]: o for o in scene.objects if o.name.startswith('prop_')}
PARTS = {}   # a prop's name → it and everything under it (Blender doesn't hide an object's children with it)
for name_, ob_ in props.items():
    st_, PARTS[name_] = [ob_], []
    while st_: o_ = st_.pop(); PARTS[name_].append(o_); st_.extend(o_.children)
def in_prop(o):
    while o is not None:
        if o.name.startswith('prop_'): return True
        o = o.parent
    return False
PROP_OBJS = [o for o in scene.objects if in_prop(o)]
PROP_MESHES = [o for o in PROP_OBJS if o.type == 'MESH']
ROOM = [o for o in scene.objects if not in_prop(o)]
for o in scene.objects:   # the importer makes the set's empties and meshes; keep their transforms as they are
    o.select_set(False)
n_cam = 0
for o in ROOM:            # seen by the camera, invisible to light
    if o.get('cameraOnly'):
        o.visible_diffuse = o.visible_glossy = o.visible_transmission = o.visible_volume_scatter = o.visible_shadow = False; n_cam += 1

# —— surfaces: a procedural texture on a plain glTF colour ——
def principled(m):
    if not m or not m.node_tree: return None
    return next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
def surface(m, kind):
    bs = principled(m)
    if bs is None or bs.inputs['Base Color'].is_linked: return False
    nt = m.node_tree; N_, Lk = nt.nodes.new, nt.links.new
    base = tuple(bs.inputs['Base Color'].default_value)[:3]
    tc = N_('ShaderNodeTexCoord')
    if kind == 'rubber':     # a gym's rubber floor: fine light flecks, a soft mottle, a little grain to catch the light
        fl = N_('ShaderNodeTexNoise'); fl.inputs['Scale'].default_value = 420; fl.inputs['Detail'].default_value = 0
        mo = N_('ShaderNodeTexNoise'); mo.inputs['Scale'].default_value = 3; mo.inputs['Detail'].default_value = 3
        for n in (fl, mo): Lk(tc.outputs['Object'], n.inputs['Vector'])
        fleck = N_('ShaderNodeMapRange'); fleck.inputs['From Min'].default_value = .66; fleck.inputs['From Max'].default_value = .7
        Lk(fl.outputs['Fac'], fleck.inputs['Value'])
        mot = N_('ShaderNodeMapRange'); mot.inputs['To Min'].default_value = .88; mot.inputs['To Max'].default_value = 1.12
        Lk(mo.outputs['Fac'], mot.inputs['Value'])
        mix = N_('ShaderNodeMix'); mix.data_type = 'RGBA'
        sock(mix.inputs, 'A', 'RGBA').default_value = (*base, 1)
        sock(mix.inputs, 'B', 'RGBA').default_value = (*(min(1, c * 2.6 + .03) for c in base), 1)
        Lk(fleck.outputs[0], sock(mix.inputs, 'Factor', 'VALUE'))
        sc_ = N_('ShaderNodeVectorMath'); sc_.operation = 'SCALE'
        Lk(sock(mix.outputs, 'Result', 'RGBA'), sc_.inputs[0]); Lk(mot.outputs[0], sc_.inputs['Scale'])
        Lk(sc_.outputs['Vector'], bs.inputs['Base Color'])
        bump = N_('ShaderNodeBump'); bump.inputs['Strength'].default_value = .25; bump.inputs['Distance'].default_value = .002
        Lk(fl.outputs['Fac'], bump.inputs['Height']); Lk(bump.outputs['Normal'], bs.inputs['Normal'])
        bs.inputs['Roughness'].default_value = max(bs.inputs['Roughness'].default_value, .72)
    elif kind == 'wood':     # grain running along the slat (its long side is z here)
        mp = N_('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (55, 55, 1.6); Lk(tc.outputs['Object'], mp.inputs['Vector'])
        gr = N_('ShaderNodeTexNoise'); gr.inputs['Scale'].default_value = 2.5; gr.inputs['Detail'].default_value = 6
        gr.inputs['Distortion'].default_value = .4; Lk(mp.outputs['Vector'], gr.inputs['Vector'])
        k = N_('ShaderNodeMapRange'); k.inputs['To Min'].default_value = .72; k.inputs['To Max'].default_value = 1.22
        Lk(gr.outputs['Fac'], k.inputs['Value'])
        sc_ = N_('ShaderNodeVectorMath'); sc_.operation = 'SCALE'; sc_.inputs[0].default_value = base
        Lk(k.outputs[0], sc_.inputs['Scale']); Lk(sc_.outputs['Vector'], bs.inputs['Base Color'])
        bump = N_('ShaderNodeBump'); bump.inputs['Strength'].default_value = .2; bump.inputs['Distance'].default_value = .001
        Lk(gr.outputs['Fac'], bump.inputs['Height']); Lk(bump.outputs['Normal'], bs.inputs['Normal'])
    return True
def sock(socks, name, typ=None):
    for s in socks:
        if s.name == name and (typ is None or s.type == typ): return s
    raise KeyError(name)
done_m, n_surf = set(), 0
for o in ROOM + PROP_MESHES:   # the room's and the kit's (a wood box)
    kind = o.get('surface')
    if kind and o.type == 'MESH':
        for slot in o.material_slots:
            if slot.material and slot.material.name not in done_m:
                done_m.add(slot.material.name); n_surf += surface(slot.material, kind)
say(f'set imported: {len(scene.objects)} objects; props {sorted(props)}; {n_cam} seen only by the camera; {n_surf} surfaces textured')

# —— lights ——
def look_at(obj, frm, to):
    d = Vector(v3(to)) - Vector(v3(frm))
    obj.location = v3(frm); obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
# the room alone blocks the lights that cast no shadow on the page: the figure throws only the shadow-casters' shadows
room_blocks = bpy.data.collections.new('room_blocks')
for o in ROOM: room_blocks.objects.link(o)
figure_set = bpy.data.collections.new('figure_set'); others = bpy.data.collections.new('others')
for o in scene.objects: others.objects.link(o)
world_sky = np.zeros(3); world_ground = np.zeros(3)
SOFT = {'key': .5, 'front': .9, 'rim': .25}   # the light's radius by its name on the page: big, soft sources on the figure
SHADOW_FROM = []                               # the lights that throw the figure's shadows: (lamp, 'sun' and its direction or 'at' and its place, radius)
for i, L in enumerate(SC['lights']):
    col = L['color']; I = L['intensity']
    if L['type'] in ('spot', 'point', 'sun'):
        if L['type'] == 'sun':
            ld = bpy.data.lights.new(f'light{i}', 'SUN'); ld.energy = I * TUNE.get(L.get('name') or '-', 1); ld.angle = math.radians(3)
        else:
            ld = bpy.data.lights.new(f'light{i}', 'SPOT' if L['type'] == 'spot' else 'POINT')
            ld.energy = 4 * math.pi * I * TUNE.get(L.get('name') or '-', 1)   # candela (decay 2) → watts
            ld.shadow_soft_size = SOFT.get(L.get('name'), .3 if L.get('shadow') else .12)
            if L['type'] == 'spot':
                ld.spot_size = min(math.pi, 2 * L['angle']); ld.spot_blend = max(0., min(1., L.get('penumbra', 0)))
        ld.color = col
        ob = bpy.data.objects.new(f'light{i}', ld); scene.collection.objects.link(ob)
        look_at(ob, L['pos'], L.get('target', [L['pos'][0], 0, L['pos'][2]]))
        if L.get('shadow'):
            at = np.array(v3(L['pos'])); SHADOW_FROM.append((ob, 'sun', np.array(v3(L['target'])) - at, 0) if L['type'] == 'sun' else (ob, 'at', at, ld.shadow_soft_size))
        elif hasattr(ob, 'light_linking'):
            ob.light_linking.blocker_collection = room_blocks
            if PERSON:      # a real body needs its own shadows on itself: it has copies of these lights, which nothing lets through
                ob.light_linking.receiver_collection = others; own = bpy.data.objects.new(f'light{i}f', ld.copy()); scene.collection.objects.link(own)
                own.data.specular_factor = {'rim': .3, 'wash': .4}.get(L.get('name'), .8); own.location = ob.location; own.rotation_euler = ob.rotation_euler; own.light_linking.receiver_collection = figure_set
        else: ld.use_shadow = False
    elif L['type'] == 'hemi':
        # three.js's hemisphere light gives irradiance mix(ground, sky, n·up/2 + 1/2) × I; a world of radiance about
        # I/π × that does the same
        k = I / math.pi * TUNE.get('hemi', 1)
        world_sky += np.array(col) * k; world_ground += np.array(L['ground']) * k
    elif L['type'] == 'ambient':
        world_sky += np.array(col) * I / math.pi; world_ground += np.array(col) * I / math.pi
ENV_I = SC.get('environment', 0) * TUNE.get('env', 1); ENV_MAP = SC.get('envMap')
if ENV_I > 0 and not ENV_MAP:   # no panorama came: the room environment as a soft grey from everywhere
    world_sky += ENV_I * .55; world_ground += ENV_I * .33

# —— the world: that light from all round; the camera sees the film's background ——
wd = bpy.data.worlds.new('world'); scene.world = wd
nt = with_nodes(wd); nt.nodes.clear()
N_ = nt.nodes.new; Lk = nt.links.new
out_w = N_('ShaderNodeOutputWorld'); bg = N_('ShaderNodeBackground'); tc = N_('ShaderNodeTexCoord'); sep = N_('ShaderNodeSeparateXYZ')
mr = N_('ShaderNodeMapRange'); mr.clamp = True; mr.inputs['From Min'].default_value = -.67; mr.inputs['From Max'].default_value = .67
mix_w = N_('ShaderNodeMix'); mix_w.data_type = 'RGBA'
sock(mix_w.inputs, 'A', 'RGBA').default_value = (*world_ground, 1); sock(mix_w.inputs, 'B', 'RGBA').default_value = (*world_sky, 1)
Lk(tc.outputs['Generated'], sep.inputs[0]); Lk(sep.outputs['Z'], mr.inputs['Value']); Lk(mr.outputs[0], sock(mix_w.inputs, 'Factor', 'VALUE'))
lp = N_('ShaderNodeLightPath'); bgc = N_('ShaderNodeBackground'); bgc.inputs['Color'].default_value = (*SC.get('background', [0, 0, 0]), 1)
ms = N_('ShaderNodeMixShader')
Lk(sock(mix_w.outputs, 'Result', 'RGBA'), bg.inputs['Color']); bg.inputs['Strength'].default_value = 1
light_w = bg.outputs[0]
if ENV_I > 0 and ENV_MAP:        # three.js's environment, as the page drew it, at its strength
    img = bpy.data.images.new('environment', ENV_MAP['width'], ENV_MAP['height'], alpha=True, float_buffer=True)
    img.pixels.foreach_set(np.fromfile(os.path.join(DATA, ENV_MAP['file']), np.float32))
    et = N_('ShaderNodeTexEnvironment'); et.image = img; et.interpolation = 'Linear'
    bge = N_('ShaderNodeBackground'); Lk(et.outputs['Color'], bge.inputs['Color']); bge.inputs['Strength'].default_value = ENV_I
    add = N_('ShaderNodeAddShader'); Lk(bg.outputs[0], add.inputs[0]); Lk(bge.outputs[0], add.inputs[1]); light_w = add.outputs[0]
Lk(lp.outputs['Is Camera Ray'], ms.inputs[0]); Lk(light_w, ms.inputs[1]); Lk(bgc.outputs[0], ms.inputs[2]); Lk(ms.outputs[0], out_w.inputs['Surface'])

# ——————————————————————————————— the figure ———————————————————————————————
P0 = body_arr('position').reshape(-1, 3).astype(np.float64)        # rest, carved (three.js axes)
NV = len(P0)
IDX = body_arr('index').astype(np.int32)
JI = body_arr('skinIndex').reshape(-1, 4).astype(np.int64)
JW = body_arr('skinWeight').reshape(-1, 4).astype(np.float64)
JW /= np.maximum(JW.sum(1, keepdims=True), 1e-9)
CLOTH = body_arr('cloth'); CAV = body_arr('cavity'); FIB = body_arr('fib')
MID = body_arr('maskIds').reshape(-1, 3).astype(np.int64); MWT = body_arr('maskWts').reshape(-1, 3).astype(np.float64)
SH = BODY['shade']
def hexc(h): c = np.array([int(h.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4)]); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
if PERSON:
    PER = dict(np.load(os.path.join(DATA, 'person', 'person.npz'))); PART = PER['part']; assert len(PART) == NV, 'assets and body.glb are from different builds'
    HAIRC = hexc(PERSON.get('hair', '#1c1410')); TONE = np.array(PERSON.get('tone', [1, 1, 1]), float); REF = PER['ref'] * TONE; HEADB = int(PER['head'])
    CLOTH = np.where(PART > 0, -.02, CLOTH); MID = PER['mids'].astype(np.int64); MWT = PER['mwts'].astype(np.float64); FIB = PER['fib']      # (their own muscle map: muscle by muscle, as anatomy.py has them)
    _t = IDX.reshape(-1, 3); _fn = np.cross(P0[_t[:, 1]] - P0[_t[:, 0]], P0[_t[:, 2]] - P0[_t[:, 0]]); N0 = np.zeros_like(P0)
    for c_ in range(3): np.add.at(N0, _t[:, c_], _fn)
    N0 /= np.maximum(np.linalg.norm(N0, axis=1, keepdims=True), 1e-12)
    for d_, a_, b_, h_ in ((CLOTH, .003, .0045, .0028), (PER['sock'], .001, .003, .0016)):      # the fabric's thickness
        _k = np.clip((d_ + a_) / b_, 0, 1); P0 = P0 + N0 * (h_ * _k * _k * (3 - 2 * _k))[:, None]

def skinned(f):
    """Every vertex where three.js puts it in frame f (world, three.js axes), turned into Blender's axes."""
    M = BONES[f].astype(np.float64); R = M[:, :3, :3]; T = M[:, :3, 3]
    out = np.zeros((NV, 3))
    for k in range(4):
        j = JI[:, k]; w = JW[:, k]
        out += w[:, None] * (np.einsum('nij,nj->ni', R[j], P0) + T[j])
    return np.stack([out[:, 0], -out[:, 2], out[:, 1]], 1)

me = bpy.data.meshes.new('body')
me.vertices.add(NV); me.vertices.foreach_set('co', skinned(0).ravel())
me.loops.add(len(IDX)); me.loops.foreach_set('vertex_index', IDX)
NT = len(IDX) // 3
me.polygons.add(NT); me.polygons.foreach_set('loop_start', np.arange(0, len(IDX), 3, dtype=np.int32))
me.update(calc_edges=True)
if PERSON: _u = np.zeros((NT, 3, 2), np.float32); _u[:len(PER['uvt'])] = PER['uvt'] / 65535; me.uv_layers.new(name='skinuv').data.foreach_set('uv', _u.ravel())
me.shade_smooth()
def attr(name, typ, data, key='value'):
    a = me.attributes.get(name) or me.attributes.new(name=name, type=typ, domain='POINT')
    a.data.foreach_set(key, np.ascontiguousarray(data, np.float32).ravel())
attr('cloth', 'FLOAT', CLOTH)
attr('cband', 'FLOAT', body_arr('clothBand') if 'clothBand' in BODY else np.ones(NV))   # in from a band's edge (waistband, underband)
attr('cav', 'FLOAT', CAV * (1 - .6 * np.clip(PER['headw'], 0, 1)) * (1 - PER['scalp']) * (PART != 3) if PERSON else CAV)
if PERSON:
    for k_ in ('sole', 'outsole', 'panel', 'sock', 'scalp'): attr(k_ + '_d', 'FLOAT', PER[k_])
    attr('shoe', 'FLOAT', (PART > 0) * 1.); attr('lace', 'FLOAT', (PART == 2) * 1.); attr('eye', 'FLOAT', (PART == 3) * 1.)
    _w = np.full(NV, -.02); _w[:len(PER['wear'])] = PER['wear']; attr('wear_d', 'FLOAT', _w)            # where the skin picture has clothes
    _c = np.ones((NV, 4)); _e = PER['eyec'] / 255.; _c[-len(_e):, :3] = np.where(_e <= .04045, _e / 12.92, ((_e + .055) / 1.055) ** 2.4); attr('eyec', 'FLOAT_COLOR', _c, 'color')
# the fibres' phase: along the muscle (aFib, in steps), with the slight waver body.js gives them
fibph = FIB / .0085 if PERSON else FIB / SH['fibStep'] + np.sin(P0[:, 0] * 95 + P0[:, 2] * 60 + P0[:, 1] * 40) * .35
attr('fibph', 'FLOAT', fibph)
# how much of each point is muscle (not a joint's or the hand's mask): where --tune fibers presses the fibres into the bare skin
REAL = np.array([m not in ('none', 'grip', 'neck', 'elbows', 'knees', 'hips', 'shoulders') for m in BODY['muscles']])
attr('mcov', 'FLOAT', np.minimum(1, (MWT * REAL[MID]).sum(1)))
attr('rest', 'FLOAT_VECTOR', np.stack([P0[:, 0], -P0[:, 2], P0[:, 1]], 1), 'vector')   # textures stay on the body as it moves
attr('glow', 'FLOAT_COLOR', np.zeros((NV, 4)), 'color')
attr('glowI', 'FLOAT', np.zeros(NV))
body = bpy.data.objects.new('figure', me); scene.collection.objects.link(body); figure_set.objects.link(body)
# —— the person's hair: strands that ride on the head bone ——
HEADOBS = []
if PERSON:
    ST = PER['strands'].astype(np.float64) + PER['hair0']; NS, NK = ST.shape[:2]; HEADPTS = ST[::23].reshape(-1, 3)
    hc_ = bpy.data.hair_curves.new('hair'); hc_.add_curves([NK] * NS)
    hc_.position_data.foreach_set('vector', np.stack([ST[..., 0], -ST[..., 2], ST[..., 1]], -1).astype(np.float32).ravel())
    ra_ = hc_.attributes.get('radius') or hc_.attributes.new('radius', 'FLOAT', 'POINT')
    ra_.data.foreach_set('value', (PER['radius'][:, None] * np.linspace(1, .35, NK)[None]).astype(np.float32).ravel())
    ho = bpy.data.objects.new('head_hair', hc_); scene.collection.objects.link(ho); figure_set.objects.link(ho); HEADOBS.append(ho)
    m_ = bpy.data.materials.new('head_hair'); hc_.materials.append(m_); nt_ = with_nodes(m_); nt_.nodes.clear(); n_ = nt_.nodes.new; l_ = nt_.links.new
    out_ = n_('ShaderNodeOutputMaterial'); bs_ = n_('ShaderNodeBsdfHairPrincipled')
    try: bs_.parametrization = 'COLOR'
    except TypeError: pass
    bs_.inputs['Color'].default_value = (*HAIRC, 1); bs_.inputs['Roughness'].default_value = .42; bs_.inputs['Radial Roughness'].default_value = .5; bs_.inputs['IOR'].default_value = 1.32
    if 'Random Roughness' in bs_.inputs: bs_.inputs['Random Roughness'].default_value = .2
    df_ = n_('ShaderNodeBsdfDiffuse'); df_.inputs['Color'].default_value = (*(HAIRC * 1.3), 1); mx_ = n_('ShaderNodeMixShader'); mx_.inputs[0].default_value = .5     # half of it matt: undyed hair shines less than glass
    l_(bs_.outputs[0], mx_.inputs[1]); l_(df_.outputs[0], mx_.inputs[2]); l_(mx_.outputs[0], out_.inputs['Surface'])
def place_head(f):
    if not PERSON: return
    M = Matrix((C4 @ BONES[f][HEADB].astype(float) @ C4.T).tolist())
    for o in HEADOBS: o.matrix_world = M
def head_pts(f):
    if not PERSON: return np.zeros((0, 3))
    M = BONES[f][HEADB].astype(float); p = HEADPTS @ M[:3, :3].T + M[:3, 3]; return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)

# —— the figure's shader: body.js's, in nodes ——
mt = bpy.data.materials.new('figure'); body.data.materials.append(mt)
nt = with_nodes(mt); nt.nodes.clear(); N_ = nt.nodes.new; Lk = nt.links.new
def attr_node(name): n = N_('ShaderNodeAttribute'); n.attribute_name = name; return n
def math_(op, *ins, clamp=False):
    n = N_('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    for i, x in enumerate(ins):
        if isinstance(x, (int, float)): n.inputs[i].default_value = x
        else: Lk(x, n.inputs[i])
    return n.outputs[0]
def smooth(x, lo, hi):
    n = N_('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'; n.clamp = True
    n.inputs['From Min'].default_value = lo; n.inputs['From Max'].default_value = hi
    Lk(x, n.inputs['Value']); return n.outputs[0]
def band(x, a, b, soft):   # 1 between a and b, easing in and out over soft
    return math_('MULTIPLY', smooth(x, a - soft, a), math_('SUBTRACT', 1., smooth(x, b, b + soft)))
def mix_rgb(fac, a, b):
    n = N_('ShaderNodeMix'); n.data_type = 'RGBA'
    for s, x in ((sock(n.inputs, 'Factor', 'VALUE'), fac), (sock(n.inputs, 'A', 'RGBA'), a), (sock(n.inputs, 'B', 'RGBA'), b)):
        if isinstance(x, (tuple, list)): s.default_value = (*x[:3], 1)
        elif isinstance(x, (int, float)): s.default_value = x
        else: Lk(x, s)
    return sock(n.outputs, 'Result', 'RGBA')
def mixv(k, a, b): return math_('ADD', math_('MULTIPLY', a, math_('SUBTRACT', 1., k)), math_('MULTIPLY', b, k))
def scale_rgb(c, k):
    n = N_('ShaderNodeVectorMath'); n.operation = 'SCALE'
    if isinstance(c, tuple): n.inputs[0].default_value = c
    else: Lk(c, n.inputs[0])
    if isinstance(k, (int, float)): n.inputs['Scale'].default_value = k
    else: Lk(k, n.inputs['Scale'])
    return n.outputs['Vector']
a_cloth, a_cav, a_fib, a_glow, a_gi, a_rest, a_band = (attr_node(x) for x in ('cloth', 'cav', 'fibph', 'glow', 'glowI', 'rest', 'cband'))
cd_ = a_cloth.outputs['Fac']                                             # signed distance into the clothing (metres)
cloth = smooth(cd_, -.0012, .0012)                                       # the hem: a crisp edge
uncloth = math_('SUBTRACT', 1., cloth)
stitch = band(cd_, .0055, .0075, .0012)                                  # a line of stitching just inside every edge
wband = band(a_band.outputs['Fac'], .0012, .039, .0015)                 # the waistband and the underband: a strip along their edge,
seam = band(a_band.outputs['Fac'], .0405, .0425, .0009)                  # sewn on
GLOW_OVER = SH.get('glowOver', 0)                                        # 1: the working muscles show through the clothes;
over_v = N_('ShaderNodeValue'); over_v.outputs[0].default_value = float(GLOW_OVER)   # each frame's own (its 'over') in apply()
hw = math_('MULTIPLY', math_('MULTIPLY', smooth(a_glow.outputs['Alpha'], *((.1, .62) if PERSON else (.24, .48))), smooth(a_gi.outputs['Fac'], .5, .8)),
           math_('ADD', uncloth, math_('MULTIPLY', cloth, over_v.outputs[0])))
fib = math_('MULTIPLY_ADD', math_('SINE', math_('MULTIPLY', a_fib.outputs['Fac'], 2 * math.pi)), .5, .5)
fibk = math_('SUBTRACT', 1., math_('MULTIPLY', TUNE.get('fiber', .16) if PERSON else SH['fiber'], math_('SUBTRACT', 1., fib)))
hc = scale_rgb(a_glow.outputs['Color'], fibk)                            # the muscle's colour, striped darker along its fibres
if PERSON:
    def noise(scale, detail=2):
        n = N_('ShaderNodeTexNoise'); Lk(a_rest.outputs['Vector'], n.inputs['Vector']); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; return n.outputs['Fac']
    def edge(name, w=.0006): return smooth(attr_node(name).outputs['Fac'], -w, w)
    isshoe = attr_node('shoe').outputs['Fac']; iseye = attr_node('eye').outputs['Fac']; lum_ = [.2126, .7152, .0722]
    uvn_ = N_('ShaderNodeUVMap'); uvn_.uv_map = 'skinuv'; pic = []
    for nm_, cs_ in (('skin.jpg', 'sRGB'), ('bump.jpg', 'Non-Color')):
        im_ = N_('ShaderNodeTexImage'); im_.image = bpy.data.images.load(os.path.join(DATA, 'person', nm_)); im_.image.colorspace_settings.name = cs_; Lk(uvn_.outputs[0], im_.inputs['Vector']); pic.append(im_.outputs['Color'])
    gain_ = N_('ShaderNodeVectorMath'); gain_.operation = 'MULTIPLY'; SOFT = .68 if TONE.mean() > 1.2 else 1.; soft_ = N_('ShaderNodeGamma'); soft_.inputs['Gamma'].default_value = SOFT; Lk(pic[0], soft_.inputs['Color']); Lk(soft_.outputs[0], gain_.inputs[0]); gain_.inputs[1].default_value = (TONE * PER['ref'] ** (1 - SOFT)).tolist()      # (light skin: softer creases, or they look drawn on)
    bw_ = N_('ShaderNodeRGBToBW'); Lk(pic[0], bw_.inputs[0]); fine_ = N_('ShaderNodeRGBToBW'); Lk(pic[1], fine_.inputs[0]); fine_ = fine_.outputs[0]
    # the picture has clothes in some places (drawn in white, only their folds count) and skin in the others; a film's own
    # clothes may be longer or shorter: plain skin where they leave a place bare that the picture has clothed
    worn = smooth(attr_node('wear_d').outputs['Fac'], -.004, .001); rel_ = math_('MULTIPLY', bw_.outputs[0], 1 / float(PER['ref'] @ lum_))
    folds = math_('MINIMUM', mixv(worn, math_('ADD', .45, math_('MULTIPLY', rel_, .55)), math_('MULTIPLY', bw_.outputs[0], 2.)), 2.2)
    skinc = mix_rgb(worn, gain_.outputs[0], tuple(REF)); rel_ = mixv(worn, rel_, 1.)
    fuzz = noise(2300, 2)                                                       # stubble: the scalp's colour under the hair, broken up
    scalp = math_('MULTIPLY', attr_node('scalp_d').outputs['Fac'], math_('MINIMUM', math_('ADD', .45, math_('MULTIPLY', fuzz, .9)), 1.))
    skinc = mix_rgb(math_('MULTIPLY', scalp, .9), skinc, tuple(HAIRC * 1.1))
    COLR = {k: tuple(hexc(v)) for k, v in {'shoe': '#24272c', 'panel': '#4a4f57', 'sole': '#eceae6', 'outsole': '#33363b', 'lace': '#e4e4e2', 'sock': '#e8e8e6', **(PERSON.get('wear') or {})}.items()}
    sockk = edge('sock_d'); skinc = mix_rgb(sockk, skinc, COLR['sock']); solek = edge('sole_d')
    shoec = mix_rgb(edge('outsole_d'), mix_rgb(solek, mix_rgb(edge('panel_d'), COLR['shoe'], COLR['panel']), COLR['sole']), COLR['outsole'])
    shoec = mix_rgb(iseye, mix_rgb(attr_node('lace').outputs['Fac'], shoec, COLR['lace']), attr_node('eyec').outputs['Color']); skinc = mix_rgb(isshoe, skinc, shoec)
    knit = math_('MULTIPLY', math_('MULTIPLY', math_('MAXIMUM', math_('MULTIPLY', isshoe, math_('SUBTRACT', 1., solek)), sockk), math_('SUBTRACT', 1., iseye)), .9)
    base = mix_rgb(cloth, skinc, scale_rgb(tuple(c * TUNE.get('cloth', 1) for c in BODY['clothColor']), math_('ADD', .45, math_('MULTIPLY', folds, .55))))
    # the working muscle: a stain of its colour, the skin's own light and dark showing through; over clothes nearly full
    # (the two colours would mix to mud)
    hcs = scale_rgb(hc, math_('MULTIPLY', TUNE.get('stain', .5), mixv(cloth, math_('POWER', rel_, 1.5), folds))); TINT = TUNE.get('tint', .9)
    base = mix_rgb(math_('MULTIPLY', hw, math_('ADD', TINT, math_('MULTIPLY', cloth, .94 - TINT))), base, hcs)
else:
    knit = 0.
    base = mix_rgb(cloth, BODY['skin'], [c * TUNE.get('cloth', 1) for c in BODY['clothColor']])
    base = mix_rgb(hw, base, hc)
cavk = math_('SUBTRACT', 1., math_('MULTIPLY', SH['cavity'] * 1.15 * TUNE.get('cavity', 1),
             math_('MULTIPLY', math_('MINIMUM', math_('MAXIMUM', a_cav.outputs['Fac'], -.6), 1.), math_('SUBTRACT', 1., math_('MULTIPLY', cloth, .75)))))
base = scale_rgb(base, math_('MULTIPLY', cavk, math_('SUBTRACT', 1., math_('ADD', math_('MULTIPLY', stitch, .28), math_('MULTIPLY', seam, .3)))))
# the fabric: a fine woven grain (on the rest shape, so it moves with the body), the stitching and seams pressed in
weave = N_('ShaderNodeTexNoise'); Lk(a_rest.outputs['Vector'], weave.inputs['Vector'])
weave.inputs['Scale'].default_value = 650; weave.inputs['Detail'].default_value = 1
height = math_('ADD', math_('SUBTRACT', math_('MULTIPLY', math_('MULTIPLY', weave.outputs['Fac'], math_('MAXIMUM', cloth, knit) if PERSON else cloth), .5), math_('ADD', stitch, math_('MULTIPLY', seam, 1.2))),
               math_('MULTIPLY', wband, .7))
FIBERS = TUNE.get('fibers', 0)   # the fibres pressed into the bare skin, like an anatomy model's striations (0: none)
if FIBERS > 0:
    height = math_('ADD', height, math_('MULTIPLY', math_('MULTIPLY', math_('SUBTRACT', fib, .5),
                                                      math_('MULTIPLY', attr_node('mcov').outputs['Fac'], uncloth)), FIBERS))
if PERSON: height = math_('ADD', height, math_('MULTIPLY', math_('MULTIPLY', math_('SUBTRACT', fine_, .5), math_('SUBTRACT', 1., isshoe)), TUNE.get('pores', 1.4)))
bump = N_('ShaderNodeBump'); bump.inputs['Strength'].default_value = .55; bump.inputs['Distance'].default_value = .0009
Lk(height, bump.inputs['Height'])
bsdf = N_('ShaderNodeBsdfPrincipled'); outm = N_('ShaderNodeOutputMaterial')
Lk(base, bsdf.inputs['Base Color']); Lk(bump.outputs['Normal'], bsdf.inputs['Normal'])
SKIN_R = math_('ADD', math_('ADD', TUNE.get('skinrough', .44), math_('MULTIPLY', noise(55), .14)), math_('SUBTRACT', math_('MULTIPLY', math_('MAXIMUM', math_('MAXIMUM', isshoe, sockk), scalp), .25), math_('MULTIPLY', iseye, .6))) if PERSON else TUNE.get('rough', .46)
rough = math_('ADD', math_('MULTIPLY', math_('ADD', SKIN_R, math_('MULTIPLY', cloth, math_('SUBTRACT', SH['clothRough'], SKIN_R) if PERSON else SH['clothRough'] - SKIN_R)), math_('SUBTRACT', 1., hw)), math_('MULTIPLY', hw, .5 if PERSON else .66))
Lk(rough, bsdf.inputs['Roughness'])
Lk(math_('MULTIPLY', math_('MULTIPLY', uncloth, math_('SUBTRACT', 1., hw)), TUNE.get('skincoat', 0) if PERSON else TUNE.get('coat', .2)), bsdf.inputs['Coat Weight'])
bsdf.inputs['Coat Roughness'].default_value = .32 if PERSON else .5
# a touch of light under the skin, so the grey reads as a soft vinyl rather than hard plastic
SSS = TUNE.get('skinsss', 0 if QUICK else .2) if PERSON else TUNE.get('sss', 0 if QUICK else .12)   # (subsurface costs time: off the quick way unless the film asks)
if SSS > 0:
    Lk(math_('MULTIPLY', math_('MULTIPLY', uncloth, math_('SUBTRACT', 1., isshoe if PERSON else hw)), SSS), bsdf.inputs['Subsurface Weight'])
    bsdf.inputs['Subsurface Radius'].default_value = (1., .34, .17) if PERSON else (1., .7, .5); bsdf.inputs['Subsurface Scale'].default_value = .004 if PERSON else .012
if PERSON: bsdf.inputs['IOR'].default_value = 1.42
Lk(math_('MULTIPLY', cloth, TUNE.get('sheen', .1)), bsdf.inputs['Sheen Weight'])   # the fabric's soft sheen
Lk(scale_rgb(a_glow.outputs['Color'], math_('MULTIPLY', math_('MULTIPLY', hw, a_gi.outputs['Fac']), SH['glow'] * (TUNE.get('glow', .12) if PERSON else 1))), bsdf.inputs['Emission Color'])
bsdf.inputs['Emission Strength'].default_value = 1.
if PERSON:     # bounced light sees plain skin: no red cast on the stomach from bright clothes and lit muscles (and it's quicker to work out)
    lp_ = N_('ShaderNodeLightPath'); plain = N_('ShaderNodeBsdfDiffuse'); plain.inputs['Color'].default_value = (*REF, 1); mxb = N_('ShaderNodeMixShader')
    Lk(lp_.outputs['Is Camera Ray'], mxb.inputs[0]); Lk(plain.outputs[0], mxb.inputs[1]); Lk(bsdf.outputs[0], mxb.inputs[2]); Lk(mxb.outputs[0], outm.inputs['Surface'])
else: Lk(bsdf.outputs[0], outm.inputs['Surface'])

prev_glow = [None]
def set_glow(f):
    fr = FR[f]; act = np.array(fr['act']); col = np.array(fr['col']).reshape(-1, 3)
    key = (tuple(np.round(act, 4)), tuple(np.round(col.ravel(), 4)))
    if key == prev_glow[0]: return
    prev_glow[0] = key
    a = act[MID]; ok = (a > 0) & (MWT > 0); w0 = np.where(ok, MWT, 0.); wa = w0 * a
    g = wa.sum(1); cov = np.minimum(1, w0.sum(1)); top = wa.max(1); wmax = w0.max(1)
    rgb = np.where(g[:, None] > 0, (wa[..., None] * col[MID]).sum(1) / np.maximum(g, 1e-9)[:, None], np.array(BODY['highlight']))
    attr('glow', 'FLOAT_COLOR', np.concatenate([rgb, cov[:, None]], 1), 'color')
    attr('glowI', 'FLOAT', np.where(wmax > 0, np.minimum(1, top / np.maximum(wmax, 1e-9)), 0))

# —— the camera ——
cd = bpy.data.cameras.new('camera'); cd.sensor_fit = 'VERTICAL'; cd.sensor_height = 24; cd.clip_start = .1; cd.clip_end = 80
cam = bpy.data.objects.new('camera', cd); scene.collection.objects.link(cam); scene.camera = cam
cd.dof.use_dof = A.fstop >= 0; cd.dof.aperture_fstop = max(A.fstop, .1)
def fstop_for(fr):
    """The aperture for frame fr: --fstop, or one that keeps the subject sharp all through its depth (the page's depth,
    seen from the camera) while what is further off softens, as a photographer stops down for a close shot."""
    if A.fstop > 0: return A.fstop
    d = max(.3, fr.get('focus', 3.)) * 1000; D = max(.25, fr.get('depth', .6)) * 1000 * 1.15   # mm
    f = 12 / math.tan(math.radians(fr['fov']) / 2)     # the film's focal length (a 24 mm sensor, fitted vertically)
    return min(22., max(1.4, D * f * f / (2 * .02 * d * d)))   # depth of field ≈ 2·N·c·d²/f², c a pixel or so
def place_camera(fr, tall=H):
    """The page's camera of frame fr, for a picture `tall` pixels high at the film's focal length (taller: a wider view)."""
    cam.matrix_world = Matrix((C4 @ mat(fr['camera'])).tolist())
    cd.angle_y = 2 * math.atan(math.tan(math.radians(fr['fov']) / 2) * tall / H)
    if 'focus' in fr: cd.dof.focus_distance = max(.2, fr['focus'])
    if A.fstop >= 0: cd.dof.aperture_fstop = fstop_for(fr)

# ——————————————————————————————— rendering ———————————————————————————————
r = scene.render
r.engine = 'CYCLES'; r.resolution_x = BW; r.resolution_y = BH; r.resolution_percentage = 100
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGB'; r.image_settings.color_depth = '8'
r.use_persistent_data = True; r.film_transparent = False
cy = scene.cycles
cy.use_adaptive_sampling = True; cy.adaptive_min_samples = 0
cy.use_denoising = True
try: cy.denoiser = 'OPENIMAGEDENOISE'
except TypeError: pass
if QUICK:
    try: cy.denoising_prefilter = 'ACCURATE'   # (FAST leaves grain on thin things seen against the plate)
    except (TypeError, AttributeError): pass
if A.threads > 0: r.threads_mode = 'FIXED'; r.threads = A.threads
# a dark room lit by a few lights: few bounces are enough, and each one costs
NBOUNCE = A.bounces or (2 if QUICK else 6)
cy.max_bounces = NBOUNCE; cy.diffuse_bounces = max(1, NBOUNCE // 2); cy.glossy_bounces = max(1, NBOUNCE // 2)
cy.transmission_bounces = 0 if QUICK else 2; cy.transparent_max_bounces = 2 if QUICK else 4
if A.fast_gi:
    cy.use_fast_gi = True; cy.fast_gi_method = 'REPLACE'; cy.ao_bounces_render = 1; scene.world.light_settings.distance = 1.5
cy.volume_bounces = 0; cy.caustics_reflective = False; cy.caustics_refractive = False; cy.blur_glossy = 1.
cy.sample_clamp_indirect = 8.
dev = 'CPU'
if A.device != 'cpu':
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI', 'METAL'):
            try: prefs.compute_device_type = kind
            except TypeError: continue
            prefs.get_devices()
            gpus = [d for d in prefs.devices if d.type != 'CPU']
            if gpus:
                for d in prefs.devices: d.use = d.type != 'CPU'
                dev = 'GPU'; break
    except Exception as e:
        print('no GPU for Cycles:', e)
    if A.device == 'gpu' and dev != 'GPU': sys.exit('render.py: --device gpu, but Cycles found no GPU')
cy.device = dev
vs = scene.view_settings
for vt in ('Khronos PBR Neutral', 'AgX', 'Standard'):
    try: vs.view_transform = vt; break
    except TypeError: continue
vs.look = 'None'; vs.exposure = math.log2(.9) + TUNE.get('exposure', 0)
say(f'Cycles on {dev}, {"the quick way (still camera, " + str(BW) + "×" + str(BH) + ") for " if QUICK else ""}{W}×{H}, '
    f'{A.samples} samples, view {vs.view_transform}{", tune " + str(TUNE) if TUNE else ""}')

def show_props(fr, only=None):
    """Each prop where frame fr places it; hidden if fr has none of it (only: of those, show just these names)."""
    for name, parts in PARTS.items():
        on = name in fr['props'] and (only is None or name in only)
        if on: props[name].matrix_world = Matrix((C4 @ mat(fr['props'][name]) @ C4.T).tolist())
        for o in parts: o.hide_render = not on

def apply(f):
    fr = FR[f]
    V = skinned(f)
    me.vertices.foreach_set('co', V.ravel()); me.update()
    set_glow(f); place_head(f)
    over_v.outputs[0].default_value = float(fr.get('over', GLOW_OVER))
    show_props(fr)
    if not QUICK: place_camera(fr)
    return V

def render_to(path, samples, threshold):
    cy.samples = samples; cy.adaptive_threshold = threshold
    if QUICK: cy.denoising_quality = 'HIGH' if samples > 8 else 'BALANCED'   # (as good to the eye with so few, and quicker)
    r.filepath = path or ''
    bpy.ops.render.render(write_still=path is not None)   # (None: drawn, not saved)

# —— the quick way: the plate, the figure's shadows on it, each frame's box, the 2D camera ——
if QUICK:
    from PIL import Image, ImageDraw, ImageFilter
    from mathutils.bvhtree import BVHTree
    body.hide_viewport = True                      # the renders still see it; nothing else has to work it out again each frame
    def still_props(s):
        """The props shown all through shot s that never move in it, by name, with their matrix: they go in its plate."""
        fs = frames_of(s); out = {}
        for name, m in FR[fs[0]]['props'].items():
            m0 = np.array(m)
            if all(name in FR[f]['props'] and np.abs(np.array(FR[f]['props'][name]) - m0).max() < 1e-6 for f in fs): out[name] = m
        return out
    STILL_OF = {s: still_props(s) for s in sorted(set(SHOT))}
    def to_px(P):   # Blender world points → the still view's pixels (x right, y down)
        pc = P @ Mbi[:3, :3].T + Mbi[:3, 3]; z = np.maximum(-pc[:, 2], 1e-3)
        return np.stack([BW / 2 + FPX * pc[:, 0] / z, BH / 2 - FPX * pc[:, 1] / z], 1)
    def corners(objs): return [np.array([o.matrix_world @ Vector(c) for c in o.bound_box]) for o in objs]
    def outline(q):
        """The convex outline of some points in the picture."""
        q = sorted(map(tuple, q)); out = []
        for side in (q, q[::-1]):
            h = []
            for c in side:
                while len(h) > 1 and (h[-1][0] - h[-2][0]) * (c[1] - h[-2][1]) <= (h[-1][1] - h[-2][1]) * (c[0] - h[-2][0]): h.pop()
                h.append(c)
            out += h[:-1]
        return out

    # The figure's shadows on the room are soft, faint and all over the floor: Cycles would spend most of its samples on them.
    # So they are worked out here: for each point of the room in the picture (one to 2 × 2 pixels), how much of its light the
    # figure and what moves with it keep from it. What that takes comes with a shot's plate (plateNNN.npz): where the point is,
    # the way it faces, and what share of its light comes straight from the lights that cast shadows (key), from the world
    # round the set (sky: mostly a few bright panels) and from the room itself, which throws it back (room).
    RW, RH = BW // 2, BH // 2
    SPAN = 1.8                                     # a light's view of the figure reaches this far to each side of its middle (metres)
    N_KEY, N_ALL = 96, 128                         # points light comes from: on each such light; in the world, and from the room
    GIVES = .4                                     # what the figure gives back of the light from all round that it keeps off
    LAMPS = [o for o in scene.objects if o.type == 'LIGHT']; WORLD = [n for n in wd.node_tree.nodes if n.type == 'BACKGROUND' and n is not bgc]
    def light_in(path):   # an EXR's light (rows from the top)
        im = bpy.data.images.load(path, check_existing=True); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a)
        return a.reshape(h, w, 4)[::-1, :, :3].copy()
    def sized(a, w, h, how=Image.BILINEAR): return np.stack([np.asarray(Image.fromarray(c).resize((w, h), how)) for c in np.moveaxis(a.astype(np.float32), -1, 0)], -1)
    def save_light(path):   # the last render, as light
        im = r.image_settings; im.file_format = 'OPEN_EXR'; im.color_depth = '16'
        bpy.data.images['Render Result'].save_render(path, scene=scene); im.file_format = 'PNG'; im.color_depth = '8'
    def straight(path, lamps, world=False):
        """The still view, a quarter of its size, in the light that comes straight from these lamps (or the world) alone."""
        was = cy.max_bounces, [n.inputs['Strength'].default_value for n in WORLD]
        cy.max_bounces = 0; r.resolution_percentage = 25
        for o in LAMPS: o.hide_render = o not in lamps
        for n in WORLD if not world else (): n.inputs['Strength'].default_value = 0
        render_to(None, 32, .01); save_light(path)
        cy.max_bounces = was[0]; r.resolution_percentage = 100
        for o in LAMPS: o.hide_render = False
        for n, k in zip(WORLD, was[1]): n.inputs['Strength'].default_value = k
        a = light_in(path); os.remove(path); return a
    def tris(o):   # a mesh's corners and triangles, placed in the world
        m = o.data; m.calc_loop_triangles(); p = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', p)
        t = np.empty(len(m.loop_triangles) * 3, np.int32); m.loop_triangles.foreach_get('vertices', t)
        M = np.array(o.matrix_world); return p.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3], t.reshape(-1, 3)
    def room_points():
        """Where the still camera's rays meet the room and the kit standing in it (as they are shown now), and the way it faces there."""
        P, F, n = [], [], 0
        for o in scene.objects:
            if o.type == 'MESH' and o is not body and o not in HEADOBS and not o.hide_render: p, t = tris(o); P.append(p); F.append(t + n); n += len(p)
        tree = BVHTree.FromPolygons(np.concatenate(P).tolist(), np.concatenate(F).tolist(), all_triangles=True)
        M = np.array(cam.matrix_world); y, x = np.mgrid[0:RH, 0:RW] * 2 + 1.
        D = np.stack([(x - BW / 2) / FPX, (BH / 2 - y) / FPX, -np.ones_like(x)], -1).reshape(-1, 3) @ M[:3, :3].T
        P, N, o = np.full((RW * RH, 3), 1e3, np.float32), np.zeros((RW * RH, 3), np.float32), Vector(M[:3, 3])
        for i, d in enumerate(D.tolist()):
            h = tree.ray_cast(o, d)
            if h[0] is not None: P[i] = h[0]; N[i] = h[1]
        return P, N * -np.sign((N * D).sum(1, keepdims=True))
    def axes(w): w = w / np.linalg.norm(w); u = np.cross(w, (0, 0, 1) if abs(w[2]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); return np.stack([u, np.cross(w, u), w], 1)
    def light_points(C):
        """Where the light on the room comes from, as points: over each light that casts shadows; far off, where the world is
        bright; and far off all round."""
        turn = math.pi * (3 - math.sqrt(5)); key, sky, room = [], [], []
        for _, kind, v, rad in SHADOW_FROM:
            if kind == 'sun': v, rad = C - v / np.linalg.norm(v) * 40, 40 * math.tan(math.radians(1.5))
            U = axes(C - v)
            key += [v + U[:, :2] @ np.array([math.cos(i * turn), math.sin(i * turn)]) * rad * math.sqrt((i + .5) / N_KEY) for i in range(N_KEY)]
        def far(a, z): q = math.sqrt(1 - z * z); return C + 40 * np.array([q * math.cos(a), q * math.sin(a), z])
        h, w = SKY.shape; rows = np.cumsum(SKY.sum(1)); rows /= rows[-1]
        for i in range(N_ALL):
            room.append(far(i * turn, 1 - (2 * i + 1) / N_ALL)); y = min(h - 1, int(np.searchsorted(rows, (i + .5) / N_ALL)))
            c = np.cumsum(SKY[y]); x = min(w - 1, int(np.searchsorted(c, c[-1] * ((i * .618034) % 1)))); sky.append(far(2 * math.pi * (.5 - (x + .5) / w), math.sin(math.pi * ((y + .5) / h - .5))))
        return [[(p.astype(np.float32), axes(C - p).astype(np.float32), float(np.linalg.norm(C - p)), g) for p in ps] for ps, g in ((key, 255), (sky, 127), (room, 127))]   # (… and its view, in g × g squares)
    def seen_from(light, X):
        """Points as a light sees them: the square each is in (the last one: outside its view), and how far off, from the figure's middle on."""
        p, U, far, g = light; q = (X - p) @ U; d = np.maximum(q[:, 2], 1e-3); k = far / SPAN * g / 2 / d; x, y = q[:, 0] * k + g / 2, q[:, 1] * k + g / 2
        return np.where((x >= 0) & (x < g) & (y >= 0) & (y < g) & (q[:, 2] > .1), np.floor(y) * g + np.floor(x), g * g).astype(np.uint16), d - far
    # how bright the world is each way (rows from straight down to straight up), by how much of the sphere a square of it covers
    up = np.sin(np.pi * ((np.arange(64) + .5) / 64 - .5))[:, None]; SKY = np.clip((up + .67) / 1.34, 0, 1) * (world_sky - world_ground).mean() + world_ground.mean() + np.zeros((64, 128))
    if ENV_I > 0 and ENV_MAP: SKY += ENV_I * np.asarray(Image.fromarray(np.fromfile(os.path.join(DATA, ENV_MAP['file']), np.float32).reshape(ENV_MAP['height'], ENV_MAP['width'], 4)[..., :3].mean(-1)).resize((128, 64), Image.BOX))
    SKY = SKY * np.sqrt(1 - up * up) + 1e-9
    CLOUD = {}
    def cloud(o):
        """Points all over something that moves, about a centimetre apart, where it is now: they throw its shadow."""
        if o.name not in CLOUD:
            p, t = tris(o); a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]; k = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
            g = np.random.default_rng(0); i = g.choice(len(t), int(min(4000, k.sum() / 1.2e-4)) + 1, p=k / k.sum()); u, v = np.sort(g.random((2, len(i))), 0)[..., None]
            Mi = np.linalg.inv(np.array(o.matrix_world)); CLOUD[o.name] = (a[i] * u + b[i] * (v - u) + c[i] * (1 - v)) @ Mi[:3, :3].T + Mi[:3, 3]
        M = np.array(o.matrix_world); return CLOUD[o.name] @ M[:3, :3].T + M[:3, 3]
    def shade(V, live):
        """How much of its light each point of the room still gets (RH × RW × 3, 0 to 1) with the figure and what moves with it there."""
        X = np.concatenate([V[::5], *map(cloud, live)]).astype(np.float32); out = []
        for lights, X, (h, w) in ((ROOM['key'], X, (RH, RW)), *((ROOM[k], X[::2], (RH // 2, RW // 2)) for k in ('sky', 'room'))):
            kept, total = np.zeros(h * w, np.uint16), np.zeros(h * w, np.uint16) + 1
            for light, square, off, face in lights:
                near = np.full(light[3] ** 2 + 1, np.inf, np.float32); c, d = seen_from(light, X); np.minimum.at(near, c, d); near[-1] = np.inf
                kept += (near.take(square) < off) * face; total += face
            out.append(sized((kept / total).reshape(h, w, 1), RW, RH))
        key, sky, room = out; return np.clip(1 - ROOM['share_key'] * key - (ROOM['share_sky'] * sky + ROOM['share_room'] * room) * (1 - GIVES), 0, 1)
    def shown(c):   # light → the film's colours, 0 to 255: the exposure, Khronos PBR Neutral, sRGB
        c = c * 2 ** vs.exposure; x = c.min(-1, keepdims=True); c = c - np.where(x < .08, x - 6.25 * x * x, .04); k = c.max(-1, keepdims=True)
        n = np.where(k > .76, 1 - .0576 / np.maximum(k - .52, .24), k); c = c * n / np.maximum(k, 1e-6); g = 1 / (.15 * (k - n) + 1); c = np.clip(c * g + n * (1 - g), 0, 1)
        return 255 * np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)

    # what the camera sees of the room: the plate with the figure's shadows, as light coming off its surfaces (not of what moves
    # in this shot: its 'live'). Everything but the camera sees the real room
    seen = bpy.data.node_groups.new('seen', 'ShaderNodeTree'); S_, SL = seen.nodes.new, seen.links.new
    for k in ('INPUT', 'OUTPUT'): seen.interface.new_socket('Surface', in_out=k, socket_type='NodeSocketShader')
    s_on = S_('ShaderNodeValue'); s_live = S_('ShaderNodeAttribute'); s_live.attribute_type = 'OBJECT'; s_live.attribute_name = 'live'
    view = S_('ShaderNodeTexCoord').outputs['Window']; s_plate, s_shade = S_('ShaderNodeTexImage'), S_('ShaderNodeTexImage'); s_plate.interpolation = 'Closest'
    for n in (s_plate, s_shade): n.extension = 'EXTEND'; SL(view, n.inputs['Vector'])
    s_cam, s_out, s_lit = S_('ShaderNodeMath'), S_('ShaderNodeMath'), S_('ShaderNodeVectorMath'); s_cam.operation, s_out.operation, s_lit.operation = 'SUBTRACT', 'MULTIPLY', 'MULTIPLY'
    SL(S_('ShaderNodeLightPath').outputs['Is Camera Ray'], s_cam.inputs[0]); SL(s_live.outputs['Fac'], s_cam.inputs[1]); SL(s_cam.outputs[0], s_out.inputs[0]); SL(s_on.outputs[0], s_out.inputs[1])
    SL(s_plate.outputs['Color'], s_lit.inputs[0]); SL(s_shade.outputs['Color'], s_lit.inputs[1])
    s_em, s_mix = S_('ShaderNodeEmission'), S_('ShaderNodeMixShader'); SL(s_lit.outputs[0], s_em.inputs['Color']); SL(s_out.outputs[0], s_mix.inputs[0])
    # with grain of its own, new for each sample: beside a room with none, the denoiser takes the grain on an arm or a cable for its texture
    s_dice, s_grain = S_('ShaderNodeTexWhiteNoise'), S_('ShaderNodeMapRange'); s_grain.inputs['To Min'].default_value, s_grain.inputs['To Max'].default_value = .4, 1.6
    SL(view, s_dice.inputs['Vector']); SL(s_dice.outputs['Value'], s_grain.inputs['Value']); SL(s_grain.outputs[0], s_em.inputs['Strength'])
    SL(S_('NodeGroupInput').outputs[0], s_mix.inputs[1]); SL(s_em.outputs[0], s_mix.inputs[2]); SL(s_mix.outputs[0], S_('NodeGroupOutput').inputs[0])
    for m in {sl.material for o in scene.objects if o.type == 'MESH' and o is not body and o not in HEADOBS for sl in o.material_slots if sl.material}:
        nt_ = with_nodes(m); out = next((n for n in nt_.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output), None)
        if out is None or not out.inputs['Surface'].links: continue
        b = principled(m); lit = b is None or b.inputs['Emission Strength'].default_value * max(b.inputs['Emission Color'].default_value[:3]) > 0
        if not lit: m.cycles.emission_sampling = 'NONE'   # the plate on it is no lamp
        g = nt_.nodes.new('ShaderNodeGroup'); g.node_tree = seen
        nt_.links.new(out.inputs['Surface'].links[0].from_socket, g.inputs[0]); nt_.links.new(g.outputs[0], out.inputs['Surface'])
    def over_plate(s=None):   # the camera sees shot s's plate, or (to draw a plate) the room
        s_on.outputs[0].default_value = float(s is not None)
        if s is not None: s_plate.image = bpy.data.images.load(plate_path(s)[:-4] + '.exr', check_existing=True)
    def what_to_draw(V, live):
        """What a picture draws: the box round it in pixels, and how much of each pixel there to take from the drawing (the
        figure and what moves with it, with a soft edge; the rest is the plate)."""
        CELL = 8; w, h = -(-BW // CELL), -(-BH // CELL); on = np.zeros((h, w), np.uint8)
        q = np.floor(to_px(V) / CELL).astype(int); ok = ((q >= 0) & (q < (w, h))).all(1); on[q[ok, 1], q[ok, 0]] = 255
        im = Image.fromarray(on); dr = ImageDraw.Draw(im)
        for C in corners(live): dr.polygon(outline(to_px(C) / CELL), fill=255, outline=255)
        im = im.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.BoxBlur(1)); x0, y0, x1, y1 = (int(c) * CELL for c in im.getbbox() or (0, 0, 1, 1))
        x1, y1 = min(BW, x1), min(BH, y1)
        return (x0, y0, x1, y1), np.asarray(im.resize((w * CELL, h * CELL), Image.BILINEAR), np.float32)[y0:y1, x0:x1, None] / 255
    def set_border(x0, y0, x1, y1):   # pixel box (y down) → Blender's border (fractions, y up); +.5 so its rounding lands on our pixels
        r.use_border = True; r.use_crop_to_border = True
        r.border_min_x = (x0 + .5) / BW; r.border_max_x = (x1 + .5) / BW
        r.border_min_y = (BH - y1 + .5) / BH; r.border_max_y = (BH - y0 + .5) / BH

    # the plates: each shot's room without the figure (with the kit standing still in it), from its still camera, once
    SCENE_SUM = hashlib.sha1(b''.join(open(os.path.join(DATA, n), 'rb').read() for n in ('scene.glb', 'scene.json')
                                      + (('env.bin',) if os.path.exists(os.path.join(DATA, 'env.bin')) else ()))).hexdigest()
    def plate_path(s): return os.path.join(OUT, f'plate{s:03d}.png')
    def draw_plate(s):
        b = FR[SHOT_BASE[s]]; still = STILL_OF[s]; path = plate_path(s); meta, exr, npz = (path[:-4] + x for x in ('.json', '.exr', '.npz'))
        want = {'size': [BW, BH], 'samples': A.plate_samples, 'fstop': A.fstop, 'camera': b['camera'],
                'kit': {k: [round(x, 5) for x in v] for k, v in sorted(still.items())},
                'tune': {k: v for k, v in TUNE.items() if k not in FIGURE_ONLY}, 'scene': SCENE_SUM}
        if A.resume and all(map(os.path.exists, (path, exr, npz, meta))) and json.load(open(meta)) == want: return
        place_camera(b, BH); body.hide_render = True; show_props(b, only=still); over_plate()
        for o in HEADOBS: o.hide_render = True
        r.use_border = False; t = time.time()
        render_to(path, A.plate_samples, .01)
        save_light(exr); t1 = time.time()             # and as light, for the frames to be drawn over, with where its light comes from
        bpy.context.view_layer.update(); lin = light_in(exr); a = path[:-4]; glow, lamps = straight(a + 'a.exr', []), straight(a + 'b.exr', LAMPS); h, w = lamps.shape[:2]
        key = lamps - straight(a + 'c.exr', [o for o in LAMPS if o not in [x[0] for x in SHADOW_FROM]]); sky = straight(a + 'd.exr', [], world=True) - glow
        room = (small := np.maximum(sized(lin, w, h, Image.BOX), 1e-4)) - lamps - sky
        P, N = room_points(); np.savez(npz, light=lin.astype(np.float16), P=P, N=N, **{k: np.clip(v / small, 0, 1) for k, v in (('key', key), ('sky', sky), ('room', room))})
        json.dump(want, open(meta, 'w'))
        body.hide_render = False
        for o in HEADOBS: o.hide_render = False
        say(f'plate for shot {s} ({BW}×{BH}{", with " + ", ".join(sorted(still)) if still else ""}) in {t1 - t:.1f}s, its light in {time.time() - t1:.1f}s')
    PLATE, ROOM, Mbi, cur_shot = None, None, None, [None]
    def use_shot(s):   # the still camera and the plate of shot s, and its room as each light sees it
        global PLATE, ROOM, Mbi
        if cur_shot[0] == s: return
        cur_shot[0] = s
        place_camera(FR[SHOT_BASE[s]], BH); bpy.context.view_layer.update(); Mbi = np.linalg.inv(np.array(cam.matrix_world)); over_plate(s)
        z = np.load(plate_path(s)[:-4] + '.npz'); fs = frames_of(s); V = np.concatenate([skinned(f)[::50] for f in (fs[0], fs[len(fs) // 2], fs[-1])])
        key, sky, room = light_points((V.min(0) + V.max(0)) / 2); P, N = z['P'].reshape(RH, RW, 3), z['N'].reshape(RH, RW, 3)
        P4, N4 = (a[1::2, 1::2][:RH // 2, :RW // 2].reshape(-1, 3) for a in (P, N))
        def table(l, P, face): c, d = seen_from(l, P); return l, c, d.astype(np.float16), face
        ROOM = {'key': [table(l, P.reshape(-1, 3), np.uint8(1)) for l in key], 'light': z['light'].astype(np.float32), **{'share_' + k: sized(z[k], RW, RH) for k in ('key', 'sky', 'room')},
                **{k: [table(l, P4, (np.maximum(N4 @ -l[1][:, 2], 0) * 255).astype(np.uint8)) for l in ls] for k, ls in (('sky', sky), ('room', room))}}
        ROOM['shown'] = shown(ROOM['light'])
        for name, parts in PARTS.items():
            for o in parts: o['live'] = float(name not in STILL_OF[s]); o.update_tag()
        PLATE = np.asarray(Image.open(plate_path(s)).convert('RGB'), np.float32)
    BOXDIR = os.path.join(OUT, 'box'); os.makedirs(BOXDIR, exist_ok=True)

    TIMES = {}
    def lap(k, t0): TIMES[k] = TIMES.get(k, 0) + time.time() - t0; return time.time()
    def draw_box(f):
        """The still view of frame f's shot with the figure as it is in f, and how much of it had to be drawn (0 to 1)."""
        t0 = time.time()
        use_shot(SHOT[f])
        V = apply(f); t0 = lap('pose', t0)
        bpy.context.view_layer.update(); live = [o for name in FR[f]['props'] if name not in STILL_OF[SHOT[f]] for o in PARTS.get(name, []) if o.type == 'MESH']
        Vh = np.concatenate([V, head_pts(f)]); keep = shade(Vh, live); path = os.path.join(BOXDIR, f'shade{f:05d}.png'); Image.fromarray((keep * 255 + .5).astype(np.uint8)).save(path, compress_level=1)
        old = s_shade.image; s_shade.image = bpy.data.images.load(path); s_shade.image.colorspace_settings.name = 'Non-Color'   # (a new file each time: Cycles keeps one it has read)
        if old: os.remove(old.filepath); bpy.data.images.remove(old)
        full = PLATE + shown(ROOM['light'] * sized(keep, BW, BH)) - ROOM['shown']; (x0, y0, x1, y1), m = what_to_draw(Vh, live); t0 = lap('shade', t0)
        set_border(x0, y0, x1, y1)
        bp = os.path.join(BOXDIR, f'{f:05d}.png' if A.keep else f'box{A.offset}.png')   # one per worker
        render_to(bp, A.samples, .03); t0 = lap('cycles', t0)
        R_ = np.asarray(Image.open(bp).convert('RGB'), np.float32)
        h, w = R_.shape[:2]
        if (w, h) != (x1 - x0, y1 - y0): sys.exit(f'render.py: the box of frame {f} came out {w}×{h}, not {x1 - x0}×{y1 - y0}')
        full[y0:y1, x0:x1] += (R_ - full[y0:y1, x0:x1]) * m; full = np.clip(full + .5, 0, 255).astype(np.uint8)
        lap('lay in', t0)
        return Image.fromarray(full), (m > .5).sum() / (BW * BH)
    def write_frame(im, f, path):
        """Frame f of the film from its still view: the page's push-in and sway."""
        t0 = time.time()
        s, t = MOVES[f]   # film pixel (X, Y) shows still-view pixel ((X - W/2 - tx)/s + BW/2, …)
        im = im.transform((W, H), Image.AFFINE, (1 / s, 0, BW / 2 - (W / 2 + t[0]) / s, 0, 1 / s, BH / 2 - (H / 2 + t[1]) / s),
                          resample=Image.BICUBIC)
        tmp = path[:-4] + '.part.png'; im.save(tmp, compress_level=1); os.replace(tmp, path); lap('write', t0)   # whole, or not at all (for --resume)

if A.still: todo = [int(x) for x in A.still.split(',')]
elif A.frames: a, b = (int(x) for x in A.frames.split(':')); todo = list(range(a, min(b, NF)))
else: todo = list(range(NF))
def path_of(f): return os.path.join(OUT, f'{f:05d}.png')
todo = pictures(todo)[A.offset::max(1, A.stride)]
left = [g for g in ([f for f in g if not (A.resume and os.path.exists(path_of(f)))] for g in todo) if g]
n_todo, n_left = sum(map(len, todo)), sum(map(len, left))
if n_left < n_todo: say(f'{n_todo - n_left} frames already drawn; {n_left} to go')
if QUICK:   # the plates of the shots these frames are in (--plate-only: of every shot asked for, before the workers start)
    for s in sorted({SHOT[g[0]] for g in (todo if A.plate_only else left)}): draw_plate(s)
    if A.plate_only: say(f'done (the plates of {len({SHOT[g[0]] for g in todo})} shots; {n_todo} frames need {len(todo)} pictures)'); sys.exit(0)
spent = []
for n, g in enumerate(left):
    t = time.time(); f = g[0]
    if QUICK:
        im, part = draw_box(f)
        for x in g: write_frame(im, x, path_of(x))
    else: apply(f); render_to(path_of(f)[:-4] + '.part.png', A.samples, .02); os.replace(path_of(f)[:-4] + '.part.png', path_of(f))
    spent.append(time.time() - t); rest = sum(spent[-12:]) / len(spent[-12:]) * (len(left) - n - 1)
    say(f'picture {n + 1} of {len(left)} (frame{"s" if len(g) > 1 else ""} {", ".join(map(str, g))}) in {spent[-1]:.1f}s'
        + (f', {part * 100:.0f}% of it drawn' if QUICK else '')
        + (f'; about {rest / 60:.0f} min to go' if rest >= 60 else f'; about {rest:.0f}s to go' if n + 1 < len(left) else ''))
if QUICK and TIMES:
    if not A.keep and s_shade.image: os.remove(s_shade.image.filepath)
    say('time spent: ' + ', '.join(f'{k} {v:.1f}s' for k, v in TIMES.items()))
say('done')
