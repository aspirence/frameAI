"""Free-licence photos from Wikimedia Commons: python tools/photos.py
Reads PHOTOS below, saves each one to photos/<name>.jpg (at most 2400 px wide) and writes ../SOURCES.jsonl: title, author, licence, page.
Stops if a file's licence isn't on the allowed list. Photos already there are kept; FORCE=1 fetches them again."""
import html, json, os, re, sys, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__)); DEMO = os.path.dirname(HERE); OUT = os.path.join(DEMO, 'photos')
UA = {'User-Agent': 'frameai/1.0 (https://github.com/aspirence/frameAI)'}
ALLOWED = re.compile(r'^(public domain|cc0|cc by(-sa)? \d\.\d|godl-india)', re.I)
# name: the Commons file. Share-alike photos (CC BY-SA) make the finished film share-alike too: leave them out of a customer's film
# unless the customer agrees
PHOTOS = {
    'factory1985': 'File:Union Carbide pesticide factory, Bhopal, India, 1985.jpg',
    'tank610': 'File:Bhopal Plant 7.JPG',
    'statue': 'File:Ruth Waterman Memorial Statue of the Bhopal disaster in 1985.jpg',
}


def get(url):
    for k in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()
        except Exception as e:
            if k == 4: sys.exit(f'photos.py: could not fetch {url}\n  {e}')
            time.sleep(4 * (k + 1))


text = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', s or ''))).strip()
os.makedirs(OUT, exist_ok=True); rows = []
for name, title in PHOTOS.items():
    q = urllib.parse.urlencode({'action': 'query', 'format': 'json', 'titles': title, 'prop': 'imageinfo', 'iiprop': 'url|size|extmetadata', 'iiurlwidth': 2400})
    p = next(iter(json.loads(get('https://commons.wikimedia.org/w/api.php?' + q))['query']['pages'].values()))
    if 'imageinfo' not in p: sys.exit(f'photos.py: {title} is not on Commons')
    i = p['imageinfo'][0]; m = {k: text(v.get('value', '')) if isinstance(v.get('value'), str) else v.get('value') for k, v in i['extmetadata'].items()}
    lic = m.get('LicenseShortName', '')
    if not ALLOWED.match(lic): sys.exit(f'photos.py: {title} is "{lic}", not a licence this film may use')
    f = os.path.join(OUT, name + '.jpg')
    if os.environ.get('FORCE') or not (os.path.exists(f) and os.path.getsize(f)):
        open(f, 'wb').write(get(i['url'] if i['width'] <= 2400 else i['thumburl'])); time.sleep(1)
    rows.append({'name': name, 'title': p['title'], 'author': m.get('Artist', ''), 'licence': lic, 'licence_url': m.get('LicenseUrl', ''), 'date': m.get('DateTimeOriginal', ''), 'page': i['descriptionurl']})
    print(f"{name}: {lic}, {m.get('Artist', '')}, {i['width']}x{i['height']}")
open(os.path.join(DEMO, 'SOURCES.jsonl'), 'w', encoding='utf-8').write(''.join(json.dumps(r, ensure_ascii=False) + '\n' for r in rows))
