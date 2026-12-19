"""B-roll looks from the frameAI styles, picked by topic.
    python core/edit/skins.py "black holes, gravity, space"   the styles that suit a topic, best first, with their colours
    python core/edit/skins.py --tags money,business           the same by topic tags (tech, science, money, history, health, …)
    python core/edit/skins.py --show <slug>                   one style's skin
    python core/edit/skins.py --build                         (maintainers) make skins.json again from styles/*/

A skin is what core/edit/broll.js needs to draw B-roll in a style's look: its background and ink, accent and other colours, the
kind of type (sans, serif, mono, hand, display, round), the texture (paper, grid, dots, scan lines, grain, halftone), shadow and
corner shapes, and how it moves (bouncy, snappy, smooth). --build reads them from each style's STYLE.md and demo code: the colours
by how often they're used, the background from the stage or the page, the type from the font names. Explainer styles carry topic
tags; for the others the tags come from the words in their style.json ("uses", "line")."""
import sys, os, json, re, glob, subprocess, colorsys, argparse
from collections import Counter

LIB = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_VENV = os.path.join(LIB, '.venv', 'bin', 'python')
if sys.prefix == sys.base_prefix and os.path.isfile(_VENV) and not os.environ.get('FRAMEAI_IN_VENV'):    # run in the library's own Python
    os.environ['FRAMEAI_IN_VENV'] = '1'; os.execv(_VENV, [_VENV, os.path.abspath(__file__)] + sys.argv[1:])
OUT = os.path.join(LIB, 'core', 'edit', 'skins.json')
TOPICS = ['tech', 'science', 'money', 'business', 'history', 'world', 'engineering', 'creators', 'mind', 'health', 'crime',
          'art', 'travel', 'gaming', 'daily', 'music', 'fitness', 'family', 'food']
WORDS = {   # words in a topic or a style's description → topic tags
 'tech': 'tech software app apps ai code coding computer startup saas product internet digital data cloud phone developer robot chip gadget',
 'science': 'science physics space black hole planet star stars galaxy universe chemistry biology cell cells atom quantum experiment research math nasa',
 'money': 'money finance financial invest investing investment stock stocks market markets economy economic price prices budget saving savings crypto bank tax wealth rich income',
 'business': 'business brand brands marketing sales company companies founder founders startup growth strategy pitch ceo product launch',
 'history': 'history historical ancient war wars empire empires century medieval king queen dynasty past',
 'world': 'world global country countries nation nations geography politics policy map maps climate culture',
 'engineering': 'engineering machine machines engine build building bridge structure structures factory car cars plane aircraft rocket',
 'creators': 'creator creators youtube instagram reels shorts tiktok content audience followers views viral channel',
 'mind': 'mind psychology habit habits brain focus productivity motivation mindset learning philosophy self thinking',
 'health': 'health medical medicine doctor body disease sleep nutrition diet mental heart drug drugs hospital',
 'crime': 'crime crimes mystery case cases police detective heist fraud scam investigation',
 'art': 'art artist design painting drawing music film photography fashion beauty poetry',
 'travel': 'travel trip city cities journey tourism places explore',
 'gaming': 'game games gaming gamer player esports',
 'daily': 'daily life lifestyle routine home everyday morning',
 'music': 'music song songs band beat rhythm album',
 'fitness': 'fitness gym workout exercise training muscle sport sports running',
 'family': 'family kids children parenting parents baby',
 'food': 'food recipe recipes cooking cook kitchen restaurant eat eating',
}
TEXTURE = {'Print & Printmaking': 'halftone', 'Sketch & Board': 'paper', 'Painting & Illustration': 'paper', 'Traditional Crafts': 'paper',
           'Film & Tape': 'grain', 'Edit & Documentary': 'grain', 'Screens & Interfaces': 'scan', 'Light & Lines': 'scan',
           'Data & Maps': 'grid', 'Line Diagrams': 'grid', 'Instruments & Evidence': 'grid', 'Games': 'pixel'}
SHADOW = {'Cartoons': 'offset', '3D & Miniature': 'soft', 'Light & Lines': 'glow', 'Screens & Interfaces': 'glow'}
MOTION = {'Cartoons': 'bouncy', 'Games': 'bouncy', '3D & Miniature': 'bouncy', 'Edit & Documentary': 'smooth', 'Film & Tape': 'smooth',
          'Painting & Illustration': 'smooth', 'Traditional Crafts': 'smooth'}
RADIUS = {'Cartoons': 28, '3D & Miniature': 30, 'Screens & Interfaces': 18, 'Print & Printmaking': 4, 'Line Diagrams': 6,
          'Sketch & Board': 14, 'Data & Maps': 10, 'Instruments & Evidence': 6, 'Film & Tape': 4, 'Graphic & Type': 0}
FONTS = [('mono', r'mono|courier|menlo|consolas|jetbrains|plex mono|sf mono|monospace'),
         ('hand', r'caveat|comic|kalam|patrick hand|gochi|indie flower|cursive|marker|handlee|shadows into|kaiti|kai\b|wenkai'),
         ('display', r'anton|bebas|oswald|impact|league gothic|condensed|archivo black|black ops'),
         ('serif', r'georgia|times|playfair|garamond|baskerville|didot|bodoni|merriweather|lora|cormorant|libre caslon|crimson|serif(?!-)'),
         ('round', r'nunito|fredoka|baloo|quicksand|comfortaa|poppins|montserrat|rubik|varela')]

COLOURNAME = r'paper|ink|bg|background|ground|sky|cream|backdrop|col|color|colour|fill|stroke|red|blue|green|yellow|pink|orange|teal|navy|gold|plate|tint|tone|shade|accent|light|dark|white|black'

def hexes(text):
    """the solid colours in a piece of code or text: #hex, rgb()/rgba() that aren't see-through, and [r, g, b] arrays with a colour's name"""
    out = []
    for m in re.finditer(r'#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b', text):
        h = m.group(1).lower(); out.append('#' + (''.join(c * 2 for c in h) if len(h) == 3 else h))
    for m in re.finditer(r'rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)', text):
        if m.group(4) is not None and float(m.group(4)) < .9: continue     # shadows and washes, not colours of the look
        out.append('#%02x%02x%02x' % tuple(min(255, int(v)) for v in m.groups()[:3]))
    for m in re.finditer(r'\b(\w{0,24})\s*[:=]\s*\[\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\]', text):
        v = [int(x) for x in m.groups()[1:]]
        if re.search(COLOURNAME, m.group(1), re.I) and 1 < max(v) <= 255: out.append('#%02x%02x%02x' % tuple(v))
    return out

def named_bg(code):
    """a background the code names: PAPER = [244, 239, 228], bg: '#0b0d12', const GROUND = 'rgb(…)'"""
    found = Counter()
    for m in re.finditer(r'\b(paper|bg|cream|backdrop|base|canvas_?bg|page)(?:_?(?:col(?:ou?r)?|bg|white|tone))?\s*[:=]\s*([\'"`][^\'"`\n]{3,40}[\'"`]|\[[\d\s,]{5,20}\])', code, re.I):
        hs = hexes(m.group(0))
        if hs: found[hs[0]] += 1
    return found.most_common(1)[0][0] if found else None

def rgb(h): return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))
def lum(h):
    f = lambda c: c / 12.92 if c <= .03928 else ((c + .055) / 1.055) ** 2.4
    r, g, b = (f(c) for c in rgb(h)); return .2126 * r + .7152 * g + .0722 * b
def contrast(a, b): x, y = sorted((lum(a), lum(b)), reverse=True); return (x + .05) / (y + .05)
def sat(h): r, g, b = rgb(h); return colorsys.rgb_to_hls(r, g, b)[2]
def light(h): r, g, b = rgb(h); return colorsys.rgb_to_hls(r, g, b)[1]
def dist(a, b): return sum((x - y) ** 2 for x, y in zip(rgb(a), rgb(b))) ** .5

def demo_text(slug):
    """the demo's code: from the folder when it's there, else from git (a library installed without demos)"""
    d = os.path.join(LIB, 'styles', slug, 'demo'); parts = []
    if os.path.isdir(d):
        for root, _, files in os.walk(d):
            if 'node_modules' in root: continue
            for f in files:
                if f.endswith(('.html', '.js', '.mjs', '.css')) and os.path.getsize(os.path.join(root, f)) < 600_000:
                    parts.append(open(os.path.join(root, f), encoding='utf-8', errors='ignore').read())
        return '\n'.join(parts)
    try:
        names = subprocess.run(['git', '-C', LIB, 'ls-tree', '-r', '--name-only', 'HEAD', f'styles/{slug}/demo/'], capture_output=True, text=True).stdout.split()
        for n in names:
            if n.endswith(('.html', '.js', '.mjs', '.css')) and 'node_modules' not in n:
                parts.append(subprocess.run(['git', '-C', LIB, 'show', f'HEAD:{n}'], capture_output=True, text=True, errors='ignore').stdout[:600_000])
    except OSError: pass
    return '\n'.join(parts)

def picture_palette(path):
    """the main colours of a picture of the style (a poster or a frame): [(hex, share)], biggest first"""
    from PIL import Image
    im = Image.open(path).convert('RGB'); im.thumbnail((120, 120))
    q = im.quantize(colors=14, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()[:42]; total = im.width * im.height
    out = [('#%02x%02x%02x' % tuple(pal[3 * i:3 * i + 3]), n / total) for n, i in sorted(q.getcolors(), reverse=True)]
    return out, im

def vivid(path, bg):
    """the strongest colour in small bright details (a glowing trace, a red stamp) that a palette of big areas misses"""
    import numpy as np
    from PIL import Image
    im = Image.open(path).convert('RGB'); im.thumbnail((360, 360))
    a = np.asarray(im, dtype=np.float32) / 255
    a = a[np.sqrt(((a - np.array(rgb(bg), dtype=np.float32)) ** 2).sum(-1)) > .3]     # not the background
    if not len(a): return None
    mx, mn = a.max(-1), a.min(-1); l = (mx + mn) / 2
    s = np.where(mx == mn, 0, (mx - mn) / (1 - np.abs(2 * l - 1) + 1e-6))
    keep = (s >= .45) & (l >= .2) & (l <= .85)
    if keep.sum() < 60: return None
    px = a[keep]; r, g, b = px[:, 0], px[:, 1], px[:, 2]
    hue = (np.degrees(np.arctan2(np.sqrt(3) * (g - b), 2 * r - g - b)) + 360) % 360
    bins = np.bincount((hue // 20).astype(int), minlength=18); top = bins.argmax()
    c = px[(hue // 20).astype(int) == top].mean(0)
    return '#%02x%02x%02x' % tuple(int(round(v * 255)) for v in c)

def share(im, h, near=.15):
    """how much of the picture is close to a colour"""
    import numpy as np
    a = np.asarray(im, dtype=np.float32) / 255; c = np.array(rgb(h), dtype=np.float32)
    return float((np.sqrt(((a - c) ** 2).sum(-1)) < near).mean())

def find_picture(slug, dirs):
    for d in dirs:
        for ext in ('.webp', '.jpg', '.png'):
            f = os.path.join(d, slug + ext)
            if os.path.isfile(f): return f
    return None

def build(pictures=()):
    skins = {}
    for f in sorted(glob.glob(os.path.join(LIB, 'styles', '*', 'style.json'))):
        s = json.load(open(f)); slug = s.get('slug') or os.path.basename(os.path.dirname(f))
        if slug in ('my-style',) or s.get('needs') and 'own-video' in s.get('needs', []) or slug == 'creator-captions': continue
        guide = ''
        g = os.path.join(os.path.dirname(f), 'STYLE.md')
        if os.path.isfile(g): guide = open(g, encoding='utf-8').read()
        code = demo_text(slug)
        cnt = Counter()
        for h in hexes(guide): cnt[h] += 3
        for h in hexes(code): cnt[h] += 1
        if not cnt: continue
        bg, weak = None, False
        m = re.search(r'\bbg\s*:\s*["\'](#[0-9a-fA-F]{3,6})["\']', code)
        if m: bg = hexes(m.group(1))[0]
        if not bg: bg = named_bg(code)
        if not bg:
            fills = Counter()
            for m in re.finditer(r'fillStyle\s*=\s*["\'`](#[0-9a-fA-F]{3,6})["\'`][^;\n]{0,40};[^\n]{0,80}?fillRect\(\s*0\s*,\s*0', code): fills[hexes(m.group(1))[0]] += 1
            if fills: bg = fills.most_common(1)[0][0]
        if not bg:
            m = re.search(r'(?:html|body)[^{;]{0,80}\{[^}]{0,500}?background(?:-color)?\s*:\s*(#[0-9a-fA-F]{3,6})', code)
            if m and hexes(m.group(1))[0] not in ('#000000',): bg = hexes(m.group(1))[0]
        common = [h for h, _ in cnt.most_common(40)]
        if not bg: bg = next((h for h in common if lum(h) < .03 or lum(h) > .75), common[0]); weak = True
        ink = max((h for h in common[:16] if dist(h, bg) > .2), key=lambda h: (contrast(h, bg) >= 7, cnt[h] * (contrast(h, bg) >= 4.5), contrast(h, bg)), default=None)
        if not ink or contrast(ink, bg) < 4.5: ink = '#ffffff' if lum(bg) < .3 else '#111111'
        acc = [h for h in common if sat(h) >= .45 and .22 <= light(h) <= .78 and contrast(h, bg) >= 1.8 and dist(h, ink) > .25 and dist(h, bg) > .25]
        accent = acc[0] if acc else ('#FFD23F' if lum(bg) < .3 else '#E4572E')
        if not acc or len(cnt) < 4: weak = True
        colors = []
        for h in [accent] + acc[1:] + common:
            if dist(h, bg) > .3 and all(dist(h, c) > .3 for c in colors) and h != ink: colors.append(h)
            if len(colors) >= 5: break
        pic = find_picture(slug, pictures)
        if pic:     # the picture is what the style looks like: keep the code's exact colours only where the picture shows them
            pal, im = picture_palette(pic)
            cover = {h: share(im, h) for h, _ in pal}
            big = max(cover, key=cover.get)                 # the colour most of the picture is close to
            if share(im, bg) < .6 * cover[big]:
                bg = min(common[:24], key=lambda h: dist(h, big)) if common and min(dist(h, big) for h in common[:24]) < .1 else big
            weak = False
            pool = common[:24] + [h for h, _ in pal]
            ink = max((h for h in pool if dist(h, bg) > .2), key=lambda h: (contrast(h, bg) >= 7, share(im, h, .1) * (contrast(h, bg) >= 4.5), contrast(h, bg)), default=None)
            if not ink or contrast(ink, bg) < 4.5: ink = '#ffffff' if lum(bg) < .3 else '#111111'
            seen = [h for h in pool if sat(h) >= .4 and .2 <= light(h) <= .8 and contrast(h, bg) >= 1.8 and dist(h, bg) > .25 and dist(h, ink) > .25 and share(im, h, .12) >= .004]
            seen.sort(key=lambda h: -(share(im, h, .12) ** .5 * sat(h)))
            if share(im, accent, .12) < .002 or contrast(accent, bg) < 1.8:      # the code's accent isn't in the picture
                v = vivid(pic, bg)
                loose = ([v] if v and dist(v, bg) > .3 else []) + sorted((h for h, _ in pal if sat(h) >= .2 and dist(h, bg) > .3 and dist(h, ink) > .2), key=lambda h: -sat(h))
                plain = sorted((h for h, _ in pal if dist(h, bg) > .3 and dist(h, ink) > .2), key=lambda h: -contrast(h, bg))
                accent = (seen or loose or plain or [accent])[0]
            colors = []
            for h in [accent] + seen + [h for h, _ in pal]:
                if dist(h, bg) > .3 and all(dist(h, c) > .3 for c in colors) and h != ink: colors.append(h)
                if len(colors) >= 5: break
        fam = Counter()
        low = code.lower()
        for name, rx in FONTS:
            for m in re.finditer(r'(?:font-family\s*:|family\s*:|font\s*=|\bfont:\s*["\'`])[^;\n]{0,120}', low):
                if re.search(rx, m.group(0)): fam[name] += 1
        font = fam.most_common(1)[0][0] if fam else 'sans'
        cat = s.get('category_en', '')
        tags = s.get('tags') or {}
        topics = list(tags.get('topics') or [])
        text = ' '.join([s.get('en', ''), s.get('line', ''), ' '.join(s.get('uses') or []), s.get('film', '')]).lower()
        for tp, ws in WORDS.items():
            if tp not in topics and any(re.search(rf'\b{w}\b', text) for w in ws.split()): topics.append(tp)
        dark = lum(bg) < .2
        sk = {'name': s.get('en', slug), 'num': s.get('num', ''), 'category': cat, 'engine': s.get('engine', 'frameai'),
              'topics': topics, 'kind': tags.get('kind'), 'look': tags.get('look'), 'moods': tags.get('moods') or [],
              'uses': s.get('uses') or [], 'line': s.get('line', ''),
              'bg': bg, 'ink': ink, 'accent': accent, 'colors': colors, 'dark': dark,
              'onAccent': '#111111' if lum(accent) > .45 else '#ffffff',
              'font': font, 'texture': TEXTURE.get(cat, 'none'), 'shadow': SHADOW.get(cat, 'none'),
              'motion': MOTION.get(cat, 'snappy'), 'radius': RADIUS.get(cat, 18)}
        if weak: sk['weak'] = True       # colours guessed: picked only when nothing else fits
        if font in ('serif',): sk['quoteFont'] = 'serif'
        if font in ('display', 'mono'): sk['numFont'] = font
        skins[slug] = sk
    json.dump(skins, open(OUT, 'w'), indent=1, ensure_ascii=False)
    print(f'✓ {len(skins)} skins → {OUT}')

def load():
    try: return json.load(open(OUT))
    except FileNotFoundError: sys.exit('✗ no core/edit/skins.json: run python core/edit/skins.py --build in a library with its demos')

def score(sk, words, tags):
    s = 3 * len(set(tags) & set(sk['topics']))
    text = ' '.join([sk['name'], sk['line'], ' '.join(sk['uses'])]).lower()
    s += sum(1 for w in words if len(w) > 3 and re.search(rf'\b{re.escape(w)}', text))
    if sk['engine'] == 'explainer': s += .5     # they come with topic tags and draw flat, which suits B-roll
    if sk.get('weak'): s -= 2
    return s

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('topic', nargs='?'); ap.add_argument('--tags'); ap.add_argument('--show'); ap.add_argument('--build', action='store_true'); ap.add_argument('--pictures', help='(with --build) folders of <slug>.webp/.jpg pictures of the styles, comma-separated: the colours are checked against them')
    ap.add_argument('-n', type=int, default=6)
    a = ap.parse_args()
    if a.build: build([d for d in (a.pictures or '').split(',') if d]); return
    S = load()
    if a.show:
        if a.show not in S: sys.exit(f'✗ no skin {a.show}')
        print(json.dumps({a.show: S[a.show]}, indent=1, ensure_ascii=False)); return
    words = re.findall(r"[\w']+", (a.topic or '').lower())
    tags = [t.strip() for t in (a.tags or '').split(',') if t.strip()]
    for tp, ws in WORDS.items():
        if any(w in ws.split() for w in words) and tp not in tags: tags.append(tp)
    if not words and not tags: sys.exit(__doc__)
    best = sorted(S.items(), key=lambda kv: -score(kv[1], words, tags))[:a.n]
    print(f'topic tags: {", ".join(tags) or "none"}')
    for slug, sk in best:
        print(f'{slug:22} {sk["name"][:26]:26} {"dark" if sk["dark"] else "light":5} bg {sk["bg"]} ink {sk["ink"]} accent {sk["accent"]}  '
              f'{sk["font"]}, {sk["texture"]}, {sk["motion"]}  [{", ".join(sk["topics"][:4])}]  {sk["line"][:70]}')

if __name__ == '__main__': main()
