---
name: edit
description: Edit the user's raw talking video into a finished short in one of eight frameAI templates (Kinetic, Golden Hour, Darkroom, Breakdown, Overdrive, Monolith, Margin Notes, Signal Lock). It cuts retakes, false starts, fillers and long pauses, then adds captions that move with the words, a hook, text and marks that follow the speaker as they move, B-roll drawn in a frameAI style that suits the topic, zooms and joins, callouts and sound effects, plus a subtitle file. Use when the user gives you raw footage (one take or several) and asks you to edit it, cut it, clean it up, or make it into a reel or Short, or when they name one of these templates.
---

# frameAI Edit

The user brings raw footage of themselves talking: one take or several, with the mistakes still in. You make it a finished short
in a template they pick. First the cut: keep the best take of each line, drop retakes, false starts, fillers and long pauses. Then
the edit on top: captions that move with the words, a hook, B-roll drawn in a frameAI style that suits the topic, zooms, callouts
and sound. Their words stay theirs. You choose what to keep and how it looks, never what they said.

The tools are in the frameAI library, in `core/edit/`. Every command below runs from the library's root folder.

The user decides how it looks. Ask before you make anything, agree on the plan before you render, and don't fill a gap with a choice
they haven't seen. Ask with answers to pick: options to click or tap in a Claude chat, `AskUserQuestion` in Claude Code and Cowork.
Make each one a question with two to four short options, your suggestion first and marked "(Recommended)". Where you can't show
options, write a short numbered list with lettered options, so that "1a, 2b" is a full answer.

The eight templates, in short (`templates.md` has the whole of each):

| Template | The look | For |
|---|---|---|
| Kinetic | Big lowercase words that pop as they're said, a punch-in on every cut, B-roll full screen or in place of the room behind them | Tips, opinions, hot takes, a story told fast |
| Golden Hour | A warm, soft picture, calm words, one golden serif line, notes drawn by hand, B-roll on floating photo cards | Vlogs, routines, advice, anything personal |
| Darkroom | The room goes dark and the speaker stays lit, small wide-spaced capitals, big serif words that rise, slow push-ins, B-roll framed like a print | Interviews, expertise, founders, premium topics |
| Breakdown | Captions in a white box with key words marked, numbered chapters, labels, B-roll on the top half | Explainers, how-tos, science, money, lessons |
| Overdrive | Punchy colour, a new zoom at every join, slanted capitals lit word by word, slams with a shake and a colour split, glitching B-roll | Hype, gaming, fitness, motivation, sport |
| Monolith | A dark, near-colourless room with the speaker lit, a frame that follows them, tall capitals rising, one giant word on the wall behind them | Stories, essays, founders, one big idea |
| Margin Notes | Paper notes pinned beside the head with a line to the speaker, a marker circle round them, captions under a highlighter | Teaching, commentary, ideas, book notes |
| Signal Lock | Brackets locked on the face with a live readout, key words stacking up as typed labels, a teal picture, REC in the corner, hard punch-ins | Tech, investigations, true stories, warnings |

## 1. Get ready

1. Run `sh plugin/skills/frameai/scripts/setup.sh` from the library root. Installed as a Claude Code plugin, run
   `sh ../frameai/scripts/setup.sh` from this skill's base directory; the first run downloads the library to `~/frameai`. It prints
   `LIB=<path>`: work from that folder. Then run `... setup.sh deps captions` once: speech-to-text, the cut-out and face models and the fonts.
2. Get the footage. In a chat, it's what they attached (usually in `/mnt/user-data/uploads`); on their computer, ask for the paths.
   Several takes go in the order they were shot unless they say otherwise. If they haven't given any, ask and wait.
3. Choose a project folder outside the library, such as `~/frameai-edits/<short-name>`. The first step makes it.

## 2. Hear the takes

Run `python core/edit/takes.py <project> <video> [<video> …] --pace <pace>`, with the pace of the template if they've named one
(`templates.md`), else `natural`. It hears every word, splits the speech into lines and marks what to drop:
- a **retake**: a line said again soon after; the last full take stays;
- a **false start**: a line that begins like the next one and stops short;
- inside a line, **fillers** (um, uh) and **stumbles** (a small word said twice, a word cut off and said again). Words said twice on
  purpose ("super, super popular") stay.

It writes `cut.json` and prints every line ✓ kept or ✗ dropped, with the reason, and the length before and after.
- **Hindi or Hinglish:** `--lang hi --model large-v3-turbo`. **Names and brands:** `--prompt "InShot, frameAI, Pune"`.
- Words in [brackets] are the ones Whisper was unsure of.

Show the user the lines, briefly: what stays, what goes and why, and ask about bracketed words and names. Then ask whether the cut is
right. To change it, edit `cut.json` (`cut-format.md`: keep a dropped line, drop one, reorder, change a pause) and run
`python core/edit/takes.py <project>` to print it again.

## 3. Ask, and wait

Ask about each of these that their request hasn't settled. Say back what they already told you.
- **The template:** the eight above. Recommend the one that fits what they say and how they say it, and say why in a few words.
- **The hook:** write three hook lines from what the video actually says, each at most seven words: the promise, a number, a
  question or the result, never a claim the video doesn't make. Offer them, plus "no hook". Mark one or two words `*like this*`
  for the accent.
- **B-roll looks:** run `python core/edit/skins.py "<the video's topic in a few words>"`. It lists frameAI styles that suit the
  topic, best first, with their colours. Offer the top two or three by name, plus "the template's own colours".
- **The end:** their handle or a short line to close on, or none.
- **Their own material:** clips or pictures to cut in as B-roll, a logo, brand colours, music. Ask them to attach them, or to say
  "none". Music is only ever theirs: leave it out unless they bring some.

## 4. The cut

Run `python core/edit/assemble.py <project> --size 1080x1920`. It cuts the kept words out of the takes, sample-accurate, with
the pauses the pace allows, crops to the size around the speaker (`--focus 0.3` keeps the left part, `0.7` the right), and makes
the cut's frames, sound and word times. Leave out `--size` to keep the footage's own shape. It prints the length and the joins: the
places where two pieces meet. A join is a jump in the picture; the template dresses it (a punch-in, a focus pull, a whip).

## 5. The plan

Run `python core/edit/plan.py <project> --template <name>`. It finds the speaker and their face in the cut (`look.json`: the face
with its eyes, nose and mouth, which every piece of text keeps off), groups the captions the template's way, places the shots
(zooms that change at joins and on long stretches, centred on the face) and the joins, and writes `edit.json`. It prints the words
that could carry B-roll (numbers, years, lists, comparisons, quotes, apps) and whether there's room above the head for a word behind it.
In Monolith, Margin Notes and Signal Lock it also finds their face on every frame (`track.json`), which the frame, the tags and
the marks follow.

Then write the rest into `edit.json` yourself, following `edit-format.md` and `broll.md`:
- **The hook:** the line they picked, `t0` 0, `t1` long enough to read (about one second, plus one for every 15 letters).
- **B-roll:** about one every 6–10 seconds, at the words it shows: a number that counts up, a list that builds, a comparison, a
  chart, a quote, a search or a chat on a phone, a map, or their own clip. Each in the skin they chose (the style's slug), in one
  of the template's layouts. Make what it shows true to what they say: their numbers, their words, nothing invented as fact.
- **Captions:** fix words Whisper got wrong (each keeps its time). Mark a key word `"hi": true`, rarely. In Golden Hour and
  Darkroom, make one group `"serif": true`: the line that carries the point.
- **Callouts (`pops`):** two to four, on the words that matter most, in the template's own kind (a word, a hand-written note, a
  label, a slam). Never over the face, except a slam for under a second.
- **Behind:** one short word behind the speaker's head, only where `plan.py` says there's room above it. In Monolith it stands on
  the wall at face height instead: one word for the idea of the line, no room needed.
- **Tags** (Margin Notes, Signal Lock): words pinned beside the head that go where it goes: two to four paper notes in Margin
  Notes, the key words as they're said in Signal Lock. Their words, or a word or two that names what they're saying.
- **Marks:** a `circle` round the head in Margin Notes, on the word that points at them; Signal Lock's `lock` is already there.
- **Chapters** (Breakdown): a number and a title when the video moves to its next part.
- **The end:** the line or handle they gave, over the last second or two.

**Medical and health videos:** run `python core/edit/medical.py <project>` after the plan. When it finds a doctor speaking, or talk
of the body, a disease, a medicine, a test or a treatment (English, Hindi or Hinglish), the B-roll can be drawn as frameAI's medical
styles' scenes, timed by its rules: tell the user in one line that you'll use medical B-roll, and use the usual kinds if they say no
(`broll.md`, "Medical and health videos").

Run `python core/edit/plan.py <project> --check` and fix everything it marks ✗ or !. It prints the timeline.

Show the user the plan as a short timeline: the hook, then each moment with its time ("0:04 a chart of 6 studies against 2 fills the
top half, in Data Storytelling", "0:09 'lack of data' label"). Ask for the go: go ahead, or change something. Change it until they
say go.

## 6. Make it

1. Look before the full render:
   - Run `node core/render/still.mjs <project> <t> <t> … --size 1080x1920` (the size from `source.json`) at the hook, each B-roll,
     each callout, a dressed join and two plain captions. Look at every still and fix what reads badly.
   - Run `node core/edit/check.mjs <project>`. It plays the edit and reports text or a B-roll panel on the eyes, nose or mouth,
     text running into other text, and text off the frame or where the apps put their buttons and header. Fix each line it
     reports (move a callout with its `x` and `y`). A callout meant to cross the face (a slam) gets `"overFace": true`.
2. Run `sh core/edit/build.sh <project> --small`. It makes the speaker's cut-out where the edit needs one (B-roll behind them,
   Darkroom's lit speaker), draws any B-roll clips, mixes the sound effects under the voice (and their music, ducked, if any), renders
   the picture and joins it all at −14 LUFS into `<project>/out/edit.mp4`, with `captions.srt` beside it. `--small` adds a copy under
   30 MB when the video is bigger than that. In a cloud sandbox, start it in the background
   (`nohup sh core/edit/build.sh <project> --small > build.log 2>&1 &`) and read the log.
3. Look at a few frames of the finished video with ffmpeg (the hook, a B-roll, a join, the end), and fix what's wrong before you
   deliver.

## 7. Deliver

Give them `edit.mp4` (or `edit-small.mp4` when the build made one; in a chat, save it where the chat shows files to the user), and
`captions.srt` for YouTube or anywhere that takes subtitle files. Add one line on what you did: what the cut took out, the template,
the hook, the B-roll and its look, and anything that differs from the plan, with the reason. For more footage in the same chat, offer
the same template and settings.

The video goes back to the user in the chat. Put it into FPS only when they ask to have it there: then, with the fps.video connector
in the chat, give it a project name and follow what the connector says (`fps_progress`). Bought as FPS Edits, the edit stays in the
chat unless they ask.

## The rules

- The captions are the speaker's words, at the moment they say them. The hook and the B-roll's titles are the only words you write,
  and they say what the video says.
- One thing at a time on screen. While the hook, a full-screen B-roll, a card, a slam or a word behind is on, the captions rest.
- Keep text off faces. On 9:16, keep it out of the top 11.5%, the bottom 23.5% and the right edge, where the apps put their header,
  caption and buttons. `check.mjs` holds these.
- A few strong moments, not many. A dressed cut, a B-roll or a callout every few seconds is plenty.
- The template sets the look. Mix only what its own layouts and callouts offer, so it stays one piece.

## In a cloud workspace

In a Claude chat's sandbox in the cloud, or in Cowork, do all of it there. The packages and fonts come from package registries, and
the speech and cut-out models from frameAI's own release on GitHub, the face model from the OpenCV Zoo on GitHub (Hugging Face is
the fallback for each). Without the face model the face is guessed from the cut-out, which can put text on the mouth in a close-up:
`check.mjs` then can't see it either, so look at the stills. There is no GPU:
- Keep footage short: raw takes of a few minutes at most, for a cut of up to about a minute.
- The speaker's cut-out takes about ten seconds for each second it covers on a laptop, more in a sandbox. Darkroom needs it for the
  whole video, Kinetic's behind layout and Darkroom's window only while they're on. For a long Darkroom edit, `build.sh --fast`
  makes it in about half the time, with softer edges.
- Use `large-v3-turbo` only where it's needed (Hindi, Hinglish, names): it's a 1.6 GB download and slow without a GPU.
- A file handed to the user stays under 30 MB: `--small` sees to it.

## When something doesn't work

Run `sh plugin/skills/frameai/scripts/setup.sh doctor` and follow its `FIX:` lines in order. A tool that stops prints what to do in
its message: do that, or give the user that one step.
