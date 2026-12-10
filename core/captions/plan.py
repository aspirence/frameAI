"""Start the edit, or check it: python core/captions/plan.py <project> [--look pixel|bold|clean] [--force]
                               python core/captions/plan.py <project> --check

Without --check: writes <project>/edit.json from words.json (transcribe.py): the captions only, grouped into cards of one or two
lines the way the pixel look does it (a small line that builds word by word, then the last words big), in the look's colours
with the frame and behind-text colours taken from the video. It never overwrites an edit.json you have changed: --force does.
With --check: reads edit.json, says what is wrong (exit 1) or prints the timeline, one line per thing on screen (exit 0).
The format is in plugin/skills/captions/edit-format.md."""
import sys, os, json, argparse, re, colorsys

ap = argparse.ArgumentParser()
ap.add_argument('project'); ap.add_argument('--look', default='pixel', choices=['pixel', 'bold', 'clean'])
ap.add_argument('--check', action='store_true'); ap.add_argument('--force', action='store_true'); ap.add_argument('--srt')
a = ap.parse_args()
P = os.path.abspath(a.project)
SRC = json.load(open(os.path.join(P, 'source.json')))
W, H, DUR = SRC['w'], SRC['h'], SRC['dur']
TALL = H > W

LOOKS = {   # caption colours; frame / behind come from the video unless given
    'pixel': {'text': '#ffffff', 'dim': '#a9a9a9', 'accent': '#ffe600'},
    'bold': {'text': '#ffffff', 'dim': '#ffffff', 'accent': '#ffe600'},
    'clean': {'text': '#ffffff', 'dim': '#d7d7d7', 'accent': '#7cf29a'},
}
# characters a line holds before the page shrinks it (the page fits every line to the width either way)
LIMITS = {'pixel': (24, 13), 'bold': (18, 12), 'clean': (26, 16)}

def pastel(palette):
    """The video's most colourful main colour, made light: frames and words behind the speaker match the picture."""
    best, score = None, -1
    for p in palette:
        r, g, b = (int(p['hex'][i:i + 2], 16) / 255 for i in (1, 3, 5))
        hh, l, s = colorsys.rgb_to_hls(r, g, b)
        sc = s * (p['share'] ** .5) * (1 if .12 < l < .9 else .3)
        if sc > score: best, score = (hh, s), sc
    hh, s = best or (.75, .4)
    s = min(.62, max(.35, s))
    f = lambda l: '#%02x%02x%02x' % tuple(int(v * 255) for v in colorsys.hls_to_rgb(hh, l, s))
    return f(.80), f(.74)

# small words a line or card shouldn't end on (English and Hinglish), and words a new card may start with
FUNC = set('a an the to of in on at for and or but so my your our his her their its i is am are was were be with by as from into '
           'than then if that ki ka ke ko se me mein aur par bhi ye yeh wo jo'.split())
CONJ = set('and but so or because then while when which aur lekin par toh kyunki jab'.split())
bare = lambda w: re.sub(r"[^\w']", '', w['w'].lower())
# two capitalised words in a row are likely one name (Super Bowl, Border Protection): don't break between them
name = lambda x, y: x['w'][:1].isupper() and y['w'][:1].isupper() and not re.search(r'[.?!,:;]$', x['w'])
size = lambda ws: sum(len(x['w']) for x in ws) + max(0, len(ws) - 1)

def cards(words, look):
    ls, lb = LIMITS[look]
    # 1. hard breaks: a sentence ends, or a pause
    chunks, cur = [], []
    for w in words:
        if cur and (re.search(r'[.?!।]$', cur[-1]['w']) or w['t'] - cur[-1]['e'] > .45): chunks.append(cur); cur = []
        cur.append(w)
    if cur: chunks.append(cur)
    # 2. a chunk too long for one card breaks where it reads best: after a comma, before "and"/"but", not after a small word
    groups = []
    for ch in chunks:
        cur = []
        for w in ch:
            if cur and (size(cur + [w]) > ls + lb or len(cur) >= 9):
                best, bs = len(cur), -9
                for k in range(2, len(cur) + 1):
                    nxt = cur[k] if k < len(cur) else w
                    sc = (3 if cur[k - 1]['w'].endswith(',') else 0) + (2 if bare(nxt) in CONJ else 0) \
                        - (3 if bare(cur[k - 1]) in FUNC else 0) - (2.5 if name(cur[k - 1], nxt) else 0) + k / len(cur)
                    if sc > bs: best, bs = k, sc
                groups.append(cur[:best]); cur = cur[best:]
            cur.append(w)
        if cur: groups.append(cur)
    # 3. lines: one big line when it's short; else a small line, then the rest big when it fits (the pixel look's rhythm)
    res = []
    for c in groups:
        if size(c) <= lb and len(c) <= 2:
            res.append({'lines': [{'big': True, 'words': c}]}); continue
        best, bs = None, -99
        for k in range(1, len(c)):
            a_, b_ = c[:k], c[k:]
            if size(a_) > ls: break
            big = size(b_) <= lb
            sc = (3 if big else 0) + (1 if big and 1 <= len(b_) <= 3 else 0) - (3 if bare(a_[-1]) in FUNC else 0) \
                + (2 if a_[-1]['w'].endswith(',') else 0) - (2 if size(b_) > ls else 0) - (2.5 if name(a_[-1], b_[0]) else 0) + size(a_) / ls
            if sc > bs: best, bs = k, sc
        if best is None: best = len(c)
        lines = [{'big': False, 'words': c[:best]}]
        if c[best:]: lines.append({'big': size(c[best:]) <= lb, 'words': c[best:]})
        res.append({'lines': lines})
    for c, nxt in zip(res, res[1:] + [None]):
        last = c['lines'][-1]['words'][-1]['e']
        start = nxt['lines'][0]['words'][0]['t'] if nxt else DUR
        c['end'] = round(min(start, last + .7, DUR), 3)
    return res

def all_words(card): return [w for l in card['lines'] for w in l['words']]

def check(E):
    bad, warn, rows = [], [], []
    def t_ok(t, what):
        if not isinstance(t, (int, float)) or t < 0 or t > DUR + .05: bad.append(f'{what}: time {t} is outside 0–{DUR}')
    if E.get('look', 'pixel') not in LOOKS: bad.append(f'look "{E.get("look")}" is not one of {", ".join(LOOKS)}')
    for k, c in enumerate(E.get('captions', [])):
        ws = all_words(c) if isinstance(c, dict) and c.get('lines') else []
        if not ws: bad.append(f'captions[{k}] has no words'); continue
        for w in ws:
            t_ok(w.get('t'), f'captions[{k}] "{w.get("w")}"')
            if not str(w.get('w', '')).strip(): bad.append(f'captions[{k}] has an empty word')
        if any(b['t'] < a_['t'] for a_, b in zip(ws, ws[1:])): bad.append(f'captions[{k}]: its words are not in time order')
        if len(c['lines']) > 2: warn.append(f'captions[{k}] has {len(c["lines"])} lines: two read best')
        rows.append((ws[0]['t'], c.get('end', ws[-1]['e']), 'caption', ' / '.join(('**' if l.get('big') else '') + ' '.join(w['w'] for w in l['words']) for l in c['lines'])))
    cs = E.get('captions', [])
    for k in range(len(cs) - 1):
        try:
            if all_words(cs[k + 1])[0]['t'] < all_words(cs[k])[-1]['t']: bad.append(f'captions[{k + 1}] starts before captions[{k}] ends its words')
        except (KeyError, IndexError, TypeError): pass
    h = E.get('hook')
    if h:
        t_ok(h.get('t0', 0), 'hook'); t_ok(h.get('t1'), 'hook')
        text = h.get('text', '').replace('*', '')
        need = len(text) / 15 + 1.0
        if h.get('t1', 0) - h.get('t0', 0) < need:
            warn.append(f'hook "{text[:40].replace(chr(10), " / ")}" is on for {h.get("t1", 0) - h.get("t0", 0):.1f} s; reading it takes about {need:.1f} s')
        if h.get('kind', 'title') not in ('title', 'type'): bad.append(f'hook kind "{h.get("kind")}" is not title or type')
        rows.append((h.get('t0', 0), h.get('t1'), 'hook', text.replace('\n', ' / ')))
    for k, f in enumerate(E.get('frames', [])):
        t_ok(f.get('t0'), f'frames[{k}]'); t_ok(f.get('t1'), f'frames[{k}]')
        rows.append((f['t0'], f['t1'], 'frame', f.get('color', 'video colour')))
    for k, p in enumerate(E.get('pops', [])):
        ws = p.get('words') or []
        if not ws: bad.append(f'pops[{k}] has no words'); continue
        for w in ws: t_ok(w.get('t'), f'pops[{k}] "{w.get("w")}"')
        x, y = p.get('x', .5), p.get('y', .3)
        if not (0 <= x <= 1 and 0 <= y <= 1): bad.append(f'pops[{k}]: x and y are fractions of the frame, 0–1')
        if TALL and y > .78: warn.append(f'pops[{k}] sits at y {y}: Reels and Shorts cover the bottom fifth with their buttons and text')
        rows.append((ws[0]['t'], p.get('until', ws[-1]['t'] + 1.2), 'pop', ' / '.join(w['w'] for w in ws)))
    for k, b in enumerate(E.get('behind', [])):
        t_ok(b.get('t0'), f'behind[{k}]'); t_ok(b.get('t1'), f'behind[{k}]')
        if len(b.get('text', '')) > 12: warn.append(f'behind[{k}] "{b.get("text")}" is long: one short word reads best that big')
        for c in E.get('cuts', []):
            d = c.get('dur', .32) / 2
            if b.get('t0', 0) < c.get('t', 0) + d and c.get('t', 0) - d < b.get('t1', 0) + .25:
                warn.append(f'behind[{k}] "{b.get("text")}" is still on when the {c.get("type", "whip")} at {c.get("t")} s starts: end it by {c.get("t", 0) - d - .3:.2f}')
        for c in SRC.get('cuts', []):
            if b.get('t0', 0) + .2 < c < b.get('t1', 0) - .2:
                warn.append(f'behind[{k}] "{b.get("text")}" runs past a cut in the video at {c:.2f} s: the next shot may have no one in front of it')
        rows.append((b['t0'], b['t1'], 'behind', b.get('text', '')))
    for k, d in enumerate(E.get('draw', [])):
        t_ok(d.get('t0'), f'draw[{k}]'); t_ok(d.get('t1'), f'draw[{k}]')
        rows.append((d['t0'], d['t1'], 'draw', (d.get('text', '') + ' ' + d.get('label', '')).strip()))
    for k, z in enumerate(E.get('zooms', [])):
        t_ok(z.get('t0'), f'zooms[{k}]'); t_ok(z.get('t1'), f'zooms[{k}]')
        if not 1 < z.get('z', 1.15) <= 1.6: warn.append(f'zooms[{k}]: z {z.get("z")} (1.1–1.3 looks natural)')
        rows.append((z['t0'], z['t1'], 'zoom', f'×{z.get("z", 1.15)}'))
    for k, c in enumerate(E.get('cuts', [])):
        t_ok(c.get('t'), f'cuts[{k}]')
        if c.get('type', 'whip') not in ('whip', 'zoom', 'flash'): bad.append(f'cuts[{k}] type "{c.get("type")}" is not whip, zoom or flash')
        rows.append((c['t'], c['t'] + c.get('dur', .3), 'cut', c.get('type', 'whip')))
    for k, s in enumerate(E.get('sfx', [])): t_ok(s.get('t'), f'sfx[{k}]'); rows.append((s['t'], s['t'], 'sfx', s.get('type', '')))
    if E.get('behind') and not os.path.isdir(os.path.join(P, 'masks')): warn.append('behind needs the speaker cut out: build.sh runs masks.py first (or run it yourself)')
    return bad, warn, sorted(rows, key=lambda r: r[0])

ep = os.path.join(P, 'edit.json')
if a.srt:   # the captions as a subtitle file: one cue per card, as long as it's on screen
    E = json.load(open(ep)); cues = []
    for c in E.get('captions', []):
        ws = all_words(c)
        if ws: cues.append({'t0': ws[0]['t'], 't1': c.get('end', ws[-1]['e'] + .6), 'text': '\n'.join(' '.join(w['w'] for w in l['words']) for l in c['lines'])})
    fmt = lambda x: f"{int(x * 1000) // 3600000:02d}:{int(x * 1000) // 60000 % 60:02d}:{int(x * 1000) // 1000 % 60:02d},{int(x * 1000) % 1000:03d}"
    for x, y in zip(cues, cues[1:]): x['t1'] = min(x['t1'], y['t0'])
    os.makedirs(os.path.dirname(os.path.abspath(a.srt)), exist_ok=True)
    open(a.srt, 'w', encoding='utf-8').write('\n'.join(f"{i + 1}\n{fmt(c['t0'])} --> {fmt(c['t1'])}\n{c['text']}\n" for i, c in enumerate(cues)))
    print(f'✓ {a.srt}: {len(cues)} subtitles'); sys.exit(0)
if a.check:
    try: E = json.load(open(ep))
    except FileNotFoundError: sys.exit(f'✗ no {ep}: run plan.py without --check first')
    except ValueError as e: sys.exit(f'✗ edit.json is not valid JSON: {e}')
    bad, warn, rows = check(E)
    for t0, t1, kind, text in rows: print(f'{t0:6.2f}–{(t1 if t1 is not None else t0):6.2f}  {kind:<7} {text}')
    for w in warn: print('!', w)
    for b in bad: print('✗', b)
    sys.exit(1 if bad else 0)

wp = os.path.join(P, 'words.json')
if not os.path.isfile(wp): sys.exit(f'✗ no {wp}: run transcribe.py first')
import hashlib
def stamp(E): return hashlib.sha1(json.dumps({k: v for k, v in E.items() if k != '_plan'}, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]
if os.path.isfile(ep) and not a.force:
    try: old = json.load(open(ep))
    except ValueError: old = {}
    if old.get('_plan') != stamp(old):
        sys.exit(f'✗ {ep} is there already and has been edited: pass --force to start it again from the words')
words = [{'w': w['w'], 't': w['t'], 'e': w['e']} for w in json.load(open(wp))['words']]
frame, behind = pastel(SRC.get('palette') or [])
E = {
    'look': a.look,
    'colors': dict(LOOKS[a.look], frame=frame, behind=behind),
    'place': {'y': .2 if TALL else .75, 'x': .5},
    'size': 1,
    'uppercase': a.look == 'pixel',
    'captions': cards(words, a.look),
    'hook': None, 'frames': [], 'pops': [], 'behind': [], 'draw': [], 'zooms': [], 'cuts': [], 'sfx': [],
    'autoSfx': True,
}
E['_plan'] = stamp(E)   # while this matches, the file is plan.py's own and a new run may replace it
open(ep, 'w').write(json.dumps(E, ensure_ascii=False, indent=1))
print(f'✓ {ep}: {len(E["captions"])} caption cards in the {a.look} look; frame colour {frame}, behind colour {behind}')
