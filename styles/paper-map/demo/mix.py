"""The film's sound: voice, music and effects -> mix.wav (48 kHz stereo, exactly the film's length).
Run from the library root after the voice is made and the picture's cues are exported (build.sh does all of it):
    node core/render/events.mjs styles/paper-map/demo && .venv/bin/python styles/paper-map/demo/mix.py
Everything but the voice is synthesised here. The music is a plucked lute and pizzicato strings over four falling bass notes that go
round and round; it fills up as the film goes on, stops dead before a big number ('hit') and before the film's last line, and ends
on one chord after it. Paper, pen, brush and sea sounds sit on the picture's own cues."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.environ.get('LIB') or os.path.abspath(os.path.join(HERE, '..', '..', '..')))
import numpy as np, soundfile as sf
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from scipy.signal import fftconvolve, lfilter, resample_poly
from core.audio.sfx import SR, lp, hp, bp, noise, norm, t_, env_exp, add, limit

EVF = json.load(open(os.path.join(HERE, 'events.json'))); DUR, EV = float(EVF['dur']), EVF['ev']; N = int(round(DUR * SR)); UNDER = 11   # UNDER: how many dB the music sits below the voice
VO_DIR = os.path.join(HERE, sys.argv[1] if len(sys.argv) > 1 else 'vo'); rng = np.random.default_rng(1668)
of = lambda *k: [e for e in EV if e['type'] in k]
hz = lambda m: 440. * 2 ** ((m - 69) / 12)
buf = lambda: np.zeros((N + 4 * SR, 2))
mus, fx, vo = buf(), buf(), buf()


# —— instruments ——
def string(m, d, bright, ring):   # a plucked string: a burst of noise going round a loop one period long, losing its top each time
    n = int(d * SR); f = hz(m); per = SR / f - .5; L = int(per); fr = per - L; x = np.zeros(n); b = lp(rng.standard_normal(L + 64), bright)[64:64 + L]; x[:L] = b - b.mean()
    g = .5 * 10 ** (-3 / (f * ring)); a = np.zeros(L + 3); a[0] = 1; a[L] -= g * (1 - fr); a[L + 1] -= g; a[L + 2] -= g * fr
    y = lfilter([1.], a, x); return y / (np.abs(y).max() + 1e-9) * np.minimum(1, (d - t_(d)[:n]) / .08)
_made = {}
def lute(m, v=1.):
    if ('l', m) not in _made: x = string(m, 2.2, 5200, 2.4); y = string(m + .04, 2.2, 4200, 2.); _made['l', m] = norm(x + .6 * y + .25 * bp(x, 180, 420))
    return _made['l', m] * v
def pizz(m, v=1.):               # strings plucked by a small section: short, round, with a knock of wood
    if ('p', m) not in _made: d = .6; _made['p', m] = norm(sum(np.roll(string(m + c, d, 1700, .5), k) for c, k in ((-.06, 0), (0, 190), (.07, 420))) * env_exp(d, .17) + lp(noise(d), 500) * env_exp(d, .012) * .25)
    return _made['p', m] * v
def strings(ms, d, v=1.):        # held strings, far away
    tt, x = t_(d), 0
    for m in ms:
        for c in (-8, 0, 7): f = hz(m) * 2 ** (c / 1200); ph = 2 * np.pi * f * tt + rng.random() * 6 + .012 * f / 40 * np.sin(2 * np.pi * 5.1 * tt + c); x = x + sum(np.sin(n * ph) / n ** 1.3 for n in range(1, 7))
    return lp(x, 2100) / len(ms) / 3 * np.minimum(1, tt / .5) * np.minimum(1, np.maximum(0, d - tt) / .5) * v
def drum(v=1.): d = .4; tt = t_(d); return (np.sin(2 * np.pi * np.cumsum(78 + 46 * np.exp(-tt / .02)) / SR) * env_exp(d, .085) + bp(noise(d), 300, 1500) * env_exp(d, .02) * .25) * v


# —— paper, pen, brush, sea ——
def rustle(d, dens=900, lo=1300, hi=9000):
    n = int(round(d * SR)); x = np.zeros(n); k = rng.integers(0, n, int(dens * d)); x[k] = rng.standard_normal(len(k)) * rng.random(len(k)) ** 2 * 3
    return norm(bp(x, lo, hi) * 4 + bp(noise(d), lo, hi) * .05)
def pat(v=1.): d = .22; tt = t_(d); return (bp(noise(d), 600, 5600) * (env_exp(d, .006) + .25 * env_exp(d, .03)) * .7 + np.sin(2 * np.pi * np.cumsum(70 + 80 * np.exp(-tt / .018)) / SR) * env_exp(d, .035) * .7) * v
def stroke(d, lo, hi, v=1.):     # a pen or a brush on paper: hiss that follows the hand
    d += .07; k = t_(d) / d; grit = gaussian_filter1d(np.abs(noise(d)), 70); grit /= grit.mean(); return bp(noise(d), lo, hi) * grit * np.sin(np.pi * k) ** .55 * (.75 + .25 * np.sin(2 * np.pi * k * 2.4)) * v
def air(d, v=1.):                # the flight: air that opens and closes as the camera rises and comes down
    d += .25; k = t_(d) / d; return (bp(noise(d), 160, 700) * np.sin(np.pi * k) ** 1.6 + .5 * bp(noise(d), 700, 2600) * np.sin(np.pi * k) ** 4) * v
def sea(d, v=1.): tt = t_(d); return (lp(hp(noise(d), 120), 900) * (.55 + .45 * np.sin(2 * np.pi * tt / 1.5 - 1)) + .35 * bp(noise(d), 1500, 5000) * np.maximum(0, np.sin(2 * np.pi * tt / 1.5 - 1.5)) ** 3) * np.minimum(1, tt / .5) * np.minimum(1, np.maximum(0, d - tt) / .8) * v
def creak(v=1.): d = .5; tt = t_(d); f = 210 + 70 * np.sin(np.pi * tt / d) + 9 * gaussian_filter1d(noise(d), 900) * 30; p = np.cumsum(f / 6) / SR; x = np.exp(-((p % 1) * 6) ** 2) ; return bp(x - x.mean(), 350, 1900) * np.sin(np.pi * tt / d) ** 1.5 * v


# —— the voice ——  cleaned, evened out, a little presence
said = np.zeros(N + 4 * SR); spans = []
for e in of('vo'):
    x, sr = sf.read(os.path.join(VO_DIR, e['id'] + '.wav'), dtype='float64'); x = x.mean(1) if x.ndim > 1 else x
    if sr != SR: x = resample_poly(x, SR, sr)
    x = hp(x, 75); x = x - .2 * bp(x, 200, 400) + .3 * bp(x, 2600, 5200); lev = np.sqrt(gaussian_filter1d(x ** 2, .012 * SR) + 1e-9); x = x * (lev / lev.max() + .06) ** -.3; x *= .13 / np.sqrt(np.mean(x[np.abs(x) > .02 * np.abs(x).max()] ** 2))
    add(vo, x, e['t']); a = int(e['t'] * SR); said[a:a + len(x)] = 1; spans.append((e['t'], e['t'] + len(x) / SR))
spans.sort(); beats = of('beat'); hits = [e['t'] for e in of('hit')]
last = spans[-1] if len(spans) > 1 else (DUR, DUR); stops = [(h - .55, h + 1.1) for h in hits] + [(last[0] - .25, DUR + 4)]   # where the music holds its breath

# —— the music ——  G minor; four bars, G F E-flat D in the bass, 106 to the minute
Q = 60 / 106; BAR = [(43, [62, 67, 70, 74]), (41, [60, 65, 69, 72]), (39, [58, 63, 67, 70]), (38, [57, 62, 66, 69])]; full = lambda t: sum(t >= b['t'] - .3 for b in beats) / max(1, len(beats))   # how far into the film: 0 to 1
quiet = lambda t: any(a <= t < b for a, b in stops)
for k in range(int(DUR / Q * 2)):
    t = .08 + k * Q / 2; root, ch = BAR[k // 8 % 4]; q = k % 8; much = full(t)
    if quiet(t): continue
    add(mus, lute([ch[0], ch[2], ch[1], ch[3], ch[2], ch[1], ch[2], ch[0]][q], .2 if q in (0, 4) else .14), t + rng.random() * .008, pan=-.22)
    if q in (0, 4) or (q == 6 and much > .4): add(mus, pizz(root if q != 4 else root + 7, .42), t, pan=.08)
    if much > .3 and q in (2, 6): add(mus, pizz(ch[1] , .13), t, pan=.3); add(mus, pizz(ch[2], .13), t, pan=.34)
    if much > .5 and q in (0, 3, 6): add(mus, drum(.26 if q == 0 else .15), t)
    if q == 0 and much > .5: nxt = min([a for a, _ in stops if a > t] + [DUR]); d = min(Q * 4 + .4, nxt - t + .1); d > 1 and add(mus, strings([root + 12, *ch[:3]], d, .2), t, pan=.12)
for h in hits: [add(mus, x, h + .04) for x in (pizz(31, .8), lute(43, .5), lute(55, .35), drum(.8))]
if len(spans) > 1:   # the answer to the last line
    for i, m in enumerate([43, 50, 55, 59, 62, 67]): add(mus, lute(m, .3), last[1] + .12 + i * .035, pan=-.1 + i * .04)
    add(mus, pizz(31, .6), last[1] + .12)

# —— effects, on the picture's cues ——
for i, e in enumerate(EV):
    t, v, d, p = e['t'], e.get('v', 1), e.get('d', .3), (-.22, .22)[i % 2]
    if e['type'] == 'land': add(fx, pat(.34 * v), t + .08, pan=p); add(fx, rustle(.16, 700) * env_exp(.16, .05) * .1 * v, t + .01, pan=p)
    elif e['type'] == 'hit': x = t_(1.6); add(fx, pat(.8), t + .04); add(fx, np.sin(2 * np.pi * np.cumsum(38 + 40 * np.exp(-x / .09)) / SR) * env_exp(1.6, .4) * np.minimum(1, x / .004) * .5, t + .04)
    elif e['type'] == 'pen': add(fx, stroke(d, 1700, 6200, .17), t, pan=p)
    elif e['type'] == 'paint': add(fx, stroke(d, 500, 3200, .3), t, pan=p)
    elif e['type'] == 'fly': add(fx, air(d, .55), t - .05)
    elif e['type'] == 'sail': add(fx, sea(d + 1.2, .5), t - .3); add(fx, creak(.22), t + d * .3, pan=-.3); add(fx, creak(.16), t + d * .75, pan=.3)

# —— the mix ——
ir = np.stack([hp(lp(noise(1.5), 5000), 200) * env_exp(1.5, .3) for _ in range(2)], 1); ir /= np.sqrt((ir ** 2).sum(0)); wet = lambda x, k: x + k * np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in range(2)], 1)
duck = gaussian_filter1d(maximum_filter1d(said, int(.16 * SR)), .07 * SR)[:, None]; mus = wet(mus, .3); hush = np.ones(len(mus))
for h in hits: hush[int((h - .5) * SR):int(h * SR)] = .12   # what still rings is damped too
hush[int((last[0] - .2) * SR):int((last[1] + .05) * SR)] = .12
mus = mus * gaussian_filter1d(hush, .03 * SR)[:, None] * 10 ** (-8 * duck / 20); fx = wet(fx, .12) * 10 ** (-7 * duck / 20)
fx -= .8 * duck * np.stack([bp(fx[:, c], 260, 4600) for c in range(2)], 1)   # while someone speaks, the effects give up the band the words live in
rms = lambda x: np.sqrt(np.mean(hp(x[:N].mean(1), 120)[said[:N] > 0] ** 2)) if spans else .13
mus *= rms(vo) / rms(mus) * 10 ** (-UNDER / 20); mix = (mus + fx * .8 + wet(vo, .03))[:N]
end = int(.4 * SR); mix[-end:] *= np.linspace(1, 0, end)[:, None] ** .7; mix *= .5 / np.percentile(np.abs(mix), 99.9)
for c in range(2): mix[:, c] = limit(mix[:, c], .8)
sf.write(os.path.join(HERE, 'mix.wav'), mix.astype(np.float32), SR, subtype='PCM_24')
print(f'mix.wav {DUR:.2f}s, {len(spans)} spoken lines, music {UNDER} dB under the voice, effects {20 * np.log10(rms(vo) / rms(fx * .8)):.0f} dB under it')
