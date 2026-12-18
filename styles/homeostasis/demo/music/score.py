"""Homeostasis score, written here in code (original): a bouncy plucked-string cartoon cue in F major, 116 bpm.
Day scenes: pizzicato bass on 1 and 3, a nylon-string "uke" boom-chick, a kalimba hook every other bar, shaker and finger snaps.
Inside a blood vessel: bass and a muffled strum over a slow heartbeat. Night: a music box alone, half as busy.
Each card gets a little strum-and-sparkle flourish. Reads events.json (scene changes and cards) so the music follows the cut.
Run from the repo root: .venv/bin/python styles/homeostasis/demo/music/score.py  ->  music/score.wav"""
import sys, os, json, numpy as np, soundfile as sf
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
sys.path.insert(0, ROOT)
from core.audio.pluck import pluck, strum
from core.audio.sfx import SR, t_, env_exp, bp, hp, lp, noise, norm, heartbeat
D = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
E = json.load(open(os.path.join(D, 'events.json')))
DUR = E['dur'] + 1.5; N = int(DUR * SR)
BPM = 116; B = 60 / BPM; BAR = 4 * B
rng = np.random.default_rng(7)

scenes = sorted([(e['t'], e['bg'] if e['bg'] != 'hills' else (e['look'] or 'day')) for e in E['ev'] if e['type'] == 'scene'])
def scene_at(t):
    s = 'day'
    for t0, name in scenes:
        if t0 <= t + 1e-6: s = name
    return s

out = np.zeros((N, 2), np.float32)
def put(x, at, gain=1.0, pan=0.0):
    s = int(at * SR)
    if s >= N: return
    x = x[:N - s]; l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    out[s:s + len(x), 0] += x * gain * l * 1.414; out[s:s + len(x), 1] += x * gain * r * 1.414

# I – vi – IV – V in F: F, Dm, Bb, C
CH = [('F2', ['F4', 'A4', 'C5', 'F5']), ('D2', ['D4', 'F4', 'A4', 'D5']), ('A#1', ['A#3', 'D4', 'F4', 'A#4']), ('C2', ['C4', 'E4', 'G4', 'C5'])]
FIFTH = {'F2': 'C3', 'D2': 'A2', 'A#1': 'F2', 'C2': 'G2'}
HOOK = [('C6', 0, .5), ('A5', .5, .5), ('F5', 1, .5), ('G5', 1.5, .5), ('A5', 2, 1), ('C6', 3, .5), ('D6', 3.5, .5)]
HOOK2 = [('A#5', 0, .5), ('A5', .5, .5), ('G5', 1, .5), ('E5', 1.5, .5), ('F5', 2, 1.5)]
BOX = [('F6', 0), ('C6', 1), ('A5', 2), ('C6', 3)]

def shaker(v=1.0):
    d = .07; return norm(hp(noise(d), 5000) * env_exp(d, .015)) * v
def snap(v=1.0):
    d = .12; return norm(bp(noise(d), 1800, 5200) * env_exp(d, .018) + np.sin(2 * np.pi * 2100 * t_(d)) * env_exp(d, .01) * .3) * v
def kick(v=1.0):
    d = .3; tt = t_(d); return norm(np.sin(2 * np.pi * 62 * tt * (1 - .35 * tt)) * env_exp(d, .09)) * v
def muffle(x): return lp(x, 900)

bar = 0; t = 0.0
cache = {}
def P(preset, pitch, dur=None, vel=.8):
    k = (preset, pitch, dur, round(vel, 2))
    if k not in cache: cache[k] = pluck(preset, pitch, dur, vel)
    return cache[k]
def S(preset, pitches, dur, vel=.8, up=False):
    k = (preset, tuple(pitches), dur, round(vel, 2), up)
    if k not in cache: cache[k] = strum(preset, pitches, dur, vel, spread=.012, up=up)
    return cache[k]

while t < DUR:
    sc = scene_at(t + BAR * .5); root, chord = CH[bar % 4]
    if sc == 'night':
        for note, beat in BOX: put(P('music_box', note, None, .5), t + beat * B, .5, .2)
        put(P('upright_bass_pizz', root, None, .5), t, .45)
    elif sc == 'card':
        pass
    else:
        vessel = sc == 'vessel'
        put(P('upright_bass_pizz', root, None, .85), t, .95)
        put(P('upright_bass_pizz', FIFTH[root], None, .7), t + 2 * B, .8)
        for k in range(4):     # boom-chick: strums on the off-beats
            x = S('nylon_guitar', chord, .22, .55, up=k % 2 == 1)
            put(muffle(x) if vessel else x, t + (k + .5) * B, .55 if not vessel else .4, -.25)
        if vessel:
            put(heartbeat(.6), t, .5); put(heartbeat(.5), t + 2 * B, .45)
        else:
            for k in range(8): put(shaker(.5 + .3 * (k % 2 == 0)), t + k * B / 2, .12, .4)
            put(snap(.8), t + B, .18, .3); put(snap(.8), t + 3 * B, .18, .3)
            put(kick(.9), t, .3)
            if bar % 4 in (0, 2):
                for note, b0, ln in (HOOK if bar % 8 < 4 else HOOK2):
                    put(P('kalimba', note, None, .55), t + b0 * B, .32, .15)
    t += BAR; bar += 1

# flourishes on the cards: a quick upward strum and a sparkle
for e in E['ev']:
    if e['type'] == 'card':
        put(S('nylon_guitar', ['F4', 'A4', 'C5', 'F5', 'A5'], .9, .8), e['t'], .7)
        for i, n in enumerate(['C6', 'F6', 'A6']): put(P('music_box', n, None, .6), e['t'] + .12 + i * .07, .5, .3)

pk = np.abs(out).max(); out *= .8 / max(pk, 1e-9)
sf.write(os.path.join(D, 'music', 'score.wav'), out, SR)
print('score', round(DUR, 1), 's,', bar, 'bars')
