"""Gives each character its own register: shifts every voice line up by its cast member's "pitch" (semitones) with
ffmpeg's rubberband (length unchanged), in place. python3 tools/pitch.py lines.json voices_dir"""
import json, os, subprocess, sys
lines, d = json.load(open(sys.argv[1], encoding='utf-8')), sys.argv[2]
for L in lines:
    st = float(L.get('pitch', 0))
    if not st: continue
    f = os.path.join(d, f"{L['id']}.wav"); tmp = f + '.tmp.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f, '-af', f'rubberband=pitch={2 ** (st / 12):.5f}:transients=crisp:formant=shifted', '-ar', '24000', tmp], check=True)
    os.replace(tmp, f)
print('pitched', sum(1 for L in lines if L.get('pitch')), 'lines')
