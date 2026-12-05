# Gym Mannequin

A faceless, grey anatomical mannequin trains in a dark gym. It does one move at a time; the muscles that move works
glow in a warm red as they contract, and the move's name and its sets and reps sit above it. A row of small white
anatomy figures along the top shows the whole workout, with a green tick under the move being done. Made for
vertical workout ads and exercise how-tos.

## What it's made of (demo/)

- `film.js`: everything a user is likely to ask to change: the title, the figure (female or male, build, how sharp the
  muscles are, skin, clothing and glow colours, dumbbell size), the gym's colours and light, the workout (moves from
  `core/three/fitness/motions.js`, their on-screen names and sets, seconds each), the text and tick colours, the sound,
  and how Blender lights it. A new film is mostly a new copy of this file.
- `main.js`: the timeline (one move after another, blended), the camera's slow push-in, the overlay (titles, thumbnails,
  tick), the sound cues (`window.EV`) and the hooks Blender reads (`window.BLENDER`).
- `gym.js`: the set, built from code: wood slats and a dumbbell rack on the left, a black wall with a plate tree on the
  right, a rubber floor, downlights in the ceiling; a key light from above front left, a soft front light, cool rims.
- `audio.py`: the music and effects, synthesised (no samples).
- `build.sh`: one command for the film.
- The figure and the moves are shared library code in `core/three/fitness/` (bodies from `core/assets/fitness/*.glb`,
  built from the MakeHuman CC0 base mesh by `tools/make_bodies.py`).

## Look

- The body is the subject: smooth satin grey, like a vinyl anatomy model, with a fitness model's definition carved
  into it (a six-pack, the quads' sweep and teardrop, the calves, the deltoids; `definition: 2`) and darkened in its
  creases. An athlete's stance, feet wider than the hips. No face: an egg-shaped head.
- Clothing is painted on the body (a cropped sports bra and low-rise shorts to a third of the thigh for the female
  figure, so the whole six-pack shows; shorts for the male), in one saturated colour, with a sewn waistband and
  underband.
- Only the working muscles carry colour: a red-orange with fibre stripes running along each muscle, brighter as the
  rep lifts. Helpers get less. Never colour the whole body.
- The gym stays dark and out of focus behind the figure: warm pools of light on the wood, a black wall that stays
  black (the downlights are warm, not orange), a rack of hex dumbbells lying end on, the orange rims of the plates,
  no clutter in front. The upper third is dark wall and ceiling, where the thumbnails sit.
- Type: Inter Tight, white, centred over the figure: the move's name (semibold), its sets and reps under it
  (lighter). One title at a time. A soft shadow behind the text, nothing else.

## Motion and camera

- Each move lasts about 3 seconds: one and a half slow, even reps. Moves blend into each other in under half a second.
- The figure turns to show the move: front-on for raises and curls, turned for bent-over moves (`view` in motions.js,
  or `turn` per exercise in film.js).
- The camera is still but for a slow push-in and a slight sway; it never cuts.
- Keep 4 to 6 moves per film: about 15 seconds.

## Sound

A driving electronic track with a heavy bass. Its tempo is set so each move lasts whole beats, so every change of move
lands on the beat. A whoosh as each move comes in, a click as its tick lands, a soft clink of the dumbbells at the
bottom of each rep. Each part can be switched off in `film.js` (`sound`).

## Making a film in this style

1. Copy `demo/` into the new project folder and change `film.js`: the moves (only keys of `MOVES`), their names and
   sets as the user wants them written, the colours. A request the settings don't cover ("a blue gym", "a mirror on the
   wall", "a man with a beard") is a change to `gym.js` or `film.js` in the project's copy: the user's wishes win over the
   demo's defaults.
2. Check stills: `node core/render/still.mjs <project> 1 4 7 --size 720x1280`.
3. Build: on a computer, `sh <project>/build.sh` (three.js, 1080x1920). **In a Claude chat or any cloud workspace,
   always build with Blender**: `sh plugin/skills/frameai/scripts/setup.sh deps blender` once, then
   `nohup sh <project>/build.sh --blender > build.log 2>&1 &` and read `build.log`. It renders at 720x1280 with Cycles
   on the CPU: it draws the empty gym once, then only the box round the figure in each frame. The log gives each
   frame's time and the time left; if the estimate is too long, stop it and use `QUALITY=draft`, or a shorter workout.
   Run it again after a stop and it carries on where it was.
4. Watch the result before delivering: the glow on the right muscles, the dumbbells in the hands, no title overlapping
   the thumbnails.

## Pitfalls

- No brand names, logos or app names anywhere (wall, screens, clothing, end card) unless the user supplies their own.
- Don't add moves that aren't in `MOVES`; a new move needs its `start` and `peak` poses and its muscles in motions.js.
- The muscle names in `muscles` are fixed (see `MUSCLES` in `core/three/fitness/mannequin.js`); a wrong name glows nothing.
- The figure's clothing comes from body.js's `clothAt`, kept the same in GLSL and in JS: change both together.
- Blender's look is tuned with `blender` in film.js (light strengths, gloss, `cavity` for the creases), not by
  changing the three.js lights. Cycles' soft light shows less of the carving than the browser's shading does: keep
  `definition` at 2 or more for a film drawn in Blender.
