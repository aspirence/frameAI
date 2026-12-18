"""Mouth shapes from the voice: the loudness of each line, 60 times a second, smoothed and scaled to 0..1
(python3 tools/mouth.py lines.json voices_dir -> voices_dir/mouth.json). The page opens each mouth by it."""
import json, os, sys
import numpy as np, soundfile as sf
lines, d = json.load(open(sys.argv[1], encoding='utf-8')), sys.argv[2]
FPS, out = 60, {'fps': 60}
for L in lines:
    x, sr = sf.read(os.path.join(d, f"{L['id']}.wav"))
    if x.ndim > 1: x = x.mean(1)
    hop = sr // FPS; n = len(x) // hop
    rms = np.array([np.sqrt(np.mean(x[i * hop:(i + 1) * hop] ** 2)) for i in range(n)])
    ref = np.percentile(rms[rms > 0], 92) if np.any(rms > 0) else 1
    v = np.clip(rms / (ref + 1e-9), 0, 1.2) ** .7
    # attack fast, release a little slower: mouths snap open and ease shut
    s = np.zeros_like(v); a = 0
    for i, y in enumerate(v): a = y if y > a else a * .55 + y * .45; s[i] = a
    s[s < .12] = 0
    out[L['id']] = [round(float(min(1, y)), 2) for y in s]
json.dump(out, open(os.path.join(d, 'mouth.json'), 'w'))
print('mouth shapes for', len(lines), 'lines')
