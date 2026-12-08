"""Sarvam AI's Hindi voice with the user's own key, on their own computer. (In a Claude chat's cloud sandbox, which can't reach Sarvam, the
frameAI connector's frameai_hindi_voice makes the same voices.)
    printf %s '<key>' | python core/tts/tts_sarvam.py --save     checks the key the user pasted with Sarvam, then keeps it in the library's .env
    python core/tts/tts_sarvam.py --check                        is a key kept, and does Sarvam take it? (free)
    python core/tts/tts_sarvam.py --voices                       the voices
    python core/tts/tts_sarvam.py lines.json out_dir [--voice VOICE]

lines.json is tts.py's. A line's "say", when given, is what's spoken; "voice" is one of --voices (any other name takes --voice, else
narrator_woman); "speed" is 0.8 to 1.25. Hindi in Devanagari; English words inside a line are fine.
Writes <id>.wav, dur.json and words.json, as voice_from_audio.py does. A line once made is kept in out_dir/.takes and isn't paid for again
while its text, voice and speed stay the same.
The key: SARVAM_API_KEY in the environment, else in the library's .env (git-ignored). It is never printed.
Exit codes: 0 done; 1 bad input, no key or a refused one, no credit left; 2 Sarvam couldn't be reached.
"""
import sys, os, re, json, time, hashlib, argparse, subprocess, urllib.request, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
ENV = os.path.join(os.path.abspath(os.path.join(HERE, '..', '..')), '.env')
BASE = os.environ.get('SARVAM_BASE_URL', 'https://api.sarvam.ai').rstrip('/')    # another address only for tests
KEYS, BILLING = 'https://indus.sarvam.ai/key-management', 'https://indus.sarvam.ai/billing'
MODEL = 'bulbul:v4-flash'
LIMIT = 3500                                 # characters Sarvam takes in one request
# the same names as the connector's (fps.video's lib/clauvid/hindi-voice.ts)
VOICES = {
    'narrator_woman': 'simran_hi_narration', 'narrator_man': 'ratan_hi_documentary', 'news_woman': 'simran_hi_news', 'news_man': 'anand_hi_news',
    'ad_woman': 'ishita_hi_ads', 'ad_man': 'shubh_hi_ads', 'reel_woman': 'ritu_hi_reels', 'reel_man': 'sunny_hi_reels',
    'story_man': 'shubh_hi_stories_dramatic', 'kids_woman': 'ritu_hi_kids', 'kids_man': 'kunal_hi_kids',
    'devotional_woman': 'ishita_hi_devotional', 'devotional_man': 'ratan_hi_devotional'}
LINE = re.compile(r'\s*(?:export\s+)?SARVAM_API_KEY\s*=\s*(.*?)\s*$')


def fail(msg, code=1):
    print(f'tts_sarvam.py: {msg}', file=sys.stderr); sys.exit(code)


def env_lines():
    try: return open(ENV, encoding='utf-8', errors='replace').read().splitlines()
    except OSError: return []


def kept_key():
    found = [m[1].strip('"\'') for m in map(LINE.match, env_lines()) if m]
    key = os.environ.get('SARVAM_API_KEY', '').strip() or (found[-1] if found else '')
    if not key: fail(f"no Sarvam key yet. The user makes one at {KEYS} and pastes it in the chat; keep it with --save.")
    return key


def call(key, path, body=None):
    """Sarvam's answer, as bytes. A refusal ends the script with what to do."""
    headers = {'api-subscription-key': key, 'User-Agent': 'frameai-tts', **({'Content-Type': 'application/json'} if body else {})}
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode() if body else None, headers=headers)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=90) as r: return r.read()
        except urllib.error.HTTPError as e:
            try: said = str(json.loads(e.read())['error']['message'])[:200]
            except Exception: said = ''
            if e.code == 402: fail(f'the Sarvam credit has run out. The user can add some at {BILLING}, or pick another voice.')
            if e.code in (401, 403) and said: fail(f"Sarvam doesn't accept this key ({said}). Ask the user for a new one from {KEYS}, copied whole.")
            if e.code in (401, 403): fail("this network doesn't let it reach Sarvam. In a cloud workspace, use the frameAI connector's frameai_hindi_voice.", 2)
            if e.code != 429 and e.code < 500: fail(f'Sarvam refused this (HTTP {e.code}): {said or "no reason given"}')
            why = f'Sarvam is busy (HTTP {e.code})'
        except OSError as e: why = f"couldn't reach Sarvam ({getattr(e, 'reason', e)})"
        if attempt < 2: time.sleep(2 * (attempt + 1))
    fail(f'{why}. Try again in a minute.', 2)


def save():
    key = sys.stdin.read().strip()
    if not re.fullmatch(r'[\x21-\x7e]{16,200}', key) or set(key) & set('"\'#'): fail("that isn't a whole Sarvam key: ask the user to copy it again")
    call(key, '/v2/models')
    rest = [x for x in env_lines() if not LINE.match(x)]
    fd = os.open(ENV + '.part', os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with open(fd, 'w', encoding='utf-8') as f: f.write('\n'.join([*rest, f'SARVAM_API_KEY={key}']) + '\n')
    os.replace(ENV + '.part', ENV)
    print(f'Ready: Sarvam takes the key (it ends in {key[-4:]}), and it is kept in {ENV}.')


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('lines', nargs='?'); p.add_argument('out', nargs='?'); p.add_argument('--voice', choices=VOICES, default='narrator_woman')
    for flag in ('--save', '--check', '--voices'): p.add_argument(flag, action='store_true')
    a = p.parse_args()
    if a.save: return save()
    if a.voices: return print('\n'.join(VOICES))
    if a.check:
        key = kept_key(); call(key, '/v2/models')
        return print(f'Ready: Sarvam takes the key (it ends in {key[-4:]}).')
    if not (a.lines and a.out): p.error('give lines.json and an output folder (or --save, --check or --voices)')
    try: lines = json.load(open(a.lines, encoding='utf-8'))
    except (OSError, ValueError) as e: fail(f"can't read {a.lines}: {e}")
    text = [str(L.get('say') or L.get('text') or '').strip() if isinstance(L, dict) and 'id' in L else '' for L in lines]
    if not lines or not all(text): fail(f'{a.lines} should be a list of lines, each with an "id" and a "text"')
    if max(map(len, text)) > LIMIT: fail(f'a line is over {LIMIT} characters: split it')
    try: import numpy, soundfile                             # voice_from_audio.py needs them: say so before a voice is paid for
    except ImportError: fail("numpy and soundfile are missing: run sh plugin/skills/frameai/scripts/setup.sh deps, then use the library's .venv/bin/python")

    key, takes, sent = kept_key(), os.path.join(a.out, '.takes'), 0
    os.makedirs(takes, exist_ok=True)
    files = []
    for L, t in zip(lines, text):
        voice = L.get('voice') if L.get('voice') in VOICES else a.voice
        body = {'text': t, 'language_code': 'hi-IN', 'model': MODEL, 'speaker': VOICES[voice], 'pace': min(1.25, max(.8, float(L.get('speed', 1)))),
                'speech_sample_rate': 24000, 'output_audio_codec': 'mp3', 'output_audio_bitrate': '64k', 'enable_preprocessing': True}
        name = hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()[:24]
        files.append(os.path.join(takes, f'sarvam-{name}.mp3'))
        if os.path.exists(files[-1]): continue
        mp3 = call(key, '/text-to-speech/stream', body)
        if not mp3: fail(f"line {L['id']}: no audio came back. Run this again: the lines already made are kept.")
        with open(files[-1] + '.part', 'wb') as f: f.write(mp3)
        os.replace(files[-1] + '.part', files[-1])
        sent += len(t)
    print(f'characters sent to Sarvam: {sent}', flush=True)
    sys.exit(subprocess.run([sys.executable, os.path.join(HERE, 'voice_from_audio.py'), a.lines, a.out, *files]).returncode)


if __name__ == '__main__':
    main()
