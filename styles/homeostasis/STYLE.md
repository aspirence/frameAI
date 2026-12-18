# Homeostasis

A talking-organ cartoon for health and biology explainers. The organs are the cast: a brain, a heart, a stomach, a
pancreas, a liver, the lungs, a white blood cell and a virus, plus a phone for the bad habits. Each is a soft-shaded
body with big round eyes, thick brows, a mouth that moves with its voice and black stick limbs. They live in a pink
inner world of rolling hills with golden fat cells, drift through a red blood vessel, and argue about what the viewer
is doing to them. Time cards ("HOUR 19", "NIGHT 2", "DAY 7") pop in between scenes, and every claim the film makes
appears as a caption with its study underneath.

The film is made for YouTube explainers and shorts in the "your organs when you…" mould: one habit or challenge,
followed through hours or days, organ by organ. Every frame and sound is made in code: no pictures and no samples.

## What it's made of

In `demo/`:
- `content.json` is the film: its title, its cast and their voices, and its shots. A new film is mostly a new copy of
  this file (see Writing a film).
- `film.js` times every beat to its voice line and draws each frame: the place, the camera, the cast reacting to
  whoever speaks, the captions, numbers and title.
- `engine/cast.js` draws the characters (`KINDS`), their faces (`MOODS`) and their arms (`POSES`).
- `engine/world.js` draws the places: the hills (`day`, `dusk`, `night`), the blood vessel and the plain stage for cards.
- `engine/fx.js` draws the time cards, the captions, the big numbers and the title.
- `engine/props.js` draws the props a character can hold, or that drift through a shot.
- `portrait.js` re-stages the film for 9:16 (see below).
- `music/score.py` writes the score (pizzicato bass, nylon guitar, kalimba hooks, shaker, snaps) to follow the scenes:
  a muffled strum and a heartbeat in the vessel, a music box at night, a flourish on each card.
- `mix.py` mixes the voices (panned to where each speaker stands), the effects and the ducked score.
- `build.sh` makes the film in one command. `sheet.js` draws test sheets of the cast.

## Writing a film

Pick one habit or change and a span of time, and tell it as 8 to 12 shots of short spoken lines. Most good films
run about a minute: a set-up with the whole team, three or four organs each hit in turn, a night or a turning point,
and a payoff with everyone back together.

**Every claim is a caption with a source.** Use real, findable studies or guidelines, and say what they found in plain
words: "Two short nights: hunger hormone ghrelin up 28%, fullness hormone leptin down 18%" with "Spiegel et al.,
Annals of Internal Medicine, 2004". Say when a study was in animals ("(in mice)"), keep its numbers and conditions
("under 6 hours a night"), and don't promise cures or give medical advice. The dialogue can joke; the captions can't
stretch the science. When unsure of a figure, leave the number out.

`content.json`:
- `title`: one or two lines, shown over the last shot.
- `cast`: each member's `kind`, Kokoro `voice`, `pitch` (semitones up, for a cartoon register) and `speed`. Give each
  character its own voice; the sample's are a good start.
- `shots`: each is a place with characters, or a card.
  - A card: `{ "card": { "icon": "clock" | "moon" | "calendar", "text": "HOUR 19", "hour": 2, "num": "7" }, "dur": 1.7 }`
    (`hour` sets the clock's hand, `num` the calendar's day).
  - A place: `bg` (`hills` or `vessel`), `look` for the hills (`day`, `dusk`, `night`), `cam` (from and to, each
    `[x, y, zoom]` in a 1920 × 1080 world whose ground is at y 880), `on` (who stands where: `x`, `size` around .8 to 1.4,
    `enter: "left" | "right"` to walk in, `float` for something that drifts, `prop` to hold from the start),
    `drift` (props floating through, such as `[{ "kind": "cube", "n": 9 }]`), `title: 1` on the last shot, and `beats`.
  - A beat is one spoken line: `who`, `say`, `mood`, `arms` ([left, right]), and as needed `react` (others' moods),
    `fx` (`sweat`, `zzz`, `vein`, `stars`, `spark` per character), `hop`, `wobble`, `wave`, `enter` (a walk-in on this
    line), `prop` (taken in hand on this line, kept to the end of the shot), `cam` (a punch-in to `[x, y, zoom]`),
    `cap` (`{ text, src }`, stays to the end of the shot), `stat` (`{ text: "+28%", label, x, y }` for its beat), and
    `gap` (seconds after the line). `who: "all"` with `lines: [...]` has several characters say it together.

Moods: `neutral`, `happy`, `excited`, `worried`, `sad`, `angry`, `grumpy`, `tired`, `shocked`, `smug`, `sly`, `sleep`,
`joy`, `dizzy`. Arms: `down`, `rest`, `up`, `cheer`, `wave`, `point`, `hip`, `chin`, `shrug`, `hold`, `head`, `stop`,
`fist`, `cover`. Props: `pizza`, `coffee`, `cookie`, `cube` (sugar), `apple`, `water`; a prop sits in the hand whose arm
is `hold`, or the right hand.

Staging that works: a speaker's line gets a punch-in `cam` (zoom 1.4 to 2) toward them; listeners `react`; a raised
pose drops when someone else speaks. Keep two or three characters in a shot and five at most at the end, spaced 250 or
more apart. Keep numbers (`stat`) clear of heads: x 960, y about 190 sits above the cast.

## The cast

`KINDS` in `engine/cast.js`: `brain`, `heart`, `stomach`, `pancreas`, `liver`, `lungs`, `wbc` (white blood cell),
`virus`, `phone`. Each kind is a shape (a Path2D in reference units, about 300 tall), its colours (`base`, `light`,
`dark`, `line`), where the face, shoulders and hips sit, and optional parts drawn behind (`back`, such as the heart's
vessels) or on the body (`detail`, such as the brain's folds). A new organ (kidney, gut, tooth, bone, skin cell…) is a
new entry in the same form; check it with `?test=moods&kind=kidney` and in the model sheet.

## Making a film

From the library's folder:
- `sh styles/homeostasis/demo/build.sh` makes everything: the voice lines, Kokoro voices, the pitch shifts, a whisper
  check that every line is understood, the mouth shapes, the sound events, the score, the mix, the subtitles
  (`homeostasis.srt`), the 1920 × 1080 film (`homeostasis.mp4`, −14 LUFS) and the 1080 × 1920 one (`homeostasis-9x16.mp4`).
- `sh build.sh draft` makes a quick 1280 × 720 film; `sh build.sh stills` makes the model sheet and a few frames;
  `sh build.sh vertical` makes only the 9:16 film (`homeostasis-9x16.mp4`) once the sound is built. A full build makes both.
- `node core/render/still.mjs styles/homeostasis/demo 12 26.5 --size 1280x720 --out /tmp/x` renders single frames;
  `--q 'test=sheet'` the whole cast, `--q 'test=moods&kind=brain'` one kind in every mood.

Check before handing over: look at frames from every shot (faces clear of captions and numbers, nobody cut off at the
frame's edge, props in view), read the whisper check (reword any line it mishears, unless it is a homophone), and
listen to the mix.

**9:16.** The same `content.json` makes a vertical film: render at a tall size (`--size 1080x1920`, or `sh build.sh vertical`
for `homeostasis-9x16.mp4`). `portrait.js` re-stages each shot for the tall frame: the cast closes up (four or more
stand in two rows), each camera key is re-framed to fit the characters it showed in 16:9 with their feet at two-thirds
of the height, captions wrap under the cast, numbers and the title sit above their heads, and the film's title opens
the first shot as a hook. Nothing in `content.json` needs changing for it; check a few tall stills, since a shot whose
16:9 framing relied on width (characters far apart) comes out smaller.

Fonts come from `core/fonts`.

## Credits

`demo/CREDITS` lists the voices, the font and the studies the sample cites.
