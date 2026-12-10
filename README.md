# frameAI

Film styles for your coding agent, rendered entirely in code: each film is HTML/canvas/three.js (plus Python audio tools) rendered to video
with headless Chromium and ffmpeg. Pick a style, bring your topic, and Claude makes the film.

<a href="docs/demo/serum-microscope.mp4"><img src="docs/demo/serum-microscope.webp" width="100%" alt="How a serum works: a 45-second film in the Under the Microscope style, made with frameAI"></a>

<sub>*How a serum works*, 45 s, Under the Microscope style (`microscope`). Silent preview; click it for the full film with sound.</sub>

MIT licensed: see [LICENSE](LICENSE).

> **Status:** the code and 98 style demos are in; the written guides and `STYLE.md` prompts are not yet (see [REWRITE.md](REWRITE.md)).
> Claude can already use the demo code and `core/` tools, but results improve as the guides are written.

## Use it in Claude Code

frameAI is for [fps.video](https://fps.video/frameai) subscribers. Your prompt at fps.video/frameai (signed in) does all of this
for you: paste it into Claude Code or a Claude chat.

**In Claude Code: the plugin, from your fps.video address**

```sh
claude plugin marketplace add https://fps.video/git/<your key>/frameai.git
claude plugin install frameai@frameai
```

Restart Claude Code, then ask for a film. On first use the skill downloads the library to `~/frameai` from the same address
(override with `FRAMEAI_HOME`); it updates itself while your subscription is active.

**In a Claude chat (web, desktop app or phone): just paste your prompt**

Claude does everything in its own sandbox in the cloud, not on your computer. It opens your fps.video address
(`https://fps.video/frameai/chat/<your key>`, in the prompt) with its web fetch tool, which checks your plan and gives it a
GitHub download line that works for an hour; then it downloads frameAI into its sandbox and asks what you want (see below).
Once you've agreed on the plan, it sets frameAI up (where the browser or ffmpeg can't be downloaded there, `setup.sh deps` installs
frameAI's own from npm and PyPI), makes the video and hands you the MP4. If Claude can't open the address, it tells you the one
setting to change (turn on web search, or let code reach fps.video).

You can also add the frameAI plugin once (Customize → Plugins → marketplace `aspirence/frameai-plugin`, then Connect to sign in
with your fps.video account; or only the connector: Customize → Connectors → + → Add custom connector, URL `https://fps.video/mcp`).
Then any chat can set up frameAI without the prompt, and if something doesn't work, ask Claude to check frameAI: it goes through
the setup step by step and tells you the one thing to change.

**Or clone this repo and run Claude inside it** (needs access to this GitHub repo)

```sh
git clone https://github.com/aspirence/frameAI.git
cd frameAI
claude
```

Films go into their own project folder; never edit `core/` or `styles/` for a film.

**Then say what you want**, for example:

```text
Make a 45-second film in the Under the Microscope style about how our skin-care serum works.
```

All styles are listed under [The styles](#the-styles).
Add a length, a narrator, your own photos or music if you like. Before it makes anything, Claude asks about whatever you left out
(the story, length and format, language, style, voice, music, the ending), then shows you the plan and script, and renders only
once you say go.

## Caption your own video

The second skill, `captions`, works on a video you shot yourself: a talking-head reel, a vlog or a Short. Give it the file and ask
for captions. Claude writes what you say on screen as you say it, word by word, in a pixel, bold or clean look. Hindi and Hinglish
work too. It gives the first seconds a hook and adds a few moments:
- callout words;
- one big word behind you (you're cut out and put back in front of it);
- a number written on by hand;
- push-in zooms, the picture stepping back into a coloured frame, and whips on your cuts;
- a sound effect under your voice for each moment.

You get the MP4 and a `.srt` subtitle file. It asks about the look and the hook first, and shows you the plan before it renders.
The tools are in `core/captions/`; the skill is `plugin/skills/captions/SKILL.md`.
In the list of styles below it is Creator Captions (`creator-captions`); its demo rebuilds a sample from a public-domain video.

```text
Caption this reel in the pixel look, with a hook and sound effects. [attach the video]
```

## The styles

102 styles in 15 categories. Name a style by its name or its folder (in backticks) when you ask for a film.

### Edit & Documentary (11)

| Style | Folder | Good for |
|---|---|---|
| Caption News | `caption-news` | Social news, Report explainers, Data shorts |
| 1920s Newsreel | `newsreel` | History stories, Fads & eras, Anniversaries |
| Live Countdown Split-screen | `countdown` | Launches, Countdowns, Live events |
| City Symphony | `city-symphony` | City films, Music montages, Openers |
| Visual Investigation | `visual-investigation` | Reconstructions, Fact-checks, Incident reports |
| Constructivist Montage | `kino-montage` | Industry histories, Milestones, Collective effort |
| Sports Telestrator | `telestrator` | Sports analysis, Match recaps, Coaching |
| Broadcast News Package | `news-package` | News round-ups, Bulletins, Market updates |
| Indian News Documentary | `indian-news` | Hindi news explainers, Case files and history, Stories built on documents and numbers |
| Paper Map Story | `paper-map` | History explainers, Trade and travel stories, How a place came to be |
| Creator Captions (on your own video) | `creator-captions` | Talking-head Reels and Shorts, Podcast and interview clips, Vlogs and tutorials |

### Painting & Illustration (5)

| Style | Folder | Good for |
|---|---|---|
| Crayon Picture Book | `crayon-book` | Picture books, Bedtime stories, Kids' learning |
| Watercolor Brush | `watercolor` | Nature documentary, Travel, Science explainers |
| Impasto Oil Painting | `impasto` | Music videos, Art & culture, Emotional ads |
| Urban Sketch · Pen & Wash | `urban-sketch` | City & travel, Architecture, Lifestyle brands |
| Colored-Pencil Science Illustration | `colored-pencil` | Natural-science cutaways, Picture-book explainers, Hidden structures and processes |

### Sketch & Board (7)

| Style | Folder | Good for |
|---|---|---|
| One-line Drawing | `one-line` | Brand stories, Life milestones, Minimal ads |
| Whiteboard Explainer | `whiteboard` | Explainers, Online courses, Science |
| Chalkboard | `chalkboard` | Word origins, Myth-busting, Lessons |
| Sketchnote | `sketchnote` | Lecture notes, Science explainers, One-page summaries |
| Stick-figure Explainer | `stick-explainer` | Science explainers, Networks & social ideas, Data comparisons |
| Tablet Sketch Explainer | `ipad-sketch` | Food & drink explainers, Craft and how-to, Lifestyle science |
| Marker on Paper | `marker-paper` | Worked problems, Science explainers, Lessons |

### Traditional Crafts (7)

| Style | Folder | Good for |
|---|---|---|
| Chinese Ink Wash | `ink-wash` | Wuxia, Cultural brands, Poetry |
| Shadow Puppetry | `shadow-puppet` | Myths & folklore, Heritage, Festivals |
| Ukiyo-e | `ukiyoe` | Travel, Japanese culture, Poetry |
| Red Paper-cut | `papercut-red` | Lunar New Year, Festive greetings, Folk tales |
| Paper-cut Lightbox | `paper-lantern` | Journeys and travel, Farewells and anniversaries, Places and their stories |
| Stained Glass | `stained-glass` | Legends, Heritage, Holiday stories |
| Gilded Illumination | `gilded-illumination` | Fables and picture-book stories, Holiday and festival shorts, Brand and origin stories |

### Print & Printmaking (8)

| Style | Folder | Good for |
|---|---|---|
| Risograph Print | `risograph` | Indie brands, Zines, Lifestyle |
| Halftone Dossier | `halftone-dossier` | Humour, Pet content, Social shorts |
| Woodcut Print | `woodcut` | Folk tales, Craft brands, Book trailers |
| Copperplate Engraving | `engraving` | Museum labels, Science explainers, Brand heritage |
| Silkscreen Travel Poster | `silkscreen-poster` | Destination guides, Tourism, Event posters |
| Scratchboard Long Take | `printed-long-take` | Journeys, Wildlife, Landscapes |
| Pop Art | `pop-art` | Everyday-object explainers, Brand and product posters, Small data stories |
| Vintage Engraving Collage | `vintage-collage` | The history of an object, Magazine-style explainers on ideas and society, Archive and collecting stories |

### Graphic & Type (8)

| Style | Folder | Good for |
|---|---|---|
| Swiss Motion Graphics | `swiss-motion` | Brand identity, Events, Design education |
| 60s Spy Title Sequence | `spy-titles` | Title sequences, Event openers, Trailers |
| Art Deco | `art-deco` | Luxury & hospitality, Galas, Invitations |
| Pictogram Motion | `pictogram-motion` | Public services and city stories, Brand and event identity films, Explainers told through signs and objects |
| Bauhaus Shapes | `bauhaus-shapes` | Finance and economics explainers, Mechanisms and principles, Titles and chapter cards |
| Scale Zoom Explainer | `flat-space-explainer` | Science explainers, Scale and size, Classroom |
| Text Flash Cuts ✦ | `text-flash-cuts` | Suspense & drama trailers, Title sequences, Manifesto films |
| Silhouette Rhythm | `silhouette-rhythm` | Music videos, Sports and team films, Nature and festival openers |

### Line Diagrams (8)

| Style | Folder | Good for |
|---|---|---|
| Blueprint | `blueprint` | Engineering, Hardware launches, Tech explainers |
| Isometric Infographic | `iso-infographic` | Process explainers, Supply chains, Annual reports |
| Exploded Teardown | `teardown` | Hardware launches, Product pages, Spec explainers |
| Line-Art Cutaway | `hardcore-info` | Hardware explainers, Product engineering, Science education |
| Color-Coded Mechanism | `precise-mechanism` | How machines work, Product and engineering explainers, Science teaching |
| Instruction Manual Art | `instruction-manual` | Assembly and set-up guides, Safety instructions, Product onboarding |
| Pen Plotter | `pen-plotter` | Maps and terrain, Measurements and records, Generative and data drawings |
| Assembly-Line Diagram | `assembly-line-diagram` | How a process works, Biology and medicine, Supply chains and pipelines |

### Cartoons (6)

| Style | Folder | Good for |
|---|---|---|
| 1930s Rubber Hose Cartoon | `rubber-hose` | Food & drink, Retro ads, Kids |
| 80s Cel Anime | `cel-anime-80s` | Music videos, Game trailers, Nostalgia |
| Sci-Fi Sitcom Toon | `scifi-toon` | Comedy, Tech brands, Social shorts |
| Mid-century Cartoon | `midcentury-toon` | Set-up guides, Help centres, How-to |
| Comic History Cartoon ✦ | `comic-history` | Territorial changes in history, Light explainers on geopolitics, Market share and turf-war stories |
| Manga Panels ✦ | `manga-panels` | Music videos, Product launches, Anime openings |

### Games (4)

| Style | Folder | Good for |
|---|---|---|
| 16-bit Pixel RPG | `pixel-rpg` | Game trailers, Recaps, Nostalgia |
| 2.5D Pixel Art | `hd-2d` | Game trailers, Fantasy, Story films |
| Microgame Frenzy | `microgame` | Game trailers, Onboarding, Social shorts |
| Rhythm Game Show | `game-show` | Tech timelines, Year in review, Variety shows |

### Film & Tape (5)

| Style | Folder | Good for |
|---|---|---|
| CRT ASCII Terminal | `ascii-crt` | Developer tools, Sci-fi, Tech brands |
| 1920s Silent Film | `silent-film` | Comedy, Retro brands, Silent storytelling |
| Liminal Found Footage | `backrooms` | Horror, Mystery & ARG, Game teasers |
| Scratch Film | `scratch-film` | Things that happen in the dark, One mark to a whole system, Small adventures told in light and shadow |
| Double Exposure | `double-exposure` | Brand and city films, Documentary and series openings, Music video intros |

### Screens & Interfaces (5)

| Style | Folder | Good for |
|---|---|---|
| Dark Tech Keynote | `dark-keynote` | Product launches, SaaS, Keynotes |
| Sci-fi Hologram HUD | `hologram-hud` | Spec walkthroughs, Launch videos, Trade shows |
| Tabletop App Flythrough | `desktop-flythrough` | App explainers, Workflows, Products |
| Spreadsheet Film | `spreadsheet` | Data literacy, Finance & costs, Analytics explainers |
| 1-bit Dither | `one-bit-dither` | History told through a chain of media, Printing, scanning and signals, Night scenes and space |

### Light & Lines (5)

| Style | Folder | Good for |
|---|---|---|
| Circuit Board | `circuit-board` | Energy, Supply chains, Devices |
| Firefly Pointillism | `firefly-pointillism` | Picture-book stories, Many becoming one, Night and nature lyric |
| Flow-field Wind Lines | `flow-field` | Storms, monsoons and other weather, Ocean currents and river floods, Any flow measured against a threshold |
| Oscilloscope Math | `oscilloscope-math` | Maths and physics lessons, Signals and electronics, Science explainers |
| Neon Tubes | `neon-tubes` | Shop openings and mascot stories, Nightlife and city-pop music videos, City and festival night idents |

### 3D & Miniature (9)

| Style | Folder | Good for |
|---|---|---|
| Brick Toy | `brick-toy` | Toys & kids, Product builds, Space |
| Paper Pop-up Book | `paper-popup` | Children's books, Game trailers, Story films |
| Tilt-Shift Miniature | `tilt-shift` | City promos, Real estate, Transport |
| Low-poly Isometric Island | `lowpoly-island` | Game trailers, World building, Calm content |
| Glass Product Render | `glass-product` | Product launches, Consumer tech, Beauty |
| Memphis Diorama | `memphis-diorama` | Web heroes, Ambient loops, Seasons |
| Isometric People Scene | `isometric-picture-book` | Everyday rules, Queues, Comparisons |
| Crayon World 3D | `crayon-world` | Short stories, Tributes, Journeys |
| Workout Video Style | `gym-mannequin` | Fitness-app and workout-plan ads, Exercise how-tos for Reels, Shorts and TikTok, Gym, studio and personal-trainer promos |

### Instruments & Evidence (8)

| Style | Folder | Good for |
|---|---|---|
| Satellite Briefing | `satellite-briefing` | Climate, News explainers, Geography |
| Engineering Briefing Board | `briefing-board` | Engineering, Option comparisons, Briefings |
| LiDAR Survey | `lidar-survey` | Heritage, Environment, Site surveys |
| Under the Microscope | `microscope` | Biomedicine, Materials science, Skincare science |
| Archive Light Table | `archive-lighttable` | Brand history, Archive stories, Museums |
| Security X-ray | `security-xray` | Airport and customs screening, Parcel and cargo inspection, Product internals |
| Radar Sweep Documentary | `dark-documentary` | History of science and engineering, Archaeology, sites and reconstructions, Astronomy, deep space and survey |
| Thermal Camera | `thermal-camera` | Building and energy inspection, Wildlife at night, Machines and electrics |

### Data & Maps (6)

| Style | Folder | Good for |
|---|---|---|
| Data Storytelling | `dataviz` | Data journalism, Reports, Climate & science |
| Projection-Mapped Model | `white-model` | Urban planning, Exhibitions, City data |
| Data Physicalization | `data-physical` | Annual reports, Investor decks, Energy data |
| Transit Map | `transit-map` | Transport, Growth over time, Networks |
| 3D Map Explainer | `map-explainer` | News and geopolitics, Energy, trade and shipping, Rivers, borders and terrain |
| Blob Simulation | `pip-simulation` | Evolution and natural selection, Game theory and agent-based models, Epidemics, queues and markets |

✦ needs an image generator (your own image tool or API); the other styles are drawn entirely in code.

## Set up your machine

```sh
sh plugin/skills/frameai/scripts/setup.sh            # checks Node 20+, ffmpeg 7+, Python 3.11+ and what's installed
sh plugin/skills/frameai/scripts/setup.sh deps       # install core packages, and the browser and ffmpeg if they're missing (a few minutes the first time)
sh plugin/skills/frameai/scripts/setup.sh deps voice music   # only when a film needs narration or music
sh plugin/skills/frameai/scripts/setup.sh deps captions      # for the captions skill (speech to text, the cut-out model, its fonts)
```

## Layout

- `core/`: render, TTS, speech check, SFX, mix and mux tools; `core/captions/` captions a video of your own
- `styles/<slug>/`: `style.json` and `demo/` reference code per style
- `tools/`: helper scripts
- `plugin/`: the Claude Code plugin (skills `frameai` and `captions`)
