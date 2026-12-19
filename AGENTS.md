# frameAI: instructions for agents

For making a film, follow `plugin/skills/frameai/SKILL.md` (same steps work from a clone). To caption the user's own video, follow
`plugin/skills/captions/SKILL.md` (tools in `core/captions/`). To edit their raw footage into a finished short in one of eight
templates, follow `plugin/skills/edit/SKILL.md` (tools in `core/edit/`).
- Styles live in `styles/<slug>/` (`style.json`, `demo/` reference code). Never edit `core/` or `styles/` for a film; work in a new project folder.
- `sh plugin/skills/frameai/scripts/setup.sh` checks tools; `... deps` installs packages.
- The full guides are not written yet (REWRITE.md); write them as original text.
