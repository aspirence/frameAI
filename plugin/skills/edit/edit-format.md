# edit.json

`python core/edit/plan.py <project> --template <name>` writes it; you finish it by hand; `plan.py <project> --check` checks it
and prints the timeline; `core/edit/page.js` draws it. Times are seconds on the cut (the finished video's own clock), as
`words.json` gives them. Positions are fractions of the frame: `x` 0 is the left edge and 1 the right, `y` 0 the top and 1 the
bottom.

```json
{
 "template": "breakdown",
 "skin": "dataviz",
 "captions": [{"words": [{"w": "only", "t": 0.38, "e": 0.49}, {"w": "two", "t": 2.48, "e": 2.71, "hi": true}], "end": 3.1}],
 "shots": [{"t0": 0, "t1": 3.6, "z": 1.0, "at": [0.54, 0.31]}],
 "joins": [{"t": 3.6, "kind": "line", "dress": "none"}],
 "hook": {"text": "only *two* studies", "chip": "the research", "t0": 0, "t1": 1.6},
 "broll": [{"t0": 1.6, "t1": 3.6, "kind": "chart", "layout": "split", "skin": "dataviz", "title": "studies so far",
            "bars": [{"label": "all", "value": 6}, {"label": "upper body", "value": 2}], "hi": 1}],
 "behind": [],
 "pops": [{"t0": 4.95, "t1": 5.8, "text": "lack of data", "x": 0.3, "y": 0.71}],
 "chapters": [{"t0": 3.67, "t1": 5.0, "n": 2, "title": "what's missing"}],
 "end": {"t0": 7.0, "text": "follow for part 2", "handle": "@theirhandle"},
 "sfx": [],
 "autoSfx": true
}
```

## The parts

**`template`**: `kinetic`, `golden-hour`, `darkroom`, `breakdown`, `overdrive`, `monolith`, `margin-notes` or `signal-lock`. To change it, run `plan.py --template <new> --force`
(it starts edit.json again) and put your hook, B-roll and the rest back.

**`skin`**: the B-roll look for every insert that doesn't name its own: a frameAI style's slug from `core/edit/skins.py`. Leave it
out to draw B-roll in the template's own colours.

**`captions`**: the groups that show together, in order. Each word is `{"w", "t", "e"}`: its text, when it starts and when it
ends. `end` is when the group leaves (the next group's start, or a little after the last word).
- Change a word's text to fix it; leave its times.
- Move words between groups where the meaning breaks. A group holds at most the template's number of words (3 in Kinetic and
  Overdrive, 5–7 in the others).
- `"hi": true` on a word: the template's accent (Kinetic yellow, Breakdown's highlighter, Overdrive hot pink with a shake).
- `"big": true` on a word (Kinetic, Overdrive) or a whole group (Kinetic): bigger.
- `"serif": true` on a group (Golden Hour, Darkroom): the template's serif line. Once or twice a video.

**`shots`**: how the picture is framed over time, from `plan.py`. `z` is the zoom (1 is the whole frame), `at` the point it zooms
about (the face). A new shot starts at a join or in the middle of a long stretch. Change `z` for a tighter or wider moment; keep
`at` on the face. `follow` (0–1) is how far the frame goes with the speaker as they move, a beat behind them (it needs `track.json`;
Monolith, Margin Notes and Signal Lock set it).

**`joins`**: where two pieces of the cut meet. `kind` is `pause` (a pause taken out inside a line), `line` (between lines),
`clip` (between takes) or `beat` (a new shot in a long stretch, not a cut). `dress` is how it looks: `punch` (a quick push in),
`whip` (a fast smeared pan), `flash` (a white flash), `zoom` (a zoom blur), `focus` (a soft focus pull) or `none`. `plan.py`
dresses them the template's way.

**`hook`**: the first seconds' promise.
- `text`: the line you wrote. `\n` breaks it, and `*word*` marks words in the accent.
- `t0`, `t1`: when it's on. It starts at 0. The captions rest under it, so end it where a caption ends: a caption half said
  when the hook goes shows its first words late (`plan.py --check` names the two times that fit).
- Extras by template: `kicker` (Darkroom: small spaced capitals above the line; Margin Notes: the note's small mono line; Signal
  Lock: the line over the frame), `chip` (Breakdown: a small pill above it).
- `style` changes how it shows (`slam`, `serif`, `editorial`, `title`, `monolith`, `notecard`, `signal`); leave it to the template.
- `y` places its top yourself; otherwise it sits below the chin, or below the mouth in a close-up, or above the brow when the face
  fills the frame: never on the eyes or the mouth.
- `"captions": true` keeps the captions on under it.

**`broll`**: the inserts, each `{"t0", "t1", "kind", "layout", "skin", …}`. See `broll.md` for the kinds and layouts. No two may
overlap.

**`behind`**: a big word behind the speaker's head: `{"t0", "t1", "text"}`, 1–4 s. Use it only where `plan.py` said there's room
above the head. It needs the speaker's cut-out (the build makes it).
- `y` sets its baseline yourself.
- `width` is how much of the frame's width it may fill (default 0.92).
- `color` and `font` override the template's. `case` (`upper`, `lower`) does too, in Darkroom and Breakdown.
- `"keep": true` keeps the captions on.
- `"scene": true` (Monolith's way): the word stands on the wall at face height instead, part of the picture: it moves and grows
  with it as the frame follows and pushes in, and the speaker passes in front of it. No room above the head needed; `width`
  (default 0.88) is how wide it is when the camera is closest.

**`pops`**: callouts, each `{"t0", "t1", "text", "x", "y"}`, in the template's kind unless `kind` says otherwise:
- `word` (Kinetic): a big accent word.
- `note` (Golden Hour): hand-written; `rot` tilts it; `to` [x, y] draws an arrow to that point.
- `label` (Darkroom, Breakdown): small capitals, or a mono pill in Breakdown; `to` [x, y] draws a line and a dot.
- `slam` (Overdrive): a huge word that hits with a shake; the captions rest while it's on.

Also on any pop:
- `size` scales it.
- `"overFace": true` when a slam is meant to cross the face; `check.mjs` lets it be.
- `"keep": true` keeps the captions on during a slam.

**`tags`**: words pinned beside the speaker's head that go where it goes (`track.json`), each `{"t0", "t1", "text"}`:
- `note` (Margin Notes): a paper note with a thin line to a dot on their cheek. `kicker` is its small line (default 01, 02…),
  `"hi": true` puts the highlighter on it, `side` (`left`, `right`) picks the side, `follow` (0–1, default 0.6) how far it goes
  with them, `size` scales it. A word or two; two notes at once at most.
- `hud` (Signal Lock): a label in the list beside the lock, typed on, amber while it's new. Give each the same `t1`, so the list
  clears together; five at most.

`kind` is the template's unless you give it.

**`marks`**: drawn round the speaker and going with them, each `{"t0", "t1", "kind"}`:
- `circle`: a marker circle drawn round the head (Margin Notes); `size` and `color` change it.
- `lock`: brackets that close in on the face and stay on it, with a readout (Signal Lock); `label` replaces "SUBJECT 01".

**`chapters`** (Breakdown): `{"t0", "t1", "n", "title"}`: a numbered card that slides in at the top.

**`end`**: `{"t0", "text", "handle"}`. A closing line and their handle over the last second or two. The captions rest unless
`"captions": true`.

**`sfx`**: extra sounds, `{"t", "type", "gain"}`. `type` is one of `whoosh`, `hit`, `pop`, `thud`, `swish`, `rise`, `scribble`,
`punch`, `tick`, `ding` or `riser`; `gain` is 0–1. The template already gives the hook, joins, B-roll, callouts, chapters and the
end their sounds; `"autoSfx": false` turns those off.

**`music`**: `{"src": "music.mp3", "gain": -20}`. Their own music only: a file in the project folder, under the voice, ducking
while they speak. `gain` is in dB.

**`place`**: `{"y": 0.62}` puts every caption at that height. Without it each caption finds its own: below the chin, else below the
mouth, else above the brow, wherever the face goes while it's on; below a `window` B-roll. During a `split` B-roll they sit on the
join, with or without `place`.

## Checks

`plan.py --check` marks with ✗ what will break and with ! what will read badly:
- a hook too short to read, or one that ends in the middle of a caption;
- B-roll of an unknown kind or layout, missing a field it needs, too short or too long, or overlapping another;
- a `split` B-roll that comes in during a caption: the caption jumps up to the join, so start it where a caption starts or ends;
- a missing media file or skin;
- a word behind the head with no room above it;
- callouts outside the safe area;
- tags with no text or an unknown kind, too long, too quick to open, or too many at once; marks of an unknown kind;
- shots without a zoom.

After it, `node core/edit/check.mjs <project>` plays the edit (every 0.2 s; `--step 0.05` looks closer) and reports, with the time
and the words:
- text on the face's eyes, nose or mouth (`sits on the face`), or over much of the head (`covers 18% of the face`);
- a B-roll window, card or circle over the eyes, nose or mouth (`covers part of the face`);
- two pieces running into each other: a caption and a callout, a label and the hook, a caption and a B-roll window (`runs into`);
- text off the frame or in the safe area's margins (the top band, the bottom band, the like and share buttons).

It knows the face from `look.json`: person.py finds it (YuNet) with its eyes, nose and mouth, twice a second; where there's a
`track.json`, on every frame.
