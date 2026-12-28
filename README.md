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

## Edit your raw footage

The third skill, `edit`, takes raw footage of you talking, one take or several with the mistakes still in, and makes a finished
short. First the cut: it hears every word and keeps the last full take of each line. Retakes, false starts, fillers and long pauses
go. Then the edit, in one of eight templates:
- **Kinetic:** big words that pop as you say them, a punch-in on every cut, B-roll full screen or in place of the room behind you.
- **Golden Hour:** a warm picture, calm words with one golden serif line, notes drawn by hand, B-roll on floating photo cards.
- **Darkroom:** the room goes dark while you stay lit, small spaced capitals, big serif words that rise, B-roll framed like a print.
- **Breakdown:** captions in a white box with key words marked, numbered chapters, labels, B-roll on the top half.
- **Overdrive:** loud colour, a zoom on every cut, slanted capitals lit word by word, slams, glitching B-roll.
- **Monolith:** one huge word on the set behind you, a camera that follows you and pushes in slowly, the room falling to grey.
- **Margin Notes:** key words pinned beside your head on paper notes, a line from each to you, a marker circle on the point.
- **Signal Lock:** brackets that lock onto your face with a live readout, key words stacked as labels, a cold teal picture.

Monolith, Margin Notes and Signal Lock follow you frame by frame, so they suit footage where you move.

The B-roll is drawn in the look of a frameAI style that fits your topic: numbers that count up, lists, comparisons, charts, quotes,
a phone with a search or a chat, maps, or your own clips. In a health video (a doctor speaking, or talk of the body, a disease, a
medicine, a test or a treatment, in English or Hindi) it draws the scenes of frameAI's medical styles instead: the organ they name,
blood in an artery, cells, skin cut away, the steps of a test (samples in `samples/medical-broll/`). It shows you the cut and the plan before it renders, and you get the MP4
and a `.srt`. The tools are in `core/edit/`; the skill is `plugin/skills/edit/SKILL.md`.

```text
Caption this reel in the pixel look, with a hook and sound effects. [attach the video]
```

## The styles

103 styles in 15 categories, and 128 [explainer styles](#explainer-styles) below. Name a style by its name or its folder (in
backticks) when you ask for a film.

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

### Cartoons (7)

| Style | Folder | Good for |
|---|---|---|
| 1930s Rubber Hose Cartoon | `rubber-hose` | Food & drink, Retro ads, Kids |
| 80s Cel Anime | `cel-anime-80s` | Music videos, Game trailers, Nostalgia |
| Sci-Fi Sitcom Toon | `scifi-toon` | Comedy, Tech brands, Social shorts |
| Mid-century Cartoon | `midcentury-toon` | Set-up guides, Help centres, How-to |
| Comic History Cartoon ✦ | `comic-history` | Territorial changes in history, Light explainers on geopolitics, Market share and turf-war stories |
| Manga Panels ✦ | `manga-panels` | Music videos, Product launches, Anime openings |
| Homeostasis | `homeostasis` | Health explainers, Body and biology for kids, Habit and diet challenges |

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

## Explainer styles

128 more styles, for explainer films, in 8 of the categories above. They come from
[doorlessai/explainer-video](https://github.com/doorlessai/explainer-video) (MIT, see [core/explainer/LICENSE](core/explainer/LICENSE))
under frameAI names, and draw with the runtime in `core/explainer/`: [core/explainer/README.md](core/explainer/README.md) says how they
work and how to render them. They come in 16:9 and 9:16. A few demos use pictures or map data made by others: each style's `STYLE.md`
keeps their credits and licences.

### Sketch & Board (6)

| Style | Folder | Good for |
|---|---|---|
| Ink & Crimson | `ink-and-crimson` | Personal essays about attention and sleep, Visual investigations of hidden costs, Short psychological parables |
| Desktop Stickman | `desktop-stickman` | Wordless physical comedy, Creative software demos, Coding stories |
| Minimal Ink | `minimal-ink` | Attention and habit explainers, Everyday psychology stories, Illustrated book lessons |
| Chalk History | `chalk-history` | Illustrated history, Archaeology explainers, Character comedy |
| Subject Map | `subject-map` | Subject overviews, Illustrated book summaries, Scientific family trees |
| Stick Logic | `stick-logic` | Voting systems, Game theory, Rules and incentives |

### Print & Printmaking (6)

| Style | Folder | Good for |
|---|---|---|
| Receipt Unroll | `receipt-unroll` | Checkout breakdowns, Travel budgets, Fee investigations |
| Book Highlighter | `book-highlighter` | Original poetry reels, Reading journal excerpts, Independent author teasers |
| Shrinking Basket | `shrinking-basket` | CPI comparisons, Package downsizing, Real-return explainers |
| Unit Cards | `unit-cards` | Unit organization charts, Illustrated equipment inventories, Before and after comparisons |
| Collage Essay | `collage-essay` | Dating and attachment, Philosophical questions, Illustrated book essays |
| Paper-Cut Story | `paper-cut-story` | Natural history, Wordless science stories, Visual metaphors |

### Graphic & Type (4)

| Style | Folder | Good for |
|---|---|---|
| Type Stomp | `type-stomp` | High-voltage product teasers & sizzle openers, Thumb-stopping X, TikTok & Shorts launch ads, Keynote hype reels & bold creator manifestos |
| Year Wrapped | `year-wrapped` | Annual product, SaaS & creator Wrapped recaps, GitHub Unwrapped & community milestone showreels, Shareable user persona & achievement trading cards |
| Rise & Fall | `rise-and-fall` | Creator retrospectives, Audience analytics stories, Source-video comparisons |
| Swiss Type Grid | `swiss-type-grid` | Design system & typography manifestos, Architecture, brand identity & product principles, Cultural commentary & creative studio reels |

### Line Diagrams (15)

| Style | Folder | Good for |
|---|---|---|
| Commit Skyline | `commit-skyline` | Open-source GitHub repository announcements, Developer year-in-review & milestone reels, CLI, SDK & framework v2.0 release trailers |
| Isometric System | `isometric-system` | System design explainers, Cloud infrastructure & SRE postmortems, Enterprise SaaS scalability & SLA decks |
| Algorithm Visualizer | `algorithm-visualizer` | Shortest paths and route planning, Visual comparisons of search algorithms, Graph theory and optimization lessons |
| Field Physics | `field-physics` | Transistors and circuits, Electric fields and charge transport, Vector diagrams in three dimensions |
| Data Poster | `data-poster` | EV and hardware launches, Quarterly company results, Product mix and growth comparisons |
| Bar Chart Race | `bar-chart-race` | Long-run rankings, Technology adoption by category, Market share shifts |
| Stack Layers | `stack-layers` | Creator workflow tours, Production pipeline explainers, Solo studio tool reviews |
| Heist Blueprint | `heist-blueprint` | Heist reconstructions, Witness accounts, Locked-room mysteries |
| Economy Gears | `economy-gears` | Macroeconomic cycle & central bank explainers, Interest rate, inflation & liquidity breakdowns, Asset allocation & market regime deep dives |
| Senate Tokens | `senate-tokens` | Parliamentary votes, Faction realignments, Trade and political history |
| Drug Whiteboard | `drug-whiteboard` | Drug mechanisms, Receptor pharmacology, Physiology revision |
| Force Diagram | `force-diagram` | Fluid mechanics and hydraulics, Free-body diagrams and force balances, Worked engineering examples |
| Structure Sketch | `structure-sketch` | Civil engineering lectures, Structural mechanics exam review, Foundation and retaining wall cutaways |
| Ship Design | `ship-design` | Ship design and naval architecture, Buoyancy and stability lessons, Marine engineering comparisons |
| Tactics Board | `tactics-board` | Football & basketball tactical breakdowns, Competitive strategy & market positioning analogies, Esports VOD reviews & frame-by-frame playbooks |

### Cartoons (11)

| Style | Folder | Good for |
|---|---|---|
| Satire Punch | `satire-punch` | Satirical science and technology explainers, Study habits and dubious productivity hacks, Short cause-and-effect countdowns |
| Flat Infographic | `flat-infographic` | Economic explainers, Public policy stories, Classroom animations |
| Fable Cartoon | `fable-cartoon` | AI alignment and reward hacking, Thought experiments about power and oversight, Comic explanations of unintended incentives |
| Pyramid Collapse | `pyramid-collapse` | Ponzi cash-flow explainers, Liquidity stress illustrations, Fraud investigations |
| Cashflow Paths | `cashflow-paths` | Household cashflow, Creator income models, Reinvestment explainers |
| Flat History Map | `flat-history-map` | Diplomatic history, Territorial change, Trade and political geography |
| History Spoof | `history-spoof` | History spoofs, Animated campaign maps, Rivalry explainers |
| Bright Science | `bright-science` | Light and color experiments, Character-led science stories, Space and planetary exploration |
| Clean Vector | `clean-vector` | Habit formation and behavioral science, Feedback loops and control systems, Visual lessons about daily routines |
| Evolution Blobs | `evolution-blobs` | Evolutionary game theory, Agent-based simulations, Emergent cooperation |
| Stick History Q&A | `stick-history-qanda` | Short history documentaries, Map-based explainers, Deadpan political comedy |

### Light & Lines (7)

| Style | Folder | Good for |
|---|---|---|
| Agent Swarm | `agent-swarm` | Multi-agent framework, SDK & orchestrator launches, Autonomous coding, shader & QA pipeline demos, AI architecture & parallel workflow explainers |
| Neural Matrix | `neural-matrix` | LLM & foundation model architecture films, AI research paper visual summaries, Deep-learning keynote & launch reels |
| Dark Tech Story | `dark-tech-story` | Technology histories, Semiconductor supply chains, Business documentaries |
| Evidence Board | `evidence-board` | Offshore ownership investigations, Forensic accounting and wire transfers, Corporate bankruptcies and leaked records |
| Flight Radar | `flight-radar` | Flight data reconstruction, ATC track visualizations, Recorder chronology |
| Iridescent Wave | `iridescent-wave` | Frontier AI & foundation model launches, Quantum computing & research keynotes, Luxury deep-tech brand anthem films |
| Glitch HUD | `glitch-hud` | AI infrastructure, security & high-speed GPU launches, Cybersecurity, Red-Team & Web3 protocol trailers, High-energy gaming & hardware benchmark reels |

### 3D & Miniature (57)

| Style | Folder | Good for |
|---|---|---|
| Laptop Reveal | `laptop-reveal` | SaaS & developer tool launches, Product Hunt & X announcement videos, AI desktop app walkthroughs |
| Glass App Tour | `glass-app-tour` | B2B SaaS & AI workspace product tours, Linear, Raycast & developer cloud feature launches, Interactive ⌘K workflow & live MRR growth reels |
| Phone Studio | `phone-studio` | iOS & Android flagship app launches, AI voice assistant & fintech promos, App Store preview & Reels ads |
| Command Bar | `command-bar` | Developer productivity & AI CLI/IDE tools, Cloud edge, serverless & API platform launches, Linear / Raycast style SaaS feature drops |
| Bento Keynote | `bento-keynote` | Apple-style hardware & flagship v2.0 keynotes, AI model benchmark & capability summary walls, SaaS changelog & multi-feature launch reels |
| Launch Day | `launch-day` | Product Hunt launch day #1 gallery trailers, Open-source & indie SaaS problem-to-solution reels, High-converting landing page hero videos |
| Before & After | `before-and-after` | Checkout redesign launches, UX case studies, Conversion experiment recaps |
| Pricing Spotlight | `pricing-spotlight` | SaaS pricing launches, Billing cycle walkthroughs, Subscription revenue stories |
| Revenue Stairs | `revenue-stairs` | Founder updates, Subscription product launches, Revenue retrospectives |
| Thread Breakdown | `thread-breakdown` | Founder build-in-public stories & viral X thread breakdowns, SaaS ROI teardowns & leaked chat receipt reels, High-retention Shorts, Reels & TikTok social proof hooks |
| 5-Second Quiz | `5-second-quiz` | Spatial puzzles, Classroom warm-ups, Pause-and-guess reels |
| 30-Day Board | `30-day-board` | Side-hustle experiments, Monthly habit recaps, Maker revenue diaries |
| 3-Second Hook | `3-second-hook` | Creator editing lessons, Short-form hook breakdowns, Retention analytics walkthroughs |
| Code Diff Bench | `code-diff-bench` | Developer tool & compiler release notes, Performance optimization case studies, AI coding assistant PR & refactor demos |
| Terminal Launch | `terminal-launch` | Open-source CLI & developer SDK launches, GitHub README & Product Hunt release trailers, AI coding agent & build-tool announcements |
| Automation Engine | `automation-engine` | Publishing automation, Lead generation demos, Agent workflow walkthroughs |
| Old vs New | `old-vs-new` | Editing workflow comparisons, Creator time studies, Command-line demos |
| Content Flywheel | `content-flywheel` | Content repurposing, Newsletter launches, Creator distribution strategy |
| ROI Scoreboard | `roi-scoreboard` | Creator business comparisons, ROI case studies, Digital product reviews |
| Cost Showdown | `cost-showdown` | Software budget audits, Self-hosted stack reviews, Creator tooling comparisons |
| Cloud vs Local | `cloud-vs-local` | Offline inference demos, Cloud cost explainers, Privacy architecture comparisons |
| Chip Cutaway | `chip-cutaway` | CPU architecture and electronics, Product teardowns, Semiconductor explainers |
| Split Timeline | `split-timeline` | Escape and heist reconstructions, Parallel eyewitness accounts, Timed chains of events |
| Crime Scene 3D | `crime-scene-3d` | Spatial investigations, Witness timelines, Architectural cutaways |
| Aircraft Chronicle | `aircraft-chronicle` | Airliner design histories, Engineering cutaways, Polar route documentaries |
| Night Mystery | `night-mystery` | Night searches, Eyewitness reconstructions, Unexplained encounters |
| Dark Wealth Essay | `dark-wealth-essay` | Short essays on saving and patience, Visual explanations of compound growth, Motivational stories about everyday habits |
| Monument Scale | `monument-scale` | Monument heights, International rankings, Comparisons of scale |
| Black Hole | `black-hole` | Astrophysics & hard-science explainers, Deep-tech & compute engine reveals, Cosmology documentary cold opens |
| Compute Cutaway | `compute-cutaway` | AI accelerators and advanced packaging, Liquid cooling and thermal design, Mechanical assemblies and industrial cutaways |
| Clinical Cells | `clinical-cells` | Clinical anatomy, Cell physiology, Patient education |
| Billion Cubes | `billion-cubes` | Million-to-billion comparisons, Orders of magnitude, Volume and floor counts |
| Brain Pathways | `brain-pathways` | Reward-system explainers, Habit psychology essays, Qualitative signal comparisons |
| Race Replay | `race-replay` | Race incident analysis, Slipstream explainers, Slow-motion sports replays |
| Heritage Walk | `heritage-walk` | Virtual heritage tours, Architectural reconstruction, Structural history explainers |
| Tissue Cutaway | `tissue-cutaway` | Airway anatomy, Pharmaceutical device animation, Microscopic tissue sections |
| Temple Rebuild | `temple-rebuild` | Classical architecture, Archaeological site tours, Ancient city reconstructions |
| Planet Flyby | `planet-flyby` | Planetary flybys, Spacecraft anatomy, Deep-space documentaries |
| Glowing Cell | `glowing-cell` | Cell biology, Molecular mechanisms of action, Biomedical animation |
| Crash Physics | `crash-physics` | Vehicle dynamics, Collision replays, Chase choreography |
| Moving Structures | `moving-structures` | Civil engineering, Moving architecture, Port infrastructure |
| Motor Cutaway | `motor-cutaway` | Electric machines and drives, Electromagnetism, Mechanical cutaways |
| Cosmic Scale | `cosmic-scale` | Aviation documentaries, Solar physics, Astronomical scale comparisons |
| Machine Cutaway | `machine-cutaway` | Construction equipment, Hydraulic systems, Exploded assembly walkthroughs |
| City Infrastructure | `city-infrastructure` | Submarine fiber and urban broadband, District heating and water mains, Power distribution and underground utilities |
| Plant Flow | `plant-flow` | Refinery and chemical plant walkthroughs, Industrial process training, Fluid systems and separation equipment |
| Anatomy Orbit | `anatomy-orbit` | Musculoskeletal anatomy, Muscle attachment tutorials, Layer-by-layer anatomical dissections |
| Bloodflow Anatomy | `bloodflow-anatomy` | Blood composition, Anatomical landmarks, Venous flow |
| Clinical Procedure | `clinical-procedure` | Childbirth education, Patient guides to surgery, Anatomy and clinical procedures |
| Cosmos Odyssey | `cosmos-odyssey` | Narrated astronomy documentaries, Cosmic distance comparisons, Large-scale structure flythroughs |
| Starship Systems | `starship-systems` | Fictional spacecraft tours, Propulsion system cutaways, Vehicle performance comparisons |
| Ship Turntable | `ship-turntable` | Fictional spacecraft design critiques, Vehicle scale comparisons, Science fiction production design |
| Worlds to Scale | `worlds-to-scale` | Moon and planet diameters, Natural history specimens, Object size comparisons |
| Space Simulation | `space-simulation` | Space observatories, Stellar outflows, Gravitational lensing |
| Domino Chain | `domino-chain` | Compounding habits, strategy & leverage essays, Startup flywheel, growth & viral loop explainers, Financial compounding & systemic risk stories |
| 80/20 Lever | `80-20-lever` | Sales concentration analysis, Solopreneur time audits, Business book summaries |
| Liquid Glass | `liquid-glass` | Design manifestos, Luxury object reveals, Material studies |

### Data & Maps (22)

| Style | Folder | Good for |
|---|---|---|
| Halftone Map | `halftone-map` | Urban planning and architecture, Geographic comparisons, Documentary investigations |
| Sea Campaign | `sea-campaign` | Ancient campaigns, Naval history, Command portraits |
| Globe Network | `globe-network` | Global cloud & CDN infrastructure films, Telecom, subsea cable & satellite explainers, Geopolitical & cross-border payment stories |
| Chokepoint Globe | `chokepoint-globe` | Geopolitical documentaries about maritime trade, Oil and LNG supply chains, Geography explainers about straits, canals and ports |
| Spotlight Map | `spotlight-map` | Island logistics, Port transfers, Maritime trade routes |
| Territory Timelapse | `territory-timelapse` | Market concentration stories, Regional rollout timelines, Distribution network growth |
| Battle Tactics | `battle-tactics` | Ancient history documentaries, Battlefield reconstructions, Animated campaign maps |
| Metro Growth | `metro-growth` | Metro histories, Rail expansion plans, Urban growth timelines |
| Ops Room Radar | `ops-room-radar` | Animated maritime history, Fleet and air movement timelines, Island geography and expedition routes |
| Siege Fortress | `siege-fortress` | Siege chronologies, Fortified port cities, Architectural cutaways |
| Convoy Chart | `convoy-chart` | Naval history documentaries, Merchant shipping and convoy routes, Maritime loss timelines |
| Year-by-Year Atlas | `year-by-year-atlas` | Political geography, Historical border changes, Regional diffusion maps |
| Empire Ranking | `empire-ranking` | Historical geography, Territorial comparisons, Rankings over time |
| Border Oddities | `border-oddities` | Enclaves and exclaves, Political geography, Country size comparisons |
| Geography Puzzle | `geography-puzzle` | Ancient coastlines and lost ports, Landlocked countries and trade routes, Geography quizzes with before-and-after maps |
| Nation Chronicle | `nation-chronicle` | National histories, Shifting borders, Dynastic rivalries |
| Ancient Mapboard | `ancient-mapboard` | Ancient history explainers, Migration and settlement maps, Archaeological finds in context |
| Fleet Tracks | `fleet-tracks` | Naval history, Parallel event timelines, Fleet movements |
| Pastel Economics | `pastel-economics` | Retail pricing, Last-mile logistics, Geographic comparisons |
| Heraldry Battle Map | `heraldry-battle-map` | Campaign histories, Frontier maps, Battle reconstructions |
| Frontline Map | `frontline-map` | Historical campaign maps, Territorial change over time, Day-by-day documentary sequences |
| Border Timelapse | `border-timelapse` | Border changes, Diplomatic history, Political geography |

## Set up your machine

```sh
sh plugin/skills/frameai/scripts/setup.sh            # checks Node 20+, ffmpeg 7+, Python 3.11+ and what's installed
sh plugin/skills/frameai/scripts/setup.sh deps       # install core packages, and the browser and ffmpeg if they're missing (a few minutes the first time)
sh plugin/skills/frameai/scripts/setup.sh deps voice music   # only when a film needs narration or music
sh plugin/skills/frameai/scripts/setup.sh deps captions      # for the captions and edit skills (speech to text, the cut-out model, their fonts)
```

## Layout

- `core/`: render, TTS, speech check, SFX, mix and mux tools; `core/captions/` captions a video of your own; `core/edit/` edits
  raw footage in eight templates
- `core/explainer/`: the runtime the explainer styles draw with (from explainer-video, MIT)
- `styles/<slug>/`: `style.json` and `demo/` reference code per style
- `tools/`: helper scripts
- `plugin/`: the Claude Code plugin (skills `frameai`, `captions` and `edit`)
