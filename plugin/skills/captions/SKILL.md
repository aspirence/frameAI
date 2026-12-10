---
name: captions
description: Caption the user's own video with frameAI. Word-by-word captions in a pixel, bold or clean look, a hook in the first seconds, callout words, a big word behind the speaker, zooms, transitions on cuts, and sound effects under their voice; plus a subtitle file. Use when the user gives you a video (a talking-head reel, a vlog, a Short) and asks for captions or subtitles, a better hook, or sound effects on it.
---

# frameAI Captions

The user brings a video they shot; you caption it. You don't change what they said or how they cut it. You write what they say on
the screen as they say it, give the first seconds a hook, and add a few moments and sounds that make it easier to watch. The tools
are in the frameAI library, in `core/captions/`. Every command below runs from the library's root folder.

The user decides how it looks. Ask before you make anything, agree on the plan before you render, and don't fill a gap with a choice
they haven't seen. Ask with answers to pick: options to click or tap in a Claude chat, `AskUserQuestion` in Claude Code and Cowork.
Make each one a question with two to four short options, your suggestion first and marked "(Recommended)". Where you can't show
options, write a short numbered list with lettered options, so that "1a, 2b" is a full answer.

## 1. Get ready

1. Run `sh plugin/skills/frameai/scripts/setup.sh` from the library root. Installed as a Claude Code plugin, run
   `sh ../frameai/scripts/setup.sh` from this skill's base directory; the first run downloads the library to `~/frameai`. It prints
   `LIB=<path>`: work from that folder. Then run `... setup.sh deps captions` once.
2. Get the video. In a chat, it's the file they attached (usually in `/mnt/user-data/uploads`); on their computer, ask for its path.
   If they haven't given one, ask for it and wait.
3. Make a project folder for it outside the library, such as `~/frameai-captions/<short-name>`, and run
   `python core/captions/prep.py <video> <project>`. It keeps the video's shape and makes it at most 1080 pixels on the short side
   and 30 frames a second. To make a 9:16 reel from a landscape video, add `--size 1080x1920` (and `--focus 0.3` to keep the left
   part, `0.7` the right). It prints the size, length, shot cuts and main colours.

## 2. What they said

Run `python core/captions/transcribe.py <project>`. It writes `words.json`, every word with its time, and prints the transcript.
- **English** (and most single languages): the default model is right.
- **Hindi or Hinglish:** `--lang hi --model large-v3-turbo`. Each piece is heard in Hindi and in English, and the surer one is kept.
  Hindi comes out in Devanagari.
- **Names and brands:** add `--prompt "InShot, frameAI, Pune"` so Whisper spells them their way.
- The first run downloads the speech model (480 MB; 1.6 GB for large-v3-turbo).

Read the transcript, then show it to the user, briefly. Ask about the words in [brackets], names you can't be sure of, and any line
marked CHECK. A line in one language that reads like a translation of what they said in another (Whisper sometimes translates a
Hindi phrase into English) needs asking too. Put their corrections in with
`python core/captions/transcribe.py <project> --fix <t0> <t1> "what they said"`. Captions show the speaker's own words: correct
spelling, names and the script, never their wording.

## 3. Ask, and wait

Ask about each of these that their request hasn't settled. Say back what they already told you.
- **Look:**
  1. Pixel (Recommended): white pixel letters that build word by word, the last words of a line big, callouts in yellow. A
     creator's look.
  2. Bold: big white capitals with a black outline, and the word being said turns yellow.
  3. Clean: white sentence-case words on a soft dark box.
- **Script, for Hindi:** Roman Hinglish (Recommended for Reels and Shorts: "aur isme Hindi me bhi baat kar sakte hain") or Devanagari.
- **Where:** for 9:16, the top third (Recommended: the bottom fifth is under the app's buttons and text) or the middle. For 16:9,
  the bottom.
- **The hook:** write three hook lines from what the video actually says. Make each one the video's promise in at most seven words:
  a number, a question or a result, never a claim the video doesn't make. Offer them, plus "no hook". Then ask how it shows:
  1. Title (Recommended): the words pop in big at the top for the first 2–3 seconds.
  2. Typed: it types itself out, word by word, like the captions.
- **Extras:**
  1. The full edit (Recommended): a hook, 2–5 callout words, one word behind the speaker, a few zooms on punchlines, the frame
     effect once or twice, transitions on two or three cuts, and sound effects.
  2. Captions and hook only, with sound effects.
  3. Captions only.
- **Their own material:** a logo, brand colours, or a handle or website for the end. Ask them to attach it, or to say "none".

## 4. The plan

Run `python core/captions/plan.py <project> --look pixel` (or `bold`, `clean`). It writes `edit.json`: the captions grouped into
cards, and colours for the frame and behind-word taken from the video. Then edit `edit.json` yourself, following
`plugin/skills/captions/edit-format.md`:
- **Captions:**
  - Fix words. Write Hinglish in Latin letters if they chose that; each word keeps its time.
  - Join or split cards where the meaning breaks.
  - Make a line `big` when it holds the point of the sentence.
  - Mark a key word `"hi": true` for the accent colour, rarely.
- **The hook:** the line they picked, with `t0` 0 and `t1` long enough to read: about one second, plus one for every 15 letters.
- **Callouts (`pops`):** the 2–5 words that matter most: a number, a name, the two choices they compare. Each one goes at the
  moment it is said, beside the speaker, never over their face.
- **Behind:**
  - One short word (up to 8 letters), in a stretch where the speaker stays in shot with no cut, for 2–4 seconds.
  - Run `python core/captions/masks.py <project>`, then look at a still of it: the cut-out keeps people, and sometimes what
    they hold or lean on.
- **Draw:** a number or a short word written on by hand, as it is said ("2" with "ways").
- **Frames:** once or twice, for a strong line: the picture steps back into a border in the video's own colour.
- **Zooms:** a 1.1–1.25 push-in on a punchline, held while it lasts.
- **Cuts:**
  - `source.json` lists where the shots change. Dress two or three of them with a `whip` (the usual), a `zoom` or a `flash`.
  - Never dress a cut while a word is behind the speaker.
- **Sound:** every one of these gets its sound by itself, and `sfx` adds more. Leave music out unless they ask: their voice
  carries the video.

Run `python core/captions/plan.py <project> --check` and fix everything it marks ✗ or !. It prints the timeline.

Show the user the plan as a short timeline: the hook, then each moment with its time ("0:06 'Manual' / 'Automated' pop up beside
you", "0:13 BEHIND rises behind you, 4 s"). Ask for the go as a choice: go ahead, or change something. Change it until they say go.

## 5. Make it

1. Look before the full render:
   - Run `node core/render/still.mjs <project> <t> <t> … --size <W>x<H>`, with W and H from `source.json`. Take stills at the hook,
     each callout, the behind word, each dressed cut and two plain captions.
   - Look at every still, and fix what reads badly. Check text over a face, words cut off at an edge, and colours lost in the
     picture.
2. Run `sh core/captions/build.sh <project>`:
   - It makes the masks, the sound effects and the picture, then joins them at −14 LUFS into `<project>/out/captioned.mp4`, with
     `captions.srt` beside it.
   - It takes about twice the video's length on a laptop.
   - In a cloud sandbox, start it in the background (`nohup sh core/captions/build.sh <project> > build.log 2>&1 &`) and read
     the log.
3. Look at a few frames of the finished video with ffmpeg, and fix what's wrong before you deliver.

## 6. Deliver

Give them `captioned.mp4` (in a chat, save it where the chat shows files to the user), and `captions.srt` for YouTube or anywhere
that takes subtitle files. Add one line on what you did: the look, the hook, the moments, and anything that differs from the plan,
with the reason.
For another video in the same chat, offer the same look and settings.

## The look's rules

- The captions are the speaker's words, at the moment they say them. The hook is the only line you write.
- Use one at a time. While the hook, a callout, a behind word or a handwritten word is on, the captions step aside.
- Keep text off faces. On 9:16, keep it out of the bottom fifth and the right edge, where the apps put their buttons.
- Use a few strong moments, not many. When everything pops, nothing does.
- Sound effects sit under the voice. If the video has music already, ask before you add effects.

## In a cloud workspace

In a Claude chat's sandbox in the cloud, or in Cowork, do all of it there. The packages and fonts come from package registries, and
the speech and cut-out models from frameAI's own release on GitHub (Hugging Face, where they're first published, is the fallback). If
a download is refused anyway, follow what `tools/fetch.sh` prints, or suggest Claude Code on their computer, where the same steps work.
There is no GPU, so keep videos short (a minute or two). For a long one, make the frames at 720 pixels (`prep.py --short 720`). Use
`large-v3-turbo` only where it's needed (Hindi, Hinglish, names): it's a 1.6 GB download and slower than `small` without a GPU.
A file handed to the user should stay under 30 MB. `captioned.mp4` usually is; if it isn't, say so and offer a shorter cut.

## When something doesn't work

Run `sh plugin/skills/frameai/scripts/setup.sh doctor` and follow its `FIX:` lines in order. A tool that stops prints what to do in
its message: do that, or give the user that one step.
