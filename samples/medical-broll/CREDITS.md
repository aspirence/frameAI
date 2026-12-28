# Medical B-roll samples · sources and licences

These are test edits made with frameAI's edit skill (`plugin/skills/edit/`), to show the medical B-roll kinds. They are **synthetic
test clips**, not real people talking: the sandbox that made them could not reach Wikimedia Commons, NIH, CDC or the Internet Archive
(its network policy refuses those hosts), so no licensed recording of a health professional could be downloaded. As the brief allows
for that case, each clip is frameAI's own offline voice reading a short script over a public-domain medical photograph, and each is
labelled "SYNTHETIC TEST CLIP" in its top band. The scripts were written for these tests; nobody real is shown or quoted.

| Sample | Template | What it is |
|---|---|---|
| `blood-pressure/` | Breakdown | English, a doctor's script about blood pressure, cholesterol and the cuff test |
| `diabetes-hindi/` | Kinetic | Hindi, a doctor's script about insulin and blood sugar |
| `small-cut/` | Darkroom | English, a script about skin, bacteria, white blood cells and inflammation |

The negative test (a budgeting tip, not medical) was edited too, to prove that medical B-roll doesn't trigger and that ordinary edits
are unchanged; it isn't shipped here.

## The parts

- **Voice:** Kokoro v1.0 (Apache License 2.0), run offline by `core/tts/tts.py` (voices `am_michael`, `hf_alpha`, `af_heart`; the
  negative test `am_adam`). `core/tts/LICENSE-Apache-2.0.txt`.
- **Picture (the three medical clips):** "Fundus photograph of normal left eye", by Mikael Häggström, from Wikimedia Commons
  (https://commons.wikimedia.org/wiki/File:Fundus_photograph_of_normal_left_eye.jpg), dedicated to the public domain under
  **CC0 1.0** (Häggström M. (2014), "Medical gallery of Mikael Häggström 2014", WikiJournal of Medicine 1 (2), public domain). The copy
  used is the one shipped in the scikit-image 0.26.0 wheel from PyPI (`skimage/data/retina.jpg`), whose documentation states that
  source and licence; the wheel was the only route to it from the sandbox.
- **Picture (the negative test):** "Coffee cup", by Rachel Michetti, courtesy of Pikolo Espresso Bar, **CC0** (scikit-image's
  `skimage/data/coffee.png`, documented as "No copyright restrictions. CC0 by the photographer").
- **Speech to text:** Whisper (MIT) through faster-whisper: `small` for English, `large-v3-turbo` for Hindi.
- **The B-roll scenes:** `core/edit/medical.js`, ported from the demo code of the frameAI styles Anatomy Orbit, Bloodflow Anatomy,
  Clinical Cells, Glowing Cell, Tissue Cutaway and Clinical Procedure, which come from **doorlessai/explainer-video (MIT,
  `core/explainer/LICENSE`)**, drawn with three.js (MIT).
- **Fonts, cut-out model, sound effects:** as in `core/edit/CREDITS` (OFL fonts, MODNet under Apache 2.0, synthesised sounds).

## Limits of these samples

- There is no face in the picture, so the person and face finders guess one from the cut-out of the photograph. The face-clearance
  rules ran (check.mjs) but against that guess, not a real face; with a real speaker the layouts keep the face clear as they always do.
- The voice is synthetic and the Hindi voice is plain; a real clip would sound like a person.
