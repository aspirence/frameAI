"""Every word of a raw take, with its time: python core/edit/hear.py <folder> [--lang auto] [--model small] [--prompt "names"]

Reads <folder>/asr.wav (16 kHz mono) and writes <folder>/words.json, in the same form as core/captions/transcribe.py:
  {"lang": "en", "words": [{"w": "How", "t": 0.0, "e": 0.32, "p": 0.98}, …]}
Made for raw takes, where a line is often said twice. Whisper, hearing a long stretch at once, tends to write a repeated line only
once and stretch a word over the other take. So the speech is cut at its pauses (0.45 s or more) and each piece is heard on its own.
After that, anything that still looks skipped (a word lasting over 1.2 s, or speech with no words on it) is heard again by itself.
--lang hi: every piece is heard in Hindi and in English and the surer one is kept (twice the time). core/edit/takes.py runs this."""
import sys, os, json, re, argparse, subprocess

LIB = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_VENV = os.path.join(LIB, '.venv', 'bin', 'python')
if sys.prefix == sys.base_prefix and os.path.isfile(_VENV) and not os.environ.get('FRAMEAI_IN_VENV'):    # run in the library's own Python
    os.environ['FRAMEAI_IN_VENV'] = '1'; os.execv(_VENV, [_VENV, os.path.abspath(__file__)] + sys.argv[1:])
SR = 16000

def model(name):
    try: from faster_whisper import WhisperModel
    except ImportError: sys.exit('✗ faster-whisper is not installed: from the library root run  sh plugin/skills/frameai/scripts/setup.sh deps captions')
    own = os.path.join(LIB, 'core', 'captions', 'models', f'whisper-{name}')
    if name in ('small', 'large-v3-turbo'):
        if os.path.isfile(os.path.join(own, 'model.bin')): return WhisperModel(own, device='cpu', compute_type='int8')
        try: return WhisperModel(name, device='cpu', compute_type='int8', local_files_only=True)
        except Exception: pass
        print(f'↓ the speech model ({"480 MB" if name == "small" else "1.6 GB"}), once …', flush=True)
        if subprocess.run(['sh', os.path.join(LIB, 'tools', 'fetch.sh'), f'whisper-{name}']).returncode == 0:
            return WhisperModel(own, device='cpu', compute_type='int8')
        sys.exit(f'✗ could not download the speech model: run  sh tools/fetch.sh whisper-{name}  and see what it says')
    return WhisperModel(name, device='cpu', compute_type='int8')

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('folder'); ap.add_argument('--lang', default='auto'); ap.add_argument('--model', default=os.environ.get('WHISPER_MODEL', 'small'))
    ap.add_argument('--prompt', default=None)
    a = ap.parse_args()
    D = os.path.abspath(a.folder); wav = os.path.join(D, 'asr.wav')
    if not os.path.isfile(wav): sys.exit(f'✗ no {wav}')
    from faster_whisper import decode_audio
    from faster_whisper.vad import get_speech_timestamps, VadOptions
    import numpy as np
    m = model(a.model)
    audio = decode_audio(wav, sampling_rate=SR)
    lang = None if a.lang == 'auto' else a.lang
    if not lang:
        lang, prob, _ = m.detect_language(audio[:30 * SR])
        print(f'language: {lang} ({prob:.0%} sure); if that is wrong, run again with --lang', flush=True)
    langs = [x for x in lang.split(',') if x]
    if langs == ['hi']: langs = ['hi', 'en']

    def hear(x, l):
        segs, _ = m.transcribe(x, language=l, word_timestamps=True, condition_on_previous_text=False,
                               initial_prompt=a.prompt, beam_size=5, vad_filter=False)
        ws = [w for s in segs for w in (s.words or []) if w.word.strip()]
        sure = sum(w.probability * len(w.word) for w in ws) / max(1, sum(len(w.word) for w in ws))
        return ws, sure

    def piece(s0, s1):
        """the words of audio[s0:s1] (samples), heard in each language, the surer kept"""
        x = audio[s0:s1]
        if len(x) < SR * .2: return [], None
        best = max(((l, *hear(x, l)) for l in langs), key=lambda h: h[2])
        out = []
        for w in best[1]:
            t = w.word.strip()
            if out and not w.word.startswith(' ') and (not t[0].isalnum() or not out[-1]['w'][-1].isalnum()):
                out[-1]['w'] += t; out[-1]['e'] = round(s0 / SR + w.end, 3); out[-1]['p'] = min(out[-1]['p'], round(w.probability, 2)); continue
            out.append({'w': t, 't': round(s0 / SR + w.start, 3), 'e': round(s0 / SR + w.end, 3), 'p': round(w.probability, 2)})
        return out, best[0]

    chunks = get_speech_timestamps(audio, VadOptions(min_silence_duration_ms=450, speech_pad_ms=80, max_speech_duration_s=12))
    words, used = [], set()
    for k, c in enumerate(chunks):
        ws, l = piece(c['start'], c['end'])
        words += ws; used.add(l)
        if k % 10 == 9: print(f'  heard {k + 1}/{len(chunks)} pieces', flush=True)

    # loudness every 10 ms, to find speech no word covers
    hop = SR // 100; n = len(audio) // hop
    db = 20 * np.log10(np.sqrt((audio[:n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12) + 1e-9)
    thr = max(np.percentile(db, 10) + 6, np.percentile(db, 90) - 24)
    def loud_between(t0, t1):
        i0, i1 = max(0, int(t0 * 100)), min(n, int(t1 * 100))
        return float((db[i0:i1] > thr).sum()) / 100 if i1 > i0 else 0
    again = []
    for i, w in enumerate(words):
        if w['e'] - w['t'] > max(1.2, .1 * len(w['w']) + .6): again.append((w['t'] - .05, w['e'] + .05))
    edges = [0.0] + [x for w in words for x in (w['t'], w['e'])] + [len(audio) / SR]
    for t0, t1 in zip(edges[0::2], edges[1::2]):
        if t1 - t0 > .5 and loud_between(t0 + .08, t1 - .08) >= .45 and any(c['start'] / SR < t1 and c['end'] / SR > t0 for c in chunks):
            again.append((t0, t1))
    for t0, t1 in again:
        ws, l = piece(int(max(0, t0) * SR), int(min(len(audio) / SR, t1) * SR))
        inside = [w for w in words if w['t'] < t1 and w['e'] > t0]
        if len(ws) > len(inside):   # it heard more there: take that
            words = sorted([w for w in words if w not in inside] + ws, key=lambda w: w['t'])
            print(f'  heard {t0:.1f}–{t1:.1f} s again: {" ".join(w["w"] for w in ws)}', flush=True)
    for x, y in zip(words, words[1:]):
        if x['e'] > y['t']: x['e'] = y['t']
    json.dump({'lang': ','.join(sorted(u for u in used if u)) or ','.join(langs), 'model': a.model, 'words': words},
              open(os.path.join(D, 'words.json'), 'w'), ensure_ascii=False, indent=0)
    unsure = sum(1 for w in words if w['p'] < .5)
    print(f'✓ {len(words)} words ({unsure} unsure) in {len(chunks)} pieces → {os.path.join(D, "words.json")}')

if __name__ == '__main__': main()
