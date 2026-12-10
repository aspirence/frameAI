"""Cut the speaker out, for words behind them: python core/captions/masks.py <project> [--rate 15] [--fast]

Reads the "behind" moments in <project>/edit.json and, for the frames around each, writes masks/<frame>.png (white, its alpha
the person) and masks/index.json. The page puts the speaker back over the word through them. Only those moments are cut out.
--rate  masks a second (default 15; the page blends between them). --fast: a smaller picture for the model, quicker, rougher edges.
The model is MODNet (portrait matting, Apache-2.0), core/captions/models/modnet.onnx: tools/fetch.sh captions downloads it.
It finds people, so it may also keep something they hold or lean on; check a still of each behind moment."""
import sys, os, json, argparse, subprocess, time

ap = argparse.ArgumentParser()
ap.add_argument('project'); ap.add_argument('--rate', type=float, default=15); ap.add_argument('--fast', action='store_true')
a = ap.parse_args()
P = os.path.abspath(a.project)
LIB = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = json.load(open(os.path.join(P, 'source.json'))); E = json.load(open(os.path.join(P, 'edit.json')))
moments = [b for b in E.get('behind') or [] if b.get('t1', 0) > b.get('t0', 0)]
mdir = os.path.join(P, 'masks'); os.makedirs(mdir, exist_ok=True)
if not moments:
    json.dump({'step': 1, 'frames': []}, open(os.path.join(mdir, 'index.json'), 'w')); print('no behind moments: no masks needed'); sys.exit(0)

import numpy as np
from PIL import Image
try: import onnxruntime as ort
except ImportError: sys.exit('✗ onnxruntime is not installed: from the library root run  sh plugin/skills/frameai/scripts/setup.sh deps captions')
model = os.path.join(LIB, 'core', 'captions', 'models', 'modnet.onnx')
if not os.path.isfile(model):
    print('↓ the cut-out model (26 MB) …', flush=True)
    if subprocess.run(['sh', os.path.join(LIB, 'tools', 'fetch.sh'), 'captions']).returncode or not os.path.isfile(model):
        sys.exit('✗ could not download the cut-out model: run  sh tools/fetch.sh captions  and see what it says')

fps, n = SRC['fps'], SRC['n']; step = max(1, round(fps / a.rate))
want = set()
for b in moments:
    i0, i1 = max(0, int((b['t0'] - .15) * fps)), min(n - 1, int((b['t1'] + .35) * fps) + 1)
    want.update(range(i0 - i0 % step, i1 + step, step))
want = sorted(i for i in want if 0 <= i < n)
short = 384 if a.fast else 512
old = {}
try: old = json.load(open(os.path.join(mdir, 'index.json')))
except (OSError, ValueError): pass
keep = old.get('short') == short
todo = [i for i in want if not (keep and os.path.isfile(os.path.join(mdir, f'{i}.png')))]
if todo:
    so = ort.SessionOptions(); so.intra_op_num_threads = max(1, (os.cpu_count() or 2) - 1)
    s = ort.InferenceSession(model, so, providers=['CPUExecutionProvider'])
    W, H = SRC['w'], SRC['h']; k = short / min(W, H)
    mw, mh = max(32, int(round(W * k / 32)) * 32), max(32, int(round(H * k / 32)) * 32)
    raw, t0 = {}, time.time()
    # the neighbours too, so every mask is smoothed with the ones beside it
    need = sorted(set(todo) | {j for i in todo for j in (i - step, i + step) if 0 <= j < n and j in set(want)})
    for c, i in enumerate(need):
        im = Image.open(os.path.join(P, 'frames', f'{i:05d}.jpg')).convert('RGB').resize((mw, mh), Image.BILINEAR)
        x = (np.asarray(im, np.float32) / 127.5 - 1).transpose(2, 0, 1)[None]
        raw[i] = s.run(None, {s.get_inputs()[0].name: x})[0][0, 0]
        if c % 20 == 19: print(f'  masks {c + 1}/{len(need)}  {time.time() - t0:.0f} s', flush=True)
    for i in todo:
        a_, b_ = raw.get(i - step, raw[i]), raw.get(i + step, raw[i])
        m = np.clip(.25 * a_ + .5 * raw[i] + .25 * b_, 0, 1)        # steadier edges from frame to frame
        m = np.clip((m - .08) / .84, 0, 1)                            # a crisper edge: drop the faint halo, fill the body
        rgba = np.zeros((mh, mw, 4), np.uint8); rgba[..., :3] = 255; rgba[..., 3] = (m * 255).astype(np.uint8)
        Image.fromarray(rgba, 'RGBA').save(os.path.join(mdir, f'{i}.png'), optimize=False, compress_level=3)
    print(f'✓ {len(todo)} masks in {time.time() - t0:.0f} s', flush=True)
json.dump({'step': step, 'short': short, 'frames': want}, open(os.path.join(mdir, 'index.json'), 'w'))
print(f'✓ masks for {len(moments)} behind moment{"s" if len(moments) > 1 else ""}: {len(want)} frames → {mdir}')
