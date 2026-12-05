// The film's settings: everything a user is likely to ask to change lives here, so a new film is mostly a new
// copy of this file. Colours are CSS colours; moves come from core/three/fitness/motions.js (MOVES).
// When a request isn't covered by a setting ("make the shorts striped", "add a mirror"), change the code too:
// the user's wishes win over this file's defaults.

export const FILM = {
  title: 'Shoulders & Arms',
  accent: '#f07a1c',             // the accent colour: the plates' rims, the muscles on the thumbnails

  figure: {
    sex: 'female',               // 'female' | 'male'
    build: 1,                    // muscle size, 0.6 (slim) .. 1.6 (very muscular)
    definition: 2,               // how sharply the muscles stand out: 0 smooth, 1 toned, 2 a fitness model's (the look), 3 shredded
    skin: '#949ba3',             // the mannequin's grey
    cloth: '#f0862e',            // sports top and shorts
    highlight: '#f0402a',        // working muscles glow in this colour
    kg: 6,                       // dumbbell size
  },

  set: {                         // the gym (gym.js)
    bg: '#0b0b0c', wall: '#151517', wood: '#9a7346', floor: '#282624', ceilingColor: '#1e1c1a',
    light: '#ffe9d4',            // the colour of the downlights: warm, not orange, so the black wall stays black
  },

  // the workout, in order: move (a key of MOVES), the name and sets as written on screen, seconds on screen,
  // and (optional) muscles to glow instead of the move's own, e.g. { deltFront: 1 }, and turn (degrees the figure
  // turns to the camera's right; bent-over moves have their own, see view in motions.js)
  exercises: [
    { move: 'frontRaise', name: 'Front raise', sets: '3 × 12–15', sec: 2.9 },
    { move: 'lateralRaise', name: 'Lateral raise', sets: '3 × 12–15', sec: 2.9 },
    { move: 'bentOverFly', name: 'Bent-over fly', sets: '3 × 12–15', sec: 2.9 },
    { move: 'bicepsCurl', name: 'Biceps curl', sets: '3 × 12–15', sec: 2.9 },
    { move: 'tricepsKickback', name: 'Bent-over triceps kickback', sets: '3 × 12–15', sec: 2.9 },
  ],

  // how Blender (render.py, in a Claude chat) lights it, on top of the gym's lights: a light by its name (key, front, rim)
  // or env (the room's soft light from all round) times its strength; coat and rough: the grey skin's gloss; cavity:
  // how dark the creases between the muscles are
  blender: { key: 1.6, front: .35, env: .55, pool: 2, coat: .35, rough: .38, cloth: .8, cavity: 1.5 },

  text: { color: '#ffffff', sub: 'rgba(255,255,255,.82)' },
  thumbs: true,                  // the row of anatomy thumbnails along the top, one per exercise, a tick under the current one
  tick: '#2fbf71',               // the tick's colour

  // the sound (audio.py): a driving electronic track with a heavy bass, its beat set so each exercise lasts whole beats,
  // and effects on the picture: a whoosh as each exercise comes in, a click as its tick lands, soft clinks on the reps
  sound: { music: true, sfx: true, clinks: true },
};
