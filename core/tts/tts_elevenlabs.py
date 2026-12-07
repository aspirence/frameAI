"""ElevenLabs voice, from the user's own ElevenLabs account (natural voices in Hindi and many other languages):
    python core/tts/tts_elevenlabs.py lines.json out_dir [--voice VOICE] [--model MODEL] [--context]
    python core/tts/tts_elevenlabs.py --check              is a key set, does ElevenLabs take it, what's left of this month's credits
    python core/tts/tts_elevenlabs.py --voices [words]     the account's voices (ID, name, language, accent, gender), or those matching

lines.json is tts.py's: [{"id":..., "text":..., "voice":..., "speed":..., "lang":"hi", "say":"..."}, ...]
  voice  an ElevenLabs voice ID (--voices lists them; also on the voice's page) or the name of a voice in the account. Default
         --voice, else ELEVENLABS_VOICE. Kokoro's names (af_bella, hf_alpha …) mean nothing here: such a line takes the default.
  speed  0.7 to 1.2 (1 is the voice's own pace); outside that range it is clamped, with a warning. Kokoro's usual 0.92 is fine.
  lang   the language, as an ISO code ("hi", "en", "ta" …; Kokoro's "en-us", "pt-br", "cmn" are read as en, pt, zh). It is sent only
         to models that take it (eleven_v3, eleven_v4, eleven_flash_v2_5 …); eleven_multilingual_v2 works the language out from the text.
  say    (optional) the text actually spoken, when it differs from the subtitle text (numbers or abbreviations written out as read).
--model  default ELEVENLABS_MODEL, else eleven_multilingual_v2 (ElevenLabs' recommendation for quality, with eleven_v4).
         eleven_flash_v2_5 costs half as much per character, with a flatter delivery.
--context  sends each line's neighbours as previous_text / next_text, so the voice carries one tone across the lines. Changing a
         line then also redoes the lines next to it.

Writes what tts.py writes: out_dir/<id>.wav (24 kHz mono, leading and trailing silence trimmed) and out_dir/dur.json, and also
out_dir/words.json: each line's words with their start and end in seconds, from ElevenLabs' own timing (for subtitles), in the
layout asr_check.py uses. A line once made is kept in out_dir/.cache/ and is not paid for again while its text, voice, model and
settings stay the same.

The key: ELEVENLABS_API_KEY in the environment, or in a .env file (in the current folder, the folder of lines.json, or the library's
root; .env files are git-ignored). ELEVENLABS_VOICE, ELEVENLABS_MODEL and ELEVENLABS_BASE_URL (another of ElevenLabs' regional
servers) can go there too. The key is never printed. How to make a key and connect it, also from a Claude chat:
plugin/skills/frameai/voice-services.md.
Exit codes: 0 done; 1 bad input, no key or a refused one, no credits left; 2 ElevenLabs couldn't be reached (network down or blocked).
"""
import sys, os, re, json, time, base64, hashlib, argparse, urllib.request, urllib.error, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.path.abspath(os.path.join(HERE, '..', '..'))
GUIDE = 'plugin/skills/frameai/voice-services.md'
SR = 24000                                   # pcm_24000: 16-bit mono at tts.py's own rate, on every ElevenLabs plan
MODEL = 'eleven_multilingual_v2'
NO_LANGUAGE_CODE = ('eleven_multilingual_v2',)   # the API docs: language_code "is not supported for multilingual_v2 models"
LANG = {'en-us': 'en', 'en-gb': 'en', 'pt-br': 'pt', 'cmn': 'zh', 'fr-fr': 'fr'}
VOICE_ID = re.compile(r'^[A-Za-z0-9]{20}$')
KOKORO_VOICE = re.compile(r'^[a-z][fm]_[a-z]+$')
DEVANAGARI = re.compile('[ऀ-ॿ]')
SPEED = (.7, 1.2)
HOST = ['api.elevenlabs.io']                 # the server in use, for the messages (ELEVENLABS_BASE_URL can name another)


class Refused(Exception):
    """ElevenLabs (or a network filter in front of it) answered with an error."""
    def __init__(self, code, status, message, deny=None):
        super().__init__(f'{code} {status}: {message}')
        self.code, self.status, self.message, self.deny = code, status, message, deny


class Unreachable(Exception):
    pass


def settings(lines_path=None):
    """The ELEVENLABS_* settings: the environment first, then the first .env file that has each one. Returns (values, where
    each came from); the values never reach the screen."""
    folders = []
    for d in (os.getcwd(), os.path.dirname(os.path.abspath(lines_path)) if lines_path else None, LIB):
        if d and d not in folders: folders.append(d)
    conf, where = {}, {}
    for d in folders:
        f = os.path.join(d, '.env')
        if not os.path.isfile(f): continue
        for line in open(f, encoding='utf-8', errors='replace'):
            m = re.match(r'\s*(?:export\s+)?(ELEVENLABS_[A-Z_]+)\s*=\s*(.*?)\s*$', line)
            if m and m.group(1) not in conf:
                v = m.group(2)
                if len(v) >= 2 and v[0] == v[-1] and v[0] in '"\'': v = v[1:-1]
                if v: conf[m.group(1)], where[m.group(1)] = v, f
    for k, v in os.environ.items():
        if k.startswith('ELEVENLABS_') and v.strip(): conf[k], where[k] = v.strip(), 'the environment'
    return conf, where


def detail_of(raw):
    """(status, message) from an error body: {"detail": {"status", "message"}}, {"detail": "..."} or a 422's list."""
    try: d = json.loads(raw).get('detail', raw)
    except Exception: return '', raw.strip()[:300]
    if isinstance(d, dict): return str(d.get('status') or d.get('code') or ''), str(d.get('message') or d)[:300]
    if isinstance(d, list): return 'invalid_request', '; '.join(f"{'.'.join(map(str, x.get('loc', [])))}: {x.get('msg', x)}" for x in d if isinstance(x, dict))[:300] or str(d)[:300]
    return '', str(d)[:300]


def call(conf, method, path, body=None, query=None, timeout=180):
    base = (conf.get('ELEVENLABS_BASE_URL') or 'https://api.elevenlabs.io').rstrip('/')
    HOST[0] = urllib.parse.urlparse(base).netloc or HOST[0]
    url = base + path + ('?' + urllib.parse.urlencode(query) if query else '')
    data = json.dumps(body).encode('utf-8') if body is not None else None
    headers = {'xi-api-key': conf['ELEVENLABS_API_KEY'], 'Accept': 'application/json', 'User-Agent': 'frameai-tts'}
    if data: headers['Content-Type'] = 'application/json'
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, method=method, headers=headers), timeout=timeout) as r:
                return json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            raw = e.read().decode('utf-8', 'replace')
            status, message = detail_of(raw)
            deny = e.headers.get('x-deny-reason')
            if e.code in (429, 500, 502, 503, 504) and not deny and attempt < 3:   # busy, or too many requests at once: wait, try again
                time.sleep(3 * (attempt + 1)); continue
            raise Refused(e.code, status, message, deny)
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            if attempt < 2: time.sleep(2 * (attempt + 1)); continue
            raise Unreachable(str(getattr(e, 'reason', e)))


def explain(e, doing):
    """A refusal or an unreachable service, said plainly, with what to do; the exit code to use."""
    if isinstance(e, Unreachable):
        return 2, (f"tts_elevenlabs.py: couldn't reach ElevenLabs ({e}).\n"
                   f"  On this computer: check the internet connection. In a Claude chat, the sandbox may not be allowed to reach\n"
                   f"  {HOST[0]}: the user adds it in Claude's settings (see 'In a Claude chat' in {GUIDE}).")
    s, m = e.status, e.message
    if e.deny or (e.code == 403 and not s):
        return 2, (f"tts_elevenlabs.py: this computer's network doesn't let it reach {HOST[0]}"
                   f"{' (' + e.deny + ')' if e.deny else ''}.\n"
                   f"  In a Claude chat: Settings → Capabilities → code execution: allow network access and add {HOST[0]} to the\n"
                   f"  allowed domains; then try again, in a new chat if this one still can't reach it. Details: {GUIDE}.")
    if s == 'missing_permissions':
        return 1, (f"tts_elevenlabs.py: the API key isn't allowed to {doing}. In ElevenLabs → Developers → API keys, edit the key and\n"
                   f"  give it Text to Speech (and Voices: read, to list voices or use voice names). ElevenLabs said: {m}")
    if s == 'quota_exceeded':
        return 1, (f"tts_elevenlabs.py: no ElevenLabs credits left for this (the account's monthly credits, or the key's own credit limit).\n"
                   f"  Add credits or raise the key's limit in ElevenLabs, or wait for the monthly reset. ElevenLabs said: {m}")
    if s == 'detected_unusual_activity':
        return 1, (f"tts_elevenlabs.py: ElevenLabs refused the request as unusual activity. It limits free accounts used from shared or\n"
                   f"  cloud networks (a Claude chat's sandbox is one): a paid plan lifts that. ElevenLabs said: {m}")
    if s == 'voice_not_found' or e.code == 404:
        return 1, (f"tts_elevenlabs.py: ElevenLabs has no such voice in this account. List them: python core/tts/tts_elevenlabs.py --voices\n"
                   f"  A voice from the Voice Library must be added to My Voices first (paid plans only). ElevenLabs said: {m}")
    if e.code == 401 or s in ('invalid_api_key', 'needs_authorization'):
        return 1, (f"tts_elevenlabs.py: ElevenLabs refused the API key. Check it was copied whole and hasn't been deleted or disabled\n"
                   f"  (ElevenLabs → Developers → API keys). ElevenLabs said: {m}")
    return 1, f"tts_elevenlabs.py: ElevenLabs refused to {doing} (HTTP {e.code}{', ' + s if s else ''}): {m}"


def fail(e, doing, prefix=''):
    code, msg = explain(e, doing)
    print(msg.replace('tts_elevenlabs.py: ', 'tts_elevenlabs.py: ' + prefix, 1), file=sys.stderr); sys.exit(code)


def voices(conf, search=None):
    out, token = [], None
    for _ in range(20):                       # 100 a page; an account rarely has more than a few hundred
        q = {'page_size': 100}
        if search: q['search'] = search
        if token: q['next_page_token'] = token
        r = call(conf, 'GET', '/v2/voices', query=q)
        out += r.get('voices', [])
        token = r.get('next_page_token')
        if not (r.get('has_more') and token): break
    return out


def describe(v):
    lab = v.get('labels') or {}
    bits = [lab.get(k) for k in ('language', 'accent', 'gender', 'age', 'use_case', 'descriptive') if lab.get(k)]
    return f"{v.get('voice_id', '?'):22s} {v.get('name', '?')}  [{v.get('category', '?')}]  {', '.join(bits)}".rstrip()


def need_key(conf):
    if conf.get('ELEVENLABS_API_KEY'): return
    sys.exit(f"tts_elevenlabs.py: no ElevenLabs API key. Put ELEVENLABS_API_KEY=<the key> in a .env file in the library's root ({LIB})\n"
             f"  or in the environment. How to make a key (a restricted one, with a credit limit) and connect it: {GUIDE}")


def check(conf, where):
    need_key(conf)
    print('key: found in', where['ELEVENLABS_API_KEY'])
    ok = False
    try:
        s = call(conf, 'GET', '/v1/user/subscription')
        used, cap = s.get('character_count'), s.get('character_limit')
        print(f"plan: {s.get('tier', '?')}; credits used this month: {used} of {cap}" + (f' ({cap - used} left)' if isinstance(used, int) and isinstance(cap, int) else ''))
        ok = True
    except Refused as e:
        if e.status != 'missing_permissions': fail(e, "read the account's plan")
        print("plan: the key can't read the account's plan (fine: making voices needs only Text to Speech)")
    except Unreachable as e:
        fail(e, '')
    try:
        r = call(conf, 'GET', '/v2/voices', query={'page_size': 1, 'include_total_count': 'true'})
        print('voices in the account:', r.get('total_count', len(r.get('voices', []))), ' (list them: --voices)')
        ok = True
    except Refused as e:
        if e.status != 'missing_permissions': fail(e, 'list voices')
        print("voices: the key can't list voices (give it Voices: read to use --voices or voice names; voice IDs work without)")
    print('default voice:', conf.get('ELEVENLABS_VOICE') or 'none (set ELEVENLABS_VOICE, or give each line a voice ID)')
    print('model:', conf.get('ELEVENLABS_MODEL') or MODEL)
    print('ElevenLabs takes the key.' if ok else 'The key is accepted, but it may only make speech: try a line.')


def resolve(conf, value, memo):
    """A voice ID for a line's voice: an ID as it is, a name looked up in the account; None for nothing or a Kokoro name."""
    if not value or KOKORO_VOICE.match(value): return None
    if VOICE_ID.match(value): return value
    if value not in memo:
        try: found = voices(conf, value)
        except (Refused, Unreachable) as e: fail(e, f"look up the voice '{value}' by name (use its voice ID instead)")
        key = value.casefold()
        same = [v for v in found if v.get('name', '').casefold() == key or v.get('name', '').split(' - ')[0].strip().casefold() == key]
        pick = same or [v for v in found if key in v.get('name', '').casefold()]
        if len(pick) != 1:
            names = '\n    '.join(describe(v) for v in (pick or found)[:12]) or '(none)'
            sys.exit(f"tts_elevenlabs.py: {'no voice' if not pick else 'more than one voice'} called '{value}' in the account. Use a voice ID:\n    {names}")
        memo[value] = pick[0]['voice_id']
    return memo[value]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('lines', nargs='?'); ap.add_argument('out', nargs='?')
    ap.add_argument('--voice'); ap.add_argument('--model'); ap.add_argument('--context', action='store_true')
    ap.add_argument('--check', action='store_true'); ap.add_argument('--voices', nargs='?', const='', default=None, metavar='WORDS')
    a = ap.parse_args()
    conf, where = settings(a.lines if a.lines and a.out else None)
    if a.check: return check(conf, where)
    if a.voices is not None:
        need_key(conf)
        try: vs = voices(conf, a.voices or None)
        except (Refused, Unreachable) as e: fail(e, 'list voices')
        for v in vs: print(describe(v))
        print(f"{len(vs)} voice(s). Use an ID as a line's \"voice\", or as ELEVENLABS_VOICE in .env for every line.")
        return
    if not (a.lines and a.out): ap.print_help(); sys.exit(2)

    lines = json.load(open(a.lines, encoding='utf-8'))
    bad = [i for i, L in enumerate(lines) if not (isinstance(L, dict) and 'id' in L and str(L.get('say') or L.get('text') or '').strip())]
    if bad: sys.exit(f"tts_elevenlabs.py: line(s) {', '.join(map(str, bad))} (counting from 0) need an \"id\" and a \"text\".")
    need_key(conf)
    import numpy as np, soundfile as sf
    model = a.model or conf.get('ELEVENLABS_MODEL') or MODEL
    memo, default = {}, None
    if a.voice or conf.get('ELEVENLABS_VOICE'):
        default = resolve(conf, a.voice or conf.get('ELEVENLABS_VOICE'), memo)
    spoken = [str(L.get('say') or L['text']).strip() for L in lines]
    jobs = []
    for i, L in enumerate(lines):
        voice = resolve(conf, L.get('voice'), memo) or default
        if not voice:
            sys.exit(f"tts_elevenlabs.py: no voice for line '{L['id']}'. Pass --voice <ID or name>, set ELEVENLABS_VOICE in .env, or give the\n"
                     f"  line a \"voice\" with an ElevenLabs voice ID. The account's voices: python core/tts/tts_elevenlabs.py --voices")
        speed = float(L.get('speed', 1))
        if not SPEED[0] <= speed <= SPEED[1]:
            print(f"warning: line {L['id']}: speed {speed} is outside ElevenLabs' {SPEED[0]}-{SPEED[1]}; using {min(max(speed, SPEED[0]), SPEED[1])}", file=sys.stderr)
            speed = min(max(speed, SPEED[0]), SPEED[1])
        lang = str(L.get('lang') or ('hi' if DEVANAGARI.search(spoken[i]) else '')).lower()
        lang = LANG.get(lang, lang.split('-')[0]) if lang else ''
        body = {'text': spoken[i], 'model_id': model}
        if abs(speed - 1) > 1e-6: body['voice_settings'] = {'speed': round(speed, 3)}
        if lang and model not in NO_LANGUAGE_CODE: body['language_code'] = lang
        if a.context:
            if i > 0: body['previous_text'] = spoken[i - 1]
            if i + 1 < len(lines): body['next_text'] = spoken[i + 1]
        jobs.append((L, voice, body))

    os.makedirs(os.path.join(a.out, '.cache'), exist_ok=True)
    dur, words, sent = {}, {}, 0
    for L, voice, body in jobs:
        key = hashlib.sha256(json.dumps([voice, body], ensure_ascii=False, sort_keys=True).encode('utf-8')).hexdigest()[:32]
        cached = os.path.join(a.out, '.cache', key + '.json')
        r = None
        if os.path.exists(cached):
            try: r = json.load(open(cached, encoding='utf-8')); r['audio_base64']
            except Exception: r = None; os.remove(cached)          # a damaged cache file: make the line again
        hit = r is not None
        if not hit:
            try: r = call(conf, 'POST', f'/v1/text-to-speech/{voice}/with-timestamps', body, {'output_format': f'pcm_{SR}'})
            except (Refused, Unreachable) as e: fail(e, 'make speech', f"line {L['id']}: ")
            sent += len(body['text'])
            part = cached + '.part'
            json.dump({'audio_base64': r.get('audio_base64'), 'alignment': r.get('alignment'), 'normalized_alignment': r.get('normalized_alignment')},
                      open(part, 'w', encoding='utf-8'))
            os.replace(part, cached)                                 # written whole or not at all
        pcm = base64.b64decode(r.get('audio_base64') or '')
        y = np.frombuffer(pcm[:len(pcm) // 2 * 2], '<i2').astype(np.float32) / 32768
        nz = np.where(np.abs(y) > (np.abs(y).max() if len(y) else 0) * .02)[0]
        t0 = 0
        if len(nz): t0 = max(0, nz[0] - int(.03 * SR)); y = y[t0: nz[-1] + int(.08 * SR)]   # the same trim as tts.py
        else: print('warning: line', L['id'], 'is silent', file=sys.stderr)
        sf.write(os.path.join(a.out, f"{L['id']}.wav"), y, SR)
        dur[L['id']] = round(len(y) / SR, 3)
        # words from the character timing: a word runs from its first character's start to its last one's end
        al = r.get('alignment') or r.get('normalized_alignment') or {}
        ch, st, en = al.get('characters') or [], al.get('character_start_times_seconds') or [], al.get('character_end_times_seconds') or []
        ws, cur = [], None
        for c, s0, s1 in zip(ch, st, en):
            if c.isspace():
                if cur: ws.append(cur); cur = None
            elif cur: cur[0] += c; cur[2] = s1
            else: cur = [c, s0, s1]
        if cur: ws.append(cur)
        off = t0 / SR
        words[L['id']] = [[w, round(max(0, s0 - off), 3), round(max(0, s1 - off), 3)] for w, s0, s1 in ws]
        print(L['id'], dur[L['id']], L['text'], '(cached)' if hit else '')
    json.dump(dur, open(os.path.join(a.out, 'dur.json'), 'w', encoding='utf-8'), indent=1)
    json.dump(words, open(os.path.join(a.out, 'words.json'), 'w', encoding='utf-8'), indent=0, ensure_ascii=False)
    print(f'characters sent to ElevenLabs: {sent}' + (' (every line came from the cache)' if not sent else '') + f'; model {model}')


if __name__ == '__main__':
    main()
