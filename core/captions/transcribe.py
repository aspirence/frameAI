"""What is said, word by word, with times: python core/captions/transcribe.py <project> [--lang auto|en|hi|…] [--model small] [--prompt "names"]
                                        python core/captions/transcribe.py <project> --fix <t0> <t1> "what was said"

Reads <project>/asr.wav (prep.py writes it) and writes <project>/words.json:
  {"lang": "en", "words": [{"w": "How", "t": 0.0, "e": 0.32, "p": 0.98}, …]}   t / e = start / end in seconds, p = how sure Whisper is
and prints the transcript piece by piece with times; words Whisper was unsure of are in [brackets], and a piece where it got
stuck repeating itself is marked CHECK. The speech is cut at its pauses and each piece transcribed on its own, which keeps a
mistake in one piece from running on into the next.
--lang    the language spoken (default auto: the first 30 s decide). Hindi and Hinglish: --lang hi, which hears every piece both in
          Hindi and in English and keeps the surer one (twice the time); several languages: --lang hi,en,mr. Hindi comes out in
          Devanagari; for captions in Roman Hinglish, rewrite the words in edit.json (their times stay).
--model   Whisper model (faster-whisper): small (default, 480 MB, good for English), large-v3-turbo (1.6 GB, much better for Hindi,
          Hinglish and names; slower: about 1.5x the video's length on a laptop, twice that with --lang hi), or a folder with a
          faster-whisper model. The first run downloads it (tools/fetch.sh whisper-small / whisper-large-v3-turbo).
--prompt  names, brands and words it must spell your way ("frameAI, InShot, Mumbai"): Whisper leans towards them.
--fix     replaces the words between t0 and t1 seconds with the text you give (the user's own words for a stretch Whisper got
          wrong), spreading their times over the speech there. No model needed. Then run plan.py --force again, or edit the cards."""
import sys, os, json, re

args = sys.argv[1:]
if '--fix' in args:
    i = args.index('--fix')
    try: P, t0, t1, text = os.path.abspath(args[0]), float(args[i + 1]), float(args[i + 2]), args[i + 3]
    except (IndexError, ValueError): sys.exit('usage: transcribe.py <project> --fix <t0> <t1> "what was said"')
    D = json.load(open(os.path.join(P, 'words.json'))); ws = D['words']
    inside = [w for w in ws if w['t'] < t1 and w['e'] > t0]
    a, b = (inside[0]['t'], inside[-1]['e']) if inside else (t0, t1)
    new = text.split()
    if not new: sys.exit('✗ give the words that were said')
    # each word gets time in proportion to its letters (a longer word takes longer to say)
    total = sum(len(w) + 1 for w in new); at, out = a, []
    for w in new:
        d = (b - a) * (len(w) + 1) / total; out.append({'w': w, 't': round(at, 3), 'e': round(at + d * .92, 3), 'p': 1.0}); at += d
    keep = [w for w in ws if not (w['t'] < t1 and w['e'] > t0)]
    D['words'] = sorted(keep + out, key=lambda w: w['t'])
    json.dump(D, open(os.path.join(P, 'words.json'), 'w'), ensure_ascii=False, indent=0)
    print(f'✓ {len(inside)} words between {a:.2f} and {b:.2f} s replaced by {len(out)}: {text}'); sys.exit(0)

import argparse
ap = argparse.ArgumentParser()
ap.add_argument('project'); ap.add_argument('--lang', default='auto'); ap.add_argument('--model', default=os.environ.get('WHISPER_MODEL', 'small'))
ap.add_argument('--prompt', default=None)
a = ap.parse_args()
P = os.path.abspath(a.project); wav = os.path.join(P, 'asr.wav')
src = json.load(open(os.path.join(P, 'source.json')))
if not src.get('audio'): sys.exit('✗ the video has no sound, so there is nothing to caption. Write the captions in edit.json yourself.')
if not os.path.isfile(wav): sys.exit(f'✗ no {wav}: run prep.py first')
try:
    from faster_whisper import WhisperModel, decode_audio
    from faster_whisper.vad import get_speech_timestamps, VadOptions
except ImportError:
    sys.exit('✗ faster-whisper is not installed: from the library root run  sh plugin/skills/frameai/scripts/setup.sh deps captions')
LIB = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
def load(name):
    """small and large-v3-turbo: the library's own copy (tools/fetch.sh puts it there, from frameAI's GitHub release or else
    Hugging Face), or one already in the Hugging Face cache. Any other name or a folder: as faster-whisper finds it."""
    own = os.path.join(LIB, 'core', 'captions', 'models', f'whisper-{name}')
    if name in ('small', 'large-v3-turbo'):
        if os.path.isfile(os.path.join(own, 'model.bin')): return WhisperModel(own, device='cpu', compute_type='int8')
        try: return WhisperModel(name, device='cpu', compute_type='int8', local_files_only=True)
        except Exception: pass
        print(f'↓ the speech model ({"480 MB" if name == "small" else "1.6 GB"}), once …', flush=True)
        import subprocess
        if subprocess.run(['sh', os.path.join(LIB, 'tools', 'fetch.sh'), f'whisper-{name}']).returncode == 0:
            return WhisperModel(own, device='cpu', compute_type='int8')
        sys.exit(f'✗ could not download the speech model: run  sh tools/fetch.sh whisper-{name}  and see what it says')
    return WhisperModel(name, device='cpu', compute_type='int8')
try:
    m = load(a.model)
except Exception as e:
    sys.exit(f'✗ could not load the Whisper model "{a.model}": {str(e).splitlines()[0][:200]}\n'
             '  Use small or large-v3-turbo (the library downloads those), or pass --model <a folder with a faster-whisper model>.')
SR = 16000
audio = decode_audio(wav, sampling_rate=SR)
lang = None if a.lang == 'auto' else a.lang
if not lang:
    lang, prob, _ = m.detect_language(audio[:30 * SR])
    print(f'language: {lang} ({prob:.0%} sure); if that is wrong, run again with --lang', flush=True)
# Hindi speakers switch to English and back: then the speech is cut at its pauses and each piece heard both ways, keeping the one
# Whisper is surer of. One language: the whole recording in one pass, which keeps the sense of a sentence across its pauses.
langs = [x for x in lang.split(',') if x]
if langs == ['hi']: langs = ['hi', 'en']
said = ''   # what came before: Whisper hears a piece better knowing what led up to it
def hear(chunk, l):
    prompt = ' '.join(x for x in (a.prompt, said[-220:]) if x) or None
    segs, _ = m.transcribe(chunk, language=l, word_timestamps=True, condition_on_previous_text=False,
                           initial_prompt=prompt, beam_size=5, vad_filter=False)
    ws = [w for s in segs for w in (s.words or []) if w.word.strip()]
    sure = sum(w.probability * len(w.word) for w in ws) / max(1, sum(len(w.word) for w in ws))
    return ws, sure
if len(langs) == 1:
    segs, _ = m.transcribe(audio, language=langs[0], word_timestamps=True, vad_filter=True, vad_parameters={'min_silence_duration_ms': 300},
                           condition_on_previous_text=False, initial_prompt=a.prompt, beam_size=5)
    pieces = [(s.start, s.end, langs[0], [w for w in (s.words or []) if w.word.strip()], 0.0) for s in segs]
else:
    def heard():
        global said
        for c in get_speech_timestamps(audio, VadOptions(min_silence_duration_ms=180, speech_pad_ms=60, max_speech_duration_s=8)):
            best = max(((l, *hear(audio[c['start']:c['end']], l)) for l in langs), key=lambda h: h[2])
            said += ' ' + ' '.join(w.word.strip() for w in best[1])
            yield c['start'] / SR, c['end'] / SR, best[0], best[1], c['start'] / SR
    pieces = heard()
words, lines, stuck = [], [], []
for p0, p1, l_, ws_, off in pieces:
    start = len(words)
    for w in ws_:
        t = w.word.strip()
        # a piece without its own leading space belongs to the word before it: "captions" ".ai", "auto" "-generate", "8" ".50"
        if len(words) > start and not w.word.startswith(' ') and (not t[0].isalnum() or not words[-1]['w'][-1].isalnum()):
            x = words[-1]; x['w'] += t; x['e'] = round(off + w.end, 3); x['p'] = min(x['p'], round(w.probability, 2)); continue
        words.append({'w': t, 't': round(off + w.start, 3), 'e': round(off + w.end, 3), 'p': round(w.probability, 2)})
    # stuck: the same word over and over. Keep two, mark them unsure, and say so
    mine, i = words[start:], 0
    while i < len(mine):
        j = i
        while j + 1 < len(mine) and re.sub(r'\W', '', mine[j + 1]['w'].lower()) == re.sub(r'\W', '', mine[i]['w'].lower()): j += 1
        if j - i >= 3:
            for x in mine[i:j + 1]: x['p'] = 0
            stuck.append((mine[i]['t'], mine[j]['e'])); del mine[i + 2:j + 1]
        i += 1
    words[start:] = mine
    if mine:
        flag = '  ← CHECK: Whisper got stuck here' if any(x['p'] == 0 for x in mine) else ''
        lines.append(f'{p0:6.2f}–{p1:6.2f}  ' + (f'({l_}) ' if len(langs) > 1 else '') +
                     ' '.join(x['w'] if x['p'] >= .5 else f'[{x["w"]}]' for x in mine) + flag)
for x, y in zip(words, words[1:]):   # Whisper's word ends can overlap the next word's start a little
    if x['e'] > y['t']: x['e'] = y['t']
json.dump({'lang': ','.join(langs), 'model': a.model, 'words': words}, open(os.path.join(P, 'words.json'), 'w'), ensure_ascii=False, indent=0)
print('\n'.join(lines))
unsure = sum(1 for w in words if w['p'] < .5)
print(f'✓ {len(words)} words ({unsure} unsure), language {",".join(langs)} → {os.path.join(P, "words.json")}')
if stuck: print('! Whisper got stuck repeating itself at ' + ', '.join(f'{x:.1f}–{y:.1f} s' for x, y in stuck) +
               ': ask the user what they said there and put it in with --fix')
