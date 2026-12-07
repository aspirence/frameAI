---
name: frameai
description: Make a short film entirely in code (HTML/canvas/three.js rendered to video) in one of the frameAI styles. Use when the user asks for a film, reel or explainer video in a named style or about their own topic.
---

# frameAI

frameAI is a library of film styles. Each style lives in `styles/<slug>/`: `style.json` (name, category, what it suits, demo film
length) and `demo/` (working reference code for that look). The shared toolkit is in `core/` (render, TTS, SFX, mix).

The user decides what the film is. Ask before you make anything, agree on the plan before you render, and don't fill a gap with a
choice they haven't seen.

1. Run `sh plugin/skills/frameai/scripts/setup.sh` from the library root (installed as a Claude Code plugin, run `sh scripts/setup.sh` from
   this skill's base directory: the first run downloads the library to `~/frameai`). It reports missing system tools (Node 20+, ffmpeg 7+,
   Python 3.11+) and prints `LIB=<path>`: work from that folder.
2. **Ask first, and wait.** Before you write a script, install packages or render anything, ask the user about each point below that
   their request hasn't settled, then stop until they answer. Say back what they already told you, so they can correct it. Ask with
   answers to pick, not as a list to answer in writing: a Claude chat can show questions as options to click or tap (its interactive
   options), and Claude Code and Cowork have `AskUserQuestion`. Make each point one question with two to four short options, your
   suggestion first and marked "(Recommended)", each with a few words on what it means; they can always type their own answer instead.
   Keep your message short: say back what they told you, and leave the choices and what they mean to the options instead of writing them
   out as well. If only a few questions fit at a time, ask the ones that shape the film most first (story, style, length and format,
   voice) and the rest in a second round. Where you can't show options, write one short numbered list with lettered options under each
   question and your suggestion marked, so that "1a, 2b" or "go with your suggestions" is a full answer. If their request settles
   everything, including which way to make the voice (below), go straight to the plan (step 3).
   - **Story:** what it's about, the one thing viewers should take away, and who it's for; facts, names, numbers or sources it must
     use, and anything to leave out.
   - **Length and format:** how long, and where it will be shown: 16:9 (YouTube, a website, a slide), 9:16 (Reels, Shorts, TikTok)
     or 1:1 (a feed).
   - **Language:** of the narration and of the on-screen text (they can differ), and whether to add subtitles.
   - **Style:** unless they named one, suggest three or four from `styles/*/style.json` that suit the topic, each with its name and a
     few words from its `line` and `uses`. Leave out styles whose `needs` you can't meet (`image-generation`).
   - **For a workout film** (the Workout Video Style, `gym-mannequin`): the body part or the exercises (`node core/three/fitness/tools/exercises.mjs
     --pick "<their words>"` shows what the exercise library would pick), how many, the equipment (any, dumbbells, barbell, machines,
     bodyweight), who does it (a real-looking muscular man, or the grey anatomy mannequin as a man or a woman; there is no
     real-looking woman yet), and the room (a light studio or a dark gym).
   - **Voice:** narration or none. If there's narration, ask which way to make it before every new film, even when everything else is
     settled, unless their request for this film already says; never choose for them. Offer the two ways side by side: **free**,
     frameAI's own voice (Kokoro), made here at no cost, clear in English but flat in Hindi (below); or **their own ElevenLabs key**,
     natural voices in Hindi and many other languages, paid from their ElevenLabs credits (about 900 characters for a minute of
     narration), which needs their API key and, in a Claude chat, one setting. Suggest ElevenLabs for Hindi and the other languages
     the free voice reads poorly, and the free voice otherwise; for another film in the same chat, suggest the way they chose last
     time. Then ask for a woman's or a man's voice, the accent and the pace. (A recording of their own works too.)
   - **Music and sound:** music or none, and its mood; sound effects or none.
   - **Their own material:** a script, a logo, photos, brand colours or fonts, music; ask them to attach the files.
   - **Ending:** a last line, a call to action, a website or handle on the final frame.

   Offer narration only in a language a voice here can speak. The offline voice, `core/tts/tts.py` (Kokoro), speaks American English
   (voices `af_`, `am_`; `"lang"` en-us), British English (`bf_`, `bm_`; en-gb), Spanish (`e`; es), French (`f`; fr-fr), Hindi
   (`h`; hi), Italian (`i`; it), Brazilian Portuguese (`p`; pt-br) and Mandarin (`z`; cmn), and Japanese (`j`; ja) only written in
   kana: it can't read kanji. `core/tts/tts_zh.py` uses Microsoft's online voices, which a cloud sandbox usually can't reach.
   Kokoro's Hindi can be understood but sounds flat: it blurs aspirated consonants and English words. Write Hindi lines in Devanagari
   with `"lang": "hi"`, and say this when you ask the voice question for a Hindi film. Their ElevenLabs key opens every language
   ElevenLabs speaks: `core/tts/tts_elevenlabs.py` makes the lines from the same lines.json. When they choose it, help them connect it
   right away, before the plan: `plugin/skills/frameai/voice-services.md` has the steps (an API key, and in a Claude chat one
   setting). Walk them through it in their own language, then run `--check`. If they'd rather not set it up after all, ask whether to
   use the free voice instead. The key goes in the library's `.env` and nowhere else: never print it or put it in the film's files.
3. **Agree on the plan.** Work in a new project folder (never inside `styles/` or `core/`). From their answers, write the plan: title,
   length, format, style, language, voice (free or their ElevenLabs key, and which voice) and music, then the script scene by scene
   (what's on screen, the narration, the on-screen text). Read the chosen style's `demo/` code only to learn how the look is built;
   don't reuse the demo's story. Show the user the plan and ask about each choice in it they didn't make: a fact you couldn't check, a
   legend or tradition and how to tell it, a name or number you'd otherwise invent, anything sensitive. Ask these the same way as in
   step 2, with options, and ask for the go as a choice too: go ahead, or change something. Change the plan until they say go, and
   render nothing before that.
4. Once they say go, run `... setup.sh deps` (once), adding `voice` or `music` if the film needs them. Build the film, render it with
   the tools in `core/render/`, add voice/sfx from `core/tts/` and `core/audio/`, mux with `core/render/mux.sh`, then watch stills of
   the result and fix problems before delivering. If something would make the film differ from the plan (a fact turns out wrong, a
   voice isn't available, the script runs long), ask before you change it. A workaround that leaves the film as planned, such as a
   tool installed another way, needs no question: mention it when you deliver.
5. Deliver the film you agreed on, with a line on what it is (length, format, style, language) and on anything that had to differ
   from the plan, and why. (In a run with no one to answer, use your suggestions and list them here.)

**In a cloud workspace** (a Claude chat's sandbox in the cloud, or Cowork): do all of it there, never on the user's computer, and don't
ask them to add a folder or install anything. There is no GPU, downloads are limited to package registries and GitHub, and a file handed
to the user should stay under 30 MB.
- Run `setup.sh deps` as usual. Where the renderer's browser or ffmpeg can't be downloaded the usual way, it installs frameAI's own into
  `.frameai-tools/` in the library (a Chromium from npm, ffmpeg from PyPI, ffprobe from npm). Renders and `mux.sh` find them by
  themselves and draw WebGL in software: nothing to set. To run ffmpeg yourself, put `<library>/.frameai-tools/bin` first on PATH.
- The shared fonts in `core/fonts/` cover Latin and some Chinese, and a cloud sandbox has few others. For text in another script
  (Devanagari for Hindi, Arabic and so on), install a font that has it from npm (for Hindi, `@fontsource/noto-sans-devanagari`) and
  check a still.
- An ElevenLabs voice needs two things from the user: the sandbox allowed to reach `api.elevenlabs.io` (a setting in Claude) and
  the key, pasted in the chat. Write the key to `<library>/.env` as `ELEVENLABS_API_KEY=…` (chmod 600) without repeating it back, then
  run `python core/tts/tts_elevenlabs.py --check`. If it says the network blocks it, give the user the setting from
  `voice-services.md` (3b). Don't switch to another voice without asking: that changes the plan.
- Software rendering is slow: render at 720p (`--size 1280x720`; `720x1280` for 9:16, `720x720` for 1:1), keep films short, and
  check a few stills before the full render. Start a render that takes more than a few minutes in the background
  (`nohup node core/render/video.mjs … > render.log 2>&1 &`) and check its log, rather than holding one command open.
- A film in the Workout Video Style (`gym-mannequin`) is always drawn with Blender here, never by the browser: run `setup.sh deps blender`
  as well, then build with `nohup sh <project>/build.sh --blender > build.log 2>&1 &` and follow the style's `STYLE.md`. The log
  gives the time left; it carries on where it stopped if run again.
- Give the user the finished MP4 as a file to download (save it where your chat shows files to the user).
- A download line from `frameai_setup` or the fps.video address in the user's prompt works for an hour. If git refuses it later (to
  update, or in a new chat), get a fresh one the same way.

**When something doesn't work**, run `sh plugin/skills/frameai/scripts/setup.sh doctor`. It checks, in order: git, GitHub, updates from
fps.video (installs from a subscriber's address), Node 20+, ffmpeg 7+, ffprobe, Python 3.11+ (or uv), the packages, and the renderer's browser
(that it starts and has WebGL). Each problem comes with a `FIX:` line. Go through them in order and stop at the first: fix it yourself
when you can (running `setup.sh deps`, setting `PLAYWRIGHT_CHROME` or `FRAMEAI_ANGLE`), otherwise give the user that one fix in plain words
and wait for them before going on. In a Claude chat with the frameAI connector, call `frameai_check` first: it covers fps.video's side
(sign-in, plan, downloads) and lists the same checks for the workspace.

Style prompt files (`STYLE.md`) and the full guides are still being written; see `REWRITE.md`. Where a style has none, use its `style.json`
and demo code as the reference.
