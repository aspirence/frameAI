"""Workout Video Style demo · music + effects -> mix.wav (48 kHz stereo, exactly the film's length).
Run from the library root, after exporting the picture's cues (the length and the cues come from events.json):
    node core/render/events.mjs styles/gym-mannequin/demo && .venv/bin/python styles/gym-mannequin/demo/audio.py
A driving electronic track in F minor with a heavy, side-chained bass. Its tempo is picked so that each exercise lasts
whole beats (the page makes every exercise whole beats of FILM.sound.bpm, 123 by default), with the first downbeat
on the first move, so every change of exercise lands on the beat. Everything is synthesised here (drums, sub and growl bass, stabs, pad, a plucked hook);
no samples, no recordings.
The effects follow the picture: a whoosh into each move, a click as its tick lands, a soft clink of the dumbbells at
the bottom of each rep. The film's settings switch them (FILM.sound: music, sfx, clinks; they arrive in events.json).
"""
import os, sys, json, math
HERE = os.path.dirname(os.path.abspath(__file__))
# the library (for core.audio): LIB as build.sh sets it, else the demo's place in it
sys.path.insert(0, os.environ.get('LIB') or os.path.abspath(os.path.join(HERE, '..', '..', '..')))
import numpy as np, soundfile as sf
from core.audio.sfx import SR, lp, hp, bp, noise, norm, t_, env_exp, click, whoosh, add, limit

rng = np.random.default_rng(124)
EVF = json.load(open(os.path.join(HERE, 'events.json')))
DUR = float(EVF['dur']); N = int(round(DUR * SR)); EV = EVF['ev']
SET = next((e for e in EV if e['type'] == 'sound'), {})
MUSIC, SFX, CLINKS = SET.get('music', True), SET.get('sfx', True), SET.get('clinks', True)
MOVES = [e for e in EV if e['type'] == 'move']
T0 = MOVES[0]['t'] if MOVES else 0.
END = next((e['t'] for e in EV if e['type'] == 'end'), DUR)
SEC = float(np.median([m['sec'] for m in MOVES])) if MOVES else 2.9
BPM = float(SET.get('bpm', 123))                                    # the film's tempo (FILM.sound.bpm): the page makes each move whole beats of it
BEAT = SEC / max(1, round(SEC / (60 / BPM))); BAR = 4 * BEAT        # as near that as gives whole beats per move
print(f'audio: {DUR:.2f}s, {60 / BEAT:.1f} BPM, music {MUSIC}, effects {SFX}, clinks {CLINKS}')

def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)
def saw(f, n, ph=0.): return 2 * ((np.arange(n) * f / SR + ph) % 1) - 1
def env_ad(d, a, tau):   # attack, then an exponential fall
    tt = t_(d); return np.minimum(1, tt / max(a, 1e-4)) * np.exp(-np.maximum(0, tt - a) / tau)

# ——————————————————————————— voices ———————————————————————————
def kick(v=1.):
    d = .42; tt = t_(d); f = 46 + 110 * np.exp(-tt / .04)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(d, .2)
    return np.tanh((body + hp(noise(d), 3000) * env_exp(d, .002) * .5) * 1.8) * v
def clap(v=1.):
    d = .3; x = np.zeros(int(round(d * SR))); nz = bp(noise(d), 1000, 3600)
    for o in (0, .009, .019):
        s = int(o * SR); x[s:] += nz[s:] * np.exp(-np.arange(len(x) - s) / (.005 * SR))
    return norm(x + nz * env_exp(d, .08) * .5) * v
def hat(v=1., open_=False):
    d = .3 if open_ else .05; return hp(noise(d), 7500) * env_exp(d, .09 if open_ else .012) * v
def crash(v=1.):
    d = 1.6; x = hp(noise(d), 5000) * env_exp(d, .45) + bp(noise(d), 3000, 9000) * env_exp(d, .2) * .5
    return norm(x) * v
def sub(f, d, v=1.):   # the heavy part: a sine an octave under the growl, a little driven
    tt = t_(d); e = np.minimum(1, tt / .004) * np.minimum(1, (d - tt) / .01)
    return np.tanh(np.sin(2 * np.pi * f * tt) * 1.6) / np.tanh(1.6) * e * v
def growl(f, d, v=1.):  # two detuned saws through a filter that opens and closes on each note
    n = int(round(d * SR)); tt = t_(d)
    x = saw(f, n) + saw(f * 1.009, n, .3) + .5 * saw(f * 2.003, n, .6)
    cut = 180 + 900 * np.exp(-tt / .07)
    y = np.zeros(n); blk = 240
    for i in range(0, n, blk):
        j = min(n, i + blk); y[i:j] = lp(x[max(0, i - 2400):j], float(cut[i]), 2)[-(j - i):]
    e = np.minimum(1, tt / .003) * np.minimum(1, (d - tt) / .012)
    return np.tanh(y * 1.4) * e * v
def stab(notes, d=.2, v=1.):   # a short chord of saws, bright then closing
    n = int(round(d * SR)); x = sum(saw(mtof(m), n, rng.random()) + saw(mtof(m) * 1.006, n, rng.random()) for m in notes)
    return lp(x, 2600, 2) * env_ad(d, .003, .07) * v / len(notes)
def pad(notes, d, v=1.):
    n = int(round(d * SR)); tt = t_(d)
    x = sum(saw(mtof(m), n, rng.random()) + saw(mtof(m) * 1.004, n, rng.random()) for m in notes)
    e = np.minimum(1, tt / .35) * np.minimum(1, (d - tt) / .3)
    return lp(lp(x, 700, 2), 900, 2) * e * v / len(notes)
def pluck(m, d=.25, v=1.):
    n = int(round(d * SR)); f = mtof(m); x = np.sign(np.sin(2 * np.pi * f * t_(d))) * .6 + saw(f * 2, n) * .4
    return lp(x, 3200, 2) * env_ad(d, .002, .09) * v

# ——————————————————————————— the track ———————————————————————————
mus = np.zeros((N + SR, 2)); bass = np.zeros((N + SR, 2)); fx = np.zeros((N + SR, 2))
# F minor: Fm, Db, Ab, Eb, a chord a bar (roots for the bass, triads for the stabs and pad)
PROG = [(41, [65, 68, 72]), (37, [65, 68, 73]), (44, [63, 68, 72]), (39, [63, 67, 70])]
HOOK = [77, 75, 72, 75, 80, 77, 75, 72]   # a plucked figure over two bars, eighth notes on the off-beats
kicks = []
if MUSIC:
    nbars = int(math.ceil((END - T0) / BAR)) + 1
    for b in range(nbars):
        t_bar = T0 + b * BAR
        root, triad = PROG[b % 4]
        for q in range(4):                                        # four on the floor
            tq = t_bar + q * BEAT
            if tq >= END - .01: break
            add(mus, kick(.95), tq); kicks.append(tq)
            if q in (1, 3): add(mus, clap(.42), tq, pan=.05)
            add(mus, hat(.22), tq + BEAT / 2, pan=.25)            # off-beat hats, ghosts on the sixteenths
            add(mus, hat(.08), tq + BEAT * .25, pan=-.2); add(mus, hat(.08), tq + BEAT * .75, pan=-.2)
            if q == 3: add(mus, hat(.16, True), tq + BEAT / 2, pan=.3)
            # the bass on the off-beat, ducking out of the kick's way; a sixteenth pickup at the bar's end
            add(bass, sub(mtof(root - 12), BEAT * .45, .55), tq + BEAT / 2)
            add(bass, growl(mtof(root), BEAT * .45, .22), tq + BEAT / 2)
            if q == 3:
                add(bass, sub(mtof(root - 12 + 7), BEAT * .2, .4), tq + BEAT * .75)
                add(bass, growl(mtof(root + 7), BEAT * .2, .16), tq + BEAT * .75)
            if b >= 1 and q in (0, 2):                            # stabs from the second bar
                add(mus, stab(triad, .18, .3), tq + BEAT / 2, pan=-.35); add(mus, stab(triad, .18, .16), tq + BEAT / 2 + BEAT * 3 / 4, pan=.35)
        add(mus, pad(triad, BAR + .2, .12), t_bar - .05)
        if b >= 2:                                                # the hook from the third bar
            for k in range(4):
                m = HOOK[(b % 2) * 4 + k]; add(mus, pluck(m, .22, .2), t_bar + k * BEAT + BEAT / 2, pan=.15 * (-1) ** k)
    for m in MOVES[1:]: add(mus, crash(.22), m['t'], pan=-.2)   # a cymbal on every change of exercise
    add(mus, crash(.3), T0, pan=.2)
    # the end: one big hit and the tails
    add(mus, kick(1.), END); add(bass, sub(mtof(29), .9, .8), END); add(mus, crash(.4), END)
    # side-chain: the bass and pad dip under each kick, the track's pump
    duck = np.ones(len(bass))
    for tk in kicks + [END]:
        s = int(tk * SR); n = min(len(duck) - s, int(.3 * SR))
        if n > 0: duck[s:s + n] = np.minimum(duck[s:s + n], 1 - .75 * np.exp(-np.arange(n) / (.07 * SR)))
    bass *= duck[:, None]
    # a lead-in: a short reverse swell into the first downbeat
    if T0 > .05:
        d = T0; sw = hp(noise(d), 1500) * (t_(d) / d) ** 3; add(mus, sw * .25, 0)

# ——————————————————————————— effects ———————————————————————————
def clink(v=1.):   # two dumbbells touching: a few inharmonic metal partials, quick to fade
    d = .35; tt = t_(d); k = .97 + rng.random() * .06
    x = sum(a * np.sin(2 * np.pi * f * k * tt + rng.random() * 6) * env_exp(d, tau) for f, a, tau in
            [(2650, 1., .11), (4180, .6, .07), (5930, .4, .05), (8240, .25, .03), (1310, .3, .09)])
    return norm(x + hp(noise(d), 4000) * env_exp(d, .002) * .6) * v
def blip(v=1.):    # the tick: a quick bright rise
    d = .09; tt = t_(d); f = 1700 + 1500 * tt / d
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env_ad(d, .002, .03) * v
if SFX:
    for i, m in enumerate(MOVES):   # a whoosh into each move, peaking as it comes in
        d = .5 if i else min(.4, max(.2, m['t'] + .2)); add(fx, whoosh(d, .5), max(0, m['t'] - d / 2), pan=(-.3, .3)[i % 2])
    for e in EV:
        if e['type'] == 'tick': add(fx, click(1.35, .32), e['t']); add(fx, blip(.18), e['t'] + .005, pan=.1)
        if e['type'] == 'bottom' and CLINKS: add(fx, clink(.1), e['t'], pan=rng.uniform(-.3, .3))

# ——————————————————————————— the mix ———————————————————————————
mix = mus * .55 + bass * .7 + fx * 1.
mix = mix[:N]
ref = np.percentile(np.abs(mix), 99.95)                  # bring the loudest moments to about full scale, then round them off gently
if ref > 0: mix /= ref
print(f'mix: {np.abs(mix).max():.2f}× full scale at its very loudest before the soft clip')
if N > int(.25 * SR):   # the last quarter second fades, so the film ends clean
    mix[-int(.25 * SR):] *= np.linspace(1, 0, int(.25 * SR))[:, None]
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
for c in range(2): mix[:, c] = limit(mix[:, c], .89)
pk = np.abs(mix).max()
if pk > 0: mix *= .89 / pk
sf.write(os.path.join(HERE, 'mix.wav'), mix.astype(np.float32), SR, subtype='PCM_24')
print('mix.wav', f'{len(mix) / SR:.2f}s')
