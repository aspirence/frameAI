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
   language), then the voice, whose options depend on the language, and the rest. Where you can't show options, write one short
   numbered list with lettered options under each question and your suggestion marked, so that "1a, 2b" or "go with your suggestions" is
   a full answer. If their request settles everything, including the voice, go straight to the plan (step 3).
   - **Story:** what it's about, the one thing viewers should take away, and who it's for; facts, names, numbers or sources it must
     use, and anything to leave out.
   - **Length and format:** how long, and where it will be shown: 16:9 (YouTube, a website, a slide), 9:16 (Reels, Shorts, TikTok)
     or 1:1 (a feed).
   - **Language:** of the narration and of the on-screen text (they can differ), and whether to add subtitles.
   - **Style:** unless they named one, suggest three or four from `styles/*/style.json` that suit the topic, each with its name and a
     few words from its `line` and `uses`. Leave out styles whose `needs` you can't meet (`image-generation`), and those that
     need `own-video`: Creator Captions (`creator-captions`) captions a video the user shot, with the captions skill
     (`plugin/skills/captions/SKILL.md`). When they ask for it or bring their own video, use that skill instead. Raw footage of
     themselves talking that they want cut and edited (retakes out, captions, B-roll, a template's look) goes to the edit skill
     (`plugin/skills/edit/SKILL.md`).
   - **For a workout film** (the Workout Video Style, `gym-mannequin`): the body part or the exercises (`node core/three/fitness/tools/exercises.mjs
     --pick "<their words>"` shows what the exercise library would pick), how many, the equipment (any, dumbbells, barbell, machines,
     bodyweight), who does it (a real-looking muscular man, or the grey anatomy mannequin as a man or a woman; there is no
     real-looking woman yet), and the room (a light studio or a dark gym).
   - **Voice:** which voice speaks the narration, or none, and then its setup. Ask and set it up as "The voice" below says.
   - **Music and sound:** music or none, and its mood; sound effects or none.
   - **Their own material:** a script, a logo, photos, brand colours or fonts, music; ask them to attach the files.
   - **Ending:** a last line, a call to action, a website or handle on the final frame.
3. **Agree on the plan.** Work in a new project folder (never inside `styles/` or `core/`). From their answers, write the plan: title,
   length, format, style, language, voice (which way, and whose) and music, then the script scene by scene (what's on screen, the
   narration, the on-screen text). Read the chosen style's `demo/` code only to learn how the look is built; don't reuse the demo's
   story. Show the user the plan and ask about each choice in it they didn't make: a fact you couldn't check, a
   legend or tradition and how to tell it, a name or number you'd otherwise invent, anything sensitive. Ask these the same way as in
   step 2, with options, and ask for the go as a choice too: go ahead, or change something. Change the plan until they say go, and
   render nothing before that.
4. Once they say go, run `... setup.sh deps` (once), adding `voice` for the free voice and `music` if the film needs it. Build the film,
   render it with the tools in `core/render/`, add voice/sfx from `core/tts/` and `core/audio/`, mux with `core/render/mux.sh`, then
   watch stills of the result and fix problems before delivering. If something would make the film differ from the plan (a fact turns out wrong, a
   voice isn't available, the script runs long), ask before you change it. A workaround that leaves the film as planned, such as a
   tool installed another way, needs no question: mention it when you deliver.
5. Deliver the film you agreed on, with a line on what it is (length, format, style, language) and on anything that had to differ
   from the plan, and why. (In a run with no one to answer, use your suggestions and list them here.)

## The voice

Ask this before every new film, even when everything else is settled, and never choose for them. (Only if their request for this film
already names a voice that speaks its language, go straight to 2.) Settle the narration's language first: the options depend on it.

**1. Ask which voice should speak the narration**, with these options, in the user's language. Where an option is a single line, put its
few words in it too.

- **A film in Hindi** (or Hindi mixed with English):
  1. Sarvam AI (Recommended): natural Hindi, your own account, set up once. About an hour free, then ₹2 a minute
  2. ElevenLabs: natural, your own account, set up once, paid from its credits
  3. Free voice: nothing to set up, but its Hindi sounds flat
  4. No narration: music and on-screen text only
- **A film in English, Spanish, French, Italian, Brazilian Portuguese, Mandarin or Japanese:**
  1. Free voice (Recommended): nothing to set up
  2. ElevenLabs: more natural, your own account, set up once, paid from its credits
  3. My own recording: you read the script and attach the audio
  4. No narration: music and on-screen text only
- **A film in any other language** (frameAI has Sarvam AI only for Hindi):
  1. ElevenLabs (Recommended): natural, your own account, set up once, paid from its credits
  2. My own recording: you read the script and attach the audio
  3. No narration: music and on-screen text only

For another film in the same chat, recommend the voice they used last time.

**2. Set up what they picked, right away, before the plan.** Questions still open can wait until the voice works. Give them only the
steps for their choice, short and numbered, in their own language (button names as they are on the screen), and wait until they say it's
done. Check that it works before you go on. `plugin/skills/frameai/voice-services.md` has each setup in full, for when they get stuck. If
they'd rather not do it after all, ask question 1 again without that option and with what needs no setup first. For Hindi that's Free
voice (Recommended), then My own recording.

- **Sarvam AI.** It's made with the user's own Sarvam key, which they paste here in the chat. Take them through all of it yourself, and go
  on only when the key has been checked. Never repeat the key in an answer, and keep it nowhere but where these steps put it. Is one kept
  already? On their own computer, run `python3 core/tts/tts_sarvam.py --check`; in a cloud workspace, call the frameAI connector's tool
  `frameai_hindi_voice` with nothing (look for it among your tools, including those you have to search for or load). If it says Ready, go
  to 3. If not, give them the steps:
  1. Open https://indus.sarvam.ai/key-management and sign up. It's free, with about an hour of Hindi voice in a new account.
  2. Under API Keys, create a new key and copy it right away: Sarvam shows it only once.
  3. Paste it here. (It stays in this chat's history, so don't share this chat.)

  When they paste it:
  - **On their own computer** (Claude Code): `printf %s '<key>' | python3 core/tts/tts_sarvam.py --save`. No connector needed.
  - **In a cloud workspace** (a Claude chat): call `frameai_hindi_voice` with it as `key` and nothing else. fps.video checks it and keeps it
    encrypted, so later chats don't ask for it.

  Both answer Ready, or say what's wrong: pass that on and wait for another key. Once it's Ready, tell them the voice is set.
  - **In a cloud workspace without any of frameAI's tools**, they connect frameAI first, once. Give them this list before the key's steps,
    and ask for the key only when the tool is there:
    1. Open this link, on a computer if you can (adding frameAI on a phone may not work yet; using it there does). The name and address
       are already filled in: press Continue, if it's there, and Add. (Is frameAI in your connectors already? If it's connected, go to
       step 3. If not, open it there and go to step 2.)
       https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=frameAI&connectorUrl=https%3A%2F%2Ffps.video%2Fmcp
    2. Press Connect, sign in to fps.video with the mobile number you bought frameAI with, and press Allow.
    3. Come back to this chat, press +, then Connectors, turn frameAI on, and say done.
  - **`frameai_setup` is there but not this one:** Claude has an old list of frameAI's tools. In Claude, under Customize > Connectors >
    frameAI, they press Disconnect, then Connect. If it's still missing in a new chat, leave Sarvam AI out and ask question 1 again.
- **ElevenLabs.** In a cloud workspace, start with `python3 core/tts/voice_from_audio.py --check`: it's free, needs no packages, and says
  whether ElevenLabs' audio can be downloaded here. A voice made while it can't is paid for all the same.
  - **It works:** the ElevenLabs connector is the easiest, with no key. If its tools aren't in this chat, the user adds it: in Claude,
    Customize > Connectors > + > ElevenLabs > Connect, sign in, then + > Connectors in this chat to turn it on.
  - **It's blocked:** ask how the audio should get here. Either way, they also add the connector, as above.
    1. One setting in Claude, once (Recommended): every film is then automatic. Needs a paid Claude plan. Give them the setting the check
       prints, and check again when they say it's done.
    2. I'll attach it myself: no setting. They download the audio from its player in the chat and attach it. Have them attach any small
       audio file first. If the chat refuses it, only the setting works: without a paid plan, ask question 1 again, leaving out ElevenLabs
       and My own recording.
  - **On their own computer**, or if they prefer a key (half the credits): an API key, as voice-services.md says. It goes in the
    library's `.env` as `ELEVENLABS_API_KEY=…` (chmod 600) and nowhere else: never print it or repeat it. Check it with
    `python3 core/tts/tts_elevenlabs.py --check`. In a chat, it needs `api.elevenlabs.io` allowed in the same setting.
- **Free voice:** nothing to set up. If they asked for it themselves for a Hindi film, tell them once that its Hindi sounds flat.
- **My own recording:** nothing yet. In a chat, have them attach any small audio file now. If the chat refuses it, ask question 1 again
  without this option.
- **No narration:** nothing to set up.

If something still isn't there after its setup, they go on in a new chat: write them a short message with everything agreed so far, to
paste there after their frameAI prompt.

**3. Ask whose voice**, with options again.

- **Sarvam AI:** three or four that suit the film, in words ("a woman, narrator", "a man, news reader"), from the tool's `voice` list or
  `python3 core/tts/tts_sarvam.py --voices`.
- **ElevenLabs:** three or four of their account's voices that suit the film, by name: its tools list them, or
  `python3 core/tts/tts_elevenlabs.py --voices` with a key. If you can't get a list, ask for a voice's name, or a woman's or a man's.
- **Free voice:** a woman's or a man's, and the accent in English. French has only a woman's: don't ask, say so in the plan.

**4. Make it once they've said go** to the plan. Every way writes `<id>.wav` and `dur.json`; all but the free voice also write
`words.json`, each word's start and end, for subtitles. `python` is the library's own, `.venv/bin/python`, which `setup.sh deps` makes.

- **Sarvam AI:** write the Hindi in Devanagari; English words can stay as they are. On their own computer, run `python
  core/tts/tts_sarvam.py lines.json voices_dir --voice <voice>`. In a cloud workspace, call `frameai_hindi_voice` with the lines of
  `lines.json`, up to 800 characters a call: it uses the user's credit, so only for the agreed script. The answer is so long that Claude
  saves it as a file. Never read or print that file, even where the message about it says "Error" and tells you to read all of it, as
  Claude Code's does: nothing went wrong. Run `python core/tts/voice_from_audio.py lines.json voices_dir <that file>` (all the files
  together, if it took several calls). When one line changes, send only that line. If the answer comes as text in the chat instead of a
  file, stop, tell the user, and ask question 1 again. When you deliver, remind them to say the voice is AI-made where the platform or the
  law asks.
- **ElevenLabs connector:** have it speak the whole narration in one request, in the voice they chose, with the text `python
  core/tts/voice_from_audio.py --text lines.json` prints (each line its own paragraph). It makes two takes: let them pick one. Then run
  `python core/tts/voice_from_audio.py lines.json voices_dir "<link>"` with that take's whole link (it lasts about two hours), or with the
  file they attached (usually in /mnt/user-data/uploads). Check the lines it flags. Go on with the scenes while you wait for their file.
  Never have a take made again because it's slow or won't download: each request is charged.
- **ElevenLabs key:** `python core/tts/tts_elevenlabs.py lines.json voices_dir`.
- **Free voice:** `core/tts/tts.py` (Kokoro): American English (voices `af_`, `am_`; `"lang"` en-us), British English (`bf_`, `bm_`;
  en-gb), Spanish (`e`; es), French (`f`; fr-fr), Hindi (`h`; hi, written in Devanagari), Italian (`i`; it), Brazilian Portuguese (`p`;
  pt-br), Mandarin (`z`; cmn), and Japanese (`j`; ja) written in kana: it can't read kanji. (`core/tts/tts_zh.py` uses Microsoft's online
  voices, which a cloud sandbox usually can't reach.)
- **Their recording:** give them the text `--text` prints, to read with a short pause between paragraphs, and run
  `python core/tts/voice_from_audio.py lines.json voices_dir <their file>`.

Don't switch to another voice without asking: that changes the plan.

## In a cloud workspace

In a Claude chat's sandbox in the cloud, or in Cowork, do all of it there, never on the user's computer, and don't ask them to add a
folder or install anything. There is no GPU, downloads are limited to package registries and GitHub, and a file handed to the user should
stay under 30 MB.
- Run `setup.sh deps` as usual. Where the renderer's browser or ffmpeg can't be downloaded the usual way, it installs frameAI's own into
  `.frameai-tools/` in the library (a Chromium from npm, ffmpeg from PyPI, ffprobe from npm). Renders and `mux.sh` find them by
  themselves and draw WebGL in software: nothing to set. To run ffmpeg yourself, put `<library>/.frameai-tools/bin` first on PATH.
- The shared fonts in `core/fonts/` cover Latin and some Chinese, and a cloud sandbox has few others. For text in another script
  (Devanagari for Hindi, Arabic and so on), install a font that has it from npm (for Hindi, `@fontsource/noto-sans-devanagari`) and
  check a still.
- Software rendering is slow: render at 720p (`--size 1280x720`; `720x1280` for 9:16, `720x720` for 1:1), keep films short, and
  check a few stills before the full render. Start a render that takes more than a few minutes in the background
  (`nohup node core/render/video.mjs … > render.log 2>&1 &`) and check its log, rather than holding one command open.
- A film in the Workout Video Style (`gym-mannequin`) is always drawn with Blender here, never by the browser: run `setup.sh deps blender`
  as well, then build with `nohup sh <project>/build.sh --blender > build.log 2>&1 &` and follow the style's `STYLE.md`. The log
  gives the time left; it carries on where it stopped if run again.
- Give the user the finished MP4 as a file to download (save it where your chat shows files to the user).
- A download line from `frameai_setup` or the fps.video address in the user's prompt works for an hour. If git refuses it later (to
  update, or in a new chat), get a fresh one the same way.

## When something doesn't work

Run `sh plugin/skills/frameai/scripts/setup.sh doctor`. It checks, in order: git, GitHub, updates from
fps.video (installs from a subscriber's address), Node 20+, ffmpeg 7+, ffprobe, Python 3.11+ (or uv), the packages, and the renderer's browser
(that it starts and has WebGL). Each problem comes with a `FIX:` line. Go through them in order and stop at the first: fix it yourself
when you can (running `setup.sh deps`, setting `PLAYWRIGHT_CHROME` or `FRAMEAI_ANGLE`), otherwise give the user that one fix in plain words
and wait for them before going on. In a Claude chat with the frameAI connector, call `frameai_check` first: it covers fps.video's side
(sign-in, plan, downloads) and lists the same checks for the workspace.

Style prompt files (`STYLE.md`) and the full guides are still being written; see `REWRITE.md`. Where a style has none, use its `style.json`
and demo code as the reference.

## Explainer styles

128 styles have `"engine": "explainer"` in their `style.json`: explainer films drawn with the runtime in `core/explainer/` (from
explainer-video, MIT). They come in 16:9 and 9:16 only (`formats`), so offer them for a 1:1 film only in another shape. Their `tags`
say what each suits (`topics`, `kind` of video such as how it works or a story, `look`, `moods`), which helps pick three or four for a
topic; `like` names a frameAI style with much the same look. Before building one, read `core/explainer/README.md` and the style's
`STYLE.md` (and its demo: `sh plugin/skills/frameai/scripts/setup.sh demo <slug>` fetches it into a library installed without
demos), then make the film as its own page that imports from `/core/explainer/runtime/`, and render it with the usual tools.
