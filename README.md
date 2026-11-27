# Clauvid

Film styles for your coding agent, rendered entirely in code: each film is HTML/canvas/three.js (plus Python audio tools) rendered to video
with headless Chromium and ffmpeg. Pick a style, bring your topic, and Claude makes the film.

MIT licensed: see [LICENSE](LICENSE).

> **Status:** the code and 98 style demos are in; the written guides and `STYLE.md` prompts are not yet (see [REWRITE.md](REWRITE.md)).
> Claude can already use the demo code and `core/` tools, but results improve as the guides are written.

## Use it in Claude Code

**Option A: as a plugin (use from any folder)**

```sh
claude plugin marketplace add aspirence/clauvid
claude plugin install clauvid@clauvid
```

Restart Claude Code, then ask for a film. On first use the skill downloads the library to `~/clauvid` (override with `CLAUVID_HOME`).

**Option B: clone and run Claude inside it**

```sh
git clone https://github.com/aspirence/clauvid.git
cd clauvid
claude
```

Films go into their own project folder; never edit `core/` or `styles/` for a film.

**Then say what you want**, for example:

```text
Make a 45-second film in the Under the Microscope style about how our skin-care serum works.
```

Style names and categories are in `styles/<slug>/style.json` (for example `microscope`, `blueprint`, `watercolor`, `ink-wash`, `neon-tubes`).
Add a length, a narrator, your own photos or music if you like.

## Set up your machine

```sh
sh plugin/skills/clauvid/scripts/setup.sh            # checks Node 20+, ffmpeg 7+, Python 3.11+ and what's installed
sh plugin/skills/clauvid/scripts/setup.sh deps       # install core packages (a few minutes the first time)
sh plugin/skills/clauvid/scripts/setup.sh deps voice music   # only when a film needs narration or music
```

## Layout

- `core/`: render, TTS, speech check, SFX, mix and mux tools
- `styles/<slug>/`: `style.json` and `demo/` reference code per style
- `tools/`: helper scripts
- `plugin/`: the Claude Code plugin (skill `clauvid`)
