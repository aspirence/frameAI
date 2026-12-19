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
