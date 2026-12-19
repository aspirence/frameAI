"""Read the raw takes and choose what stays.
    python core/edit/takes.py <project> <video> [<video> …] [--lang auto] [--model small] [--prompt "names"] [--pace natural]
    python core/edit/takes.py <project>          prints the lines again, after you change cut.json

<project> is a new folder outside the library. For each video, in the order given, it keeps the sound (raw/c1/, raw/c2/ …), hears
every word with its time (core/edit/hear.py: --lang, --model and --prompt are passed on) and splits the speech into lines:
a line ends at a full stop, a question mark or a pause of 0.7 s or more. Then it marks what to drop:
  - a retake: a line said again in one of the next four lines. The last full take stays;
  - a false start: a line that begins like the next one and stops short;
  - inside a line, fillers (um, uh, er, hmm) and a stumble: a small word said twice (the the) or a word cut off and said again.
It writes <project>/cut.json and prints every line, ✓ kept or ✗ dropped with the reason, and the length before and after.
Change cut.json (plugin/skills/edit/cut-format.md), run this again with the project alone to check it, then core/edit/assemble.py.
--pace  how much of a pause stays: tight (0.12 s inside a line, 0.08 s between lines), natural (0.22 / 0.15), relaxed (0.35 / 0.30).
        Each template has its own (core/edit/templates.json); it's written into cut.json, where you can change it."""
import sys, os, json, re, argparse, subprocess, difflib

LIB = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_VENV = os.path.join(LIB, '.venv', 'bin', 'python')
if sys.prefix == sys.base_prefix and os.path.isfile(_VENV) and not os.environ.get('FRAMEAI_IN_VENV'):    # run in the library's own Python
    os.environ['FRAMEAI_IN_VENV'] = '1'; os.execv(_VENV, [_VENV, os.path.abspath(__file__)] + sys.argv[1:])
tools = os.path.join(LIB, '.frameai-tools', 'bin')
if os.path.isdir(tools): os.environ['PATH'] = tools + os.pathsep + os.environ['PATH']
PACES = {'tight': (.12, .08), 'natural': (.22, .15), 'relaxed': (.35, .3)}
FILLERS = {'um', 'umm', 'uh', 'uhh', 'uhm', 'er', 'erm', 'ah', 'ahh', 'hmm', 'hm', 'mm', 'mhm', 'eh'}
LINE_GAP = .7   # a pause this long ends a line
LOOK_AHEAD = 4  # a retake is looked for in this many following lines

def clean(w): return re.sub(r"[^\w']", '', w.lower())
def mmss(t): return f'{int(t // 60)}:{t % 60:04.1f}'

def probe(src):
    try: info = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', src],
                                          check=True, capture_output=True, text=True).stdout)
    except subprocess.CalledProcessError as e: sys.exit(f'✗ ffprobe could not read {src}: {e.stderr.strip()[:300]}')
    vs = next((s for s in info['streams'] if s['codec_type'] == 'video' and not s.get('disposition', {}).get('attached_pic')), None)
    if not vs: sys.exit(f'✗ {src} has no video stream')
    w, h, rot = int(vs['width']), int(vs['height']), 0
    for sd in vs.get('side_data_list', []) or []:
        if 'rotation' in sd: rot = int(float(sd['rotation']))
    rot = int(vs.get('tags', {}).get('rotate', rot) or 0)
    if abs(rot) % 180 == 90: w, h = h, w
    num, den = (vs.get('avg_frame_rate') or vs.get('r_frame_rate') or '30/1').split('/')
    fps = float(num) / float(den) if float(den or 0) else 30.0
    dur = float(info['format'].get('duration') or vs.get('duration') or 0)
    return {'w': w, 'h': h, 'fps': round(fps, 3), 'dur': round(dur, 3), 'audio': any(s['codec_type'] == 'audio' for s in info['streams'])}

def hear(P, cid, src, a):
    """the clip's sound for Whisper, and its words (kept when the same file was heard before with the same settings)"""
    d = os.path.join(P, 'raw', cid); os.makedirs(d, exist_ok=True)
    info = probe(src)
    if not info['audio']: sys.exit(f'✗ {os.path.basename(src)} has no sound: the cut is made from what is said, so there is nothing to go by')
    if info['dur'] > 1200: sys.exit(f'✗ {os.path.basename(src)} is {info["dur"] / 60:.0f} minutes long: give takes of up to 20 minutes')
    meta = {'src': src, 'size': os.path.getsize(src), 'mtime': int(os.path.getmtime(src)), 'lang': a.lang, 'model': a.model, 'prompt': a.prompt}
    try: old = json.load(open(os.path.join(d, 'source.json')))
    except (OSError, ValueError): old = {}
    if all(old.get(k) == v for k, v in meta.items()) and os.path.isfile(os.path.join(d, 'words.json')):
        print(f'{cid}: {os.path.basename(src)} heard before, kept', flush=True); return {**info, **meta}
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vn', '-ac', '1', '-ar', '16000', os.path.join(d, 'asr.wav')], check=True)
    json.dump({**info, **meta}, open(os.path.join(d, 'source.json'), 'w'), indent=1)
    print(f'{cid}: {os.path.basename(src)}, {info["dur"]:.1f} s, {info["w"]}x{info["h"]} — hearing it …', flush=True)
    cmd = [os.path.join(LIB, '.venv', 'bin', 'python') if os.path.isfile(os.path.join(LIB, '.venv', 'bin', 'python')) else sys.executable,
           os.path.join(LIB, 'core', 'edit', 'hear.py'), d, '--lang', a.lang, '--model', a.model]
    if a.prompt: cmd += ['--prompt', a.prompt]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode: sys.exit(r.stdout[-1500:] + r.stderr[-1500:] + f'\n✗ could not hear {os.path.basename(src)}')
    return {**info, **meta}

def split_lines(words, cid):
    lines, cur = [], []
    for i, w in enumerate(words):
        cur.append(w)
        nxt = words[i + 1] if i + 1 < len(words) else None
        end = nxt is None or nxt['t'] - w['e'] >= LINE_GAP or (re.search(r'[.?!]["\')\]]*$', w['w']) and nxt['t'] - w['e'] > .12)
        if end: lines.append(cur); cur = []
    return [{'clip': cid, 'words': l} for l in lines if l]

def mark(lines):
    """retakes and false starts between lines; fillers and stutters inside them"""
    toks = [[clean(w['w']) for w in l['words'] if clean(w['w']) and clean(w['w']) not in FILLERS] for l in lines]
    for i, l in enumerate(lines):
        l.setdefault('keep', True)
    for i, l in enumerate(lines):
        a = toks[i]
        if not a or not l['keep']: continue
        for j in range(i + 1, min(len(lines), i + 1 + LOOK_AHEAD)):
            b = toks[j]
            if not b or not lines[j]['keep']: continue
            pre = 0
            while pre < min(len(a), len(b)) and a[pre] == b[pre]: pre += 1
            sim = difflib.SequenceMatcher(None, a, b, autojunk=False).ratio()
            if len(a) >= 3 and sim >= .6 and len(b) >= .85 * len(a):
                l['keep'], l['why'] = False, f'retake: said again as line {j + 1}'; break
            if pre >= 2 and pre >= .6 * len(a) and len(a) < len(b):
                l['keep'], l['why'] = False, f'false start of line {j + 1}'; break
            if len(a) <= 3 and len(a) < len(b) and b[:len(a)] == a:
                l['keep'], l['why'] = False, f'false start of line {j + 1}'; break
            # a later, short take that stops where this one goes on: that one is the false start
            if pre >= 2 and len(b) <= 4 and len(b) < len(a) and pre >= .6 * len(b):
                lines[j]['keep'], lines[j]['why'] = False, f'false start (line {i + 1} says it in full)'
    for l in lines:
        cuts, ws = [], l['words']
        for k, w in enumerate(ws):
            c = clean(w['w'])
            if c in FILLERS: cuts.append({'t0': w['t'], 't1': w['e'], 'why': c})
            elif k + 1 < len(ws) and c and c == clean(ws[k + 1]['w']) and ws[k + 1]['t'] - w['e'] < .6 and stumble(w, ws[k + 1], c):
                cuts.append({'t0': w['t'], 't1': ws[k + 1]['t'], 'why': f'"{w["w"]}" said twice'})
        if cuts: l['cuts'] = cuts
    return lines

SMALL = set("i a an the and but or so to of in on at it its it's is was we you he she they that this my your our their for with be "
              "i'm i've we're you're there".split())
def stumble(a, b, c):
    """a word said twice is a stumble when it's a small word (the the, I I) or the first one was cut off; "super, super" and
    "really really" are said that way on purpose and stay"""
    return c in SMALL or (a['e'] - a['t']) < .6 * (b['e'] - b['t'])

def show(C, P):
    gap, pause = C['gap'], C['pause']
    words = {c['id']: json.load(open(os.path.join(P, 'raw', c['id'], 'words.json')))['words'] for c in C['clips']}
    order = C.get('order') or [l['id'] for l in C['lines'] if l.get('keep', True)]
    by_id = {l['id']: l for l in C['lines']}
    bad = [i for i in order if i not in by_id]
    if bad: sys.exit(f'✗ cut.json "order" names lines that aren\'t there: {bad}')
    raw = sum(c['dur'] for c in C['clips'])
    est, prev = 0.0, None
    for n, i in enumerate(order):
        l = by_id[i]; ws = [w for w in words[l['clip']] if w['t'] >= l['t0'] - .01 and w['e'] <= l['t1'] + .01]
        cut = l.get('cuts') or []
        ws = [w for w in ws if not any(c['t0'] <= w['t'] < c['t1'] for c in cut)]
        if not ws: continue
        est += sum(w['e'] - w['t'] for w in ws) + sum(min(gap, b['t'] - a['e']) for a, b in zip(ws, ws[1:]) if b['t'] > a['e'])
        if prev: est += min(pause, ws[0]['t'] - prev['e']) if prev['clip'] == l['clip'] and ws[0]['t'] >= prev['e'] else pause
        prev = dict(ws[-1], clip=l['clip'])
    print(f'{"":3} {"clip":4} {"time":>15}  line')
    for l in C['lines']:
        kept = l['id'] in order
        mark_ = '✓' if kept else '✗'
        txt = l['text'] if len(l['text']) <= 90 else l['text'][:87] + '…'
        note = '' if kept else f'   ← {l.get("why", "dropped")}'
        if kept and l.get('cuts'): note = '   (cut: ' + ', '.join(f'{c["why"]} {c["t0"]:.1f}' for c in l['cuts']) + ')'
        print(f'{mark_} {l["id"]:>2} {l["clip"]:4} {mmss(l["t0"]):>7}–{mmss(l["t1"]):<7}  {txt}{note}')
    if C.get('order'): print('order: ' + ' '.join(str(i) for i in order))
    print(f'raw {mmss(raw)} → about {mmss(est)} cut (pace {C.get("pace", "?")}: pauses inside a line {gap:g} s, between lines {pause:g} s)')

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('project'); ap.add_argument('videos', nargs='*')
    ap.add_argument('--lang', default='auto'); ap.add_argument('--model', default=os.environ.get('WHISPER_MODEL', 'small'))
    ap.add_argument('--prompt'); ap.add_argument('--pace', choices=list(PACES), default='natural')
    a = ap.parse_args()
    P = os.path.abspath(a.project)
    if os.path.commonpath([P, LIB]) == LIB: sys.exit(f'✗ make the project folder outside the library ({LIB}), e.g. ~/frameai-edits/<name>')
    cpath = os.path.join(P, 'cut.json')
    if not a.videos:
        if not os.path.isfile(cpath): sys.exit(__doc__)
        try: C = json.load(open(cpath))
        except ValueError as e: sys.exit(f'✗ cut.json is not valid JSON: {e}')
        for l in C['lines']:
            if l.get('keep', True) is False and C.get('order') and l['id'] in C['order']:
                sys.exit(f'✗ line {l["id"]} is in "order" but has "keep": false — choose one')
        show(C, P); return
    os.makedirs(P, exist_ok=True)
    clips, lines = [], []
    for k, v in enumerate(a.videos):
        src = os.path.abspath(os.path.expanduser(v))
        if not os.path.isfile(src): sys.exit(f'✗ no video at {src}')
        cid = f'c{k + 1}'
        info = hear(P, cid, src, a)
        clips.append({'id': cid, 'src': src, 'name': os.path.basename(src), 'dur': info['dur'], 'w': info['w'], 'h': info['h'], 'fps': info['fps']})
        ws = json.load(open(os.path.join(P, 'raw', cid, 'words.json')))['words']
        lines += split_lines(ws, cid)
    lines = mark(lines)
    gap, pause = PACES[a.pace]
    out = []
    for i, l in enumerate(lines):
        ws = l['words']
        e = {'id': i + 1, 'clip': l['clip'], 't0': ws[0]['t'], 't1': ws[-1]['e'],
             'text': ' '.join(w['w'] if w.get('p', 1) >= .5 else f'[{w["w"]}]' for w in ws), 'keep': l['keep']}
        if not l['keep']: e['why'] = l['why']
        if l.get('cuts'): e['cuts'] = l['cuts']
        out.append(e)
    C = {'clips': clips, 'pace': a.pace, 'gap': gap, 'pause': pause, 'order': None, 'lines': out}
    json.dump(C, open(cpath, 'w'), indent=1, ensure_ascii=False)
    show(C, P)
    print(f'✓ {cpath}')

if __name__ == '__main__': main()
