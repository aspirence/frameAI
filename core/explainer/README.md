# Explainer styles

128 styles in `styles/` come from [doorlessai/explainer-video](https://github.com/doorlessai/explainer-video) at commit
`94d8889` (MIT, see `LICENSE` here). Each has `"engine": "explainer"` in its `style.json`, the original guide in `STYLE.md` and the
original demo in `demo/index.html`. They go under FPS names: `styles.json` here pairs each slug with its original id, and each
`style.json` has the original id and title under `source`. Four styles of the 132 were left out because their demos embed photos
whose rights aren't clear (casually-minimal-doodle, wealth-compounding, finance-diorama-3d, lemmino-noir-dossier).

## How they draw

Every demo is one page that imports the runtime from `/core/explainer/runtime/` (the original `core/runtime/`, moved) and, in most,
three.js from `/node_modules/three/` through an import map. `stage.js` makes an `ExplainerStage` that draws the film for any time `t`
and sets the frameAI page contract: `window.DUR`, `window.render(t)`, `window.READY`, and `window.TEXTS(t)` for the reading check.

They come in 16:9 (1920×1080) and 9:16 (1080×1920), not 1:1.

## Rendering

The frameAI tools work as with any style, from the library root:

```sh
node core/render/still.mjs styles/<slug>/demo 4 --size 1080x1920 --out stills   # a still at 4 s, 9:16
node core/render/video.mjs styles/<slug>/demo --size 1080x1920                  # the film, 9:16
node core/render/video.mjs styles/<slug>/demo                                   # 16:9, 1920x1080
node core/render/readcheck.mjs styles/<slug>/demo --size 1080x1920              # reading time of the on-screen text
```

A tall `--size` means 9:16 and a wide one 16:9; the stage is scaled to fit, so 720×1280 and 1280×720 work too. `--q "aspect=9:16"`
sets it outright. Opened in an ordinary browser (`/styles/<slug>/demo/`) a demo plays with a small player; add `?aspect=9:16` for the
tall version.

A new film in one of these styles is its own page in a project folder, like any frameAI film: import the stage and the helpers it
needs from `/core/explainer/runtime/`, and read the style's `STYLE.md` and demo to learn the look.

## Changes from the original

Only `runtime/stage.js` differs from the published runtime, in three places marked `frameAI:`:
- a browser driven by the render tools (`navigator.webdriver`) counts as capture mode (`?capture=0` turns it off), and with no
  `?aspect=` a portrait viewport means 9:16;
- in capture mode, a viewport of another size than the stage scales the stage to fit instead of cropping it;
- `window.TEXTS(t)` gives the reading check every text on screen, from the stage's own text register.

The demos differ only in the runtime's path (`/core/runtime/` → `/core/explainer/runtime/`), and the guides the same way.
