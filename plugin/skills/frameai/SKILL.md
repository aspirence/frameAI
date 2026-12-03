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

Style prompt files (`STYLE.md`) and the full guides are still being written; see `REWRITE.md`. Where a style has none, use its `style.json`
and demo code as the reference.
