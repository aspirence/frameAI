"""Get the user's video ready for captions: python core/captions/prep.py <video> <project> [--fps 30] [--short 1080] [--size WxH] [--focus 0.5]

Writes into <project> (a folder of its own, outside the library):
  frames/00000.jpg …   the picture, one file per output frame (frame i is at i / fps seconds)
  audio.wav            the sound, 48 kHz stereo (silence when the video has none); asr.wav, 16 kHz mono, for transcribe.py
  source.json          size, fps, frame count, length, where the shots cut (cuts), the picture's main colours (palette)
  index.html           the page the renderer opens (it loads /core/captions/page.js and draws edit.json over the frames)
--fps    the most frames a second to keep (default 30): a 60 fps phone video becomes 30, a 25 fps one stays 25
--short  the most pixels on the short side (default 1080): a 4K video becomes 1080 × 1920
--size   a different shape, cut to fill (e.g. 1080x1920 from a 16:9 video); --focus is where to keep, 0 = left/top, 1 = right/bottom
Run it again with the same video and options and it keeps what's there."""
import sys, os, json, subprocess, argparse, glob, shutil

ap = argparse.ArgumentParser()
ap.add_argument('video'); ap.add_argument('project')
ap.add_argument('--fps', type=float, default=30); ap.add_argument('--short', type=int, default=1080)
ap.add_argument('--size'); ap.add_argument('--focus', type=float, default=.5)
a = ap.parse_args()
LIB = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
tools = os.path.join(LIB, '.frameai-tools', 'bin')   # ffmpeg 7+ that setup.sh deps installed where the system has none
if os.path.isdir(tools): os.environ['PATH'] = tools + os.pathsep + os.environ['PATH']
src, P = os.path.abspath(a.video), os.path.abspath(a.project)
if not os.path.isfile(src): sys.exit(f'✗ no video at {src}')
if os.path.commonpath([P, LIB]) == LIB: sys.exit(f'✗ make the project folder outside the library ({LIB}), e.g. ~/captions/<name>')
os.makedirs(P, exist_ok=True)

def run(cmd, **k): return subprocess.run(cmd, check=True, capture_output=True, text=True, **k)
try: info = json.loads(run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', src]).stdout)
except subprocess.CalledProcessError as e: sys.exit(f'✗ ffprobe could not read {src}: {e.stderr.strip()[:300]}')
vs = next((s for s in info['streams'] if s['codec_type'] == 'video' and not s.get('disposition', {}).get('attached_pic')), None)
if not vs: sys.exit('✗ that file has no video stream')
has_audio = any(s['codec_type'] == 'audio' for s in info['streams'])
w, h = int(vs['width']), int(vs['height'])
rot = 0
for sd in vs.get('side_data_list', []) or []:
    if 'rotation' in sd: rot = int(float(sd['rotation']))
rot = int(vs.get('tags', {}).get('rotate', rot) or 0)
if abs(rot) % 180 == 90: w, h = h, w            # phones store portrait video turned; ffmpeg turns it back when it decodes
num, den = (vs.get('avg_frame_rate') or vs.get('r_frame_rate') or '30/1').split('/')
sfps = float(num) / float(den or 1) if float(den or 1) else 30.0
if not 5 < sfps < 241: sfps = 30.0
fps = round(sfps, 3) if sfps <= a.fps + .5 else a.fps
dur = float(info['format'].get('duration') or vs.get('duration') or 0)
if dur <= 0: sys.exit('✗ could not tell how long the video is')
if dur > 600: sys.exit(f'✗ the video is {dur / 60:.0f} minutes long: this is made for short videos (up to 10 minutes). Cut it first.')

even = lambda x: max(16, int(round(x / 2)) * 2)
if a.size:
    try: W, H = (int(v) for v in a.size.lower().split('x'))
    except ValueError: sys.exit('✗ --size is WxH, e.g. 1080x1920')
    W, H = even(W), even(H)
    k = max(W / w, H / h)                         # cover, then cut what sticks out, keeping --focus
    sw, sh = even(w * k), even(h * k)
    f = min(1, max(0, a.focus))
    vf = f'scale={sw}:{sh}:flags=lanczos,crop={W}:{H}:{int((sw - W) * f)}:{int((sh - H) * f)}'
else:
    k = min(1, a.short / min(w, h)); W, H = even(w * k), even(h * k)
    vf = f'scale={W}:{H}:flags=lanczos'
if dur > 180: print(f'! {dur:.0f} s of video: frames take about {dur * fps * W * H / 1e7:.0f} MB on disk while you work')

meta = {'src': src, 'size': os.path.getsize(src), 'mtime': int(os.path.getmtime(src)), 'w': W, 'h': H, 'fps': fps, 'vf': vf}
old = {}
try: old = json.load(open(os.path.join(P, 'source.json')))
except (OSError, ValueError): pass
fdir = os.path.join(P, 'frames')
same = all(old.get(k) == v for k, v in meta.items()) and os.path.isdir(fdir) and len(os.listdir(fdir)) == old.get('n')
if not same:
    shutil.rmtree(fdir, ignore_errors=True); os.makedirs(fdir)
    print(f'frames: {W}x{H} at {fps:g} fps …', flush=True)
    run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf', f'fps={fps},{vf},format=yuvj420p', '-q:v', '2', '-start_number', '0',
         os.path.join(fdir, '%05d.jpg')])
n = len(glob.glob(os.path.join(fdir, '*.jpg')))
if not n: sys.exit('✗ no frames came out of the video')

wav, asr = os.path.join(P, 'audio.wav'), os.path.join(P, 'asr.wav')
if not same or not os.path.isfile(wav):
    if has_audio:
        run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vn', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', wav])
        run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-ar', '16000', asr])
    else:
        run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', f'{n / fps:.3f}', '-c:a', 'pcm_s16le', wav])

# where the shots change (scene score over 0.3 on a small copy): transitions and SFX go there
cuts = old.get('cuts') if same and 'cuts' in old else None
if cuts is None:
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', src, '-an', '-vf', "scale=160:-2,select='gt(scene,0.3)',showinfo", '-f', 'null', '-'],
                       capture_output=True, text=True)
    cuts, last = [], -1.0
    for line in r.stderr.splitlines():
        if 'pts_time:' in line:
            t = float(line.split('pts_time:')[1].split()[0])
            if t - last > .4 and .2 < t < dur - .2: cuts.append(round(t, 3))
            last = t

# the picture's main colours, for text behind the speaker and frames that match the video
def palette():
    import numpy as np
    from PIL import Image
    px = []
    for i in [int(n * f) for f in (.15, .35, .55, .75, .9)]:
        im = Image.open(os.path.join(fdir, f'{min(i, n - 1):05d}.jpg')).convert('RGB').resize((48, 48 * H // W))
        x = np.asarray(im, np.float32).reshape(-1, 3); px.append(x)
    x = np.concatenate(px); rng = np.random.default_rng(1); c = x[rng.choice(len(x), 6, replace=False)]
    for _ in range(12):
        lab = ((x[:, None] - c[None]) ** 2).sum(-1).argmin(1)
        c = np.array([x[lab == j].mean(0) if (lab == j).any() else c[j] for j in range(len(c))])
    share = np.bincount(lab, minlength=len(c)) / len(x)
    return [{'hex': '#%02x%02x%02x' % tuple(int(v) for v in cc), 'share': round(float(s), 3)} for cc, s in sorted(zip(c, share), key=lambda z: -z[1])]

meta.update({'n': n, 'dur': round(n / fps, 3), 'audio': has_audio, 'cuts': cuts,
             'palette': old['palette'] if same and 'palette' in old else palette()})
json.dump(meta, open(os.path.join(P, 'source.json'), 'w'), indent=1)
open(os.path.join(P, 'index.html'), 'w').write(
    '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000;overflow:hidden">\n'
    '<script type="module" src="/core/captions/page.js"></script>\n')
print(f'✓ {P}: {W}x{H}, {fps:g} fps, {n} frames, {n / fps:.1f} s, audio {"yes" if has_audio else "none"}, '
      f'{len(cuts)} cut{"" if len(cuts) == 1 else "s"}, colours {" ".join(p["hex"] for p in meta["palette"][:4])}')
