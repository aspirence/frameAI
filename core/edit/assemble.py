"""Make the cut from cut.json: python core/edit/assemble.py <project> [--size 1080x1920] [--focus auto] [--fps 30] [--short 1080]

Takes the kept lines in their order (cut.json "order", else as recorded) and, inside each, the words that stay: fillers and words
said twice are taken out, and a pause longer than cut.json's "gap" is shortened to it (the sound decides where speech really starts
and stops, so no word loses its first or last sound). Lines are joined with "pause" between them.
Writes into <project>:
  frames/00000.jpg …   the picture of the cut, one file per frame
  audio.wav, asr.wav   its sound (48 kHz stereo; 16 kHz mono), with a few milliseconds' fade at every join so nothing clicks
  words.json           every word with its time in the cut (no second listening: the times move with the cut)
  source.json          size, fps, frames, length, the joins (where the cut jumps, and from which clip) and the main colours
  index.html           the page the renderer opens (core/edit/page.js)
--size   the finished shape, cut to fill: 1080x1920 (9:16, the default), 1080x1080, 1920x1080. In a cloud sandbox, 720x1280.
--focus  for a raw video of another shape: where to keep, 0 = left/top … 1 = right/bottom, or auto (default: keep the speaker
         in the middle, found with the cut-out model).
--short  without --size: keep the raw video's shape, at most this many pixels on the short side.
Run it again after changing cut.json: it makes the cut again."""
import sys, os, json, argparse, subprocess, shutil, hashlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np

LIB = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_VENV = os.path.join(LIB, '.venv', 'bin', 'python')
if sys.prefix == sys.base_prefix and os.path.isfile(_VENV) and not os.environ.get('FRAMEAI_IN_VENV'):    # run in the library's own Python
    os.environ['FRAMEAI_IN_VENV'] = '1'; os.execv(_VENV, [_VENV, os.path.abspath(__file__)] + sys.argv[1:])
tools = os.path.join(LIB, '.frameai-tools', 'bin')
if os.path.isdir(tools): os.environ['PATH'] = tools + os.pathsep + os.environ['PATH']
SR = 48000

def even(x): return max(16, int(round(x / 2)) * 2)

def energy(P, cid):
    """the clip's loudness every 10 ms (from its 16 kHz sound), and the level that counts as speech"""
    import soundfile as sf
    x, sr = sf.read(os.path.join(P, 'raw', cid, 'asr.wav'), dtype='float32', always_2d=True)
    x = x.mean(1); hop = sr // 100
    n = len(x) // hop
    rms = np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12)
    db = 20 * np.log10(rms + 1e-9)
    floor, loud = np.percentile(db, 10), np.percentile(db, 90)
    return db, max(floor + 6, loud - 24)

def spans_for(P, C):
    """the stretches of each clip that stay, in play order: (clip, start, end, line id)"""
    gap, pause = float(C['gap']), float(C['pause'])
    words = {c['id']: json.load(open(os.path.join(P, 'raw', c['id'], 'words.json')))['words'] for c in C['clips']}
    lv = {c['id']: energy(P, c['id']) for c in C['clips']}
    by_id = {l['id']: l for l in C['lines']}
    order = C.get('order') or [l['id'] for l in C['lines'] if l.get('keep', True)]
    out = []
    for lid in order:
        l = by_id[lid]; cid = l['clip']; db, thr = lv[cid]
        def loud(t): i = int(t * 100); return 0 <= i < len(db) and db[i] > thr
        cuts = l.get('cuts') or []
        ws = [w for w in words[cid] if w['t'] >= l['t0'] - .01 and w['e'] <= l['t1'] + .01
              and not any(c['t0'] <= w['t'] < c['t1'] for c in cuts)]
        if 't0' in l and l.get('words') == 'all':   # the line as recorded, nothing taken out
            ws = [w for w in words[cid] if w['t'] >= l['t0'] - .01 and w['e'] <= l['t1'] + .01]
        if not ws: continue
        # group the words into runs: a new run after a pause longer than gap, or where a word was taken out
        runs, cur = [], [ws[0]]
        for a, b in zip(ws, ws[1:]):
            removed = any(a['e'] - .01 <= c['t0'] and c['t1'] <= b['t'] + .01 for c in cuts)
            if b['t'] - a['e'] > gap or removed: runs.append(cur); cur = [b]
            else: cur.append(b)
        runs.append(cur)
        allw = words[cid]
        for k, r in enumerate(runs):
            s, e = r[0]['t'], r[-1]['e']
            # where the sound really starts and stops (Whisper's word edges can be a little early or late), but never into the
            # word before or after, kept or not: a filler taken out right there stays out
            before = max((w['e'] for w in allw if w['e'] <= s + .001 and w is not r[0]), default=0)
            after = min((w['t'] for w in allw if w['t'] >= e - .001 and w is not r[-1]), default=1e9)
            back = 0
            while back < 20 and s - .01 * (back + 1) > before + .02 and loud(s - .01 * (back + 1)): back += 1
            fwd = 0
            while fwd < 30 and e + .01 * fwd < after - .02 and loud(e + .01 * fwd): fwd += 1
            out.append({'clip': cid, 'line': lid, 's': s - .01 * back, 'e': e + .01 * fwd, 'ws': (r[0]['t'], r[-1]['e'])})
    # neighbours: a run that follows straight on from the one before (same clip, a pause no longer than allowed) carries on
    # without a cut; elsewhere each side keeps half the allowed pause, never reaching into the other's speech
    merged = []
    for r in out:
        p = merged[-1] if merged else None
        allowed = gap if p and p['line'] == r['line'] else pause
        if p and p['clip'] == r['clip'] and p['ws'][1] <= r['ws'][0] and r['s'] - p['e'] <= allowed + .02 \
                and not any(p['ws'][1] < w['t'] < r['ws'][0] for w in words[r['clip']]):
            p['e'] = r['e']; p['ws'] = (p['ws'][0], r['ws'][1]); continue
        merged.append(dict(r))
    spans = []
    for i, r in enumerate(merged):
        prv, nxt = merged[i - 1] if i else None, merged[i + 1] if i + 1 < len(merged) else None
        pre = (gap if prv and prv['line'] == r['line'] else pause) / 2
        post = (gap if nxt and nxt['line'] == r['line'] else pause) / 2
        s, e = max(0, r['s'] - max(.04, pre)), r['e'] + max(.05, post)
        # in the same clip, don't reach into the speech just before or after
        if prv and prv['clip'] == r['clip'] and prv['e'] <= r['s']: s = max(s, (prv['e'] + r['s']) / 2)
        if nxt and nxt['clip'] == r['clip'] and r['e'] <= nxt['s']: e = min(e, (r['e'] + nxt['s']) / 2)
        spans.append([r['clip'], s, e, r['line']])
    return spans

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('project'); ap.add_argument('--size'); ap.add_argument('--focus', default='auto')
    ap.add_argument('--fps', type=float); ap.add_argument('--short', type=int, default=1080)
    a = ap.parse_args()
    P = os.path.abspath(a.project)
    try: C = json.load(open(os.path.join(P, 'cut.json')))
    except FileNotFoundError: sys.exit('✗ no cut.json: run core/edit/takes.py <project> <video> first')
    except ValueError as e: sys.exit(f'✗ cut.json is not valid JSON: {e}')
    clips = {c['id']: c for c in C['clips']}
    for c in C['clips']:
        if not os.path.isfile(c['src']): sys.exit(f'✗ the raw video for {c["id"]} is gone: {c["src"]}')
    if a.fps: fps = a.fps
    else:   # the usual rates: 23.976 → 24, 25 stays, 29.97 or more → 30
        src = max(c['fps'] for c in C['clips']); fps = 30.0 if src > 26 else 25.0 if src > 24.5 else 24.0
    first = C['clips'][0]
    if a.size:
        try: W, H = (even(int(v)) for v in a.size.lower().split('x'))
        except ValueError: sys.exit('✗ --size is WxH, e.g. 1080x1920')
    else:
        k = min(1, a.short / min(first['w'], first['h'])); W, H = even(first['w'] * k), even(first['h'] * k)
    spans = spans_for(P, C)
    if not spans: sys.exit('✗ nothing is kept: every line in cut.json is dropped')

    # each clip's picture, scaled to cover the finished shape and cut where the speaker is
    vf = {}
    for cid in sorted({s[0] for s in spans}):
        c = clips[cid]; k = max(W / c['w'], H / c['h']); sw, sh = even(c['w'] * k), even(c['h'] * k)
        if sw == W and sh == H: vf[cid] = f'scale={W}:{H}:flags=lanczos'; continue
        if a.focus == 'auto':
            f = .5
            if sw > W:
                sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
                from person import centre_x
                cx = centre_x(c['src'], c['dur'], c['w'], c['h'])
                if cx is not None: f = min(1, max(0, (cx * sw - W / 2) / (sw - W)))
                print(f'{cid}: the speaker is {cx:.0%} across: keeping that part' if cx is not None else f'{cid}: nobody found, keeping the middle')
        else: f = min(1, max(0, float(a.focus)))
        vf[cid] = f'scale={sw}:{sh}:flags=lanczos,crop={W}:{H}:{int((sw - W) * f)}:{int((sh - H) * f)}'

    # frames: whole frames on the cut's own clock, so picture and sound stay together at every join
    plan, at = [], 0
    for cid, s, e, lid in spans:
        n = int(round((e - s) * fps))
        if n < 2: continue
        plan.append({'clip': cid, 's': round(s, 3), 'n': n, 'line': lid, 'at': at}); at += n
    N = at
    sig = hashlib.sha1(json.dumps([plan, W, H, fps, vf], sort_keys=True).encode()).hexdigest()[:12]
    try: old = json.load(open(os.path.join(P, 'source.json')))
    except (OSError, ValueError): old = {}
    fdir = os.path.join(P, 'frames')
    if old.get('sig') != sig or len(os.listdir(fdir) if os.path.isdir(fdir) else []) != N:
        shutil.rmtree(fdir, ignore_errors=True); os.makedirs(fdir)
        for d in ('masks', 'look.json'):
            p = os.path.join(P, d); shutil.rmtree(p, ignore_errors=True) if os.path.isdir(p) else (os.path.isfile(p) and os.remove(p))
        print(f'frames: {len(plan)} pieces, {N} frames at {W}x{H}, {fps:g} fps …', flush=True)
        def grab(p):
            r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{p["s"]:.3f}', '-i', clips[p['clip']]['src'], '-an',
                                '-vf', f'fps={fps},{vf[p["clip"]]},format=yuvj420p', '-frames:v', str(p['n']), '-q:v', '2',
                                '-start_number', str(p['at']), os.path.join(fdir, '%05d.jpg')], capture_output=True, text=True)
            if r.returncode: raise RuntimeError(r.stderr.strip()[-400:])
            # at the very end of a clip ffmpeg can come up a frame short: repeat the last one
            last = None
            for i in range(p['at'], p['at'] + p['n']):
                f = os.path.join(fdir, f'{i:05d}.jpg')
                if os.path.isfile(f): last = f
                elif last: shutil.copyfile(last, f)
        with ThreadPoolExecutor(max_workers=min(4, os.cpu_count() or 2)) as ex:
            for _ in ex.map(grab, plan): pass

    # sound: each clip once at 48 kHz, then the same stretches, sample for sample
    import soundfile as sf
    per = SR / fps; pcm = {}
    for cid in sorted({p['clip'] for p in plan}):
        wav = os.path.join(P, 'raw', cid, 'audio48.wav')
        if not os.path.isfile(wav):
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', clips[cid]['src'], '-vn', '-ac', '2', '-ar', str(SR), '-c:a', 'pcm_s16le', wav], check=True)
        pcm[cid], _ = sf.read(wav, dtype='float32', always_2d=True)
    total = int(round(N * per)); buf = np.zeros((total, 2), np.float32); fade = int(.008 * SR)
    ramp = np.linspace(0, 1, fade, dtype=np.float32)[:, None]
    for p in plan:
        a0, n = int(round(p['s'] * SR)), int(round(p['at'] * per + p['n'] * per)) - int(round(p['at'] * per))
        x = pcm[p['clip']][a0:a0 + n]
        if len(x) < n: x = np.concatenate([x, np.zeros((n - len(x), 2), np.float32)])
        x = x.copy(); x[:fade] *= ramp; x[-fade:] *= ramp[::-1]
        o = int(round(p['at'] * per)); buf[o:o + n] = x[:total - o]
    sf.write(os.path.join(P, 'audio.wav'), buf, SR, subtype='PCM_16')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(P, 'audio.wav'), '-ac', '1', '-ar', '16000', os.path.join(P, 'asr.wav')], check=True)

    # words on the cut's clock
    words, lang = [], None
    raw = {}
    for p in plan:
        if p['clip'] not in raw:
            d = json.load(open(os.path.join(P, 'raw', p['clip'], 'words.json'))); raw[p['clip']] = d['words']; lang = lang or d.get('lang')
        s, e, o = p['s'], p['s'] + p['n'] / fps, p['at'] / fps
        line = next(l for l in C['lines'] if l['id'] == p['line'])
        cuts = line.get('cuts') or []
        for w in raw[p['clip']]:
            if s - .02 <= w['t'] < e - .02 and not any(c['t0'] <= w['t'] < c['t1'] for c in cuts):
                words.append({'w': w['w'], 't': round(o + max(0, w['t'] - s), 3), 'e': round(o + min(e, w['e']) - s, 3), 'p': w.get('p', 1)})
    words.sort(key=lambda w: w['t'])
    for x, y in zip(words, words[1:]):
        if x['e'] > y['t']: x['e'] = y['t']
    json.dump({'lang': lang or '', 'model': 'cut', 'words': words}, open(os.path.join(P, 'words.json'), 'w'), ensure_ascii=False, indent=0)

    # where the cut jumps
    joins = []
    for p0, p1 in zip(plan, plan[1:]):
        kind = 'clip' if p0['clip'] != p1['clip'] else 'line' if p0['line'] != p1['line'] else 'pause'
        removed = p1['s'] - (p0['s'] + p0['n'] / fps)
        joins.append({'t': round(p1['at'] / fps, 3), 'kind': kind, 'removed': round(removed, 2)})

    def palette():
        from PIL import Image
        px = []
        for i in [int(N * f) for f in (.15, .35, .55, .75, .9)]:
            im = Image.open(os.path.join(fdir, f'{min(i, N - 1):05d}.jpg')).convert('RGB').resize((48, 48 * H // W))
            px.append(np.asarray(im, np.float32).reshape(-1, 3))
        x = np.concatenate(px); c = x[np.random.default_rng(1).choice(len(x), 6, replace=False)]
        for _ in range(12):
            lab = ((x[:, None] - c[None]) ** 2).sum(-1).argmin(1)
            c = np.array([x[lab == j].mean(0) if (lab == j).any() else c[j] for j in range(len(c))])
        share = np.bincount(lab, minlength=len(c)) / len(x)
        return [{'hex': '#%02x%02x%02x' % tuple(int(v) for v in cc), 'share': round(float(s_), 3)} for cc, s_ in sorted(zip(c, share), key=lambda z: -z[1])]

    raw_dur = sum(c['dur'] for c in C['clips'])
    meta = {'src': 'cut.json', 'sig': sig, 'w': W, 'h': H, 'fps': fps, 'n': N, 'dur': round(N / fps, 3), 'audio': True,
            'cuts': [], 'joins': joins, 'pieces': plan, 'raw': round(raw_dur, 2),
            'palette': old['palette'] if old.get('sig') == sig and 'palette' in old else palette()}
    json.dump(meta, open(os.path.join(P, 'source.json'), 'w'), indent=1)
    open(os.path.join(P, 'index.html'), 'w').write(
        '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000;overflow:hidden">\n'
        '<script type="module" src="/core/edit/page.js"></script>\n')
    kinds = {k: sum(1 for j in joins if j['kind'] == k) for k in ('pause', 'line', 'clip')}
    print(f'✓ the cut: {raw_dur:.1f} s raw → {N / fps:.1f} s, {W}x{H} at {fps:g} fps, {len(words)} words, {len(joins)} joins '
          f'({kinds["pause"]} inside lines, {kinds["line"]} between lines, {kinds["clip"]} between clips)')

if __name__ == '__main__': main()
