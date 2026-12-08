// The film's settings: everything a user is likely to ask to change lives here, so a new film is mostly a new
// copy of this file. Colours are CSS colours. The exercises come from the exercise library (core/three/fitness/
// catalog.js, over the dataset in core/three/fitness/exercises/): `node core/three/fitness/tools/exercises.mjs chest`
// lists what it has for a part of the body, `--all` every exercise the mannequin can do.
// When a request isn't covered by a setting ("make the shorts striped", "add a mirror"), change the code too:
// the user's wishes win over this file's defaults.

export const FILM = {
  title: 'Chest day',
  accent: '#1ee81a',             // the accent colour: the muscles on the thumbnails, the plates' rims in the gym

  // —— what to show: a workout the library picks for a part of the body, or a list (exercises, when it has any, wins)
  workout: {
    focus: 'chest',              // 'chest', 'back', 'shoulders', 'arms', 'biceps', 'triceps', 'legs', 'glutes', 'core', 'cardio',
                                 // 'full body', 'upper body', 'push', 'pull', 'chest and triceps', 'back and biceps', 'legs and glutes'…
    count: 5,                    // how many exercises
    equipment: null,             // null for any, or 'dumbbell', 'barbell', 'cable', 'machine', 'kettlebell', 'bodyweight' (also 'home')
  },
  exercises: [],                 // or the exercises in order, each { id: '0025' } (the dataset's id), { move: 'benchPressBB' }
                                 // (motions.js) or { name: 'incline dumbbell press' } (looked up), with any of these changed:
                                 // name and sets (as written on screen), sec, muscles (e.g. { chest: 1, triceps: .6 }), kit,
                                 // cam (as camera.moves below), cuts
  sec: null,                     // seconds per exercise; null: from the move's own pace (3 to 5.6 s)
  cuts: 2,                       // shots per exercise: 1, or 2 (the second closer, on the working muscles, from their side)
  camera: {
    fov: 30,                     // the lens: smaller is longer (flatter, closer-looking)
    tight: 1.1,                  // how close every shot is framed: 1 the body just fits, more crops in
    moves: {},                   // a move's own camera, e.g. { benchPressBB: { yaw: 40, pitch: 20, frame: 'upper' } }: yaw round the
                                 // figure (0 in front, 90 its left side, 180 behind), pitch from above, frame 'full' | 'upper' |
                                 // 'lower' | 'muscle', fill (share of the picture), push (how far it moves in through the shot),
                                 // close (its close-up's own { yaw, pitch, fill })
  },

  figure: {
    sex: 'male',                 // 'male' | 'female'
    look: 'real',                // 'real': a real-looking, very muscular man with skin, face, hair and trainers; 'mannequin': the grey
                                 // anatomy figure. A woman is the grey figure for now, whatever this says
    skinTone: 'medium',          // the real man's: 'light' | 'medium' | 'dark'
    hairColor: '#1c1410',        // his hair's (short); shoes: '#24272c' and socks: '#e8e8e6' can be given too
    definition: 2,               // how sharply the muscles stand out: 0 smooth, 1 toned, 2 a fitness model's (the look), 3 shredded
    skin: '#8c9298',             // the mannequin's grey: cool and mid, like a vinyl anatomy model
    cloth: null,                 // the shorts' colour (and the woman's sports top's); null: black on the real man, orange on the mannequin
    highlight: '#1ee81a',        // working muscles light up in this colour
    glowOver: 'auto',            // the working muscles over the clothes: 'auto' when the clothes hide most of them (the glutes
                                 // under the shorts, a woman's chest and back under her top), 0 never, 1 always
    kg: 8,                       // dumbbell size
    // top: null | 'bra', shorts: { to: .22 } (how far down the thigh, 0..1): the clothes (body.js CLOTHES)
  },
  barbellKg: 60,                 // the barbell's plates

  set: {
    look: 'studio',              // 'studio': a light seamless photo studio; 'gym': the dark gym with wood slats and racks
    // the studio (gym.js makeStudio): the wall and floor's colour, and the lights' strengths
    studioWall: '#d9d7d1', studioLight: '#fffdfa', key: 46, front: 16, rim: 26, wash: 30, fill: .5, ambient: .55,
    // the gym (gym.js makeGym)
    bg: '#0b0b0c', wall: '#151517', wood: '#9a7346', floor: '#282624', ceilingColor: '#1e1c1a',
    light: '#ffe9d4',            // the colour of the gym's downlights: warm, not orange, so the black wall stays black
  },

  // how Blender (render.py: the film's real render, in a Claude chat) draws it. blender: the figure, in either room
  // (coat and rough: the grey skin's gloss; cloth: the clothes' colour times this; cavity: how dark the creases between
  // the muscles are; fibers: the muscles' fibres pressed into the skin, 0 none); blenderStudio / blenderGym: that
  // room's lights by name (key, front, rim, wash; pool in the gym) or env (the soft light from all round), times their strength
  blender: { coat: .18, rough: .46, cloth: .8, cavity: .8, fibers: 0 },
  blenderReal: { cavity: .25, cloth: 1 },      // instead, for the real man (also stain and tint: how deep and how full the working muscles' colour is)
  blenderStudio: { key: 1.5, front: .35, rim: .8, wash: .5, env: .6 },
  blenderGym: { key: 1.6, front: .35, env: .55, pool: 2 },

  text: {},                      // the words' colours: { color, sub, muscles } (default: dark in the studio, white in the gym), and
                                 // shadow: false, or a colour (default: a light halo in the studio, a dark shadow in the gym)
  helpers: false,                // false: only the main movers light up; true: the muscles helping too, fainter
  muscleLine: true,              // under the name, the muscles it works, from the library: CHEST · TRICEPS · SHOULDERS
  thumbs: true,                  // the row of anatomy thumbnails along the top, one per exercise, a tick under the current one
  tick: '#1fbf3a',               // the tick's colour

  // the sound (audio.py): a driving electronic track with a heavy bass, its beat set so each exercise lasts whole beats,
  // and effects on the picture: a whoosh as each exercise comes in, a click as its tick lands, soft clinks on the reps
  sound: { music: true, sfx: true, clinks: true, bpm: 123 },   // bpm: the music's tempo; each exercise lasts whole beats of it
};
