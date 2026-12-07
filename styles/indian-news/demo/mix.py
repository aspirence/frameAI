"""The film's sound: voice, music and effects -> mix.wav (48 kHz stereo, exactly the film's length).
Run from the library root after the voice is made and the picture's cues are exported (build.sh does all of it):
    node core/render/events.mjs styles/indian-news/demo && .venv/bin/python styles/indian-news/demo/mix.py
Everything but the voice is synthesised here: a soft piano over a low drone in D minor that changes chord with each scene, and paper,
pen and stamp sounds on the picture's own cues. The music steps back under the voice, and holds its breath where the film does
(a pause of more than PAUSE seconds between two spoken lines)."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.environ.get('LIB') or os.path.abspath(os.path.join(HERE, '..', '..', '..')))
import numpy as np, soundfile as sf
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from scipy.signal import fftconvolve, resample_poly
from core.audio.sfx import SR, lp, hp, bp, noise, norm, t_, env_exp, click, whoosh, add, limit

EVF = json.load(open(os.path.join(HERE, 'events.json'))); DUR, EV = float(EVF['dur']), EVF['ev']; N = int(round(DUR * SR)); PAUSE, UNDER = .7, 13   # UNDER: how many dB the music sits below the voice
VO_DIR = os.path.join(HERE, sys.argv[1] if len(sys.argv) > 1 else 'vo'); rng = np.random.default_rng(84)
of = lambda *k: [e for e in EV if e['type'] in k]
hz = lambda m: 440. * 2 ** ((m - 69) / 12)
buf = lambda: np.zeros((N + 3 * SR, 2))
mus, fx, vo = buf(), buf(), buf()


# —— instruments ——
def piano(m, v=1., d=3.2):   # a felt piano: soft hammer, partials slightly sharp, two strings a hair apart
    tt, f, x = t_(d), hz(m), 0
    for n in range(1, 10):
        fn = f * n * np.sqrt(1 + .0004 * n * n)
        if fn > 7000: break
        a = n ** -1.5 * np.exp(-(fn / 2300) ** 1.2); tau = 1.5 * (220 / f) ** .4 / (1 + .33 * (n - 1))
        x = x + a * (np.sin(2 * np.pi * fn * tt + n) + .7 * np.sin(2 * np.pi * fn * 1.0009 * tt + 2 * n)) * (.75 * np.exp(-tt / tau) + .25 * np.exp(-tt / (tau * 2.6)))
    thump = lp(noise(d), 420) * env_exp(d, .018) * .35
    return (x * np.minimum(1, tt / .006) + thump) * np.minimum(1, (d - tt) / .3) * v
def pad(ms, d, v=1.):        # strings far away: detuned, slow to come and go
    tt, x = t_(d), 0
    for m in ms:
        for c in (-7, 0, 7): x = x + np.sin(2 * np.pi * hz(m) * 2 ** (c / 1200) * tt + rng.random() * 6 + .6 * np.sin(2 * np.pi * hz(m) * tt)) / len(ms)
    return lp(x, 1400) * np.minimum(1, tt / .7) * np.minimum(1, np.maximum(0, d - tt) / .8) * (1 + .12 * np.sin(2 * np.pi * .23 * tt)) * v / 3
def drone(m, d, v=1.): tt = t_(d); f = hz(m); return (np.sin(2 * np.pi * f * tt) + .5 * np.sin(4 * np.pi * f * tt + .4) + .22 * np.sin(6 * np.pi * f * tt)) * np.minimum(1, tt / .9) * np.minimum(1, np.maximum(0, d - tt) / .9) * v
def tick(v=1.): d = .05; return (bp(noise(d), 2200, 5200) * env_exp(d, .004) + np.sin(2 * np.pi * 1850 * t_(d)) * env_exp(d, .006) * .5) * v


# —— paper, pen, press ——
def rustle(d, dens=900, lo=1300, hi=9000):   # many tiny cracks: paper bending
    n = int(round(d * SR)); x = np.zeros(n); k = rng.integers(0, n, int(dens * d)); x[k] = rng.standard_normal(len(k)) * rng.random(len(k)) ** 2 * 3
    return norm(bp(x, lo, hi) * 4 + bp(noise(d), lo, hi) * .05)
def slap(v=1.): d = .24; tt = t_(d); return (bp(noise(d), 500, 5200) * (env_exp(d, .007) + .3 * env_exp(d, .035)) * .7 + np.sin(2 * np.pi * np.cumsum(62 + 70 * np.exp(-tt / .02)) / SR) * env_exp(d, .045) * .9) * v
def press(v=1.): d = .5; tt = t_(d); x = np.sin(2 * np.pi * np.cumsum(48 + 60 * np.exp(-tt / .025)) / SR) * env_exp(d, .1); x[:len(click(.7))] += click(.7, .22); return (x + bp(noise(d), 250, 1800) * env_exp(d, .014) * .55) * v
def scribble(d, v=1.):       # a felt pen: hiss that follows the hand, and a faint squeak
    d += .06; tt = t_(d); k = tt / d; hand = np.sin(np.pi * k) ** .5 * (.72 + .28 * np.sin(2 * np.pi * k * 2.2 + .6)); grit = gaussian_filter1d(np.abs(noise(d)), 60); grit /= grit.mean()
    return (bp(noise(d), 1700, 6200) * grit * .5 + bp(noise(d), 1050 + 200 * rng.random(), 1500) * .3) * hand * v
def page(d, v=1.): d += .16; tt = t_(d); k = tt / d; return (rustle(d, 1500) * np.sin(np.pi * k ** .7) ** 1.4 * .8 + bp(noise(d), 220, 900) * np.sin(np.pi * k) ** 2 * .5) * v
def tear(d, v=1.):           # fibres letting go, faster and faster
    d += .05; n = int(round(d * SR)); x = np.zeros(n); t = 0.
    while t < d - .01: s = int(t * SR); g = int(SR * .0016); b = min(g, n - s); x[s:s + b] += noise(g / SR)[:b] * (.35 + rng.random()); t += (.0042 - .0026 * (t / d)) * (.4 + 1.3 * rng.random())
    tt = t_(d); return (bp(x, 900, 9500) + .25 * bp(x, 300, 1200)) * np.minimum(1, tt / .012) * np.minimum(1, (d - tt) / .1) * (.3 + .7 * np.exp(-((tt - .1) / .13) ** 2)) * v


# —— the voice ——  cleaned, evened out, a little presence
said = np.zeros(N + 3 * SR); spans = []
for e in of('vo'):
    x, sr = sf.read(os.path.join(VO_DIR, e['id'] + '.wav'), dtype='float64'); x = x.mean(1) if x.ndim > 1 else x
    if sr != SR: x = resample_poly(x, SR, sr)
    x = hp(x, 90); x = x - .22 * bp(x, 220, 420) + .34 * bp(x, 2600, 5200); lev = np.sqrt(gaussian_filter1d(x ** 2, .012 * SR) + 1e-9); x = x * (lev / lev.max() + .06) ** -.32; x *= .13 / np.sqrt(np.mean(x[np.abs(x) > .02 * np.abs(x).max()] ** 2))
    add(vo, x, e['t']); a = int(e['t'] * SR); said[a:a + len(x)] = 1; spans.append((e['t'], e['t'] + len(x) / SR))
spans.sort(); holds = [(a[1], b[0]) for a, b in zip(spans, spans[1:]) if b[0] - a[1] > PAUSE]

# —— the music ——  a chord for each scene, round and round; the last scene ends open, on D and A
CH = [(38, [62, 65, 69]), (38, [62, 64, 69]), (34, [58, 65, 69]), (38, [57, 62, 65]), (43, [58, 62, 67]), (45, [57, 64, 69])]; scenes = of('scene')
for i, s in enumerate(scenes):
    last = i == len(scenes) - 1; root, ch = (38, [57, 62, 69]) if last and i else CH[i % len(CH)]; d = s['d'] + (1.2 if not last else .6)
    add(mus, drone(root, d, .085), s['t']); add(mus, pad([root + 12, *ch], d, .34), s['t'], pan=-.15)
    if s['kind'] == 'count': continue   # the stamps play the tune there
    k = 0; t = s['t'] + (.02 if i else .1)
    while t < s['t'] + s['d'] - .35: m = [ch[0], ch[1], ch[2], ch[1] + 12 if last else ch[1]][k % 4]; add(mus, piano(m, .15 if k % 4 else .2), t, pan=(-.25, .1, .28, 0)[k % 4]); k += 1; t += .62
    add(mus, piano(root, .24, 3.6), s['t'] + .02)
stamps = of('stamp', 'hit')
for e in stamps:
    s = max((x for x in scenes if x['t'] <= e['t'] + 1e-6), key=lambda x: x['t'])
    if s['kind'] == 'count': k = sum(1 for o in stamps if s['t'] <= o['t'] < e['t']); add(mus, piano([62, 65, 67, 69, 72][min(k, 4)] if e['type'] == 'stamp' else 50, .26 if e['type'] == 'stamp' else .42, 3.6), e['t'] + .02)
for s in scenes:                        # a clock, while figures are on the table
    if s['kind'] in ('document', 'count'):
        for k in range(int(s['d'] / .5)): add(fx, tick(.05 if k % 2 else .075), s['t'] + .25 + k * .5, pan=.3)

# —— effects, on the picture's cues ——
for i, e in enumerate(EV):
    t, v, d, p = e['t'], e.get('v', 1), e.get('d', .3), (-.2, .2)[i % 2]
    if e['type'] == 'land': add(fx, slap(.34 * v), t + .1, pan=p); add(fx, rustle(.14, 700) * env_exp(.14, .04) * .1 * v, t + .02, pan=p)
    elif e['type'] == 'stamp': add(fx, press(.42 * v), t + .04)
    elif e['type'] == 'hit':
        x = t_(2.2); add(fx, press(.6), t + .04); add(fx, np.sin(2 * np.pi * np.cumsum(34 + 34 * np.exp(-x / .12)) / SR) * env_exp(2.2, .55) * np.minimum(1, x / .004) * .5, t + .04); add(mus, piano(38, .5, 4.5), t + .04); add(mus, piano(26, .4, 4.5), t + .04)
    elif e['type'] == 'pen': add(fx, scribble(d, .15), t, pan=p)
    elif e['type'] in ('turn', 'lay'): add(fx, page(d, .3), t, pan=-.2)
    elif e['type'] == 'tear': add(fx, tear(min(d, .46), 1.5), t)
    elif e['type'] == 'dive': x = t_(d + .1); add(fx, bp(noise(d + .1), 300, 4200) * (x / x[-1]) ** 2.6 * .3, t - .06); add(fx, slap(.4), t + d - .02)

# —— the mix ——
ir = np.stack([hp(lp(noise(1.9), 4200), 180) * env_exp(1.9, .42) for _ in range(2)], 1); ir /= np.sqrt((ir ** 2).sum(0)); wet = lambda x, k: x + k * np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in range(2)], 1)
duck = gaussian_filter1d(maximum_filter1d(said, int(.16 * SR)), .07 * SR)[:, None]; hush = np.ones(len(mus))
for a, b in holds: hush[int((a + .12) * SR):int((b - .1) * SR)] = .16   # the held breath
mus = wet(mus, .42) * gaussian_filter1d(hush, .05 * SR)[:, None] * 10 ** (-6.5 * duck / 20); fx = wet(fx, .1) * 10 ** (-8 * duck / 20)
fx -= .86 * duck * np.stack([bp(fx[:, c], 260, 4600) for c in range(2)], 1)   # while someone speaks, the effects give up the band the words live in: a page turn would blur them
rms = lambda x: np.sqrt(np.mean(hp(x[:N].mean(1), 120)[said[:N] > 0] ** 2)) if spans else .13; mus *= rms(vo) / rms(mus) * 10 ** (-UNDER / 20); mix = (mus + fx * .8 + wet(vo, .035))[:N]
end = int(.35 * SR); mix[-end:] *= np.linspace(1, 0, end)[:, None] ** .7; mix *= .5 / np.percentile(np.abs(mix), 99.9)
for c in range(2): mix[:, c] = limit(mix[:, c], .8)
sf.write(os.path.join(HERE, 'mix.wav'), mix.astype(np.float32), SR, subtype='PCM_24')
print(f'mix.wav {DUR:.2f}s, {len(spans)} spoken lines, pauses {[round(b - a, 2) for a, b in holds]}, music {UNDER} dB under the voice, effects {20 * np.log10(rms(vo) / rms(fx * .8)):.0f} dB under it')
