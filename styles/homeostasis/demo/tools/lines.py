"""content.json -> lines.json for the voice: one line per beat, in the speaker's voice (python3 tools/lines.py content.json lines.json)
A beat with "who": "all" gives one line per name in its "lines", all saying the same words at the same moment."""
import json, sys
c = json.load(open(sys.argv[1], encoding='utf-8')); out = []
def line(i, who, text):
    cast = c['cast'][who]
    return {'id': i, 'text': text, 'voice': cast['voice'], 'speed': cast.get('speed', 1.0), 'who': who, 'pitch': cast.get('pitch', 0)}
for si, s in enumerate(c['shots']):
    for bi, b in enumerate(s.get('beats', [])):
        i = f's{si:02d}b{bi}'
        if b['who'] == 'all': out += [line(f'{i}_{w}', w, b['say']) for w in b['lines']]
        else: out.append(line(i, b['who'], b['say']))
json.dump(out, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(out), 'lines ->', sys.argv[2])
