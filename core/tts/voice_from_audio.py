"""A voice from audio made somewhere else: a connector in a Claude chat (frameAI's Hindi voice, ElevenLabs), a website, or a recording.
  python core/tts/voice_from_audio.py --check                              can ElevenLabs be reached from here? Run it before a voice is made
  python core/tts/voice_from_audio.py --text lines.json                    the narration to have spoken, each line its own paragraph
  python core/tts/voice_from_audio.py lines.json out_dir narration.mp3     one file with the whole narration: cut into the lines
  python core/tts/voice_from_audio.py lines.json out_dir a.mp3 b.mp3 ...   one file per line, in the order of lines.json
  python core/tts/voice_from_audio.py lines.json out_dir <saved answer>    frameAI's Hindi voice: what frameai_hindi_voice answered
lines.json is the file tts.py reads; a line's "say", when given, is what's spoken.
The audio can be a link instead of a file (in quotes: "https://elevenlabsusercontent.com/..."). It's downloaded to out_dir/.takes first.
--check costs nothing and, like --text, needs no packages. A Claude chat's sandbox usually can't download ElevenLabs' audio until the
  user allows it in Claude's settings, and a voice made before that is paid for all the same. It prints the setting.
A saved answer: the frameAI connector's frameai_hindi_voice sends the audio inside its answer, and Claude saves that as a file in the
  sandbox because it's so long. Give that file here as it is (several, if it took several calls); don't read or print it. Claude Code's
  message about it says "Error" and to read the whole file: nothing went wrong, and don't. The other lines' audio
  comes from the earlier answers, kept in out_dir/.takes, so a changed line can be made on its own.
One file: the lines spoken in order, each as its own paragraph (what --text prints), so that there's a pause between them. A cut goes in
  the pause that best fits where the line should end, judged by its length; a longer pause counts for more. Where two lines run together
  with no pause, the cut goes at the quietest moment near that point, and the script says so.
Any format ffmpeg reads (mp3, wav, m4a, ogg, flac). ffmpeg comes from the library's .frameai-tools/bin, else the PATH.
Writes out_dir/<id>.wav (24 kHz mono, leading and trailing silence trimmed as tts.py does), out_dir/dur.json, and out_dir/words.json:
  each line's words with their start and end in seconds, for subtitles. Audio made elsewhere carries no timing, so the words are spread
  over the line's voiced stretches by their length: close, not exact.
Check what it prints: a line spoken much faster or slower than the rest is flagged, as it may be cut in the wrong place. Listen to it.
Exit status: 0 done, 1 an error (the message says what to do), 2 the network here doesn't reach ElevenLabs (or the link's website).
"""
import sys, os, re, json, base64, hashlib, shutil, subprocess, argparse, unicodedata, http.client, urllib.error, urllib.parse, urllib.request
try: import numpy as np, soundfile as sf
except ImportError: np = sf = None   # --check and --text run before the packages are installed

SR = 24000
HOP = SR // 100                      # 10 ms frames
LIB = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
AUDIO_HOST, API_HOST = 'elevenlabsusercontent.com', 'api.elevenlabs.io'


def fail(msg, code=1):
    print(f'voice_from_audio.py: {msg}', file=sys.stderr); sys.exit(code)


class Blocked(Exception):
    """The network here doesn't let a request through to the website."""


def get(url, timeout):
    """An open response. Raises Blocked when the request never got to the website, HTTPError (with .said) when the website refused it."""
    try:
        return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'frameai-tts'}), timeout=timeout)
    except urllib.error.HTTPError as e:
        # a chat's sandbox answers in place of a website it doesn't allow: a 403 with one of these headers, or with this text
        try: body = e.read(2000).decode('utf-8', 'replace')
        except (OSError, http.client.HTTPException): body = ''
        deny = e.headers.get('x-deny-reason') or e.headers.get('x-proxy-error') or ('not in allowlist' if 'not in allowlist' in body else '')
        if deny: raise Blocked(deny) from None
        code = re.search(r'<Code>(\w+)</Code>', body)
        e.said = f'HTTP {e.code}' + (f', {code.group(1)}' if code else '')
        raise
    except http.client.InvalidURL:
        fail('that link has a space or a line break in it: pass it whole, in quotes')
    except (OSError, http.client.HTTPException) as e:        # no connection, no DNS, or a proxy that refused
        raise Blocked(str(getattr(e, 'reason', e))) from None


def setting(host):
    """What the user changes in Claude to let a chat's sandbox reach a website (the names Claude's settings use, December 2026)."""
    return (f'    In Claude, Settings > Capabilities: turn on "Use the internet while making files", click Manage next to "Allowed websites" and\n'
            f'    add {host} under "Add a website". (Older layout: "Allow network egress", then "Additional allowed domains".)\n'
            f'    Then run --check again. Still blocked: go on in a new chat. Blocked there too: set "Which sites to allow" to "Any website" (it\n'
            f'    lets code in their chats reach the whole internet, so they may want to switch it back afterwards).\n'
            f'    Team and Enterprise: an owner sets this in Organization settings > Capabilities. The Free plan has no "Allowed websites".')


def check():
    """Can ElevenLabs be reached from here, before a voice is paid for?"""
    why = {}
    for host, what in ((AUDIO_HOST, "the ElevenLabs connector's audio"), (API_HOST, 'an ElevenLabs API key')):
        try: get(f'https://{host}/', 10).close(); why[host] = ''
        except urllib.error.HTTPError: why[host] = ''        # the website itself answered: there's just nothing at its front page
        except Blocked as e: why[host] = str(e)
        print(f"{host} ({what}): {'blocked: ' + why[host] if why[host] else 'ok'}")
    if not why[AUDIO_HOST]:
        print('RESULT: the ElevenLabs connector works from here' + (', and so does an API key.' if not why[API_HOST] else '; an API key would not.'))
        return
    print("RESULT: the ElevenLabs connector can make a voice, but it can't be downloaded here. Before one is made (each costs credits), ask the\n"
          'user which they want:\n'
          f'  One setting in Claude, once (suggest this one). Every film is then automatic. It needs a paid Claude plan:\n{setting(AUDIO_HOST)}\n'
          '  Attaching it themselves. No setting: they download the take they like from its player in the chat and attach the file to the\n'
          '    chat. Have them attach any small audio file first: if the chat refuses it, only the setting works.'
          + ('' if why[API_HOST] else '\n  An API key works from here as it is (core/tts/tts_elevenlabs.py).'))
    sys.exit(2)


def download(url, folder, n):
    """Saves a take's link in folder and returns the file's path."""
    u = urllib.parse.urlparse(url)
    ext = os.path.splitext(u.path)[1].lower()
    path = os.path.join(folder, f'take-{n}' + (ext if re.fullmatch(r'\.[a-z0-9]{2,4}', ext) else '.mp3'))
    try:
        with get(url, 60) as r:
            os.makedirs(folder, exist_ok=True)
            with open(path + '.part', 'wb') as f: shutil.copyfileobj(r, f)
            size = r.headers.get('content-length')
        if size and os.path.getsize(path + '.part') != int(size): raise OSError('part of the file is missing')
    except Blocked as e:
        fail(f"{u.hostname} can't be reached from here ({e}), so the take can't be downloaded.\n"
             "  It's made and paid for: don't make it again. Ask the user to download it from its player in the chat and attach the file\n"
             "  here, then run this with that file. If the chat won't take an audio file, they change the setting below and you run this\n"
             f'  again with the same link (it lasts about two hours). The setting also makes every later film automatic:\n{setting(u.hostname)}', 2)
    except urllib.error.HTTPError as e:
        fail(f"{u.hostname} refused the link ({e.said}). Check that it's the whole link, in quotes.\n"
             "  ElevenLabs' links last about two hours: for a new one, have the connector fetch that generation again. Don't generate it\n"
             "  again: that's charged.")
    except (OSError, http.client.HTTPException) as e:
        fail(f'the download broke off ({e}): run this again')
    os.replace(path + '.part', path)
    print(f'downloaded {path} (to cut it again, use this file: the link runs out)')
    return path


def saved_answer(path):
    """{line id: its MP3, or None if part of it is missing} from a saved answer of frameai_hindi_voice (fps.video's voice-pack.ts writes
    it). None for any other file."""
    try:
        with open(path, 'rb') as f:
            if b'frameAI Hindi voice: ' not in f.read(20000): return None
            f.seek(0); text = f.read().decode('ascii', 'replace')
    except OSError: return None                              # load() says what's wrong with it
    text = re.sub(r'\\+[nr]', '\n', text)                    # saved inside JSON, a line break is written as \\n
    listed = re.search(r'frameAI Hindi voice: (.+?)\. The audio', text)
    clips = dict.fromkeys(listed[1].split(', ') if listed else [])
    for m in re.finditer(r'\[\[frameai-voice id=(\S+) bytes=(\d+) sha256=(\w{64})\]\]([\w\s-]*)', text):
        data = re.sub(r'\s', '', m[4])
        try: mp3 = base64.urlsafe_b64decode(data + '=' * (-len(data) % 4))
        except ValueError: continue
        if len(mp3) == int(m[2]) and hashlib.sha256(mp3).hexdigest() == m[3]: clips[m[1]] = mp3
    return clips


def hindi_takes(answers, lines, folder):
    """Saves the answers' MP3s in folder and returns the path of every line's: from these answers, else from an earlier one."""
    path = {str(L['id']): os.path.join(folder, f"{L['id']}.mp3") for L in lines}
    clips = {}
    for x in answers:
        for k, mp3 in x.items(): clips[k] = mp3 or clips.get(k)
    stray = [k for k in clips if k not in path]
    if stray: fail(f"lines.json has no line with the id {', '.join(stray)}: is it this film's?")
    os.makedirs(folder, exist_ok=True)
    for k, mp3 in clips.items():
        if mp3:
            with open(path[k], 'wb') as f: f.write(mp3)
        elif os.path.exists(path[k]): os.remove(path[k])     # an earlier take may say something else
    missing = [k for k in path if not os.path.exists(path[k])]
    if missing:
        fail(f"no audio yet for {', '.join(missing)} (the other lines are saved). Call frameai_hindi_voice with only those lines, then run this"
             " with the new file." + (' If lines go missing again, send half as many at a time.' if set(missing) & set(clips) else ''))
    return list(path.values())


def spoken(L):
    return (L.get('say') or L.get('text') or '').strip()


def weight(text):
    """How long a text takes to say, roughly: a letter or mark counts 1, a digit 3 ("7" is "seven"), a sign such as % or ₹ 5; spaces
    and other punctuation count nothing."""
    n = 0
    for ch in text:
        c = unicodedata.category(ch)
        n += 1 if c[0] in 'LM' else 3 if c[0] == 'N' else 5 if ch == '%' or c in ('Sc', 'So') else 0
    return n


def ffmpeg():
    own = os.path.join(LIB, '.frameai-tools', 'bin', 'ffmpeg')
    found = own if os.path.exists(own) else shutil.which('ffmpeg')
    if not found: fail('ffmpeg is missing: run sh plugin/skills/frameai/scripts/setup.sh deps')
    return found


def load(path):
    if not os.path.isfile(path): fail(f'no such file: {path}')
    r = subprocess.run([ffmpeg(), '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True)
    if r.returncode or not r.stdout:
        fail(f"ffmpeg couldn't read {path}: {r.stderr.decode(errors='replace').strip()[:300] or 'no audio in it'}")
    return np.frombuffer(r.stdout, dtype='<f4').astype(np.float64)


def frame_db(y):
    """Loudness of each 10 ms frame (a 20 ms window), in dB."""
    n = max(1, len(y) // HOP)
    cs = np.concatenate([[0.0], np.cumsum(y * y)])
    s = np.arange(n) * HOP
    e = np.minimum(s + 2 * HOP, len(y))
    rms = np.sqrt(np.maximum(cs[e] - cs[s], 0) / np.maximum(e - s, 1))
    return 20 * np.log10(rms + 1e-9)


def silent_mask(db):
    """Frames quiet enough to be a pause. The threshold follows the audio: well under its loud parts, above its noise floor."""
    ref, floor = np.percentile(db, 95), np.percentile(db, 10)
    quiet = db < min(ref - 20, max(ref - 38, floor + 6))
    # a voiced blip under 40 ms inside a pause (a click, a breath) doesn't end the pause
    runs = runs_of(~quiet)
    for a, b in runs:
        if b - a < 4 and a > 0 and b < len(quiet): quiet[a:b] = True
    return quiet


def runs_of(mask):
    """[start, end) frame ranges where mask is True."""
    d = np.diff(np.concatenate([[0], mask.astype(np.int8), [0]]))
    return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))


def trim(a):
    """As tts.py: drop leading and trailing silence, keeping 30 ms before the voice and 80 ms after it."""
    if not len(a): return a
    nz = np.where(np.abs(a) > np.abs(a).max() * .02)[0]
    return a[max(0, nz[0] - int(.03 * SR)): nz[-1] + int(.08 * SR)] if len(nz) else a


def cut_points(y, lines):
    """Where to cut one recording into len(lines) parts, in samples, with a note for each cut."""
    n = len(lines)
    if n == 1: return [], []
    db = frame_db(y)
    quiet = silent_mask(db)
    voiced = np.where(~quiet)[0]
    if not len(voiced): fail('the recording is silent')
    v0, v1 = voiced[0], voiced[-1] + 1
    # pauses inside the speech: (middle, length) in seconds
    cands = [((a + b) / 2 / 100, (b - a) / 100) for a, b in runs_of(quiet) if a > v0 and b < v1 and b - a >= 12]
    w = np.array([max(weight(spoken(L)), 1) for L in lines], float)
    span = (v1 - v0) / 100
    rate = span / w.sum()
    # fallback cuts, for lines spoken with no pause between them: every dip in loudness (the quietest frame within 50 ms either side)
    # outside the pauses. They count for little, so a real pause near the right place always wins.
    soft = set()
    pad = np.pad(db, 5, mode='edge')
    window = np.lib.stride_tricks.sliding_window_view(pad, 11)
    dips = np.where((db <= window.min(axis=1)) & ~quiet)[0]
    for f in dips:
        if v0 < f < v1 - 1:
            cands.append(((f + .5) / 100, .02)); soft.add(len(cands) - 1)
    order = sorted(range(len(cands)), key=lambda i: cands[i][0])
    mid = np.array([cands[i][0] for i in order]); length = np.array([cands[i][1] for i in order])
    is_soft = np.array([i in soft for i in order])
    m = len(mid)
    if m < n - 1: fail(f'found room for only {m + 1} parts, not {n}: is this the right recording for these lines?')
    node = np.log(np.maximum(length, .02) / .1)              # a longer pause is a likelier cut
    exp = w * rate                                           # each line's expected length

    def fit(gap, k):                                         # how far a part's length is from line k's, squared, relative
        return -12.0 * ((gap - exp[k]) / max(exp[k], .5)) ** 2

    start, end = v0 / 100, v1 / 100
    score = node + fit(mid - start, 0)
    back = np.zeros((n - 1, m), int)
    for k in range(1, n - 1):
        new = np.full(m, -np.inf)
        for j in range(k, m):
            prev = score[:j] + fit(mid[j] - mid[:j], k)
            i = int(np.argmax(prev)); new[j] = prev[i] + node[j]; back[k, j] = i
        score = new
    final = score + fit(end - mid, n - 1)
    j = int(np.argmax(final))
    picks = [j]
    for k in range(n - 2, 0, -1):
        j = back[k, j]; picks.append(j)
    picks.reverse()
    notes = [f'{mid[p]:.2f}s ' + (f'(no pause: cut at the quietest moment)' if is_soft[p] else f'(pause {length[p]:.2f}s)') for p in picks]
    return [int(mid[p] * SR) for p in picks], notes


def spread_words(a, text):
    """Each word's start and end in a trimmed line, spread over its voiced stretches by the word's length."""
    words = text.split()
    if not words: return []
    db = frame_db(a)
    voiced = ~silent_mask(db) if len(db) > 1 else np.ones(len(db), bool)
    if not voiced.any(): voiced[:] = True
    clock = np.concatenate([[0], np.cumsum(voiced)]) / 100      # voiced time up to the start of each frame
    total = clock[-1]
    w = np.array([weight(x) + 1 for x in words], float)
    bounds = np.concatenate([[0], np.cumsum(w)]) / w.sum() * total
    # voiced time -> clock time: the first frame where that much voiced time has passed
    t = np.searchsorted(clock, bounds, side='left')
    t = np.clip(t, 0, len(voiced)) / 100
    dur = len(a) / SR
    out = []
    for i, x in enumerate(words):
        s, e = min(t[i], dur), min(max(t[i + 1], t[i] + .05), dur)
        out.append([x, round(s, 3), round(e, 3)])
    return out


def main():
    p = argparse.ArgumentParser(description='A voice from audio made elsewhere, cut into the lines of lines.json.')
    p.add_argument('lines', nargs='?'); p.add_argument('out', nargs='?'); p.add_argument('audio', nargs='*', help='files or links')
    p.add_argument('--check', action='store_true', help='can ElevenLabs be reached from here? (free; run it before a voice is made)')
    p.add_argument('--text', action='store_true', help='print the narration to have spoken, each line its own paragraph')
    a = p.parse_args()
    if a.check: return check()
    if not a.lines: p.error('give lines.json, an output folder and the audio (or --check, or --text lines.json)')
    try: lines = json.load(open(a.lines, encoding='utf-8'))
    except (OSError, ValueError) as e: fail(f"can't read {a.lines}: {e}")
    if not isinstance(lines, list) or not lines or not all(isinstance(L, dict) and 'id' in L for L in lines):
        fail(f'{a.lines} should be a list of lines, each with an "id" and a "text"')
    if a.text:
        print('\n\n'.join(spoken(L) for L in lines)); return
    if not a.out or not a.audio: p.error('give lines.json, an output folder and the audio (or --text)')
    answers = [saved_answer(x) for x in a.audio]
    hindi = answers[0] is not None
    if any((x is not None) != hindi for x in answers): fail("give either the Hindi voice's saved answers or audio files, not both")
    if not hindi and len(a.audio) not in (1, len(lines)):
        fail(f'give one file with the whole narration, or one file per line: {len(lines)} lines, {len(a.audio)} files')
    if np is None:
        fail("numpy and soundfile are missing: run sh plugin/skills/frameai/scripts/setup.sh deps, then use the library's .venv/bin/python")
    ffmpeg()                                                 # missing? say so before anything is downloaded
    a.audio = [download(x, os.path.join(a.out, '.takes'), i + 1) if re.match('https?://', x) else x for i, x in enumerate(a.audio)]

    if hindi: a.audio = hindi_takes(answers, lines, os.path.join(a.out, '.takes'))

    if len(a.audio) == 1 and len(lines) > 1:
        y = load(a.audio[0])
        cuts, notes = cut_points(y, lines)
        parts = np.split(y, cuts)
        print(f'{a.audio[0]}: {len(y) / SR:.2f}s, cut into {len(lines)} lines at ' + ', '.join(notes))
        joined = sum('no pause' in x for x in notes)
    else:
        parts, joined = [load(f) for f in a.audio], 0

    os.makedirs(a.out, exist_ok=True)
    dur, words, rates = {}, {}, {}
    for L, part in zip(lines, parts):
        clip = trim(part).astype(np.float32)
        sf.write(os.path.join(a.out, f"{L['id']}.wav"), clip, SR)
        dur[L['id']] = round(len(clip) / SR, 3)
        words[L['id']] = spread_words(clip.astype(np.float64), spoken(L))
        voiced = (~silent_mask(frame_db(clip.astype(np.float64)))).sum() / 100 if len(clip) > HOP else 0
        rates[L['id']] = weight(spoken(L)) / voiced if voiced else 0
    json.dump(dur, open(os.path.join(a.out, 'dur.json'), 'w', encoding='utf-8'), indent=1)
    json.dump(words, open(os.path.join(a.out, 'words.json'), 'w', encoding='utf-8'), indent=0, ensure_ascii=False)

    typical = float(np.median([r for r in rates.values() if r])) if any(rates.values()) else 0
    flagged = 0
    for L in lines:
        r = rates[L['id']]
        odd = typical and len(lines) > 2 and weight(spoken(L)) >= 8 and not (.6 * typical <= r <= 1.6 * typical)
        flagged += bool(odd)
        print(L['id'], dur[L['id']], spoken(L)[:70] + ('…' if len(spoken(L)) > 70 else ''),
              '  <- spoken much ' + ('faster' if r > typical else 'slower') + ' than the rest: ' + ('listen to it' if hindi else 'check this cut') if odd else '')
    if joined: print(f'{joined} cut(s) between lines spoken with no pause: listen to the lines on either side. If a word is clipped, have'
                     ' the narration made again with each line as its own paragraph (--text).')
    if flagged and not hindi:
        print(f'{flagged} line(s) to check: listen to them, or have the narration made again with a clearer pause between lines.')


if __name__ == '__main__':
    main()
