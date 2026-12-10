# edit.json

`edit.json` in the project folder is the whole edit. `core/captions/plan.py` writes the first one, with the captions only; you add the
rest. Times are seconds into the video. `x` and `y` are fractions of the frame, from the left and from the top (0–1).
`python core/captions/plan.py <project> --check` reads it, says what's wrong and prints the timeline.

```json
{
 "look": "pixel",
 "colors": { "text": "#ffffff", "dim": "#a9a9a9", "accent": "#ffe600", "frame": "#d9c6ef", "behind": "#cdb2ec" },
 "place": { "y": 0.2, "x": 0.5 },
 "size": 1,
 "uppercase": true,
 "captions": [
  { "lines": [
     { "big": false, "words": [ { "w": "How", "t": 0.0, "e": 0.18 }, { "w": "do", "t": 0.18, "e": 0.3 }, … ] },
     { "big": true,  "words": [ { "w": "to", "t": 1.42, "e": 1.5 }, { "w": "my", "t": 1.5, "e": 1.66 }, { "w": "videos?", "t": 1.66, "e": 2.3 } ] } ],
    "end": 2.56 }
 ],
 "hook": { "text": "How I caption\n*every video*", "t0": 0, "t1": 2.6, "kind": "title" },
 "frames": [ { "t0": 2.53, "t1": 4.88 } ],
 "pops": [ { "words": [ { "w": "Manual", "t": 6.62 } ], "x": 0.6, "y": 0.33, "until": 7.0 } ],
 "behind": [ { "text": "BEHIND", "t0": 13.2, "t1": 16.3, "y": 0.42 } ],
 "draw": [ { "text": "2", "label": "ways", "t0": 5.3, "t1": 6.1, "x": 0.3, "y": 0.3 } ],
 "zooms": [ { "t0": 24.5, "t1": 26.4, "z": 1.18, "at": [0.5, 0.35] } ],
 "cuts": [ { "t": 6.33, "type": "whip" } ],
 "sfx": [ { "t": 35.3, "type": "ding" } ],
 "autoSfx": true
}
```

## The whole video

| field | what it is |
|---|---|
| `look` | `pixel` (white pixel letters building word by word, each word grey for a moment then white, callouts in yellow pixel type), `bold` (white capitals with a black outline, the word being said in the accent colour), `clean` (white words on a soft dark box). |
| `colors` | `text`, `dim` (a word just arriving, in the pixel look), `accent` (callouts, `hi` words, the hook's `*words*`), `frame` (the border of `frames`), `behind` (the word behind the speaker). plan.py takes `frame` and `behind` from the video's own colours: a pale version of its most colourful one. |
| `place` | where the captions sit: `y` is the top of the caption block, `x` its centre. 9:16: `y` 0.2 (the top third). 16:9: `y` 0.75 (text is set 20% smaller in a wide frame). |
| `size` | all text bigger or smaller (1 = as designed; 0.85–1.2 is sensible). |
| `uppercase` | captions and labels in capitals (the pixel look's default). |
| `autoSfx` | `false` = only the sounds in `sfx`, none for the moments. |

## captions

Cards that replace each other. A card is one or two `lines`. The pixel look's rhythm is a small line that builds up, then the payoff
big (`"big": true`): "HOW DO I ADD CAPTIONS / **TO MY VIDEOS?**". A card can also be one big line on its own ("**BYE!**").
- `words`: `w` the word as shown (fix spelling, names, script; keep its `t`), `t` when it's said (it appears then), `e` when it ends.
  `"hi": true` puts it in the accent colour.
- `end`: when the card goes (plan.py: the next card's first word, at most 0.7 s after its last word).
- To join two cards, move the words into one card and keep their times. To split one, cut its `lines` into two cards.
- Captions step aside on their own while the hook, a callout, a behind word or a handwritten word is on. Give that element
  `"keep": true` to keep the captions.

## hook

The opening promise, on for `t0`–`t1` (start at 0; long enough to read: about 1 s plus 1 s for every 15 letters).
- `text`: lines separated by `\n`. `*word*` or `*several words*` = the accent colour; a line all in `*…*` is set bigger.
- `kind`: `title` (the words pop in big, over a soft dark band) or `type` (it types itself out word by word, like captions).
- `y` (top of the hook, default 0.17 on 9:16), `x`, `size`, `accent` (its own accent colour), `shade: false` (no dark band),
  `captions: true` (keep captions on under it).

## frames

The picture steps back into a border of flat colour, with a bounce, and comes back out at `t1`. Use it for a strong line, once or
twice in a video. `color` (default `colors.frame`), `pad` (the border, a fraction of the frame; default 0.075), `cy` (the picture's
centre while framed; default 0.5).

## pops

Callout words that pop in, bouncing, where you put them. Each item in `words` is a line of its own, stacked downwards ("each / word /
as a / text"), appearing at its `t`. They stay until `until` (default: the last word + 1.2 s).
`x`, `y` (where the first line sits; `align` `center`, `left` or `right` says what `x` means), `size`, `color` (default `colors.accent`),
`shadow`, `lh` (line spacing), `keep`. Two callouts in the same place one after the other ("Manual", then "Automated") are two
`pops`, the first one's `until` at the second one's `t`.

## behind

One huge word across the frame, between the room and the speaker: the speaker is cut out (`core/captions/masks.py`) and put back over
it. It rises in at `t0` and fades at `t1`.
- `text`: one short word in capitals.
- `y` (its middle, default 0.42), `color` (default `colors.behind`), `width` (of the frame, default 0.94), `track` (letter
  spacing), `keep`.
- It needs the speaker in shot for the whole time, with no cut in the video and no dressed cut. plan.py --check warns otherwise.
- The cut-out finds people; something they hold or stand against can come out with them. Look at a still.

## draw

A number or short word written on by hand, in a white outline, with an optional `label` in the caption type beside it ("2" "ways").
`text`, `label`, `t0`, `t1`, `x`, `y` (the handwriting's baseline), `size`, `write` (how long the writing takes, default 0.5 s),
`color`, `labelColor`, `keep`.

## zooms

A push-in: `z` (1.1–1.25 looks natural) towards `at` [x, y] (the point that stays put, usually the face), quick in at `t0`, eased
out at `t1`. `ease` = how long the push takes (default 0.16 s).

## cuts

Dresses a cut that is already in the video (`source.json` → `cuts` lists them; use those times). `type`: `whip` (a fast pan,
smeared, the next shot sliding in), `zoom` (rushing in through the cut) or `flash` (a white flash). `dur` (default 0.32 s; flash
0.4 s), `dir` (`left`, default, or `right`, for whip).

## sfx

Extra sounds: `{ "t": 35.3, "type": "ding", "gain": 1 }`. Types: `whoosh`, `hit`, `pop`, `thud`, `swish`, `rise`, `scribble`,
`punch`, `tick`, `ding`, `riser` (it builds up and ends at `t`). The moments already have theirs: hook `hit` + `pop` (typed: `tick`),
frame `thud` in and `swish` out, each callout word `pop`, behind `rise`, draw `scribble`, zoom `punch`, whip and zoom cuts
`whoosh`, flash `hit`.
