# Medical B-roll · test rounds

Each sample was run through the real pipeline (`takes.py` → `assemble.py` → `plan.py` → `medical.py --write` → `plan.py --check` →
`still.mjs` → `check.mjs` → `build.sh --small`), and stills at every insert's start, middle and end were looked at. `edit.json` beside
each video is the edit as delivered: `medical.py`'s plan plus the changes Claude made to it, noted below.

## Detection

| Clip | Score | Verdict |
|---|---|---|
| blood-pressure (English) | 100 | medical: blood pressure, heart, arteries, cholesterol, plaque, clot, test, cuff, doctor … |
| diabetes-hindi (Hindi, Whisper large-v3-turbo) | 100 | medical: डॉक्टर, डायबिटीज, पैंक्रियास, इंसुलिन, कोशिकाओं, खून, शुगर, टेस्ट |
| small-cut (English) | 100 | medical: skin, layers, bacteria, immune, white blood cells, inflammation, bandage, doctor … |
| budget-tip (negative) | 0 | not medical: no medical B-roll, nothing changed |

## Round 0: the scenes alone

Each kind drawn by itself at 1080×1920 and 1080×960 (the split layout's half), 30 variants.
- Anatomy framed the organ too tightly → the camera keeps context (span about 2.4× the part).
- A procedure step without a tool word ("It fills with air") got a sample tube → a step keeps the last named tool; the instrument
  was tiny → the camera fits the instrument's own size.
- Tissue with `names` repeated "Epidermis" as its main label → the main label stays off when the layers are named.
- A joint's lower bone didn't draw (back faces) → both sides drawn. Mitochondria hid behind the nucleus → moved forward, closer lens.
  The membrane's pin missed the membrane → it sits on the hull. Germs too small → bigger. A pair (kidneys) had one leader to the
  spine between them → one leader to each. ATP filled the frame → smaller.

## Round 1: blood-pressure in Breakdown (split)

- The procedure's instrument ran into its step's title in the half frame → lower and smaller in wide panels. The pressure arrows were
  hairlines → thicker.
- `medical.py` put the first scene on "the question I hear most is about blood pressure" → a line that only names the topic now waits
  for the line that explains it; "the pressure … stays high" is recognised; a procedure skips a short lead-in ("The test is simple.").
- A call to action was matched across two words ("out. Follow") and blocked the end too early → fixed. The planner chose the same
  scene twice → a repeat now counts for much less; an insert is shortened to fit the 37% share instead of dropped.
- `check.mjs`: the end card sat on the face guessed from the photograph → no end card (the last caption says it).

## Round 2: diabetes-hindi in Kinetic (full), small-cut in Darkroom (plate)

- `plan.py --check` put the Hindi "last line" at 9 s: Whisper's Hindi has few full stops → `medical.py` and the checks share one rule
  (`medical.closing`), which also ends a Hindi sentence on है / हैं / करें and long pauses.
- The insulin label disappeared halfway → it stays; the sugar label joins it once insulin docks.
- Darkroom printed the label twice (in the scene and under the plate) → a medical scene's plate line is `caption`.
- Claude's changes to the plan: insulin moved to its second mention (where the speaker explains it, with label2 "शुगर"); the skin's
  layers named with the speaker's words ("Thin outer layer", "Thicker layer"; the fat, not mentioned, left unnamed); the second scene
  of small-cut moved to "white blood cells … swallow the bacteria". Four Hindi caption words Whisper got wrong were fixed.

## Round 3: the finished videos

- In diabetes-hindi, "शुगर खून में" (sugar in the blood) pointed at a red blood cell → new `sugar` option: glucose beads in the plasma,
  the label points at one in the open.
- `check.mjs` reported a full-screen scene's labels on the face as the scene faded out → labels of layouts that cover the picture
  aren't tested against the face; the ones in split, window, cards and behind are.
- Labels in the plate were small and faint on pink and yellow tissue → bigger type in panels, a dark keyline.
- The closing caption (blood-pressure) and one Darkroom caption (small-cut) sat on the face guessed from the photograph → captions
  placed lower (`place`) and one caption group split. Not B-roll problems: an artefact of a clip with no real face.

## Review pass

A separate review of the diff found, and these were fixed: "follow" early in a video ended all B-roll after it (a call to action now
counts only near the end); "blood" and "cells" took the words of "white blood cells", "blood test" and "cell membrane" (the plain words
now match last); Devanagari matched inside longer words (दिल्ली → heart, जीना → DNA); "low blood pressure" drew high pressure; "heart
valve" drew a vein's valve; सेल्स (sales) and नसें (also nerves) are gone; `check.mjs` misread an edit without captions and depended on
the working folder; `--write` didn't count the B-roll already there; labels on Golden Hour's cards weren't reported to `check.mjs`.

## Final

- `check.mjs`: ✓ all three samples (text and medical timing); ✓ the negative edit.
- `plan.py --check`: ✓ all four.
- No regression: the non-medical edit rendered by main and by this branch is pixel-identical at 12 frames (hook, number, list,
  callout, captions), and `plan.py --check` and `check.mjs` print the same on both.
