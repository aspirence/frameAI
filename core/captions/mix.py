"""The sound: the video's own audio with a sound effect on each thing that moves. python core/captions/mix.py <project>

Reads <project>/audio.wav and <project>/events.json (node core/render/events.mjs <project> writes it from edit.json) and writes
<project>/mix.wav. Every effect is made here, from noise and tones (nothing to license), and set against how loud the speaker is,
so it sits under their voice: a whoosh on a dressed cut, a hit on the hook, a pop on each callout word, a thud when the frame
comes in, a rise when a word goes behind the speaker, a scribble for handwriting, a punch for a zoom.
Types for edit.json's own "sfx" list: whoosh, hit, pop, thud, swish, rise, scribble, punch, tick, ding, riser (gain 1 = the usual level)."""
import sys, os, json
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'audio'))
from sfx import SR, t_, env_exp, bp, lp, hp, noise, norm, add, limit, whoosh as _whoosh, ding as _ding

P = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else sys.exit(__doc__)
voice, sr = sf.read(os.path.join(P, 'audio.wav'), dtype='float32', always_2d=True)
if sr != SR: sys.exit(f'✗ audio.wav is {sr} Hz; prep.py writes 48000')
if voice.shape[1] == 1: voice = np.repeat(voice, 2, 1)
ev = json.load(open(os.path.join(P, 'events.json')))
n = max(len(voice), int(ev['dur'] * SR) + 1)
buf = np.zeros((n, 2), np.float32); buf[:len(voice)] = voice[:n]

# how loud the speaker is: the top of their 50 ms levels (a silent video gets a usual level)
mono = voice.mean(1); w = int(.05 * SR)
rms = np.sqrt(np.convolve(mono ** 2, np.ones(w) / w, 'valid')[::w // 2]) if len(mono) > w else np.zeros(1)
speech = float(np.percentile(rms, 92)) if rms.max() > 1e-4 else .1
peak = speech * 3.2                       # a voice's peaks sit about 10 dB over its loud stretches

def sweep(x, f0, f1, width=.45, blk=480):
    """noise through a band-pass that glides from f0 to f1 (Hz)"""
    out = np.zeros_like(x)
    for i in range(0, len(x), blk):
        e = min(len(x), i + blk); f = f0 * (f1 / f0) ** (i / max(1, len(x)))
        out[i:e] = bp(x[max(0, i - 2000):e], f * (1 - width), min(f * (1 + width), SR / 2 - 100))[-(e - i):]
    return out

def whoosh():   # past the camera: peaks on the cut
    d = .44; tt = t_(d); x = sweep(noise(d), 350, 2600) * np.sin(np.pi * tt / d) ** 3
    return norm(x + .5 * _whoosh(d)), d * .5
def hit():      # the hook lands: a low boom and a short crack
    d = .9; tt = t_(d)
    sub = np.sin(2 * np.pi * np.cumsum(np.full(len(tt), 1.0) * (48 + 50 * np.exp(-tt / .05))) / SR) * env_exp(d, .28)
    crack = hp(noise(d), 1500) * env_exp(d, .012) * .5 + lp(noise(d), 900) * env_exp(d, .06) * .6
    return norm(sub + crack), 0
def pop():      # a word pops on: a quick rising blip
    d = .09; tt = t_(d); f = 380 + 900 * (tt / d) ** .6
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(d, .022) + hp(noise(d), 3000) * env_exp(d, .002) * .3
    return norm(x), .005
def thud():     # the picture drops into its frame
    d = .3; tt = t_(d); f = 120 * np.exp(-tt / .06) + 55
    return norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(d, .07) + lp(noise(d), 500) * env_exp(d, .015) * .4), 0
def swish():    # a short air movement
    d = .24; tt = t_(d); return norm(sweep(noise(d), 1800, 5200, .35) * np.sin(np.pi * tt / d) ** 2), .08
def rise():     # a word rises up behind the speaker
    d = .5; tt = t_(d); x = sweep(noise(d), 300, 3200) * (tt / d) ** 1.6 * np.minimum(1, (d - tt) / .06)
    return norm(x + .4 * np.sin(2 * np.pi * np.cumsum(90 + 140 * tt / d) / SR) * (tt / d) ** 2), 0
def scribble(dur=.5):   # a marker on a board
    d = max(.2, dur); tt = t_(d); rng = np.random.default_rng(int(d * 1000))
    strokes = np.abs(np.sin(2 * np.pi * (9 + 4 * rng.random()) * tt + 3 * np.sin(2 * np.pi * 2.3 * tt))) ** 2
    return norm(bp(noise(d), 1800, 6500) * strokes * np.minimum(1, tt / .03) * np.minimum(1, (d - tt) / .05)), 0
def punch():    # a quick push in
    d = .25; tt = t_(d)
    return norm(np.sin(2 * np.pi * np.cumsum(70 + 60 * np.exp(-tt / .03)) / SR) * env_exp(d, .05) + .6 * sweep(noise(d), 900, 2400) * env_exp(d, .05)), .01
def tick():
    d = .03; return norm(hp(noise(d), 2500) * env_exp(d, .003)), 0
def ding():
    return norm(_ding()), 0
def riser():    # builds up to the moment (put it at the moment itself)
    d = 1.3; tt = t_(d); x = sweep(noise(d), 200, 4000) * (tt / d) ** 2.2 + .5 * np.sin(2 * np.pi * np.cumsum(110 * 2 ** (2 * tt / d)) / SR) * (tt / d) ** 3
    return norm(x * np.minimum(1, (d - tt) / .02)), d

KIND = {'whoosh': (whoosh, -6), 'hit': (hit, -2), 'pop': (pop, -9), 'thud': (thud, -7), 'swish': (swish, -13), 'rise': (rise, -10),
        'scribble': (scribble, -15), 'punch': (punch, -9), 'tick': (tick, -20), 'ding': (ding, -9), 'riser': (riser, -8)}
rng = np.random.default_rng(3); unknown = set()
for e in ev['ev']:
    k = KIND.get(e.get('type'))
    if not k: unknown.add(e.get('type')); continue
    fn, db = k
    x, lead = fn(e['dur']) if e.get('type') == 'scribble' and e.get('dur') else fn()
    add(buf, x.astype(np.float32), e['t'] - lead, gain=peak * 10 ** (db / 20) * float(e.get('gain', 1)),
        pan=float(e.get('pan', rng.uniform(-.25, .25))))
for ch in range(2): buf[:, ch] = limit(buf[:, ch], .95)
sf.write(os.path.join(P, 'mix.wav'), buf, SR, subtype='FLOAT')
if unknown: print(f'! no sound for type {", ".join(sorted(map(str, unknown)))}: the types are {", ".join(KIND)}')
print(f'✓ mix.wav: {len(ev["ev"]) - sum(1 for e in ev["ev"] if e.get("type") in unknown)} sound effects over the video\'s own sound '
      f'(speech level {20 * np.log10(speech):.0f} dBFS)')
