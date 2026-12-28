# The eight templates

Each template is a whole look: the pace of the cut, the grade, the captions, the hook, how joins are dressed, the B-roll layouts,
the callouts and the sounds. `core/edit/templates.json` holds the numbers; this page says what each one is for and how to use it.
Pick the one that fits the person and the subject, then use what that template offers. A template's elements are made to go
together; borrowing another template's callout or layout makes it look like neither.

Every template keeps text clear of the face and inside the 9:16 safe area. Their captions rest while the hook, a full-screen B-roll,
a card, a slam or a word behind the speaker is on.

Monolith, Margin Notes and Signal Lock follow the speaker frame by frame: `person.py --track` finds their face on every frame
(`track.json`), and the frame, the tags and the marks go where they go, a beat behind, so they settle instead of shaking.

## Kinetic

Big lowercase words in Inter Tight that blur-pop in as they're said, three at a time, the key ones bigger and in yellow. A punch-in
on every join. B-roll lands full screen with a punch and a flash, or replaces the room behind the speaker: they step back and the
B-roll fills the space above their head.

- **For:** talking straight to camera: tips, opinions, hot takes, a story told fast.
- **Pace:** tight (0.12 s pauses inside a line, 0.08 s between lines).
- **Hook:** `slam`: the words land one by one, big, on a dark band.
- **B-roll layouts:** `full` (default), `behind` (the speaker cut out in front; needs the cut-out, which the build makes).
- **Callouts:** `word`: a big word in the accent colour that pops in where you put it.
- **Behind:** one big lowercase word behind the head, when `plan.py` says there's room above it.
- **Captions:** mark a punchline word `"big": true` or `"hi": true` for the accent.
- **Sound:** a punch on each join, a hit for the hook, a whoosh in and a swish out for B-roll, a rise for the word behind.

## Golden Hour

A warm, soft picture with a gentle vignette. Calm lowercase words in DM Sans that rise in, a line at a time. One group per video in
a golden Fraunces italic, written on. Hand-written notes in Caveat, with arrows that draw themselves. B-roll on photo cards that
float up beside the speaker, tilted and bobbing, with a hand-written caption under the picture.

- **For:** vlogs, routines, advice, lifestyle, anything personal.
- **Pace:** natural (0.22 / 0.15 s).
- **Hook:** `serif`: a lowercase line in Fraunces, the `*marked*` word in italic gold.
- **B-roll layouts:** `cards` (default; give the card a `caption`), `behind`. The card goes on the side away from the face and stays
  there: beside the face when there's room, else under the chin.
- **Callouts:** `note`: hand-written, slightly tilted; give `to` ([x, y], 0–1) for an arrow to what it points at.
- **Captions:** make the line that carries the point a `"serif": true` group (one per video).
- **Sound:** soft swishes, a scribble under each note, a ding for a word.

## Darkroom

An editorial studio look. The room falls dark and cool while the speaker stays lit, through their cut-out. Small capitals in Space
Grotesk, widely spaced, that track in. Groups marked `serif` rise letter by letter in big Bodoni Moda, the last word in italic. Slow
push-ins, wide/close changes at joins, a soft focus pull on each join and a light that sweeps across as a section opens. B-roll framed
like a gallery print over the darkened picture, or as a panel on the wall beside the speaker.

- **For:** interviews, expertise, founders, serious or premium topics.
- **Pace:** relaxed (0.35 / 0.30 s): it lets the words land.
- **Hook:** `editorial`: big Bodoni lines; add a `kicker`, a few words in small spaced capitals above them.
- **B-roll layouts:** `plate` (default; add a `label` under the print, or `caption` for a medical scene, which labels itself: `broll.md`), `window` (a panel beside the speaker, on the side away from
  their face, under their cut-out).
- **Callouts:** `label`: small spaced capitals, with a line to `to` if you give one.
- **Captions:** one or two `"serif": true` groups, short (three or four words).
- **Cut-out:** the whole video, for the lit speaker. It's the slowest template to build.
- **Sound:** a low thud for the hook, a quiet whoosh for B-roll, a swish as each serif group rises.

## Breakdown

Explains as the speaker talks. Sentence-case captions in a white box that grows with the words, key words marked in yellow
highlighter. Numbered chapters slide in at the top. Labels in a mono pill. B-roll fills the top half while the speaker moves to the
bottom half, zoomed out so their whole head fits.

- **For:** explainers, how-tos, science, money, news, lessons.
- **Pace:** natural.
- **Hook:** `title`: a white box with the line, the `*marked*` words highlighted; add a `chip`, a few words in a blue pill above.
- **B-roll layouts:** `split` (default; the top half), `full`, `pip` (B-roll full screen with the speaker in a circle).
- **Callouts:** `label`: a mono pill; give `to` for a line and a dot pointing at something.
- **Chapters:** `{"t0", "t1", "n", "title"}` when the video moves to its next part; two or three in a minute.
- **Captions:** mark key words `"hi": true` for the highlighter, one or two per sentence at most.
- **Sound:** a whoosh for each chapter and B-roll, pops for labels, ticks as list items appear.

## Overdrive

Loud and fast. Punchy colour with a warm and teal grade. Slanted Montserrat Black italic capitals with a thick outline, a line at a
time, the word being said lit in lime. A new zoom at every join, with punch-ins, whip pans and flashes. Slams in Anton: a number or a
word that hits with a shake and a colour split, over everything. B-roll glitches in and out.

- **For:** hype, gaming, fitness, motivation, sport, challenges.
- **Pace:** tight.
- **Hook:** `slam`, with a white flash on its first frame.
- **B-roll layouts:** `flash` (default; glitch slices in and out, short: 0.9–2.2 s), `split` (and for a medical scene, which needs 2–5 s to be seen).
- **Callouts:** `slam`. A slam may cross the face for under a second; mark it `"overFace": true` when it does.
- **Captions:** mark the hardest word `"hi": true`: it turns hot pink and shakes the picture.
- **Sound:** hits for the hook, slams and B-roll; whooshes on joins; punches for words.

## Monolith

Cinematic and quiet. The room falls dark and almost colourless while the speaker stays lit, a soft light on their face that goes
where they go. Tall condensed Anton capitals rise out of their line as they're said, the key word in warm sand. The frame follows the
speaker like a camera operator, a beat behind, with slow push-ins. One giant word stands on the wall behind them: it's part of the
picture, so it moves and grows with it, and the speaker passes in front of it.

- **For:** stories, personal essays, founders, one big idea said slowly.
- **Pace:** relaxed.
- **Hook:** `monolith`: tall capitals rising line by line, a thin rule drawn under them; mark the word that matters `*like this*`.
- **Behind:** one word on the wall (`scene`), at face height, so it needs no room above the head; 1.5–2.5 s. `"keep": true` keeps
  the captions on under it.
- **B-roll layouts:** `plate` (default), `behind`.
- **Captions:** three words at a time; mark the word that carries the line `"hi": true`.
- **Cut-out:** the whole video, for the lit speaker.
- **Sound:** a low thud for the hook, a rise as the word on the wall comes up.

## Margin Notes

Notes in the margin of what they're saying. Sentence-case captions in Space Grotesk, the key word under a yellow highlighter. Small
paper notes pinned beside their head, each with a thin line to a dot on their cheek: the dot stays on them, the note goes part of
the way as they move. A marker circle drawn by hand round their head on the word that points at them.

- **For:** teaching, explainers, commentary, notes on a book or an idea.
- **Pace:** natural.
- **Hook:** `notecard`: a tilted paper note with a small mono `kicker`, a line from it to the speaker; `*word*` gets the highlighter.
- **Tags:** two to four notes (kind `note`), a word or two each, numbered 01, 02… unless you give a `kicker`; `"hi": true` puts the
  highlighter on it. Beside the head where a note fits in two lines, else under the chin.
- **Marks:** `circle`, round the head, for about a second, on "I", "me", "each person".
- **B-roll layouts:** `cards` (default), `window`.
- **Captions:** mark one key word a sentence `"hi": true` for the highlighter.
- **Sound:** a pop as each note opens, a marker scribble for the circle.

## Signal Lock

A tech thriller. A cold teal picture with scan lines, REC and a running clock in the corner, a viewfinder's corners round the frame.
Thin brackets close in on the speaker's face, flash amber as they lock, and follow it with a live readout. Each key word they say
stacks up beside the lock as a mono label, typed on, that gets its tick. Captions type on word by word in a dark glass bar, and the
picture punches in hard on the marked words.

- **For:** tech, investigations, true stories, warnings: anything with tension.
- **Pace:** tight.
- **Hook:** `signal`: typed capitals in a dark frame with corner ticks, a `kicker` over it (default "live analysis").
- **Marks:** `lock`, the whole video (`plan.py` puts it in); `label` changes "SUBJECT 01".
- **Tags:** the key words as labels (kind `hud`), one to five, each from when it's said until the list clears together.
- **B-roll layouts:** `window` (default), `flash`.
- **Captions:** mark the two or three words that hit `"hi": true`: amber, with a punch-in.
- **Sound:** a tick as each label types on, a ding as the lock lands, a punch for each marked word.

## Choosing

| They say… | Template |
|---|---|
| "make it pop", "viral", a fast take or a tip | Kinetic |
| a vlog, a day, a feeling, advice to a friend | Golden Hour |
| "premium", "clean", an interview, their expertise | Darkroom |
| "explain", steps, numbers, a lesson | Breakdown |
| hype, gym, gaming, a challenge, "loud" | Overdrive |
| a story, an essay, one big idea, "cinematic" | Monolith |
| teaching, commentary, "annotate it", notes on a book or an idea | Margin Notes |
| tech, a warning, an investigation, "thriller" | Signal Lock |

When nothing points one way, suggest Kinetic for someone talking fast and close to the camera, Darkroom for someone sitting back
and speaking slowly, and Breakdown when the video is about numbers or steps.
