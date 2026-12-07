"""A page of a real PDF as a picture, with the boxes of the words to mark: python tools/doc.py
Reads DOCS below. Saves photos/<name>.jpg and assets/docs.json: {name: {w, h, marks: {key: [x0, y0, x1, y1]}}} in the picture's pixels.
Needs pypdfium2 (pip install pypdfium2, or: uv run --with pypdfium2 --with pillow python tools/doc.py)."""
import json, os, sys, urllib.request

try: import pypdfium2 as pdfium
except ImportError: sys.exit('doc.py: pypdfium2 is missing: pip install pypdfium2 (or uv run --with pypdfium2 --with pillow python tools/doc.py)')

DEMO = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); DPI = 330
# The Supreme Court of India's order of 14 March 2023, Union of India v. Union Carbide Corporation, curative petitions 345-347 of 2010.
# Court orders may be reproduced in India (Copyright Act 1957, section 52(1)(q)).
ORDER = 'https://www.scobserver.in/wp-content/uploads/2022/10/UOI-v.-UCC-Judgement.pdf'
# name: url, page (from 1), and the text to mark: key → (the words, which occurrence on the page, from 0, and how many of its letters to mark if not all)
DOCS = {
    'order7': {'url': ORDER, 'page': 7, 'marks': {'2660': ('2660', 0), 'died': ('persons died', 0), '3000': ('3000 fatal', 0, 4)}},
    # not shown in the film: its run checks the last two figures of the count against the order
    'order15': {'url': ORDER, 'page': 15, 'marks': {'death': ('Death', 0), '3000': ('3000', 0), '5295': ('5295', 0), '5479': ('5,479', 0)}},
}
os.makedirs(os.path.join(DEMO, 'raw'), exist_ok=True); os.makedirs(os.path.join(DEMO, 'photos'), exist_ok=True); out = {}
for name, d in DOCS.items():
    f = os.path.join(DEMO, 'raw', os.path.basename(d['url']))
    if not os.path.exists(f):
        req = urllib.request.Request(d['url'], headers={'User-Agent': 'Mozilla/5.0 (frameai)'})
        open(f, 'wb').write(urllib.request.urlopen(req, timeout=90).read())
    page = pdfium.PdfDocument(f)[d['page'] - 1]; W, H = page.get_size(); k = DPI / 72
    im = page.render(scale=k).to_pil().convert('RGB'); im.save(os.path.join(DEMO, 'photos', name + '.jpg'), quality=92)
    tp = page.get_textpage(); marks = {}
    for key, (words, nth, *n) in d['marks'].items():
        s = tp.search(words, match_case=True); hit = None
        for _ in range(nth + 1): hit = s.get_next()
        if not hit: sys.exit(f'doc.py: "{words}" is not on page {d["page"]} of {os.path.basename(f)}: the document has changed, check it before using the film')
        b = [tp.get_charbox(i) for i in range(hit[0], hit[0] + (n[0] if n else hit[1])) if tp.get_text_range(i, 1).strip()]
        marks[key] = [round(min(c[0] for c in b) * k), round((H - max(c[3] for c in b)) * k), round(max(c[2] for c in b) * k), round((H - min(c[1] for c in b)) * k)]
    out[name] = {'w': im.width, 'h': im.height, 'marks': marks}; print(name, out[name])
json.dump(out, open(os.path.join(DEMO, 'assets', 'docs.json'), 'w'), indent=1)
