# What still has to be written

1. **Agent guides**: `AGENTS.md` (entry point and workflow), a directing guide (story, rhythm, camera, sound, checks), a technique guide
   (install, rendering, voice, music, mix), and `core/README.md` (tool commands and flags, written from the code).
2. **Style prompts**: one `styles/<slug>/STYLE.md` per style (look, colour, type, motion, camera grammar, sound, pitfalls).
   Write them for the styles you ship first; drop the rest from `styles/`.
3. **Image prompts** for the three image-generator styles (Text Flash Cuts, Comic History Cartoon, Manga Panels), or remove those styles.
4. **Asset packs**: `tools/fetch.sh` downloads the HDRIs and instrument libraries from an `assets` release of the repo named in
   `tools/assets.json`, which isn't published yet (until it is, those downloads answer 404). Publish that release, or point `repo` at
   wherever the packs are hosted. The voice model already comes from Kokoro's own release (kokoro-onnx `model-files-v1.0`).
5. Check each style's `demo/CREDITS` for third-party licences before shipping any demo film.

All of these must be original text.
