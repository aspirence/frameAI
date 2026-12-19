"""Where the speaker is, and the speaker cut out.
    python core/edit/person.py <project>            look.json: where the speaker and their head are, twice a second
    python core/edit/person.py <project> --masks    masks/: the speaker cut out wherever edit.json needs it (words or B-roll
                                                    behind them, the Darkroom light on them), --rate masks a second (default 15)
The cut-out is MODNet (portrait matting, Apache-2.0), core/captions/models/modnet.onnx. It finds people, so it can also keep
something they hold or lean on. The face is YuNet (face detection, MIT, OpenCV Zoo), core/captions/models/yunet.onnx: its box, from
the brow to the chin, and five points on it (the eyes, the tip of the nose, the corners of the mouth), which is what text keeps off.
tools/fetch.sh captions downloads both. Where no face is found (turned away, covered), the nearest one within a second stands in;
failing that the head is read from the cut-out alone: its top, and how wide it is just below, the face running about 1.35
head-widths down from there, which can put the chin too high in a close-up."""
import sys, os, json, argparse, subprocess, time
import numpy as np

LIB = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_VENV = os.path.join(LIB, '.venv', 'bin', 'python')
if sys.prefix == sys.base_prefix and os.path.isfile(_VENV) and not os.environ.get('FRAMEAI_IN_VENV'):    # run in the library's own Python
    os.environ['FRAMEAI_IN_VENV'] = '1'; os.execv(_VENV, [_VENV, os.path.abspath(__file__)] + sys.argv[1:])
MODEL = os.path.join(LIB, 'core', 'captions', 'models', 'modnet.onnx')
FACES = os.path.join(LIB, 'core', 'captions', 'models', 'yunet.onnx')

def session():
    try: import onnxruntime as ort
    except ImportError: sys.exit('✗ onnxruntime is not installed: from the library root run  sh plugin/skills/frameai/scripts/setup.sh deps captions')
    if not os.path.isfile(MODEL):
        print('↓ the cut-out model (26 MB) …', flush=True)
        if subprocess.run(['sh', os.path.join(LIB, 'tools', 'fetch.sh'), 'captions']).returncode or not os.path.isfile(MODEL):
            sys.exit('✗ could not download the cut-out model: run  sh tools/fetch.sh captions  and see what it says')
    so = ort.SessionOptions(); so.intra_op_num_threads = max(1, (os.cpu_count() or 2) - 1)
    return ort.InferenceSession(MODEL, so, providers=['CPUExecutionProvider'])

def face_session():
    """the face finder, or None when it can't be had (the head is then read from the cut-out alone)"""
    import onnxruntime as ort
    if not os.path.isfile(FACES):
        print('↓ the face model (0.2 MB) …', flush=True)
        subprocess.run(['sh', os.path.join(LIB, 'tools', 'fetch.sh'), 'captions'])
    if not os.path.isfile(FACES):
        print('! no face model (run  sh tools/fetch.sh captions): the face is guessed from the cut-out, which can be wrong in close-ups')
        return None
    return ort.InferenceSession(FACES, providers=['CPUExecutionProvider'])

def faces(s, im, thr=.6):
    """the faces in a PIL image, surest first: box [x0, y0, x1, y1] and the points (eyes, nose tip, mouth corners), as fractions"""
    from PIL import Image
    W, H = im.size; k = 640 / max(W, H); w, h = max(1, round(W * k)), max(1, round(H * k))
    a = np.zeros((640, 640, 3), np.float32)                   # the model takes 640 × 640, BGR, 0-255: the picture top left, the rest black
    a[:h, :w] = np.asarray(im.convert('RGB').resize((w, h), Image.BILINEAR), np.float32)[:, :, ::-1]
    out = dict(zip([o.name for o in s.get_outputs()], s.run(None, {s.get_inputs()[0].name: a.transpose(2, 0, 1)[None]})))
    found = []
    for st in (8, 16, 32):                                     # one guess per cell of three grids, as OpenCV's FaceDetectorYN reads them
        n = 640 // st; cls, obj, box, kps = (out[f'{p}_{st}'][0] for p in ('cls', 'obj', 'bbox', 'kps'))
        score = np.sqrt(np.clip(cls[:, 0], 0, 1) * np.clip(obj[:, 0], 0, 1))
        for i in np.nonzero(score >= thr)[0]:
            r, c = divmod(int(i), n); cx, cy = (c + box[i, 0]) * st, (r + box[i, 1]) * st
            bw, bh = np.exp(box[i, 2]) * st, np.exp(box[i, 3]) * st
            pts = [(float((kps[i, 2 * j] + c) * st / w), float((kps[i, 2 * j + 1] + r) * st / h)) for j in range(5)]
            found.append({'score': float(score[i]), 'box': [float((cx - bw / 2) / w), float((cy - bh / 2) / h), float((cx + bw / 2) / w), float((cy + bh / 2) / h)], 'pts': pts})
    found.sort(key=lambda f: -f['score']); keep = []
    for f in found:                                            # one box per face
        if all(_iou(f['box'], g['box']) < .3 for g in keep): keep.append(f)
    return keep

def _iou(a, b):
    ix = max(0., min(a[2], b[2]) - max(a[0], b[0])); iy = max(0., min(a[3], b[3]) - max(a[1], b[1])); i = ix * iy
    return i / max(1e-9, (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i)

def speaker_face(fs, m):
    """of the faces found, the speaker's: the biggest one on the cut-out (else the biggest)"""
    if not fs: return None
    h, w = m.shape
    on = [f for f in fs if m[min(h - 1, int((f['box'][1] + f['box'][3]) / 2 * h)), min(w - 1, int((f['box'][0] + f['box'][2]) / 2 * w))] >= .5]
    return max(on or fs, key=lambda f: (f['box'][2] - f['box'][0]) * (f['box'][3] - f['box'][1]))

def with_face(sh, f):
    """a sample from the cut-out's shape and a found face: the head runs from the top of the cut-out (not far above the face:
    a raised hand isn't hair) to the chin; the face's points go with it"""
    c = lambda v: min(1., max(0., v))
    x0, y0, x1, y1 = (c(v) for v in f['box']); fh = y1 - y0
    top = min(y0, max(sh['head']['top'] if sh else y0 - .35 * fh, y0 - .9 * fh))
    r = lambda v: round(float(v), 4); pt = lambda p: [r(c(p[0])), r(c(p[1]))]
    box = sh['box'] if sh else [r(c(x0 - .5 * (x1 - x0))), r(c(top)), r(c(x1 + .5 * (x1 - x0))), 1.0]
    return {'box': box, 'head': {'cx': r((x0 + x1) / 2), 'top': r(c(top)), 'w': r(x1 - x0), 'chin': r(y1)},
            'face': {'box': [r(x0), r(y0), r(x1), r(y1)], 'eyes': [pt(f['pts'][0]), pt(f['pts'][1])], 'nose': pt(f['pts'][2]),
                     'mouth': [pt(f['pts'][3]), pt(f['pts'][4])], 'score': round(f['score'], 3)},
            'area': sh['area'] if sh else round(float((x1 - x0) * fh), 4)}

def matte(s, im, short=512):
    """the person's alpha (0–1) for a PIL image, at the model's size"""
    from PIL import Image
    W, H = im.size; k = short / min(W, H)
    mw, mh = max(32, int(round(W * k / 32)) * 32), max(32, int(round(H * k / 32)) * 32)
    x = (np.asarray(im.convert('RGB').resize((mw, mh), Image.BILINEAR), np.float32) / 127.5 - 1).transpose(2, 0, 1)[None]
    return s.run(None, {s.get_inputs()[0].name: x})[0][0, 0]

def shape(m):
    """the person's box and head from an alpha, all as fractions of the frame; None when nobody is there"""
    h, w = m.shape; on = m >= .5
    rows = on.sum(1)
    if rows.max() < w * .03: return None
    ys = np.nonzero(rows >= max(2, w * .02))[0]
    cols = np.nonzero(on.sum(0) >= max(2, h * .01))[0]
    top, bot = int(ys[0]), int(ys[-1])
    band = max(4, int(h * .12 if h > w else h * .18))
    seg = on[top + band // 4: top + band * 3 // 4]
    widths = seg.sum(1); hw = float(np.median(widths[widths > 0])) if (widths > 0).any() else w * .15
    xs = np.nonzero(seg.any(0))[0]
    weights = seg.sum(0)[xs]
    cx = float((xs * weights).sum() / max(1, weights.sum())) if len(xs) else w / 2
    chin = min(bot, top + 1.35 * hw)
    r = lambda v, d: round(float(v) / d, 4)
    return {'box': [r(cols[0], w), r(top, h), r(cols[-1] + 1, w), r(bot + 1, h)],
            'head': {'cx': r(cx, w), 'top': r(top, h), 'w': r(hw, w), 'chin': r(chin, h)},
            'area': round(float(on.mean()), 4)}

def frame(P, i):
    from PIL import Image
    return Image.open(os.path.join(P, 'frames', f'{i:05d}.jpg'))

def look(P, rate=2.0):
    SRC = json.load(open(os.path.join(P, 'source.json'))); fps, n = SRC['fps'], SRC['n']
    s = session(); fsn = face_session(); step = max(1, round(fps / rate)); out = []; t0 = time.time()
    for i in range(0, n, step):
        im = frame(P, i); m = matte(s, im, 256); sh = shape(m)
        f = speaker_face(faces(fsn, im), m) if fsn else None
        out.append({'t': round(i / fps, 3), **(with_face(sh, f) if f else sh or {'none': True})})
    # no face found (turned away, a hand over it): the nearest found within a second stands in, else the cut-out's guess stays
    found = [o for o in out if 'face' in o]
    for o in out:
        if 'face' in o or o.get('none'): continue
        near = min(found, key=lambda f: abs(f['t'] - o['t']), default=None)
        if near and abs(near['t'] - o['t']) <= 1.0: o.update(head=dict(near['head']), face=dict(near['face']), held=True)
    # each shot (between two joins): where the head is, as a median, for punch-ins and placing text
    joins = [0.0] + [j['t'] for j in SRC.get('joins', [])] + [SRC['dur']]
    shots = []
    for a, b in zip(joins, joins[1:]):
        xs = [o for o in out if a - .01 <= o['t'] < b and not o.get('none')]
        if not xs:
            near = min((o for o in out if not o.get('none')), key=lambda o: abs(o['t'] - (a + b) / 2), default=None)
            xs = [near] if near else []
        if not xs: shots.append({'t0': a, 't1': b, 'none': True}); continue
        med = lambda f: round(float(np.median([f(o) for o in xs])), 4)
        shots.append({'t0': round(a, 3), 't1': round(b, 3),
                      'head': {'cx': med(lambda o: o['head']['cx']), 'top': med(lambda o: o['head']['top']),
                               'w': med(lambda o: o['head']['w']), 'chin': med(lambda o: o['head']['chin'])},
                      'box': [med(lambda o, k=k: o['box'][k]) for k in range(4)]})
    json.dump({'rate': rate, 'samples': out, 'shots': shots}, open(os.path.join(P, 'look.json'), 'w'), indent=0)
    seen = [o for o in out if not o.get('none')]
    if not seen: print('! nobody found in the picture: text goes where the template puts it, and words behind the speaker are off')
    else:
        hd = np.median([o['head']['top'] for o in seen]); cx = np.median([o['head']['cx'] for o in seen]); hw = np.median([o['head']['w'] for o in seen])
        nf = sum(1 for o in seen if 'face' in o and not o.get('held')); ch = np.median([o['head']['chin'] for o in seen])
        print(f'✓ look.json: {len(seen)}/{len(out)} samples with the speaker, the face found in {nf}; head top at {hd:.0%} of the height, '
              f'chin at {ch:.0%}, centre {cx:.0%} across, the face {hw:.0%} of the width wide ({time.time() - t0:.0f} s)')

def needs(E, SRC, T):
    """the stretches of the video that need the speaker cut out"""
    rs = []
    for b in E.get('behind') or []: rs.append((b['t0'] - .15, b['t1'] + .35))
    for b in E.get('broll') or []:
        if b.get('layout') in ('behind', 'window'): rs.append((b['t0'] - .15, b['t1'] + .35))
    if (E.get('grade') or {}).get('lift', T.get('grade', {}).get('lift')): rs.append((0, SRC['dur']))
    return rs

def tidy(m):
    """only the speaker: specks and ghosts the matte leaves away from them (a blurred hand, a lamp) go"""
    from scipy import ndimage
    lab, n = ndimage.label(m > .25)
    if n < 2: return m
    sizes = ndimage.sum(np.ones_like(m), lab, range(1, n + 1))
    drop = np.zeros(n + 1, bool); drop[1:] = sizes < .03 * sizes.max()
    if not drop.any(): return m
    return np.where(ndimage.binary_dilation(drop[lab], iterations=3), 0, m)

MASKS_V = 2     # masks made before this are made again

def masks(P, rate=15.0, short=512):
    from PIL import Image
    SRC = json.load(open(os.path.join(P, 'source.json'))); E = json.load(open(os.path.join(P, 'edit.json')))
    T = json.load(open(os.path.join(LIB, 'core', 'edit', 'templates.json'))).get(E.get('template'), {})
    fps, n = SRC['fps'], SRC['n']; step = max(1, round(fps / rate))
    mdir = os.path.join(P, 'masks'); os.makedirs(mdir, exist_ok=True)
    want = set()
    for a, b in needs(E, SRC, T):
        i0, i1 = max(0, int(a * fps)), min(n - 1, int(b * fps) + 1)
        want.update(range(i0 - i0 % step, i1 + step, step))
    want = sorted(i for i in want if 0 <= i < n)
    if not want:
        json.dump({'step': 1, 'frames': []}, open(os.path.join(mdir, 'index.json'), 'w')); print('no masks needed'); return
    try: old = json.load(open(os.path.join(mdir, 'index.json')))
    except (OSError, ValueError): old = {}
    keep = old.get('short') == short and old.get('sig') == SRC.get('sig') and old.get('v') == MASKS_V
    todo = [i for i in want if not (keep and os.path.isfile(os.path.join(mdir, f'{i}.png')))]
    if todo:
        s = session(); raw = {}; t0 = time.time(); wset = set(want)
        need = sorted(set(todo) | {j for i in todo for j in (i - step, i + step) if j in wset})
        for c, i in enumerate(need):
            raw[i] = matte(s, frame(P, i), short)
            if c % 30 == 29: print(f'  masks {c + 1}/{len(need)}  {time.time() - t0:.0f} s', flush=True)
        for i in todo:
            a_, b_ = raw.get(i - step, raw[i]), raw.get(i + step, raw[i])
            m = np.clip(.25 * a_ + .5 * raw[i] + .25 * b_, 0, 1)          # steadier edges from frame to frame
            m = np.clip((m - .08) / .84, 0, 1)                              # a crisper edge: drop the faint halo
            m = tidy(m)
            rgba = np.zeros(m.shape + (4,), np.uint8); rgba[..., :3] = 255; rgba[..., 3] = (m * 255).astype(np.uint8)
            Image.fromarray(rgba, 'RGBA').save(os.path.join(mdir, f'{i}.png'), compress_level=3)
        print(f'✓ {len(todo)} masks in {time.time() - t0:.0f} s', flush=True)
    json.dump({'step': step, 'short': short, 'sig': SRC.get('sig'), 'v': MASKS_V, 'frames': want}, open(os.path.join(mdir, 'index.json'), 'w'))
    print(f'✓ masks: {len(want)} frames → {mdir}')

def centre_x(src, dur, w, h, k=5):
    """where across a raw video the speaker stands (0 = left, 1 = right), from k frames; None when nobody is found"""
    from PIL import Image
    import io
    s = session(); xs = []
    for j in range(k):
        t = dur * (j + .5) / k
        r = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{t:.3f}', '-i', src, '-frames:v', '1', '-vf', 'scale=-2:256',
                            '-f', 'image2pipe', '-c:v', 'png', '-'], capture_output=True)
        if r.returncode or not r.stdout: continue
        sh = shape(matte(s, Image.open(io.BytesIO(r.stdout)), 256))
        if sh: xs.append(sh['head']['cx'])
    return float(np.median(xs)) if xs else None

TRACK_V = 2     # a track.json made before this is made again

def _steady(a, sigma):
    """a series steadied without lag (a Gaussian both ways, the ends held): sigma in samples"""
    if sigma < .5 or len(a) < 3: return np.asarray(a, float)
    r = int(3 * sigma) + 1; k = np.exp(-.5 * (np.arange(-r, r + 1) / sigma) ** 2); k /= k.sum()
    return np.convolve(np.pad(np.asarray(a, float), r, mode='edge'), k, mode='valid')

def track(P, every=1):
    """track.json: the speaker's face on every frame, steadied without lag (the video is all there, so the steadying looks both
    ways), how it tilts, and their body a few times a second. It's what follows them: text pinned beside the head, a light on
    them, a camera that keeps them framed. Each shot (between two joins) is steadied on its own, so nothing slides across a cut.
    A frame where the face isn't found takes it from the frames either side; the speaker is the biggest face on the cut-out at
    the start, then the face nearest where theirs was, so someone else in the room doesn't take over."""
    from scipy import ndimage
    SRC = json.load(open(os.path.join(P, 'source.json'))); fps, n = SRC['fps'], SRC['n']
    try: old = json.load(open(os.path.join(P, 'track.json')))
    except (OSError, ValueError): old = {}
    if old.get('v') == TRACK_V and old.get('sig') == SRC.get('sig') and old.get('every') == every:
        print('✓ track.json is up to date'); return old
    fsn = face_session()
    if fsn is None: print('! no face model: nothing follows the speaker'); return None
    s = session(); t0 = time.time(); idx = list(range(0, n, every)); bstep = max(1, round(fps / 6 / every))
    raw, body, prev = [], {}, None
    for c, i in enumerate(idx):
        im = frame(P, i); m = None
        if c % bstep == 0 or prev is None:
            m = matte(s, im, 256); sh = shape(m); body[c] = sh['box'] if sh else None
        fs = faces(fsn, im, .5)
        if not fs: raw.append(None); continue
        if prev is None: f = speaker_face(fs, m)
        else: f = min(fs, key=lambda f: abs((f['box'][0] + f['box'][2]) / 2 - prev[0]) + abs((f['box'][1] + f['box'][3]) / 2 - prev[1]) - .02 * f['score'])
        b, e = f['box'], f['pts']
        prev = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[2] - b[0], b[3] - b[1], e[0][0], e[0][1], e[1][0], e[1][1],
                (e[3][0] + e[4][0]) / 2, (e[3][1] + e[4][1]) / 2]
        raw.append(prev)
    got = [i for i, r in enumerate(raw) if r]
    if not got: print('! no face found anywhere in the cut: nothing follows the speaker'); return None
    A = np.array([raw[i] for i in got], float)
    X = np.stack([np.interp(range(len(idx)), got, A[:, j]) for j in range(A.shape[1])], 1)   # the gaps, filled from either side
    bk = [c for c, v in body.items() if v]
    B = np.stack([np.interp(range(len(idx)), bk, [body[c][j] for c in bk]) for j in range(4)], 1) if bk else None
    rate = fps / every; cuts = [0] + [min(len(idx), max(0, round(j['t'] * rate))) for j in SRC.get('joins', [])] + [len(idx)]
    for a, b in zip(cuts, cuts[1:]):
        if b - a < 2: continue
        for j in range(X.shape[1]):
            v = ndimage.median_filter(X[a:b, j], size=min(5, b - a), mode='nearest')     # a frame that jumps and comes back is a slip
            X[a:b, j] = _steady(v, rate * (.2 if j in (2, 3) else .08))                    # the size steadier than where it is
        if B is not None:
            for j in range(4): B[a:b, j] = _steady(B[a:b, j], rate * .2)
    W, H = SRC['w'], SRC['h']
    # how the head tilts, from the eyes: only while the face is turned to the camera (in profile the eyes say nothing), and at most
    # about 17°, so text that tilts with the head never tips over
    dx, dy = (X[:, 6] - X[:, 4]) * W, (X[:, 7] - X[:, 5]) * H
    facing = np.clip((np.hypot(dx, dy) / np.maximum(1e-6, X[:, 2] * W) - .18) / .12, 0, 1)
    roll = np.clip(np.arctan2(dy, dx), -.3, .3) * facing
    for a, b in zip(cuts, cuts[1:]):
        if b - a >= 2: roll[a:b] = _steady(roll[a:b], rate * .15)
    r = lambda v: round(float(v), 4)
    out = {'v': TRACK_V, 'sig': SRC.get('sig'), 'every': every, 'dt': round(every / fps, 6), 'found': r(len(got) / len(idx)),
           'face': [[r(v) for v in row[:4]] for row in X], 'eyes': [[r(v) for v in row[4:8]] for row in X],
           'mouth': [[r(v) for v in row[8:10]] for row in X], 'roll': [r(v) for v in roll],
           'body': [[r(v) for v in row] for row in B] if B is not None else None}
    json.dump(out, open(os.path.join(P, 'track.json'), 'w'), separators=(',', ':'))
    xs = X[:, 0]
    print(f'✓ track.json: the face on {len(got)}/{len(idx)} frames, across {xs.min():.0%}–{xs.max():.0%} of the width, '
          f'{X[:, 2].mean():.0%} of it wide ({time.time() - t0:.0f} s)')
    return out

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('project'); ap.add_argument('--masks', action='store_true'); ap.add_argument('--track', action='store_true')
    ap.add_argument('--rate', type=float); ap.add_argument('--fast', action='store_true')
    a = ap.parse_args(); P = os.path.abspath(a.project)
    if a.masks: masks(P, a.rate or 15, 384 if a.fast else 512)
    elif a.track: track(P)
    else: look(P, a.rate or 2)
