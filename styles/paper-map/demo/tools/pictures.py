"""The demo's old engravings (SOURCES.jsonl) -> pictures/<name>.jpg, from Wikimedia Commons. They are kept in git
(a Claude chat can't reach Commons), so this is only for a picture that is missing or for new lines in SOURCES.jsonl."""
import io, json, os, time, urllib.error, urllib.parse, urllib.request
from PIL import Image
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def get(u):   # Commons asks for a pause (429) when files come too fast: wait as long as it says, then try again
    for wait in (30, 90, 180, 0):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'frameai-demo-tools/1.0'}), timeout=120).read()
        except urllib.error.HTTPError as e:
            if e.code != 429 or not wait: raise
            h = e.headers.get('Retry-After', ''); time.sleep(max(wait, int(h) if h.isdigit() else 0))
os.makedirs(os.path.join(HERE, 'pictures'), exist_ok=True)
for s in map(json.loads, open(os.path.join(HERE, 'SOURCES.jsonl'), encoding='utf-8')):
    out = os.path.join(HERE, 'pictures', s['name'] + '.jpg')
    if os.path.exists(out): continue
    q = dict(action='query', format='json', titles='File:' + s['title'], prop='imageinfo', iiprop='url')
    page = next(iter(json.loads(get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(q)))['query']['pages'].values()))
    im = Image.open(io.BytesIO(get(page['imageinfo'][0]['url']))).convert('L'); im.thumbnail((s['width'], 9999), Image.LANCZOS); im.save(out, quality=68, optimize=True); print(s['name'], im.size)
