# Workout Video Style

A real-looking, very muscular man works through a workout, one exercise at a time. Each exercise gets its own
shot at its own station (a bench, a cable tower, the power tower, a leg machine, a mat), then a cut to a close-up of
the muscles it trains. Those muscles light up while the barbell, the cable or the machine's lever moves with the body.
The exercise's name, its sets and reps, and the muscles it works sit over the picture, and a row of small anatomy
figures along the top shows the whole workout, ticking off each exercise. The figure can also be a faceless grey
anatomical mannequin, a man or a woman. There is no real-looking woman yet: a woman is always the mannequin.

There are two rooms. The default is a light, seamless photo studio with black gym machines, the man in black
shorts and vivid green working muscles. The other is a dark gym with wood slats and racks. The film is made
for vertical workout ads and exercise how-tos.

The exercises come from an exercise library, so a request for "a back workout", "legs with dumbbells only" or "a full
body routine for women" picks real exercises with their real names and muscles.

## What it's made of

In `demo/`:
- `film.js` holds everything a user is likely to ask to change, each setting with a comment. A new film is mostly a
  new copy of this file.
- `main.js` holds the timeline, the stations, the moving props, the cameras, the overlay, the sound cues
  (`window.EV`) and the hooks Blender reads (`window.BLENDER`).
- `gym.js` builds the two rooms in code. `makeStudio` is a cyclorama (floor curving into the wall) with a soft key
  light, a front fill, a cool rim and a wash on the wall. `makeGym` is the dark gym.
- `audio.py` synthesises the music and effects. `build.sh` makes the film in one command.

In `core/three/fitness/` (shared library code):
- `body.js` is the figure. It is built from MakeHuman CC0 bodies (`core/assets/fitness/*.glb`), with the clothing
  and the lit muscles painted by one shader. The real-looking man is `demo/assets/man/` (18 MB: his body, his skin
  picture, his hair and muscle map), built by `tools/make_people.py`; keep that folder in the project's copy of the demo.
- `motions.js` holds the moves: two poses each (`start`, `peak`), how they touch the floor or the kit (`support`),
  their station (`station`) and their camera (`cam`).
- `catalog.js` and `exercises/exercises.json` are the exercise library: 1,325 exercises with body part, equipment,
  target and helper muscles and instructions. 81 of them map to a move the mannequin can do.
- `kit.js` holds the equipment: barbells, an EZ bar, dumbbells, kettlebells, benches, a box, a mat, a power tower, a
  cable tower with attachments and a weight stack, and leg machines. The parts that move are tagged.
- `blender/` holds Blender's version of the film (see Making a film).

## The exercise library

`node core/three/fitness/tools/exercises.mjs` shows what the library has:
- `exercises.mjs chest` lists the chest exercises the mannequin can do, best first. Each line gives the dataset id,
  name, equipment, target and helper muscles, the move it uses and the sets.
- `exercises.mjs legs --kit dumbbell` lists the same, with dumbbells only.
- `exercises.mjs --pick "full body" -n 6` shows what a workout for that request would pick.
- `exercises.mjs 0289 --steps` shows one exercise with its instructions. `--all --every` lists every exercise the
  mannequin can do (`--every` shows a list in full; lists stop at 60 without it).

**Focus words** (`FILM.workout.focus`):
- Body parts: `chest`, `back`, `lats`, `upper back`, `traps`, `shoulders`, `arms`, `biceps`, `triceps`, `forearms`,
  `legs`, `quads`, `glutes`, `hamstrings`, `calves`, `core`, `obliques`, `cardio`.
- Mixes: `full body`, `upper body`, `push`, `pull`, `arms and shoulders`, `chest and triceps`, `back and biceps`,
  `legs and glutes`, `core and cardio`.
- Everyday words also work: abs, six-pack, booty, pecs, delts, lower body, HIIT.
- Words can be joined: "chest and shoulders".

The picker takes the best exercises for each part in turn and keeps to the equipment asked for: `dumbbell`,
`barbell`, `kettlebell`, `cable`, `machine`, `bodyweight`, or `home` (bodyweight and dumbbells, taken in turn). It
never repeats a move, nor takes two that look alike (a hip thrust and a glute bridge, a barbell row and a dumbbell
row: `FAMILY` in catalog.js). "Arms" alternates biceps and triceps, and a glute workout starts with a bridge.

On screen, each exercise shows the dataset's name tidied to sentence case, the library's sets for that kind of
exercise (heavy barbell lifts 4 × 6–8, bodyweight 3 × 12–15, planks 3 × 45 s…), and its muscles from the dataset.

## From a request to film.js

| The user asks for | Change |
|---|---|
| a body part or routine ("a back workout", "push day") | `workout.focus` |
| how many exercises, or a shorter or longer film | `workout.count` (about 4 s per exercise), `sec` |
| dumbbells only, no equipment, machines | `workout.equipment` |
| particular exercises, in order | `exercises: [{ name: 'incline dumbbell press' }, { id: '0025' }, …]` (`exercises.mjs` finds the names and ids) |
| a different name or sets on screen for one exercise | that entry's `name`, `sets` |
| a real person, or the grey mannequin | `figure.look: 'real'` or `'mannequin'` |
| a woman or a man | `figure.sex` (a woman is the mannequin; tell the user so) |
| the man's skin, hair or shoes | `figure.skinTone: 'light'`, `'medium'` or `'dark'`, `figure.hairColor`, `figure.shoes`, `figure.socks` |
| more or less defined muscles | `figure.definition` |
| longer shorts, a tank top | `figure.shorts: { to: .3 }` (the share of the thigh left bare), `figure.top: 'tank'` (in the shorts' colour) |
| other colours (shorts, highlight; the mannequin's skin) | `figure.cloth`, `figure.highlight` (and `accent` for the thumbnails), `figure.skin` |
| the muscles over the clothes, always or never | `figure.glowOver: 1` or `0` (the default, `'auto'`, shows them through the clothes only when the clothes hide most of them: the glutes, a woman's chest and back) |
| the helping muscles lit too | `helpers: true` |
| a dark gym, or the light studio | `set.look: 'gym'` or `'studio'`; the room's colours and lights are in `set` |
| no close-ups, or one shot per exercise | `cuts: 1` |
| closer or wider framing | `camera.tight` (1.3 is tight, 0.9 is loose) |
| another angle for one exercise | `camera.moves.<move>` or that entry's `cam`: `{ yaw, pitch, frame }`; its close-up: `cam.close: { yaw, pitch, fill }` |
| no thumbnails, no muscle line, other text colours | `thumbs`, `muscleLine`, `text` |
| no music, no effects | `sound` |

Anything the settings don't cover (a mirror on the wall, striped shorts, a logo the user supplies, another machine) is
a change to the project's copy of `gym.js`, `main.js` or `kit.js`. The user's wishes win over the demo's defaults.

## Look

- **The figure** is the subject: a lean, very muscular man with photographic skin, a short beard, short hair and dark
  trainers. The mannequin is a smooth mid-grey like a vinyl anatomy model, with a fitness model's definition carved in
  (`definition: 2`) and darker creases; its head is an egg with no face.
- **Clothing:** short black shorts on the man. The mannequin's is painted on in one saturated colour: shorts to
  mid-thigh for a man, and a sports bra and shorter shorts for a woman.
- **The working muscles**, and only those, are lit in one vivid colour. Fibres run along each muscle and it brightens
  as the rep lifts. The lit muscles are the main movers. Never colour the whole body. Where the clothes would hide most
  of them (the glutes, a woman's chest and back), they show through the clothes.
- **The studio** is a warm light grey, seamless from floor to wall, with soft shadows under the figure and the kit.
  The kit is black: steel frames, black pads and plates, chrome only on the bars and pins.
- **The gym** is dark and out of focus, with warm pools of light on the wood. The black wall stays black.
- **The text** is Inter Tight, centred: the name (semibold), the sets under it, then the muscles in capitals in a deeper
  shade of the highlight colour. It is dark with a light halo in the studio, and white with a soft shadow in the gym, so
  it stays readable where it crosses the kit. One title at a time.

## Motion and camera

- Each exercise lasts 3 to 5.6 seconds at the move's own pace, about two slow reps. A hard cut separates exercises.
- A rep comes down at the pace it went up, in whole frames (24 a second), and every exercise starts on one. This lets
  Blender use a pose's picture again on the way down and in the next rep.
- With `cuts: 2` (the default), the first shot frames the body through the whole rep from the move's own angle. Past
  the middle of the exercise it cuts to a close-up, turned toward the side the working muscles face (a back exercise
  from behind, a chest exercise from in front). The close-up keeps the working muscles and whatever moves through the
  rep in the picture: the forearm and the dumbbell in a curl, the shins and the lever in a leg extension. When that is
  too wide for an upright picture (a lateral raise, a fly), it frames the arm nearer the camera. When it would be most of
  the body (a squat, a pull-up), it frames the muscles alone. A hold (a plank) keeps its angle. A move can set its own
  close-up angle in motions.js (`close`): the plank, the push-up and the bridges are seen from the side, and the bench
  presses and flies from above, so the chest faces the camera.
- Every shot keeps its subject in the band below the overlay. The text covers about the top quarter of the picture.
- In every shot the camera pushes in slowly with a slight sway. The stage turns rather than the camera, so the room
  stays behind the figure.
- The station is placed from the move's first pose: the bench under the back, the bar at the hands, the knee pivot at
  the knee. The barbell sits between the hands (or on the hips for a hip thrust). The cable runs from the pulley to the
  handle, the weight stack rises as it is pulled, and a leg machine's lever follows the shins.

## Sound

A driving electronic track with a heavy bass. Its tempo is set so each exercise lasts whole beats, a whoosh plays as
each one comes in, a click as its tick lands, and a soft clink at the top and bottom of every rep. Each part can be
switched off in `film.js` (`sound`).

## Making a film in this style

1. Settle the workout with the user: the body part or the exercises, how many, the equipment, the real-looking man or
   the mannequin (a man or a woman), and the room. Show them what `exercises.mjs --pick` gives for their request when you write the plan.
2. Copy `demo/` into the new project folder and change `film.js`.
3. Check stills: `node core/render/still.mjs <project> 1 3 5 --size 720x1280`. The page takes checking settings in
   the address: `--q 'workout=back&sex=female&look=gym&cuts=1'`, `figure=mannequin`, `moves=latPulldown,legCurl`, `thumbs=0`.
4. Build:
   - On a computer: `sh <project>/build.sh`. This uses three.js at 1080x1920.
   - **In a Claude chat or any cloud workspace, always build with Blender.** Run
     `sh plugin/skills/frameai/scripts/setup.sh deps blender` once, then
     `nohup sh <project>/build.sh --blender > build.log 2>&1 &` and read `build.log`.
   - The man looks his best drawn by Blender. three.js gives him simpler skin and hair.
   - Blender renders at 720x1280 with Cycles on the CPU. For each shot it draws the empty room with that shot's
     station once. Then it draws the box round the figure, and what moves with it, once for each different pose: about
     half of the film's frames.
   - The log gives each picture's time and the time left. If that is too long, stop it. `cuts: 1` (one angle for each
     exercise) halves the pictures again; a shorter workout or `QUALITY=draft` helps too. Run it again after a stop and
     it carries on where it was.
5. Watch the result before delivering. Check that:
   - the right muscles are lit and the hands are on the bar or handles;
   - no kit cuts through the body;
   - each close-up shows the rep (the hands and what they hold, or the moving limb), not only a still patch of muscle;
   - no title overlaps the thumbnails.

## Pitfalls

- No brand names, logos or app names anywhere (on the wall, screens, clothing or an end card) unless the user supplies
  their own. The fitness-app ads this look comes from end on an app promotion: never make one.
- Use only the dataset's data (`exercises.json`). Its pictures and animations belong to someone else and are not part
  of the library: don't fetch or show them.
- An exercise the library can't animate (no move in `catalog.js` `ANIMATED`) can't be shown as it is. Pick a close
  one the library has, and tell the user. A new move needs its `start` and `peak` poses, `support`, `station`, `cam`
  and `muscles` in motions.js, and an entry in `ANIMATED`.
- The muscle names are fixed (`MUSCLES` in `core/three/fitness/mannequin.js`). A wrong name lights nothing.
- Check a new move's close-up. If it looks at the head or at the floor (a move done face down), or sees the working
  muscles edge on (a chest lying on a bench), give the move a `close: { yaw, pitch }` in motions.js.
- Blender's look is tuned in film.js, not by changing the three.js lights. `blender` sets the mannequin's gloss,
  the creases (`cavity`) and the fibres pressed into the skin (`fibers`); `blenderReal` replaces some of them for the man. `blenderStudio` or `blenderGym` set that room's
  lights. Keep `definition` at 2 or more for a film drawn in Blender.
