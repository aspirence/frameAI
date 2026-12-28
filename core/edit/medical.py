"""Is this a medical or health video, and where would medical B-roll go?
    python core/edit/medical.py <project or words.json> [--template breakdown] [--json out.json] [--write]

Reads what was said (a project's words.json from assemble.py, or any words.json from hear.py: {"lang", "words": [{"w", "t", "e"}]})
and scores it for medicine and health, in English, Hindi (Devanagari) and Hinglish: a doctor or health worker speaking, or anyone
talking about the body, a disease, a medicine, a test or a treatment. It prints the score, the verdict, the words it heard, every
moment that could carry a medical scene (the words, the time, the kind and its fields), and a timed plan that keeps to the rules in
plugin/skills/edit/broll.md ("Medical and health videos"):
  - each insert starts on the word that names the thing (0.1 s early) and lasts 2–5 s (a procedure up to 6 s);
  - about one every 6–10 s, never two at once, none in the first 1.5 s (the hook), none over the last line or a call to action;
  - none over a personal or emotional moment; B-roll at most about 37% of the video (the docs say 35–40%); concrete things (an organ, cells, blood, a test)
    before abstract talk; each in the template's own layout, starting where a caption starts when the layout moves the captions.
The verdict is a suggestion: Claude makes the call and tells the user in one line, and the user can say no. --write adds the plan to
<project>/edit.json's broll (replacing medical inserts already there, keeping the rest); without it nothing is changed. Labels are the
speaker's own words for the thing, in their language; no numbers or doses are added."""
import sys, os, re, json, argparse

HERE = os.path.dirname(os.path.abspath(__file__))
TEMPLATES = json.load(open(os.path.join(HERE, 'templates.json')))
MEDICAL_KINDS = ('anatomy', 'bloodflow', 'cells', 'cell', 'tissue', 'procedure')
# the layout each template gives a medical scene: its own, chosen so the scene is big enough to read (Overdrive's flash is too short)
LAYOUT = {'kinetic': 'full', 'golden-hour': 'cards', 'darkroom': 'plate', 'breakdown': 'split', 'overdrive': 'split', 'monolith': 'plate',
          'margin-notes': 'cards', 'signal-lock': 'window'}

# —— what the words name: (pattern, kind, fields, weight, concrete). Patterns are matched on the lower-cased words, joined by spaces.
DEV = r'(?<![\u0900-\u097f])'   # a Devanagari word start (\b doesn't see Devanagari letters as word characters)
def W(*alts): return '(?:' + '|'.join(a if re.match(r'[\u0900-\u097f]', a) is None else DEV + a + r'(?![\u0900-\u097f])' for a in alts) + ')'
LEX = [
    # organs and the body: anatomy
    (W(r'\bhearts?\b', r'\bcardiac\b', 'दिल', 'हृदय', 'हार्ट'), 'anatomy', {'organ': 'heart'}, 3, True),
    (W(r'\bbrains?\b', 'दिमाग', 'मस्तिष्क', 'ब्रेन'), 'anatomy', {'organ': 'brain'}, 3, True),
    (W(r'\blungs?\b', 'फेफड़े', 'फेफड़ा', 'फेफड़ों', 'लंग्स'), 'anatomy', {'organ': 'lungs'}, 3, True),
    (W(r'\blivers?\b', 'लिवर', 'जिगर', 'यकृत'), 'anatomy', {'organ': 'liver'}, 3, True),
    (W(r'\bkidneys?\b', 'किडनी', 'गुर्दे', 'गुर्दा', 'गुर्दों'), 'anatomy', {'organ': 'kidneys'}, 3, True),
    (W(r'\bstomach\b', r'\bgastric\b', 'पेट'), 'anatomy', {'organ': 'stomach'}, 2, True),
    (W(r'\bpancreas\b', 'पैंक्रियास', 'पैनक्रियास', 'अग्न्याशय', 'अग्नाशय'), 'anatomy', {'organ': 'pancreas'}, 3, True),
    (W(r'\bthyroid\b', 'थायरॉइड', 'थायराइड', 'थायरॉयड'), 'anatomy', {'organ': 'thyroid'}, 3, True),
    (W(r'\blarge intestine\b', r'\bcolon\b', 'बड़ी आंत'), 'anatomy', {'organ': 'colon'}, 3, True),
    (W(r'\b(?:small )?intestines?\b', r'\bguts?\b', r'\bbowels?\b', 'आंत', 'आंतें', 'आंतों'), 'anatomy', {'organ': 'intestines'}, 2, True),
    (W(r'\bspleen\b', 'तिल्ली'), 'anatomy', {'organ': 'spleen'}, 3, True),
    (W(r'\bgall ?bladder\b', 'पित्ताशय'), 'anatomy', {'organ': 'gallbladder'}, 3, True),
    (W(r'\bappendix\b', 'अपेंडिक्स'), 'anatomy', {'organ': 'appendix'}, 3, True),
    (W(r'\bbladder\b', 'मूत्राशय'), 'anatomy', {'organ': 'bladder'}, 3, True),
    (W(r'\buterus\b', r'\bwomb\b', 'गर्भाशय'), 'anatomy', {'organ': 'uterus'}, 3, True),
    (W(r'\bprostate\b', 'प्रोस्टेट'), 'anatomy', {'organ': 'prostate'}, 3, True),
    (W(r'\bspine\b', r'\bspinal\b', r'\bbackbone\b', 'रीढ़'), 'anatomy', {'organ': 'spine'}, 3, True),
    (W(r'\blower back\b', r'\bback pain\b', 'कमर'), 'anatomy', {'organ': 'back'}, 3, True),
    (W(r'\bknees?\b', 'घुटना', 'घुटने', 'घुटनों'), 'anatomy', {'organ': 'knee'}, 3, True),
    (W(r'\bshoulders?\b', 'कंधा', 'कंधे'), 'anatomy', {'organ': 'shoulder'}, 2, True),
    (W(r'\bhips?\b', 'कूल्हा', 'कूल्हे'), 'anatomy', {'organ': 'hip'}, 2, True),
    (W(r'\bneck\b', 'गर्दन'), 'anatomy', {'organ': 'neck'}, 2, True),
    (W(r'\bankles?\b', 'टखना', 'टखने'), 'anatomy', {'organ': 'ankle'}, 2, True),
    (W(r'\bwrists?\b', 'कलाई'), 'anatomy', {'organ': 'wrist'}, 2, True),
    (W(r'\belbows?\b', 'कोहनी'), 'anatomy', {'organ': 'elbow'}, 2, True),
    # blood and vessels: bloodflow
    (W(r'\bblood pressure\b', r'\b(?:the|high|that) pressure\b', r'\bpressure (?:inside|stays|is high)\b', r'\bhypertension\b', r'\bbp\b', 'ब्लड प्रेशर', 'बीपी', 'रक्तचाप', 'हाई बीपी'), 'bloodflow', {'state': 'pressure'}, 4, True),
    (W(r'\bcholesterol\b', r'\bplaques?\b', r'\bclogged\b', r'\bnarrow\w*\b', 'कोलेस्ट्रॉल', 'कोलेस्ट्रोल', 'प्लाक'), 'bloodflow', {'state': 'narrow'}, 4, True),
    (W(r'\bclots?\b', r'\bblockages?\b', r'\bblocked\b', r'\bblock the flow\b', r'\bthrombo\w*', 'थक्का', 'थक्के', 'ब्लॉकेज'), 'bloodflow', {'state': 'blocked'}, 4, True),
    (W(r'\bvaricose\b', r'\bvalves?\b'), 'bloodflow', {'state': 'valve', 'vessel': 'vein'}, 3, True),
    (W(r'\barter(?:y|ies)\b', r'\bblood vessels?\b', r'\bcirculation\b', r'\bblood flow\b', 'धमनी', 'धमनियों'), 'bloodflow', {'state': 'normal'}, 3, True),
    (W(r'\bveins?\b'), 'bloodflow', {'state': 'normal', 'vessel': 'vein'}, 3, True),
    # cells, germs, immunity: cells
    (W(r'\bimmune\b', r'\bimmunity\b', r'\bwhite blood cells?\b', r'\bantibod\w+', 'इम्युनिटी', 'इम्यूनिटी', 'रोग प्रतिरोधक'), 'cells', {'show': 'immune'}, 4, True),
    (W(r'\binfect\w*', 'संक्रमण', 'इन्फेक्शन', 'इंफेक्शन'), 'cells', {'show': 'infection'}, 4, True),
    (W(r'\bbacteri\w*', r'\bgerms?\b', 'बैक्टीरिया', 'कीटाणु', 'कीटाणुओं'), 'cells', {'show': 'bacteria'}, 4, True),
    (W(r'\bvirus\w*', r'\bviral\b', 'वायरस'), 'cells', {'show': 'virus'}, 4, True),
    (W(r'\bcancer\w*', r'\btumou?rs?\b', 'कैंसर', 'ट्यूमर'), 'cells', {'show': 'cancer'}, 4, True),
    # inside one cell: cell
    (W(r'\binsulin\b', 'इंसुलिन', 'इन्सुलिन'), 'cell', {'part': 'insulin'}, 4, True),
    (W(r'\bmitochondri\w*'), 'cell', {'part': 'mitochondria'}, 4, True),
    (W(r'\bdna\b', r'\bgenes?\b', r'\bgenetic\w*', 'डीएनए', 'जीन'), 'cell', {'part': 'dna'}, 3, True),
    (W(r'\bnucleus\b'), 'cell', {'part': 'nucleus'}, 3, True),
    (W(r'\bcell membrane\b'), 'cell', {'part': 'membrane'}, 3, True),
    (W(r'\batp\b'), 'cell', {'part': 'energy'}, 3, True),
    # skin, layers, joints: tissue
    (W(r'\binflam\w*', r'\bswollen\b', r'\bswelling\b', r'\bredness\b', 'सूजन', 'लालिमा'), 'tissue', {'state': 'inflamed'}, 4, True),
    (W(r'\bwounds?\b', r'\binjur\w+', r'\bsmall cut\b', r'\bthe cut\b', 'घाव', 'चोट'), 'tissue', {'state': 'wound'}, 3, True),
    (W(r'\bheal(?:s|ed|ing)?\b', 'भरना', 'ठीक होना'), 'tissue', {'state': 'healing'}, 2, False),
    (W(r'\bskin\b', r'\blayers?\b', 'त्वचा', 'स्किन', 'चमड़ी'), 'tissue', {'layer': 'skin', 'state': 'healthy', 'names': True}, 3, True),
    (W(r'\bjoints?\b', r'\bcartilage\b', r'\barthritis\b', 'जोड़', 'जोड़ों', 'गठिया'), 'tissue', {'layer': 'joint', 'state': 'healthy'}, 3, True),
    # tests and treatments: procedure
    (W(r'\bblood tests?\b', r'\bsugar tests?\b', r'\btests?\b', r'\bscans?\b', r'\bmri\b', r'\bct scan\b', r'\bx-?rays?\b', r'\bultrasound\b', r'\bsurger\w+',
       r'\boperation\b', r'\binjections?\b', r'\bvaccin\w+', r'\bstitch\w*', r'\bbandage\w*', r'\becg\b', r'\bekg\b', r'\bendoscop\w+', r'\bbiops\w+',
       r'\bcheck-?ups?\b', r'\bcuff\b', r'\bwash\b', 'टेस्ट', 'जांच', 'जाँच', 'ऑपरेशन', 'सर्जरी', 'इंजेक्शन', 'टीका', 'स्कैन', 'एक्स-रे', 'पट्टी'), 'procedure', {}, 3, True),
    # the plain words last, so the phrases above keep theirs ("white blood cells", "a blood test", "the cell membrane")
    (W(r'\bblood\b', 'खून', 'रक्त'), 'bloodflow', {'state': 'normal'}, 2, True),
    (W(r'\bcells?\b', 'कोशिका', 'कोशिकाएं', 'कोशिकाओं', 'कोशिकाओ'), 'cells', {'show': 'cells'}, 2, True),
]
# a health professional speaking, or talk of illness and care: they make the verdict surer but carry no scene of their own
CUES = [W(r'\bdoctors?\b', r'\bdr\b', r'\bphysicians?\b', r'\bnurses?\b', r'\bpatients?\b', r'\bclinic\w*', r'\bhospital\w*', r'\bdiagnos\w+', r'\bsymptoms?\b',
          r'\btreatment\w*', r'\bmedicines?\b', r'\bmedication\w*', r'\bdiseases?\b', r'\bhealth\w*', r'\bdiabet\w+', r'\basthma\b', r'\bstroke\b', r'\bheart attack\b',
          r'\bpills?\b', r'\btablets?\b', r'\bdoses?\b', r'\bpain\b', r'\bsurgeon\w*', r'\bmedical\b', r'\bglucose\b', r'\bblood sugar\b', r'\bhormones?\b', r'\bpharma\w*',
          'डॉक्टर', 'डाक्टर', 'मरीज', 'मरीज़', 'अस्पताल', 'इलाज', 'दवा', 'दवाई', 'बीमारी', 'लक्षण', 'सेहत', 'स्वास्थ्य', 'डायबिटीज', 'डाइबिटीज', 'शुगर', 'दर्द', 'हेल्थ')]
EMOTION = W(r'\bi lost\b', r'\bpassed away\b', r'\bdied\b', r'\bmy (?:mom|mother|mum|dad|father|wife|husband|son|daughter|baby|grandma|grandpa|friend)\b', r'\bcried\b',
            r'\bscared\b', r'\bafraid\b', r'\bgrief\b', r'\bi miss\b', r'\blove you\b', r'\bheartbroken\b', r'\bi was diagnosed\b', 'मेरी माँ', 'मेरी मां', 'मेरे पापा',
            'पिताजी', 'गुज़र गए', 'गुजर गए', 'रोया', 'रोई', 'डर लगा')
CTA = W(r'\bfollow\b', r'\bsubscribe\b', r'\blike and share\b', r'\bcomment\b', r'\blink in (?:the )?bio\b', r'\bshare this\b', 'फॉलो', 'सब्सक्राइब', 'लाइक', 'शेयर')
# a line that only names the topic ("today let's talk about…", "the question I hear most is…"): the scene waits for the line that explains it
INTRO = W(r'\btalk about\b', r'\bquestion\b', r'\btoday\b', r'\blet\'?s\b', r'\bwhat is\b', r'\bwhat are\b', r'\bexplain\b', 'बात करते', 'आज', 'क्या है')
PAIN = W(r'\bpain\w*', r'\bhurts?\b', r'\bache\w*', r'\bsore\b', 'दर्द')
SIDE = {'left': W(r'\bleft\b', 'बाएं', 'बायां', 'बाएँ', 'बाईं'), 'right': W(r'\bright\b', 'दाएं', 'दायां', 'दाएँ', 'दाईं')}

def load(path):
    P = path if os.path.isdir(path) else None
    f = os.path.join(path, 'words.json') if P else path
    d = json.load(open(f, encoding='utf-8'))
    E = None
    if P and os.path.isfile(os.path.join(P, 'edit.json')): E = json.load(open(os.path.join(P, 'edit.json'), encoding='utf-8'))
    return P, d.get('lang') or '', [w for w in d['words'] if isinstance(w.get('t'), (int, float))], E

def clean(w): return re.sub(r'^[^\w\u0900-\u097f]+|[^\w\u0900-\u097f\-]+$', '', w['w'].lower())

def sentences(words):
    """[start index, end index] of each sentence: it ends at . ? ! ।, a pause over 0.7 s, or (once it has gone on for 3 s; speech heard
    in Hindi often comes back with few full stops) a pause over 0.3 s."""
    out, s = [], 0
    for i, w in enumerate(words):
        nxt = words[i + 1]['t'] if i + 1 < len(words) else None
        gap = nxt - w.get('e', w['t']) if nxt is not None else 9
        hindi_end = re.fullmatch(r'(?:है|हैं|था|थे|थी|करें|करिए|करवाइए|करवाएं|जाती है|होता|होती)', clean(w)) and gap > .15
        if re.search(r'[.?!।]["\')]*$', w['w']) or gap > .7 or (gap > .3 and w['t'] - words[s]['t'] > 3) or hindi_end: out.append((s, i)); s = i + 1
    return out

def scan(words):
    """Every match: (word index, number of words, phrase, kind, fields, weight, concrete) and the cue hits."""
    toks = [clean(w) for w in words]
    text, starts = '', []
    for i, t in enumerate(toks): starts.append(len(text)); text += t + ' '
    def at(pos): return max(i for i, s in enumerate(starts) if s <= pos)
    hits, taken = [], set()
    for pat, kind, fields, wt, conc in LEX:
        for m in re.finditer(pat, text):
            i, j = at(m.start()), at(max(m.start(), m.end() - 1))
            if any(k in taken for k in range(i, j + 1)): continue   # words already taken by an earlier pattern (the phrases come first)
            taken.update(range(i, j + 1))
            hits.append({'i': i, 'n': j - i + 1, 'phrase': ' '.join(words[k]['w'] for k in range(i, j + 1)).strip('.,!?;:"\'।'),
                         'kind': kind, 'fields': dict(fields), 'w': wt, 'concrete': conc})
    cues = [(at(m.start()), m.group(0)) for m in re.finditer(CUES[0], text)]
    return sorted(hits, key=lambda h: h['i']), cues, text, at

def score(words, hits, cues):
    dur = max(1, words[-1].get('e', words[-1]['t']) - words[0]['t']) if words else 1
    terms = {h['phrase'].lower() for h in hits} | {c.lower() for _, c in cues}
    raw = sum(h['w'] for h in hits) + 1.5 * len(cues)
    per_min = raw / (dur / 60)
    s = min(100, round(per_min * 2.2 + 6 * min(len(terms), 8)))
    return s, terms, (s >= 45 and len(terms) >= 3)

def label_of(h, lang):
    p = re.sub(r'^(?:the|a|an|that|this|your|my|our)\s+', '', h['phrase'], flags=re.I)
    if re.search(r'[\u0900-\u097f]', p): return p
    return p[:1].upper() + p[1:]

def steps_from(words, s0, s1):
    """A procedure's steps: the sentence and the next ones while they go on about it, split at commas and 'then'."""
    txt = ' '.join(w['w'] for w in words[s0:s1 + 1])
    parts = [x.strip(' ,.;:।') for x in re.split(r',|\bthen\b|\band then\b|\bफिर\b|।|\.', txt) if len(x.strip(' ,.;:।').split()) >= 2]
    return parts[:4]

def closing(words, sents=None, D=None):
    """When the closing line starts: the last sentence, or a call to action's clause (at most 2 s before its word) when there is one."""
    if len(words) < 2: return None
    sents = sents or sentences(words); D = D if D is not None else words[-1].get('e', words[-1]['t']) + .3
    end = words[sents[-1][0]]['t'] if len(sents) > 1 else D
    toks = [clean(w) + ' ' for w in words]
    def opens(i):   # a call to action that starts on word i (it may run on into the next word: "like and share")
        m = re.search(CTA, ' ' + toks[i] + ''.join(toks[i + 1:i + 3]))
        return m is not None and m.start() <= len(toks[i])
    # only near the end (the last two sentences, or the last 30% of the talk): "follow the doctor's advice" early on isn't one
    late = min(sents[-2][0] if len(sents) > 1 else 0, next((i for i, w in enumerate(words) if w['t'] >= .7 * D), len(words) - 1))
    cta = [i for i in range(late, len(words)) if opens(i)]
    if cta:
        i = cta[0]; k = next(k for k, (a, b) in enumerate(sents) if a <= i <= b)
        end = min(end if k != len(sents) - 1 else D, max(words[sents[k][0]]['t'], words[i]['t'] - 2.0))
    return end

def plan(words, hits, E, tpl, lang, keep=()):
    """The timed inserts, by the rules in the module's docstring."""
    if not words: return [], []
    D = words[-1].get('e', words[-1]['t']) + .3
    sents = sentences(words)
    sent_of = {i: k for k, (a, b) in enumerate(sents) for i in range(a, b + 1)}
    text_of = lambda k: ' '.join(clean(w) for w in words[sents[k][0]:sents[k][1] + 1]) + ' '
    # where nothing medical goes: the hook, the last line (and a call to action from where it starts), personal or emotional lines
    blocked = [(0, 1.5)]
    end = closing(words, sents, D)
    if end is None: end = D
    blocked.append((end - .1, D + 1))
    for k in range(len(sents)):
        if re.search(EMOTION, text_of(k)): blocked.append((words[sents[k][0]]['t'] - .2, words[sents[k][1]].get('e', words[sents[k][1]]['t']) + .2))
    cap_starts = [c['words'][0]['t'] for c in (E or {}).get('captions') or [] if c.get('words')]
    cap_ends = [c.get('end') or c['words'][-1].get('e', c['words'][-1]['t']) for c in (E or {}).get('captions') or [] if c.get('words')]
    layout = LAYOUT.get(tpl, 'full')
    cands, notes = [], []
    for h in hits:
        w0 = words[h['i']]; k = sent_of.get(h['i'], 0); s0, s1 = sents[k]
        kind, f = h['kind'], dict(h['fields'])
        stxt = text_of(k)
        # what's near the word sharpens the scene: pain and a side for a joint; insulin with sugar; a vein
        if kind == 'anatomy':
            near = ' '.join(clean(x) for x in words[max(0, h['i'] - 3):h['i'] + 5]) + ' '
            if re.search(PAIN, near): f['pain'] = True
            for side, pat in SIDE.items():
                if re.search(pat, ' '.join(clean(x) for x in words[max(0, h['i'] - 3):h['i']]) + ' '): f['side'] = side
        if kind == 'cells' and f.get('show') == 'cells' and re.search(W(r'\binsulin\b', 'इंसुलिन'), stxt): continue   # the insulin scene shows it
        if kind == 'cell' and f.get('part') == 'insulin' and re.search(W(r'\bsugar\b', r'\bglucose\b', 'शुगर', 'ग्लूकोज'), stxt):
            m = re.search(W(r'\bsugar\b', r'\bglucose\b', 'शुगर', 'ग्लूकोज'), stxt); f['label2'] = m.group(0).strip().capitalize() if not re.match(r'[\u0900-\u097f]', m.group(0).strip()) else m.group(0).strip()
        before = ' '.join(clean(x) for x in words[max(0, h['i'] - 2):h['i']]) + ' '
        if kind == 'bloodflow' and f.get('state') == 'pressure' and re.search(W(r'\blow\b', 'लो', 'कम'), before): f['state'] = 'normal'   # low blood pressure: no wall pushed out
        if kind == 'bloodflow' and f.get('state') == 'valve' and not re.search(W(r'\bveins?\b', r'\bvaricose\b', 'नस'), stxt):
            kind, f = 'anatomy', {'organ': 'heart'}   # a heart valve: the heart, not a vein's valve
        if kind == 'bloodflow' and re.search(W(r'\bsugar\b', r'\bglucose\b', 'शुगर', 'ग्लूकोज'), stxt): f['sugar'] = True   # sugar in the blood: beads in the plasma
        if kind == 'cells' and f.get('show') in ('immune', 'infection') and re.search(W(r'\bbacteri\w*', 'बैक्टीरिया'), stxt) and f.get('show') == 'immune':
            m = re.search(W(r'\bbacteri\w*', 'बैक्टीरिया'), stxt); f['label2'] = m.group(0).strip().capitalize()
        if kind == 'procedure' and s1 - s0 < 5 and k + 1 < len(sents) and words[sents[k + 1][0]]['t'] - w0['t'] < 3:
            k += 1; s0, s1 = sents[k]; w0 = words[s0]   # a short lead-in: the steps start with the next line
        pend = None
        if kind == 'procedure':   # the line and the next ones while they go on (within 6 s, before the last line): the steps
            k1 = k
            while k1 + 1 < len(sents) and words[sents[k1 + 1][1]]['t'] - w0['t'] < 6 and words[sents[k1 + 1][0]]['t'] < end - .1: k1 += 1
            f['steps'] = steps_from(words, s0, sents[k1][1]) or [label_of(h, lang)]
            pend = words[sents[k1][1]].get('e', words[sents[k1][1]]['t']) + .25
            if not re.fullmatch(r'(?:tests?|scans?|check-?ups?|wash|cuff|टेस्ट|जांच|जाँच)', h['phrase'].lower()): f['title'] = label_of(h, lang)   # a bare 'test' says nothing as a title
        f['label'] = label_of(h, lang)
        if kind == 'procedure': f.pop('label')
        t0 = round(max(1.5, w0['t'] - .1), 2)
        if layout == 'split' and cap_starts:   # a split moves the captions: start where one starts (or ends), just before the word
            fit = [c for c in cap_starts + cap_ends if w0['t'] - .8 <= c <= w0['t'] + .05]
            if fit: t0 = round(max(1.5, max(fit)), 2)
        if kind == 'procedure': t1 = round(min(t0 + 6.0, max(t0 + 3.0, pend)), 2)
        else: t1 = round(min(t0 + 5.0, max(t0 + 2.6, min(words[s1].get('e', words[s1]['t']) + .25, t0 + 3.6))), 2)
        pri = h['w'] * (1.5 if h['concrete'] else 1) + (1 if f.get('pain') else 0) - (3 if re.search(INTRO, stxt) else 0)
        cands.append({'t0': t0, 't1': t1, 'kind': kind, 'layout': layout, **f, '_pri': pri, '_word': h['phrase'], '_t': w0['t']})
    # choose: the strongest first, keeping the rules
    chosen, total, left = [dict(k, _keep=True) for k in keep], sum(k['t1'] - k['t0'] for k in keep), list(cands)
    sig = lambda c_: (c_['kind'], c_.get('organ') or c_.get('state') or c_.get('show') or c_.get('part') or c_.get('layer'))
    while left:   # the strongest first; a scene already chosen counts for less the second time, so the video shows what it says, not one thing over
        c = max(left, key=lambda c_: c_['_pri'] - 6 * sum(sig(o) == sig(c_) for o in chosen) - .01 * c_['t0']); left.remove(c)
        cut = [b for b in blocked if c['t0'] < b[1] and b[0] < c['t1']]
        if cut:
            # trim the end before a blocked stretch if at least 2 s is left
            b = min(cut, key=lambda b: b[0])
            if b[0] > c['t0'] + 2 and b[0] >= c['_t']: c['t1'] = round(b[0], 2)
            else: notes.append(f'{c["_t"]:.2f} "{c["_word"]}": skipped, it falls in {"the hook" if b[1] <= 1.6 else "the last line or a call to action" if b[1] > D else "a personal moment"}'); continue
        if any(abs(c['t0'] - o['t0']) < 5.5 or (c['t0'] < o['t1'] + 1.5 and o['t0'] < c['t1'] + 1.5) for o in chosen):
            notes.append(f'{c["_t"]:.2f} "{c["_word"]}": skipped, too close to another scene'); continue
        room = .37 * D - total
        if c['t1'] - c['t0'] > room and room >= (3.0 if c['kind'] == 'procedure' else 2.2): c['t1'] = round(c['t0'] + room, 2)   # shorter, to fit
        if total + (c['t1'] - c['t0']) > .37 * D + .01:
            notes.append(f'{c["_t"]:.2f} "{c["_word"]}": skipped, the video already has its share of B-roll'); continue
        chosen.append(c); total += c['t1'] - c['t0']
    chosen = sorted((c for c in chosen if not c.get('_keep')), key=lambda c: c['t0'])
    for a, b in zip(chosen, chosen[1:]):   # never two at once
        if a['t1'] > b['t0'] - .3: a['t1'] = round(b['t0'] - .3, 2)
    if lang.startswith('hi'):
        for c in chosen: c['lang'] = 'hi'
    return chosen, notes

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('src'); ap.add_argument('--template'); ap.add_argument('--json'); ap.add_argument('--write', action='store_true')
    a = ap.parse_args()
    P, lang, words, E = load(os.path.abspath(a.src))
    tpl = a.template or (E or {}).get('template') or 'kinetic'
    if tpl not in TEMPLATES: sys.exit(f'✗ no template "{tpl}"')
    hits, cues, _, _ = scan(words)
    s, terms, medical = score(words, hits, cues)
    print(f'medical score {s}/100 ({len(terms)} health words): ' + ('a medical or health video' if medical else 'not a medical video: B-roll as usual'))
    if terms: print('  heard: ' + ', '.join(sorted(terms))[:400])
    keep = [b for b in (E or {}).get('broll') or [] if b.get('kind') not in MEDICAL_KINDS and isinstance(b.get('t0'), (int, float)) and isinstance(b.get('t1'), (int, float))]
    chosen, notes = plan(words, hits, E, tpl, lang, keep) if medical else ([], [])
    if medical:
        print('moments that could carry a medical scene:')
        seen = set()
        for h in hits:
            t = words[h['i']]['t']
            if (h['kind'], round(t)) in seen: continue
            seen.add((h['kind'], round(t)))
            print(f'  {t:6.2f}  "{h["phrase"]}"  → {h["kind"]} {json.dumps(h["fields"], ensure_ascii=False)}')
        D = words[-1].get('e', words[-1]['t'])
        share = sum(c['t1'] - c['t0'] for c in chosen) / max(D, .1)
        print(f'the plan ({TEMPLATES[tpl]["name"]}, layout {LAYOUT.get(tpl)}; {len(chosen)} scenes, {share:.0%} of the video):')
        for c in chosen:
            f = {k: v for k, v in c.items() if not k.startswith('_') and k not in ('t0', 't1', 'kind', 'layout')}
            print(f'  {c["t0"]:6.2f}–{c["t1"]:<6.2f} {c["kind"]:<10} on "{c["_word"]}"  {json.dumps(f, ensure_ascii=False)}')
        for n in notes: print('  · ' + n)
    out = [{k: v for k, v in c.items() if not k.startswith('_')} for c in chosen]
    if a.json:
        json.dump({'score': s, 'medical': medical, 'terms': sorted(terms), 'template': tpl, 'broll': out,
                   'moments': [{'t': words[h['i']]['t'], 'words': h['phrase'], 'kind': h['kind'], 'fields': h['fields']} for h in hits]},
                  open(a.json, 'w'), ensure_ascii=False, indent=1)
        print(f'✓ {a.json}')
    if a.write:
        if not P or E is None: sys.exit('✗ --write needs a project with edit.json (plan.py --template <name> first)')
        if not medical: sys.exit('✗ not a medical video: nothing written')
        keep = [b for b in E.get('broll') or [] if b.get('kind') not in MEDICAL_KINDS]
        mine = [b for b in out if not any(k['t0'] < b['t1'] and b['t0'] < k['t1'] for k in keep)]
        E['broll'] = sorted(keep + mine, key=lambda b: b['t0'])
        json.dump(E, open(os.path.join(P, 'edit.json'), 'w'), indent=1, ensure_ascii=False)
        print(f'✓ {len(mine)} medical scenes in {os.path.join(P, "edit.json")} (run plan.py --check)')

if __name__ == '__main__': main()
