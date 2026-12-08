"""The film's map -> assets/map.json: coastlines, and the countries the film paints. Natural Earth (public domain), fetched from GitHub.
    python tools/map.py --view W S E N --paint name=Country[+Country...] ...
    python tools/map.py --view -112 -62 179 80 --paint england=England+Wales portugal=Portugal        (the demo's)
--view is the part of the world the map keeps, in degrees. Keep it wider than the film's widest shot: its edge is a cut, not a coast.
No borders are drawn, only coasts, so a map can tell a story from any century. A painted country has the shape it has today: paint one
only when that is true to the story. India, Pakistan and China come from Natural Earth's India view (the Government of India's map):
the usual files leave out parts of Jammu & Kashmir, Ladakh and Arunachal Pradesh, which is an offence to publish in India."""
import argparse, json, math, os, sys, urllib.request
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); RAW = os.path.join(HERE, 'raw')
BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
INDIA_VIEW = {'India', 'Pakistan', 'China'}


def ne(name):
    p = os.path.join(RAW, name + '.geojson')
    if not os.path.exists(p): os.makedirs(RAW, exist_ok=True); urllib.request.urlretrieve(BASE + name + '.geojson', p + '.part'); os.replace(p + '.part', p)
    return json.load(open(p, encoding='utf-8'))['features']


def merc(lon, lat): return lon, -math.degrees(math.log(math.tan(math.pi / 4 + math.radians(max(-84, min(84, lat))) / 2)))   # y grows downwards, as on a canvas
def polys(f): g = f['geometry']; return g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]


def clip(ring, box):   # Sutherland-Hodgman, one side at a time
    for ax, lim, keep in ((0, box[0], 1), (0, box[2], -1), (1, box[1], 1), (1, box[3], -1)):
        out, inn = [], lambda p: (p[ax] - lim) * keep >= 0
        for i, b in enumerate(ring):
            a = ring[i - 1]
            if inn(a) != inn(b): k = (lim - a[ax]) / (b[ax] - a[ax]); out.append((a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k))
            if inn(b): out.append(b)
        ring = out
        if not ring: return []
    return ring


def thin(pts, tol):    # Douglas-Peucker
    keep, todo = {0, len(pts) - 1}, [(0, len(pts) - 1)]
    while todo:
        i, j = todo.pop(); (x0, y0), (x1, y1) = pts[i], pts[j]; L = math.hypot(x1 - x0, y1 - y0); far, at = tol, None
        for k in range(i + 1, j):
            x, y = pts[k]; d = abs((x1 - x0) * (y0 - y) - (x0 - x) * (y1 - y0)) / L if L > 1e-9 else math.hypot(x - x0, y - y0)
            if d > far: far, at = d, k
        if at: keep.add(at); todo += [(i, at), (at, j)]
    return [pts[k] for k in sorted(keep)]


def rings(features, box, tol, least=0.):
    out = []
    for f in features:
        for poly in polys(f):
            for r in poly:
                p = clip([merc(*q[:2]) for q in r[:-1]], box)
                if len(p) < 3: continue
                if max(a[0] for a in p) - min(a[0] for a in p) + max(a[1] for a in p) - min(a[1] for a in p) < least: continue
                half = len(p) // 2; p = thin(p[:half + 1], tol)[:-1] + thin(p[half:] + p[:1], tol)[:-1]
                if len(p) > 2: out.append([round(v * 100) for q in p for v in q])
    return out


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--view', nargs=4, type=float, required=True, metavar=('W', 'S', 'E', 'N')); ap.add_argument('--paint', nargs='*', default=[]); ap.add_argument('--out', default=os.path.join(HERE, 'assets', 'map.json'))
    a = ap.parse_args(); w, s, e, n = a.view; box = (*merc(w, n), *merc(e, s)); land = ne('ne_50m_land'); paint = {}
    for item in a.paint:
        key, _, names = item.partition('='); found = []
        for name in names.split('+'):
            src = 'ne_10m_admin_0_countries_ind' if name in INDIA_VIEW else 'ne_50m_admin_0_map_units'
            hit = [f for f in ne(src) if name in (f['properties'].get('NAME'), f['properties'].get('GEOUNIT'), f['properties'].get('ADMIN') if name in INDIA_VIEW else None)]
            if not hit: sys.exit(f'no country called {name!r} in {src}')
            found += hit
        paint[key] = rings(found, box, .01)
    # three levels of detail: the film draws the coarsest one whose corners can't be seen at that zoom
    data = {'view': a.view, 'box': [round(v * 100) for v in box], 'land': [{'tol': t, 'rings': rings(land, box, t, m)} for t, m in ((.22, .8), (.05, .2), (0, 0))], 'paint': paint}
    os.makedirs(os.path.dirname(a.out), exist_ok=True); json.dump(data, open(a.out, 'w'), separators=(',', ':'))
    print(a.out, os.path.getsize(a.out) // 1024, 'KB; points', [sum(len(r) // 2 for r in l['rings']) for l in data['land']], 'painted', {k: sum(len(r) // 2 for r in v) for k, v in paint.items()})
