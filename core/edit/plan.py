"""Plan the edit in a template.
    python core/edit/plan.py <project> --template kinetic     writes edit.json (keeps one that's there; --force writes it again)
    python core/edit/plan.py <project> --check                checks edit.json, prints the timeline
    python core/edit/plan.py <project> --srt <file.srt>       the captions as a subtitle file

edit.json holds the whole edit (plugin/skills/edit/edit-format.md). This writes the first one: the captions grouped the template's
way, the shots (each piece of the cut gets a zoom towards the face, so jumps read as a second camera; a long piece gets a punch-in on
a beat), the joins dressed the template's way, and empty places for what you add: the hook, B-roll, words behind the speaker,
callouts, chapters and the end. Then it prints what in the transcript could carry B-roll: numbers, lists, comparisons, years,
quotes, apps. Templates: kinetic, golden-hour, darkroom, breakdown, overdrive, and three that follow the speaker frame by frame
(track.json): monolith, margin-notes, signal-lock (core/edit/templates.json)."""
import sys, os, json, re, argparse

LIB = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_VENV = os.path.join(LIB, '.venv', 'bin', 'python')
if sys.prefix == sys.base_prefix and os.path.isfile(_VENV) and not os.environ.get('FRAMEAI_IN_VENV'):    # run in the library's own Python
    os.environ['FRAMEAI_IN_VENV'] = '1'; os.execv(_VENV, [_VENV, os.path.abspath(__file__)] + sys.argv[1:])
HERE = os.path.dirname(os.path.abspath(__file__))
TEMPLATES = json.load(open(os.path.join(HERE, 'templates.json')))
KINDS = ['number', 'list', 'steps', 'versus', 'chart', 'timeline', 'quote', 'screen', 'word', 'map', 'media', 'frames',
         'anatomy', 'bloodflow', 'cells', 'cell', 'tissue', 'procedure']
# the medical kinds (core/edit/medical.js, broll.md "Medical and health videos") and the values their fields take
MEDICAL = {'anatomy': ('organ', ['brain', 'thyroid', 'lungs', 'lung', 'heart', 'liver', 'gallbladder', 'stomach', 'pancreas', 'spleen', 'kidneys', 'kidney',
                                 'intestines', 'colon', 'appendix', 'bladder', 'uterus', 'prostate', 'esophagus', 'trachea', 'spine', 'back', 'neck',
                                 'knee', 'hip', 'shoulder', 'elbow', 'wrist', 'ankle', 'ribs', 'pelvis', 'skull',
                                 'intestine', 'gut', 'bowel', 'large intestine', 'small intestine', 'lower back', 'backbone', 'windpipe',
                                 'food pipe', 'womb', 'bones', 'skeleton', 'head', 'chest', 'belly', 'abdomen']),   # with medical.js's aliases
           'bloodflow': ('state', ['normal', 'narrow', 'blocked', 'pressure', 'valve']),
           'cells': ('show', ['cells', 'immune', 'bacteria', 'virus', 'infection', 'cancer']),
           'cell': ('part', ['cell', 'membrane', 'nucleus', 'dna', 'mitochondria', 'energy', 'insulin']),
           'tissue': ('state', ['healthy', 'inflamed', 'wound', 'healing', 'worn']),
           'procedure': ('steps', None)}
MED_TOOLS = ['syringe', 'tube', 'scanner', 'stethoscope', 'scope', 'scalpel', 'suture', 'bandage', 'pill', 'cuff', 'ecg', 'xray', 'drip', 'wash', 'clamp']
LAYOUTS = ['full', 'behind', 'cards', 'plate', 'window', 'split', 'pip', 'flash']
NEEDS = {'number': ['value'], 'list': ['items'], 'steps': ['items'], 'versus': ['a', 'b'], 'chart': [], 'timeline': ['points'],
         'quote': ['text'], 'screen': [], 'word': ['text'], 'map': ['lat', 'lon'], 'media': ['src'], 'frames': ['src'],
         'anatomy': ['organ'], 'bloodflow': [], 'cells': [], 'cell': [], 'tissue': [], 'procedure': ['steps']}
LIMITS = {'kinetic': (3, 16), 'golden-hour': (6, 30), 'darkroom': (5, 26), 'breakdown': (7, 40), 'overdrive': (3, 15),
          'monolith': (3, 18), 'margin-notes': (5, 28), 'signal-lock': (4, 24)}
HOLD = {'kinetic': .45, 'golden-hour': .8, 'darkroom': .8, 'breakdown': .6, 'overdrive': .35, 'monolith': .7, 'margin-notes': .6, 'signal-lock': .45}
DRESS = {'kinetic': {'pause': 'punch', 'line': 'punch', 'clip': 'punch', 'beat': 'punch'},
         'overdrive': {'pause': 'punch', 'line': 'whip', 'clip': 'flash', 'beat': 'punch'},
         'darkroom': {'pause': 'none', 'line': 'focus', 'clip': 'focus', 'beat': 'none'},
         'golden-hour': {'pause': 'none', 'line': 'none', 'clip': 'none', 'beat': 'none'},
         'breakdown': {'pause': 'none', 'line': 'none', 'clip': 'none', 'beat': 'none'},
         'monolith': {'pause': 'none', 'line': 'focus', 'clip': 'focus', 'beat': 'none'},
         'margin-notes': {'pause': 'none', 'line': 'none', 'clip': 'none', 'beat': 'none'},
         'signal-lock': {'pause': 'punch', 'line': 'punch', 'clip': 'punch', 'beat': 'none'}}   # its marked words punch in already
TAG_KINDS, MARK_KINDS = ('note', 'hud'), ('circle', 'lock')
NUMWORDS = r'\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|billion|percent|half|double|triple)\b'

def mmss(t): return f'{int(t // 60)}:{t % 60:04.1f}'
def load(P, f, opt=False):
    try: return json.load(open(os.path.join(P, f)))
    except FileNotFoundError:
        if opt: return None
        sys.exit(f'✗ no {f} in {P}: run core/edit/assemble.py first' if f != 'edit.json' else f'✗ no edit.json: run plan.py --template <name>')
    except ValueError as e: sys.exit(f'✗ {f} is not valid JSON: {e}')

def group(words, tpl, dur=None):
    most, chars = LIMITS.get(tpl, (5, 28)); hold = HOLD.get(tpl, .6)
    groups, cur = [], []
    for i, w in enumerate(words):
        if cur:
            prev = cur[-1]; text = ' '.join(x['w'] for x in cur + [w])
            if (len(cur) >= most or len(text) > chars or w['t'] - prev['e'] > .4 or re.search(r'[.?!]["\')]*$', prev['w'])
                    or (re.search(r'[,;:]$', prev['w']) and len(cur) >= (1 if most <= 3 else 2))):
                groups.append(cur); cur = []
        cur.append({'w': w['w'], 't': w['t'], 'e': w['e']})
    if cur: groups.append(cur)
    for i in range(len(groups) - 1):     # no word left alone at the end of a sentence: "your" moves down to "glasses."
        a, b = groups[i], groups[i + 1]
        if (len(b) == 1 and len(a) >= 3 and most > 3 and not re.search(r'[.?!,;:]["\')]*$', a[-1]['w']) and b[0]['t'] - a[-1]['e'] <= .4
                and (i + 2 == len(groups) or re.search(r'[.?!,;:]["\')]*$', b[0]['w']) or groups[i + 2][0]['t'] - b[0]['e'] > .4)):
            b.insert(0, a.pop())
    out = []
    for i, g in enumerate(groups):
        nxt = groups[i + 1][0]['t'] if i + 1 < len(groups) else None
        end = g[-1]['e'] + hold if nxt is None else min(nxt, g[-1]['e'] + hold)
        end = max(end, g[-1]['e'] + .05)
        out.append({'words': g, 'end': round(min(end, dur) if dur else end, 3)})
    return out

def head_at(look, t0, t1):
    if not look: return None
    for s in look.get('shots', []):
        if s['t0'] - .01 <= t0 < s['t1'] and not s.get('none'): return s['head']
    xs = [o for o in look.get('samples', []) if t0 - .5 <= o['t'] <= t1 + .5 and not o.get('none')]
    return xs[len(xs) // 2]['head'] if xs else None

def shots_for(SRC, look, T, tpl, words, caps):
    zooms = T['shots']['zooms']
    cuts = [0.0] + [j['t'] for j in SRC['joins']] + [SRC['dur']]
    kinds = ['start'] + [j['kind'] for j in SRC['joins']]
    pieces = []
    for (a, b), k in zip(zip(cuts, cuts[1:]), kinds):
        # a long piece gets a punch-in on a beat: at the caption group that starts nearest its middle
        limit = 5.0 if tpl == 'darkroom' else 3.6
        if b - a > limit and len(zooms) > 1:
            starts = [c['words'][0]['t'] for c in caps if a + 1.2 < c['words'][0]['t'] < b - 1.2]
            if starts:
                m = min(starts, key=lambda s: abs(s - (a + b) / 2)); pieces += [(a, m, k), (m, b, 'beat')]; continue
        pieces.append((a, b, k))
    shots, joins, i = [], [], 0
    for a, b, k in pieces:
        hd = head_at(look, a, b)
        at = [round(hd['cx'], 3), round(min(.6, hd['top'] + .55 * (hd['chin'] - hd['top'])), 3)] if hd else [.5, .38]
        z = zooms[i % len(zooms)]; i += 1
        shot = {'t0': round(a, 3), 't1': round(b, 3), 'z': z, 'at': at}
        if T['shots'].get('follow'): shot['follow'] = T['shots']['follow']   # the frame goes with the speaker (track.json)
        shots.append(shot)
        if k != 'start': joins.append({'t': round(a, 3), 'kind': k, 'dress': DRESS[tpl].get(k, 'none')})
    return shots, joins

def suggest(words):
    tips = []
    text = ' '.join(w['w'] for w in words)
    def at(i): return mmss(words[i]['t'])
    for i, w in enumerate(words):
        lw = w['w'].lower().strip('.,!?;:"\'')
        ctx = ' '.join(x['w'] for x in words[max(0, i - 2):i + 4])
        if re.search(r'\d', lw) and not re.fullmatch(r'(1[5-9]\d\d|20\d\d)s?', lw): tips.append((w['t'], f'{at(i)}  number  "{ctx}"  → number, chart, or a slam'))
        elif re.fullmatch(r'(1[5-9]\d\d|20\d\d)s?', lw): tips.append((w['t'], f'{at(i)}  year    "{ctx}"  → timeline'))
        elif re.fullmatch(NUMWORDS, lw): tips.append((w['t'], f'{at(i)}  number  "{ctx}"  → number'))
        elif lw in ('first', 'second', 'third', 'firstly', 'secondly', 'finally', 'step', 'steps', 'reasons', 'ways', 'tips', 'things', 'rules'):
            tips.append((w['t'], f'{at(i)}  list    "{ctx}"  → list or steps'))
        elif lw in ('vs', 'versus', 'instead', 'compared', 'than', 'versus.', 'difference'): tips.append((w['t'], f'{at(i)}  compare "{ctx}"  → versus'))
        elif lw in ('said', 'says', 'quote', 'wrote', 'told'): tips.append((w['t'], f'{at(i)}  quote   "{ctx}"  → quote'))
        elif lw in ('google', 'search', 'searched', 'app', 'text', 'texted', 'message', 'phone', 'notification', 'email', 'dm', 'chatgpt', 'claude'):
            tips.append((w['t'], f'{at(i)}  screen  "{ctx}"  → screen (search, chat, notify or note)'))
    seen, out = set(), []
    for t, s in tips:
        k = round(t)
        if k in seen: continue
        seen.add(k); out.append(s)
    return out

def plan(P, tpl, force):
    if tpl not in TEMPLATES: sys.exit(f'✗ no template "{tpl}": the templates are {", ".join(TEMPLATES)}')
    epath = os.path.join(P, 'edit.json')
    if os.path.isfile(epath) and not force: sys.exit(f'✗ {epath} is there already: change it, or run again with --force to start over')
    SRC, W = load(P, 'source.json'), load(P, 'words.json')['words']
    look = load(P, 'look.json', True)
    sys.path.insert(0, HERE); import person
    if look is None: person.look(P); look = load(P, 'look.json', True)
    T = TEMPLATES[tpl]
    if T.get('track'): person.track(P)   # the face on every frame: what follows the speaker goes by it
    caps = group(W, tpl, SRC.get('dur'))
    shots, joins = shots_for(SRC, look, T, tpl, W, caps)
    E = {'template': tpl, 'captions': caps, 'shots': shots, 'joins': joins, 'hook': None, 'broll': [], 'behind': [], 'pops': [],
         'chapters': [], 'end': None, 'sfx': [], 'autoSfx': True}
    if T.get('track'): E['tags'], E['marks'] = [], ([{'kind': 'lock', 't0': 0, 't1': round(SRC['dur'], 3)}] if tpl == 'signal-lock' else [])
    json.dump(E, open(epath, 'w'), indent=1, ensure_ascii=False)
    print(f'✓ {epath}: {T["name"]}, {len(caps)} caption groups, {len(shots)} shots, {len(joins)} joins')
    tips = suggest(W)
    if tips: print('could carry B-roll:\n  ' + '\n  '.join(tips[:24]))
    hd = [s for s in (look or {}).get('shots', []) if not s.get('none')]
    if hd:
        top = sorted(s['head']['top'] for s in hd)[len(hd) // 2]
        print(f'the head is {top:.0%} from the top' + ('' if top >= .17 else ': too little room above it for a word behind the head; put big words in front'))

def check(P):
    SRC, E = load(P, 'source.json'), load(P, 'edit.json')
    look = load(P, 'look.json', True)
    tpl = E.get('template'); T = TEMPLATES.get(tpl)
    bad, warn, D = [], [], SRC['dur']
    if not T: bad.append(f'template "{tpl}" is not one of {", ".join(TEMPLATES)}'); T = TEMPLATES['kinetic']
    def span(x, name):
        if not isinstance(x, dict): bad.append(f'{name}: not an object'); return False
        a, b = x.get('t0'), x.get('t1')
        if not isinstance(a, (int, float)) or not isinstance(b, (int, float)): bad.append(f'{name}: t0 and t1 must be numbers'); return False
        if not 0 <= a < b <= D + .05: bad.append(f'{name}: {a}–{b} is outside the video (0–{D:.2f}) or ends before it starts'); return False
        return True
    last = -1
    for i, c in enumerate(E.get('captions') or []):
        ws = c.get('words') or []
        if not ws: bad.append(f'captions[{i}]: no words'); continue
        if any(not isinstance(w.get('t'), (int, float)) or not w.get('w') for w in ws): bad.append(f'captions[{i}]: every word needs "w" and "t"'); continue
        if ws[0]['t'] < last - .01: warn.append(f'captions[{i}] starts before the one before it ends being said')
        last = ws[-1]['t']
        if [w['t'] for w in ws] != sorted(w['t'] for w in ws): bad.append(f'captions[{i}]: words out of order')
    h = E.get('hook')
    if h:
        if span(h, 'hook') and not str(h.get('text', '')).strip(): bad.append('hook: no text (or set "hook": null)')
        n = len(re.sub(r'[*\n]', ' ', h.get('text', '')).split())
        if h.get('t1', 0) - h.get('t0', 0) < .8 + n * .22: warn.append(f'hook: {n} words in {h.get("t1", 0) - h.get("t0", 0):.1f} s is quick to read; about {(.8 + n * .3):.1f} s')
        # the captions rest under the hook: one half said when it goes shows its first words late
        for c in E.get('captions') or [] if not h.get('captions') else []:
            ws = c.get('words') or []
            if ws and isinstance(h.get('t1'), (int, float)) and ws[0]['t'] < h['t1'] - .05 and (c.get('end') or ws[-1]['t'] + .5) > h['t1'] + .35:
                said = ' '.join(w['w'] for w in ws if w['t'] < h['t1']); end = c.get('end') or round(ws[-1]['t'] + .5, 2)
                warn.append(f'hook: it ends in the middle of "{" ".join(w["w"] for w in ws)}", so "{said}", said under the hook, shows late, after it; end it at {ws[0]["t"]:.2f} or {end:.2f}')
    else: warn.append('no hook: the first second is the one that keeps people')
    skins = {}
    try: skins = json.load(open(os.path.join(HERE, 'skins.json')))
    except (OSError, ValueError): warn.append('no core/edit/skins.json: B-roll falls back to the template colours')
    B = sorted([b for b in E.get('broll') or [] if isinstance(b, dict)], key=lambda b: b.get('t0', 0))
    for i, b in enumerate(B):
        name = f'broll[{i}] ({b.get("kind")})'
        if not span(b, name): continue
        if b.get('kind') not in KINDS: bad.append(f'{name}: kind must be one of {", ".join(KINDS)}')
        if b.get('layout', T['broll']['layout']) not in LAYOUTS: bad.append(f'{name}: layout must be one of {", ".join(LAYOUTS)}')
        elif b.get('layout', T['broll']['layout']) not in T['broll']['layouts']: warn.append(f'{name}: layout {b.get("layout")} isn\'t one of {T["name"]}\'s ({", ".join(T["broll"]["layouts"])})')
        for f in NEEDS.get(b.get('kind'), []):
            if b.get(f) in (None, '', []): bad.append(f'{name}: needs "{f}"')
        if b.get('kind') == 'chart' and not (b.get('bars') or b.get('values')): bad.append(f'{name}: needs "bars" or "values"')
        if b.get('kind') in ('media', 'frames') and b.get('src') and not os.path.exists(os.path.join(P, b['src'])): bad.append(f'{name}: no {b["src"]} in the project')
        sk = b.get('skin') or E.get('skin')
        if isinstance(sk, str) and skins and sk not in skins: bad.append(f'{name}: no skin "{sk}" (python core/edit/skins.py "<topic>" lists them)')
        d = b['t1'] - b['t0']
        if d < .6: bad.append(f'{name}: {d:.1f} s is too short to see')
        if d > 8: warn.append(f'{name}: {d:.1f} s is long for B-roll; the speaker is the video')
        if i and B[i - 1].get('t1', 0) > b['t0'] + .01: bad.append(f'{name} starts before broll[{i - 1}] ends')
        if b.get('layout') in ('behind', 'window') and not look: warn.append(f'{name}: layout {b.get("layout")} needs the speaker cut out (person.py)')
        # a split carries the captions on its join: one already on screen when it slides in jumps up to it
        if b.get('layout', T['broll']['layout']) == 'split':
            for c in E.get('captions') or []:
                ws = c.get('words') or []; end = c.get('end') or round(ws[-1]['t'] + .5, 2) if ws else 0
                if ws and ws[0]['t'] < b['t0'] - .1 and end > b['t0'] + .2:
                    warn.append(f'{name}: it comes in during "{" ".join(w["w"] for w in ws)}", which jumps up to the join; start it at {ws[0]["t"]:.2f} or {end:.2f}, where that caption starts or ends')
    med = [b for b in B if b.get('kind') in MEDICAL and isinstance(b.get('t0'), (int, float)) and isinstance(b.get('t1'), (int, float))]
    if med: medical_checks(E, B, med, D, T, warn, P)
    for i, b in enumerate(E.get('behind') or []):
        name = f'behind[{i}]'
        if not span(b, name): continue
        if not re.fullmatch(r'\S{1,12}', str(b.get('text', '')).strip()): bad.append(f'{name}: one short word (up to 12 letters)')
        if any(x.get('t0', 0) < b['t1'] and b['t0'] < x.get('t1', 0) for x in B): bad.append(f'{name} overlaps B-roll')
        hd = head_at(look, b['t0'], b['t1'])
        if hd and hd['top'] < .17 and not b.get('scene', (T.get('behind') or {}).get('scene')):   # a word on the wall (scene) sits at face height
            warn.append(f'{name}: the head is {hd["top"]:.0%} from the top: little of the word will show above it')
    for i, p in enumerate(E.get('pops') or []):
        name = f'pops[{i}]'
        if not span(p, name): continue
        if not str(p.get('text', '')).strip(): bad.append(f'{name}: no text')
        y = p.get('y', .5)
        if not .115 <= y <= .76: warn.append(f'{name}: y {y} is where the apps put their own buttons and text (keep 0.12–0.76)')
    for i, c in enumerate(E.get('chapters') or []):
        if span(c, f'chapters[{i}]') and not str(c.get('title', '')).strip(): bad.append(f'chapters[{i}]: no title')
    TG = [x for x in E.get('tags') or [] if isinstance(x, dict)]
    for i, x in enumerate(E.get('tags') or []):   # pinned beside the head, going where it goes
        name = f'tags[{i}]'
        if not span(x, name): continue
        k = x.get('kind') or ('hud' if tpl == 'signal-lock' else 'note')
        if k not in TAG_KINDS: bad.append(f'{name}: kind must be one of {", ".join(TAG_KINDS)}')
        if not str(x.get('text', '')).strip(): bad.append(f'{name}: no text')
        elif len(str(x['text'])) > (16 if k == 'hud' else 24): warn.append(f'{name}: "{x["text"]}" is long for a tag beside the head; a word or two')
        if x.get('side') not in (None, 'left', 'right', 'auto'): bad.append(f'{name}: side is left, right or auto')
        if x['t1'] - x['t0'] < .8: warn.append(f'{name}: {x["t1"] - x["t0"]:.1f} s is quick: a tag takes about .6 s to open')
        at = [y for y in TG if y is not x and (y.get('kind') or ('hud' if tpl == 'signal-lock' else 'note')) == k and isinstance(y.get('t0'), (int, float))
              and isinstance(y.get('t1'), (int, float)) and y['t0'] < x['t1'] and x['t0'] < y['t1']]
        if k == 'note' and len(at) >= 2: warn.append(f'{name}: three notes at once crowd the head; two at most')
        if k == 'hud' and len(at) >= 5: warn.append(f'{name}: six labels at once is a list: keep it to five')
    for i, m in enumerate(E.get('marks') or []):
        name = f'marks[{i}]'
        if span(m, name) and m.get('kind') not in MARK_KINDS: bad.append(f'{name}: kind must be one of {", ".join(MARK_KINDS)}')
    if (TG or E.get('marks')) and not T.get('track') and not os.path.isfile(os.path.join(P, 'track.json')):
        warn.append('tags and marks go with the speaker: build.sh tracks the face for them first (person.py --track)')
    e = E.get('end')
    if e and not (isinstance(e.get('t0'), (int, float)) and 0 <= e['t0'] < D): bad.append(f'end: t0 must be inside the video (0–{D:.2f})')
    for i, s in enumerate(E.get('shots') or []):
        if span(s, f'shots[{i}]') and not .9 <= s.get('z', 1) <= 1.6: warn.append(f'shots[{i}]: zoom {s.get("z")}: past 1.3 the picture softens')
    for m in bad: print('✗ ' + m)
    for m in warn: print('! ' + m)
    # the timeline
    ev = []
    if h: ev.append((h['t0'], f'hook  "{h.get("text", "").replace(chr(10), " / ")}"  until {mmss(h["t1"])}'))
    for b in B: ev.append((b['t0'], f'B-roll {b.get("kind")} ({b.get("layout", T["broll"]["layout"])}, {b.get("skin") or E.get("skin") or "template colours"})  '
                                     f'{json.dumps({k: v for k, v in b.items() if k not in ("t0", "t1", "kind", "layout", "skin")}, ensure_ascii=False)[:90]}  until {mmss(b["t1"])}'))
    for b in E.get('behind') or []: ev.append((b.get('t0', 0), f'behind the speaker: {b.get("text")}  until {mmss(b.get("t1", 0))}'))
    for p in E.get('pops') or []: ev.append((p.get('t0', 0), f'{p.get("kind", "callout")}: "{p.get("text")}"'))
    for c in E.get('chapters') or []: ev.append((c.get('t0', 0), f'chapter {c.get("n", "")}: {c.get("title")}'))
    for x in E.get('tags') or []: ev.append((x.get('t0', 0), f'tag ({x.get("kind") or ("hud" if tpl == "signal-lock" else "note")}): "{x.get("text")}"  until {mmss(x.get("t1", 0))}'))
    for m in E.get('marks') or []: ev.append((m.get('t0', 0), f'mark: {m.get("kind")}  until {mmss(m.get("t1", 0))}'))
    if e: ev.append((e['t0'], f'end: {e.get("text", "")} {e.get("handle", "")}'))
    print(f'{T["name"]}, {D:.1f} s, {len(E.get("captions") or [])} caption groups, {len(E.get("shots") or [])} shots')
    for t, s in sorted(ev, key=lambda x: x[0]): print(f'  {mmss(t)}  {s}')
    if bad: sys.exit(1)
    print('✓ edit.json')

def last_line(E, P=None):
    """When the closing line starts (the last sentence, or a call to action): medical.py's rule, on the cut's words.json (what
    medical.py planned from), else the captions."""
    ws = []
    try: ws = [w for w in json.load(open(os.path.join(P, 'words.json')))['words'] if isinstance(w.get('t'), (int, float))] if P else []
    except (OSError, ValueError, KeyError): ws = []
    ws = ws or [w for c in E.get('captions') or [] for w in c.get('words') or [] if isinstance(w.get('t'), (int, float))]
    if len(ws) < 2: return None
    sys.path.insert(0, HERE); import medical
    return medical.closing(ws)

def medical_checks(E, B, med, D, T, warn, P=None):
    """The timing rules for medical B-roll (broll.md): 2–5 s each (a procedure up to about 6), none in the hook's first 1.5 s or over
    the last line, about one every 6–10 s, at most about 40% of the video, and only the template's own layouts."""
    end = last_line(E, P)
    for b in med:
        k, name, d = b['kind'], f'broll {b["kind"]} at {b["t0"]:.2f}', b['t1'] - b['t0']
        field, values = MEDICAL[k]
        if values and b.get(field) is not None and str(b.get(field)).lower() not in values: warn.append(f'{name}: {field} "{b.get(field)}" is not one it draws ({", ".join(values)})')
        if k == 'procedure':
            steps = b.get('steps') or []
            if not 1 <= len(steps) <= 5: warn.append(f'{name}: 1 to 5 steps')
            for st in steps:
                if isinstance(st, dict) and st.get('tool') and st['tool'] not in MED_TOOLS: warn.append(f'{name}: tool "{st["tool"]}" is not one of {", ".join(MED_TOOLS)}')
        if b.get('side') not in (None, 'left', 'right'): warn.append(f'{name}: side is left or right (the body\'s own)')
        top = 6.5 if k == 'procedure' else 5.2
        if d < 1.9: warn.append(f'{name}: {d:.1f} s is quick for a scene; 2–5 s lets it be seen')
        elif d > top: warn.append(f'{name}: {d:.1f} s is long; up to {"6" if k == "procedure" else "5"} s, then back to the speaker')
        if b['t0'] < 1.5: warn.append(f'{name}: starts in the hook (the first 1.5 s)')
        if end is not None and b['t1'] > end + .1: warn.append(f'{name}: runs over the last line (from {end:.2f}), where the speaker closes')
    starts = [b['t0'] for b in med]
    for a, c in zip(starts, starts[1:]):
        if c - a < 4: warn.append(f'medical B-roll at {a:.2f} and {c:.2f}: only {c - a:.1f} s apart (about one every 6–10 s)')
    share = sum(b['t1'] - b['t0'] for b in B if isinstance(b.get('t0'), (int, float)) and isinstance(b.get('t1'), (int, float))) / max(D, .1)
    if share > .4: warn.append(f'B-roll covers {share:.0%} of the video: keep it to about 35–40%, the speaker is the video')

def srt(P, out):
    E = load(P, 'edit.json'); lines = []
    def ts(t): return f'{int(t // 3600):02d}:{int(t % 3600 // 60):02d}:{int(t % 60):02d},{int(round(t % 1 * 1000)) % 1000:03d}'
    cur = []     # a subtitle ends at a sentence's end, a long pause, or 42 characters (then after a comma if there is one)
    for c in E.get('captions') or []:
        for w in c['words']:
            if cur:
                prev = cur[-1]['w']; text = ' '.join(x['w'] for x in cur + [w])
                if (len(text) > 42 or w['t'] - cur[-1].get('e', cur[-1]['t']) > .8 or re.search(r'[.?!]["\')]*$', prev)
                        or (re.search(r'[,;:]$', prev) and len(' '.join(x['w'] for x in cur)) >= 24)):
                    lines.append(cur); cur = []
            cur.append(w)
    if cur: lines.append(cur)
    with open(out, 'w') as f:
        for i, l in enumerate(lines):
            end = l[-1].get('e', l[-1]['t'] + .3)
            if i + 1 < len(lines): end = min(end + .3, lines[i + 1][0]['t'])
            f.write(f'{i + 1}\n{ts(l[0]["t"])} --> {ts(end)}\n{" ".join(w["w"] for w in l)}\n\n')
    print(f'✓ {out}: {len(lines)} subtitles')

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('project'); ap.add_argument('--template'); ap.add_argument('--force', action='store_true')
    ap.add_argument('--check', action='store_true'); ap.add_argument('--srt')
    a = ap.parse_args(); P = os.path.abspath(a.project)
    if a.check: check(P)
    elif a.srt: srt(P, a.srt)
    elif a.template: plan(P, a.template, a.force)
    else: sys.exit(__doc__)
