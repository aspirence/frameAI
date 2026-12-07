"""India and its neighbours for the map template: python tools/map.py [state ...]   (default: Madhya Pradesh)
Writes assets/india.json: rings in km on a Lambert equal-area plane centred on India, y pointing down, and each place's point.

The country outlines come from Natural Earth's India view (public domain): the border as India's government draws it, with all of
Jammu & Kashmir, Ladakh (Aksai Chin and Gilgit-Baltistan included) and Arunachal Pradesh in India. Natural Earth's ordinary files and
world-atlas draw the lines of control instead; publishing that map is an offence in India. Never swap them in. The places in MUST are
checked on every run, and main.js checks them again before it draws.
State lines: only the states named on the command line. The ordinary files' Jammu & Kashmir and Ladakh stop at the lines of control, so those two are refused."""
import json, math, os, sys, urllib.request

DEMO = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); RAW = os.path.join(DEMO, 'raw')
NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
MUST = {'Srinagar': (74.80, 34.08), 'Leh': (77.58, 34.16), 'Muzaffarabad': (73.47, 34.37), 'Gilgit': (74.31, 35.92), 'Siachen': (77.10, 35.42),
        'Aksai Chin': (79.50, 35.20), 'Shaksgam': (76.60, 36.05), 'Tawang': (91.87, 27.59), 'Itanagar': (93.61, 27.08), 'Port Blair': (92.73, 11.65)}
PLACES = {'bhopal': (77.4126, 23.2599), 'delhi': (77.2090, 28.6139), 'mumbai': (72.8777, 19.0760), 'kolkata': (88.3639, 22.5726), 'chennai': (80.2707, 13.0827)}
WIN = (55, 0, 106, 44)          # lon/lat window drawn around India
L0, P0 = math.radians(80), math.radians(22)


def load(name):
    f = os.path.join(RAW, name + '.geojson'); os.makedirs(RAW, exist_ok=True)
    if not os.path.exists(f):
        print('fetching', name); data = urllib.request.urlopen(NE + name + '.geojson', timeout=180).read(); open(f, 'wb').write(data)
    return json.load(open(f, encoding='utf-8'))['features']


def laea(lon, lat):
    l, p = math.radians(lon), math.radians(lat)
    k = math.sqrt(2 / (1 + math.sin(P0) * math.sin(p) + math.cos(P0) * math.cos(p) * math.cos(l - L0)))
    return (6371 * k * math.cos(p) * math.sin(l - L0), -6371 * k * (math.cos(P0) * math.sin(p) - math.sin(P0) * math.cos(p) * math.cos(l - L0)))


def rings(g): return [r for poly in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']) for r in poly]


def inside(x, y, rs):           # even-odd, so holes count
    c = False
    for r in rs:
        j = len(r) - 1
        for i in range(len(r)):
            (xi, yi), (xj, yj) = r[i][:2], r[j][:2]
            if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: c = not c
            j = i
    return c


def thin(pts, tol):             # Douglas-Peucker, in km
    keep = [False] * len(pts); keep[0] = keep[-1] = True; st = [(0, len(pts) - 1)]
    while st:
        a, b = st.pop(); (ax, ay), (bx, by) = pts[a], pts[b]; dx, dy = bx - ax, by - ay; n = math.hypot(dx, dy); m, mi = 0, 0
        for i in range(a + 1, b):
            px, py = pts[i]; d = abs(dy * (px - ax) - dx * (py - ay)) / n if n > 1e-9 else math.hypot(px - ax, py - ay)
            if d > m: m, mi = d, i
        if m > tol: keep[mi] = True; st += [(a, mi), (mi, b)]
    return [p for p, k in zip(pts, keep) if k]


def project(rs, tol, small):
    out = []
    for r in rs:
        if not any(WIN[0] <= x <= WIN[2] and WIN[1] <= y <= WIN[3] for x, y, *_ in r): continue
        p = [laea(min(max(x, WIN[0] - 4), WIN[2] + 4), min(max(y, WIN[1] - 4), WIN[3] + 4)) for x, y, *_ in r]
        xs, ys = [a for a, _ in p], [b for _, b in p]; size = max(max(xs) - min(xs), max(ys) - min(ys))
        if size < small: continue
        e = min(tol, size / 12); q = thin(p[:len(p) // 2 + 1], e)[:-1] + thin(p[len(p) // 2:], e)   # a closed ring in two halves: its ends coincide
        if len(q) > 3: out.append([[round(a, 1), round(b, 1)] for a, b in q])
    return out


world = load('ne_10m_admin_0_countries_ind'); ind = next(f for f in world if f['properties']['ADMIN'] == 'India')
bad = [n for n, (x, y) in MUST.items() if not inside(x, y, rings(ind['geometry']))]
if bad: sys.exit(f'map.py: {", ".join(bad)} fall outside India in this border data: wrong file, nothing written')
want = sys.argv[1:] or ['Madhya Pradesh']
if set(want) & {'Jammu and Kashmir', 'Ladakh'}: sys.exit("map.py: Natural Earth's Jammu and Kashmir / Ladakh stop at the lines of control: don't draw them as states")
states = {f['properties']['name']: f for f in load('ne_10m_admin_1_states_provinces') if f['properties'].get('admin') == 'India'}
miss = [s for s in want if s not in states]
if miss: sys.exit(f'map.py: no state called {", ".join(miss)}. There are: {", ".join(sorted(states))}')
d = {'source': 'Natural Earth 1:10m, India view (public domain)', 'india': project(rings(ind['geometry']), 1.2, 0),
     'land': [r for f in world if f is not ind for r in project(rings(f['geometry']), 3, 25)],
     'states': {s: project(rings(states[s]['geometry']), 1.2, 6) for s in want},
     'places': {k: [round(v, 1) for v in laea(*p)] for k, p in PLACES.items()}, 'must': {k: [round(v, 1) for v in laea(*p)] for k, p in MUST.items()}}
bad = [n for n, (x, y) in d['must'].items() if not inside(x, y, d['india'])]
if bad: sys.exit(f'map.py: {", ".join(bad)} fall outside India after simplifying: nothing written')
f = os.path.join(DEMO, 'assets', 'india.json'); json.dump(d, open(f, 'w'), separators=(',', ':'))
print(f'india.json: {os.path.getsize(f) // 1024} KB, {len(d["india"])} rings for India, {len(d["land"])} for other land; all {len(MUST)} check places are in India')
