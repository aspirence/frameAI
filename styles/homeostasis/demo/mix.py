"""Mix: the cast's voices + cartoon sound effects + the score -> mix.wav
Run from the repo root: .venv/bin/python styles/homeostasis/demo/mix.py
(needs events.json from core/render/events.mjs, voices/ from core/tts/tts.py + tools/pitch.py, music/score.wav from music/score.py)
Voices sit where each speaker stands (a little left or right), the music drops about 9 dB under every line,
and the effects are made here: a boing for hops, soft pops for numbers, a bubble blip for facts, whooshes on cuts, tiny steps."""
import sys, os, json, numpy as np, soundfile as sf
from scipy.signal import resample_poly, lfilter
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
sys.path.insert(0, ROOT)
from core.audio.sfx import SR, t_, env_exp, bp, hp, lp, noise, norm, whoosh, pop, step, add, compress, limit
D = os.path.dirname(os.path.abspath(__file__))
E = json.load(open(os.path.join(D, 'events.json'))); C = json.load(open(os.path.join(D, 'content.json')))
DUR = E['dur']; N = int(round((DUR + .5) * SR)); EV = E['ev']

# where each speaker stands in the shot it speaks in: a little pan
pan_of = {}
for si, s in enumerate(C['shots']):
    for bi, b in enumerate(s.get('beats', [])):
        for w in (b['lines'] if b['who'] == 'all' else [b['who']]):
            x = s['on'].get(w, {}).get('x', 960); cx = s['cam'][0][0]
            pan_of[f's{si:02d}b{bi}' + (f'_{w}' if b['who'] == 'all' else '')] = float(np.clip((x - cx) / 900, -.45, .45))

def boing(v=1.0):
    d = .45; tt = t_(d); f = 180 + 260 * np.exp(-tt * 6) + 30 * np.sin(2 * np.pi * 14 * tt) * np.exp(-tt * 4)
    return norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(d, .16)) * v
def blip(v=1.0):       # a bubble: a fast upward chirp with a round body
    d = .16; tt = t_(d); f = 600 * (1 + 3 * tt / d)
    return norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / d) ** 2) * v
def soft_whoosh(v=1.0): return norm(bp(noise(.32), 500, 2400) * np.sin(np.pi * t_(.32) / .32) ** 2) * v
def tick(v=1.0): d = .04; return norm(bp(noise(d), 2500, 6000) * env_exp(d, .005)) * v

voice = np.zeros((N, 2), np.float32); fx = np.zeros((N, 2), np.float32)
for e in EV:
    ty, at = e['type'], e['t']
    if ty == 'vo':
        x, sr = sf.read(os.path.join(D, 'voices', f"{e['id']}.wav"), dtype='float32')
        if x.ndim > 1: x = x.mean(1)
        if sr != SR: x = resample_poly(x, SR, sr).astype(np.float32)
        x = hp(x, 90); x = compress(x / (np.abs(x).max() + 1e-9) * .8, thr=.3, ratio=3)
        add(voice, x, at, .9 if '_' not in e['id'] else .55, pan_of.get(e['id'], 0))
    elif ty == 'boing': add(fx, boing(), at, .32)
    elif ty == 'pop': add(fx, pop(), at, .35)
    elif ty == 'ding': add(fx, blip(), at, .22, .2)
    elif ty == 'cut': add(fx, soft_whoosh(), at - .12, .12)
    elif ty == 'whoosh': add(fx, whoosh(.4), at - .2, .22)
    elif ty == 'card':
        add(fx, pop(), at + .02, .4)
        if e.get('icon') == 'clock':
            for k in range(4): add(fx, tick(), at + .25 + k * .3, .25, .3)
    elif ty == 'steps':
        for k in range(6): add(fx, step(), at + k * .15, .1, .35 if k % 2 else -.35)

def shelf(x, f0, db, high=True):     # an RBJ shelving filter (slope 1), on every channel
    A = 10 ** (db / 40); w = 2 * np.pi * f0 / SR; c, sn = np.cos(w), np.sin(w); al = sn / 2 * np.sqrt(2); sq = 2 * np.sqrt(A) * al
    if high: b0, b1, b2, a0, a1, a2 = A * ((A + 1) + (A - 1) * c + sq), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - sq), (A + 1) - (A - 1) * c + sq, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - sq
    else: b0, b1, b2, a0, a1, a2 = A * ((A + 1) - (A - 1) * c + sq), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - sq), (A + 1) + (A - 1) * c + sq, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - sq
    return lfilter([b0 / a0, b1 / a0, b2 / a0], [1, a1 / a0, a2 / a0], x, axis=0).astype(np.float32)

# tone: crisp, present voices (the pitched TTS comes out dull) and a fuller, brighter score, like a cartoon explainer's mix
voice = shelf(voice, 3200, 6.0)
music, msr = sf.read(os.path.join(D, 'music', 'score.wav'), dtype='float32')
if msr != SR: music = resample_poly(music, SR, msr, axis=0).astype(np.float32)
music = np.pad(music, ((0, max(0, N - len(music))), (0, 0)))[:N]
# duck: follow the voice's loudness (fast down, slow up)
env = np.abs(voice).max(1); w = int(.03 * SR)
env = np.convolve(env, np.ones(w) / w, 'same'); duck = np.ones(N, np.float32); g = 1.0
lo = 10 ** (-9 / 20)
for i in range(0, N, 256):
    target = lo if env[i:i + 256].max() > .02 else 1.0
    g = g + (target - g) * (.35 if target < g else .04); duck[i:i + 256] = g
music = shelf(shelf(music, 110, 4.5, high=False), 4500, 5.0)
mix = voice + fx + music * duck[:, None] * .42
fade = int(1.2 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
for c in range(2): mix[:, c] = limit(mix[:, c], .9)
sf.write(os.path.join(D, 'mix.wav'), mix, SR)
print('mix', round(len(mix) / SR, 1), 's')
