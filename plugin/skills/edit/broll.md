# B-roll

An insert shows what the speaker is talking about, at the moment they say it, for 1.5–5 seconds. Each one is an entry in
`edit.json`'s `broll`:

```json
{"t0": 3.62, "t1": 6.45, "kind": "word", "text": "E = mc²", "sub": "all these equations", "layout": "behind", "skin": "chalkboard"}
```

`t0` and `t1` are when it's on; the kind draws what it shows, the layout places it, the skin gives it its look. Start it on the word
it shows (a few frames before is fine), and let it go when the speaker moves on. Use about one every 6–10 seconds, and never two at
once.

## Kinds

| kind | shows | fields |
|---|---|---|
| `number` | a number that counts up, with what it counts; a ring fills for a percentage | `value` ("2.4M", "87%", "$300"), `label`, `from` (where the count starts, default 0) |
| `list` | items that appear one by one with a tick | `title`, `items` (strings), `at` (the time each item appears, on the video's clock; default every 0.45 s) |
| `steps` | the same, numbered | as `list` |
| `versus` | two sides, one above the other on 9:16; the winner lights up | `a`, `aNote`, `b`, `bNote`, `winner` (`"a"` or `"b"`), `decide` (seconds in, default 1.1) |
| `chart` | bars that grow, each value counting up; or a line | `title`, `bars` ([{`label`, `value`}]), `hi` (the bar that matters, 0-based; the others go quiet), `prefix`, `unit`; for a line: `values`, `labels` |
| `timeline` | dates down a line, each with a few words | `points` ([{`label`: "1969", `text`: "…"}]), `at` |
| `quote` | words in big type, marked words highlighted one by one | `text`, `mark` (words to highlight), `by` |
| `screen` | a phone: a search being typed, a chat, a notification or a note | `app` (`search`, `chat`, `notify`, `note`), `text`; for a chat, `messages` ([{`from`: "them" or "me", `text`}]) or `text` + `reply`; `title` for a notification or note |
| `word` | one word or a short formula, big, letter by letter, on a disc in the accent colour | `text`, `sub` (a line under the disc) |
| `map` | a world map that zooms to a place, a pin, and a route from another | `lat`, `lon`, `place` (its name), `from` ({`lat`, `lon`}), `zoom` (default 2.6) |
| `media` | their own picture or clip, slowly pushed in | `src` (a file in the project folder), `zoom`, `focus` ([x, y]), `caption` |

Everything a kind shows must be true to what the speaker says: their numbers, their names, their words. A `screen` shows what they
describe (what they searched, the message they got) without logos or real app names. Write titles in a few words, in the speaker's
language.

## Layouts

Each template has its own; use only those (`templates.md`).
- **`full`** (Kinetic, Breakdown): the insert fills the frame; the captions rest.
- **`behind`** (Kinetic, Golden Hour): the insert replaces the room behind the speaker, who stays in front and steps back so it
  shows above their head. It needs the speaker's cut-out (the build makes it). The captions go on.
- **`cards`** (Golden Hour): a photo card floats up beside the speaker, on the side away from their face: level with the chin when
  there's room beside the face, else under the chin, smaller. Give it a `caption` in a few words, hand-written under the picture.
  The captions rest.
- **`plate`** (Darkroom): the picture darkens and the insert hangs over it like a framed print, with a `label` in small capitals
  under it. The captions rest.
- **`window`** (Darkroom): a panel on the wall beside the speaker, behind their cut-out, as wide as the room beside their face
  allows (a third to almost half the frame). The captions go on, below it.
- **`split`** (Breakdown, Overdrive): the insert fills the top half; the speaker moves to the bottom half, zoomed out until their head
  fits. The captions go on, at the join, and move with it as it slides in and out. A caption that began during the split stays at
  the top until it ends.
- **`pip`** (Breakdown): the insert fills the frame and the speaker stays in a circle at the bottom left. The captions rest.
- **`flash`** (Overdrive): the insert glitches in and out in slices, short and hard. The captions rest.

Add `"captions": true` to an insert to keep the captions on where they'd rest. Small panels (cards, window) draw their type
bigger by themselves; `ui` (1 = normal) changes it.

## Skins: the look, from frameAI's styles

Run `python core/edit/skins.py "<the topic in a few words>"`. It lists the styles whose topics fit, best first:
- their slug and name;
- light or dark, their background, ink and accent colours;
- their type, texture and motion.

Put the slug in an insert's `skin`, or in edit.json's `skin` for every insert. Choose a style whose look suits the template and the
footage: a dark style for Darkroom, a warm or paper one for Golden Hour, a clean light one for Breakdown, a loud one for Overdrive.
- `skins.py --show <slug>` prints one style's skin.
- `skins.py --tags money,business` picks by topic tag: tech, science, money, business, history, world, engineering, creators,
  mind, health, crime, art, travel, gaming, daily, music, fitness, family or food.
- To nudge one value for a single insert, add `look`, such as `{"accent": "#2F6BFF"}`.

A skin is the style's colours, type and texture, drawn with frameAI's explainer parts. The style's own scenes aren't in it.

## Their own clips and pictures

Copy the file into the project folder and use `media` with `src` as its name there. For a clip, the build makes its frames
(`broll/<name>/`) and plays it from the start for as long as the insert lasts: trim it first if they want another part
(`ffmpeg -ss <start> -t <length> -i in.mp4 -an clip.mp4`). Pictures and clips fill their layout and are cropped to it; `focus`
keeps the part that matters in view.

## Medical and health videos

When the speaker is a doctor or another health professional, or anyone talks about the body, a disease, a medicine, a test or a
treatment, the B-roll can be drawn as frameAI's medical styles' own scenes: a body that turns to the organ they name, blood moving
through an opened artery, cells, one cell close up, skin cut away, the steps of a test. Every other video keeps the kinds above.

### 1. Find out

After the cut (`assemble.py`) and the plan (`plan.py --template <name>`), run

    python core/edit/medical.py <project>

It reads the cut's `words.json` (it works on any `words.json` from `hear.py` too) and prints:
- a score out of 100 and its verdict: a medical or health video, or not;
- the health words it heard, in English, Hindi (Devanagari) or Hinglish: organs (heart, दिल, किडनी), blood and vessels (blood pressure,
  बीपी, cholesterol), germs and immunity (bacteria, इम्युनिटी), cell-level words (insulin, इंसुलिन, DNA), skin and joints (सूजन, घुटना),
  tests and treatments (blood test, टेस्ट, इंजेक्शन), and words that say a health worker is speaking (doctor, मरीज, इलाज);
- each moment that could carry a scene: its time, the words and a suggested kind with its fields;
- a timed plan that keeps the rules below, in the template's layout, with the moments it left out and why.

The verdict is only a suggestion. You decide, and tell the user in one line when you show the plan, such as "It's a health video,
so the B-roll will be drawn as medical scenes (Clinical Cells, Anatomy Orbit…): say if you'd rather have the usual kinds." If they
say no, use the kinds above. A video that doesn't score as medical gets no medical scenes unless the user asks for them.

`python core/edit/medical.py <project> --write` puts the plan into `edit.json`'s `broll` (medical inserts already there are replaced,
the rest are kept). Then go through it as you would any B-roll: change the label to the words they use, pick a better moment, drop
one. `--json plan.json` writes the score, the moments and the plan for you to read instead.

### 2. The kinds

Each one draws its style's own scene: its ground, materials, light and lettering. A `skin` changes nothing. Each takes `label` (its
words; when left out, the plain name of what is shown, in `lang`) and `lang` (`en`, `hi`).

| kind | style | shows | fields |
|---|---|---|---|
| `anatomy` | Anatomy Orbit | a body that turns as the camera moves in; the named part turns gold while the rest fades, with a halo title and a teal leader | `organ` (brain, thyroid, lungs, heart, liver, gallbladder, stomach, pancreas, spleen, kidneys, intestines, colon, appendix, bladder, uterus, prostate, esophagus, trachea, spine, back, neck, knee, hip, shoulder, elbow, wrist, ankle, ribs, pelvis, skull), `side` (`left` or `right`: the body's own), `pain` (true: gold rings open out from the spot, for "where it hurts") |
| `bloodflow` | Bloodflow Anatomy | a vessel cut open along its length on the cobalt plate, red cells moving through it | `state`: `normal`, `narrow` (fatty plaque on the wall, the cells squeeze past), `blocked` (plaque and a clot, the cells pile up), `pressure` (the wall pushed out on every beat, arrows on both sides), `valve` (a vein's two leaflets open, then close); `vessel` (`artery`, `vein`), `sugar` (true: glucose as small bright beads in the blood, for "sugar in the blood"; the label then points at one), `note` (one or two short lines under the label, their words) |
| `cells` | Clinical Cells | a sheet of cells in wet, warm light on the cool blue ground | `show`: `cells`, `immune` (a white blood cell reaches out and swallows a germ), `bacteria` (rods drifting and dividing), `virus` (spiked particles landing on the cells), `infection` (germs and a white blood cell arriving), `cancer` (a cluster of larger, darker cells growing among normal ones); `label2` (a second label, low in the frame: the other thing in the scene) |
| `cell` | Glowing Cell | one cell close up, its membrane a refracting film, in the style's fluid, blur and glow | `part`: `cell`, `membrane`, `nucleus`, `dna` (the nucleus opens to a double helix), `mitochondria`, `energy` (a mitochondrion releasing ATP), `insulin` (insulin docks on the surface, then sugar passes into the cell); `label2` (for `insulin`: the sugar's label, which comes in once it docks) |
| `tissue` | Tissue Cutaway | a cut block of tissue on the grey-green cyclorama: cells over a wavy membrane, connective tissue, a vessel, fat | `layer`: `skin`, `lining` (cells with beating cilia), `joint` (bone, cartilage, the fluid between); `state`: `healthy`, `inflamed` (the vessel widens, white cells leave it, the tissue swells and warms), `wound` (a gap through the outer layers under an amber scab), `healing` (the gap closes), `worn` (a joint's cartilage thins and roughens); `names` (true: each layer named; or a list of names, top first, `""` to leave one out) |
| `procedure` | Clinical Procedure | the teal operating field, one instrument per step, the step's words in big white type and the style's mint rail | `steps` (one to five: their words, as strings or `{"text", "tool"}`), `title` (the procedure's name, in small capitals above), `at` (each step's start, on the video's clock; default: the steps share the time). `tool`: `syringe`, `tube` (a sample tube filling), `scanner`, `stethoscope`, `scope`, `scalpel` (a dotted line, no cut shown), `suture`, `bandage`, `pill`, `cuff`, `ecg`, `xray`, `drip`, `wash`, `clamp`; left out, the step's words choose it, else the step before's |

```json
{"t0": 6.28, "t1": 9.88, "kind": "bloodflow", "layout": "split", "state": "pressure", "label": "Pressure"}
{"t0": 4.32, "t1": 7.9, "kind": "anatomy", "layout": "full", "organ": "knee", "side": "left", "pain": true, "label": "Left knee"}
{"t0": 10.12, "t1": 13.65, "kind": "cells", "layout": "plate", "show": "immune", "label": "White blood cells", "label2": "Bacteria"}
{"t0": 6.29, "t1": 11.1, "kind": "cell", "layout": "full", "part": "insulin", "label": "इंसुलिन", "label2": "शुगर", "lang": "hi"}
{"t0": 2.88, "t1": 6.48, "kind": "tissue", "layout": "plate", "layer": "skin", "names": ["Thin outer layer", "Thicker layer", ""], "label": "Skin"}
{"t0": 23.54, "t1": 27.73, "kind": "procedure", "layout": "split", "steps": ["A cuff goes around your arm", "it fills with air", "it slowly lets the air out"]}
```

What a medical scene shows has to be what the speaker says, and right:
- Show only what they say. A scene of a clot for "a clot can block the flow"; no clot when they only mention blood. No numbers, doses,
  drug names or claims they didn't make, in a label or anywhere else.
- Labels are their words or the plain name of the thing, in their language: "दिल" in a Hindi video, "Heart" in an English one.
- The anatomy is placed as in the body: the heart left of the middle, the liver on the right, the right kidney a little lower than the
  left. `side` is the body's own: on an anterior view the body's left is on the right of the screen, as in an atlas.
- Nothing gory: no blood outside a vessel or a sample tube, no open wounds beyond the scab, an incision only as a dotted line.

### 3. When they go

`medical.py` times its plan by these rules, and `plan.py --check` and `check.mjs` hold them:
- Start on the word that names the thing (a few frames early is fine). With `split`, start where a caption starts, just before it.
- Each lasts 2–5 s; a procedure up to about 6 s.
- About one every 6–10 s, and never two at once (`plan.py --check` and `check.mjs` call two that start under 4 s apart too close).
- None in the first 1.5 s (the hook), and none over the closing line or a call to action ("follow for more", "फॉलो करें").
- None over a personal or emotional moment (a loss, a fear, their family): the speaker's face carries those.
- All the B-roll together stays at or under about 35–40% of the video.
- Concrete things first: an organ, cells, blood, a test, over a line that only names the topic ("today let's talk about…").
- In the template's own layouts, keeping the face clear as they do: Kinetic `full`, Golden Hour `cards`, Darkroom and Monolith
  `plate`, Breakdown `split` (or `pip`), Overdrive `split` (its `flash` is too short for a scene), Margin Notes `cards`, Signal Lock `window`.

The scenes are drawn in 3D on the sandbox's software renderer: each frame of an insert takes about a second more to render than an
ordinary one.
