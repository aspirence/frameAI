---
name: frameai
description: Make a short film entirely in code (HTML/canvas/three.js rendered to video) in one of the frameAI styles. Use when the user asks for a film, reel or explainer video in a named style or about their own topic.
---

# frameAI

frameAI is a library of film styles. Each style lives in `styles/<slug>/`: `style.json` (name, category, what it suits, demo film
length) and `demo/` (working reference code for that look). The shared toolkit is in `core/` (render, TTS, SFX, mix).

1. Run `sh plugin/skills/frameai/scripts/setup.sh` from the library root (installed as a Claude Code plugin, run `sh scripts/setup.sh` from
   this skill's base directory: the first run downloads the library to `~/frameai`). It reports missing system tools (Node 20+, ffmpeg 7+,
   Python 3.11+) and prints `LIB=<path>`: work from that folder. Run `... setup.sh deps` once to install packages; add `voice` or `music`
   only if the film needs them.
2. Ask the user for the topic, length, language and any material of their own (voice, music, photos, logos). If they have not picked a style,
   list a few from `styles/*/style.json` that fit their topic.
3. Work in a new project folder (never inside `styles/` or `core/`). Write a short treatment (story, structure, shots) from the user's topic,
   then read the chosen style's `demo/` code only to learn how the look is built; do not reuse the demo's story.
4. Build the film, render it with the tools in `core/render/`, add voice/sfx from `core/tts/` and `core/audio/`, mux with `core/render/mux.sh`,
   then watch stills of the result and fix problems before delivering.

**In a cloud workspace** (a Claude chat or Cowork, not the user's computer) there is no GPU, downloads are limited to package
registries and GitHub, and a file handed to the user must stay under 30 MB:
- Run `setup.sh deps` as usual. If the renderer's browser can't be downloaded, use a Chromium that's already there, or install one from
  npm (`npm install @sparticuz/chromium`; its path: `node -e "require('@sparticuz/chromium').executablePath().then(console.log)"`), set
  `PLAYWRIGHT_CHROME` to it and run `deps` again.
- If ffmpeg is missing or older than 7: `pip install imageio-ffmpeg`, then put its binary on PATH as `ffmpeg`
  (`python3 -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"`).
- Render with `FRAMEAI_ANGLE=swiftshader`, keep films short (720p is plenty), and save the finished video where the user can download it.
- The download address from `frameai_setup` works for an hour. If git refuses it later (to update, or in a new chat), call `frameai_setup`
  again for a fresh one.

**When something doesn't work**, run `sh plugin/skills/frameai/scripts/setup.sh doctor`. It checks, in order: git, GitHub, updates from
fps.video (installs from a subscriber's address), Node 20+, ffmpeg 7+, Python 3.11+ (or uv), the packages, and the renderer's browser
(that it starts and has WebGL). Each problem comes with a `FIX:` line. Go through them in order and stop at the first: fix it yourself
when you can (installing packages, setting `PLAYWRIGHT_CHROME` or `FRAMEAI_ANGLE`), otherwise give the user that one fix in plain words
and wait for them before going on. In a Claude chat with the frameAI connector, call `frameai_check` first: it covers fps.video's side
(sign-in, plan, downloads) and lists the same checks for the workspace.

Style prompt files (`STYLE.md`) and the full guides are still being written; see `REWRITE.md`. Where a style has none, use its `style.json`
and demo code as the reference.
