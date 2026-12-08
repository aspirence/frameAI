// Exercise motions for the training mannequin (mannequin.js): each move is a start pose and a peak pose, with
// the muscles it works, the kit it uses and the length of one rep. movePose(move, t) gives the pose t seconds
// into a set (rep after rep, eased like a controlled lift), blendPose mixes two poses for the change between moves.
//
// To add a move: copy the nearest one, change its poses (degrees; see setPose in mannequin.js for what each
// number means), render a still at the start and the peak, and check the joints from the front and the side.

/** Standing tall, arms relaxed at the sides, feet a little wider than the hips. */
export const STAND = {
  hips: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0],
  shoulderL: [3, 12, 0], shoulderR: [3, 12, 0], elbowL: 10, elbowR: 10, wristL: [0, 0, 0], wristR: [0, 0, 0],
  hipL: [0, 3, 0], hipR: [0, 3, 0], kneeL: 4, kneeR: 4, valgus: 2.5,   // an athlete's stance: thighs apart, the knees a touch in
};

const both = (side, v) => ({ [side + 'L']: v, [side + 'R']: v });
/** A pose made from the standing one with some joints changed (pairs given once apply to both sides). */
export function from(base, change) {
  const out = structuredClone(base);
  for (const [k, v] of Object.entries(change)) {
    if (/^(shoulder|elbow|wrist|hip|knee|ankle)$/.test(k)) Object.assign(out, both(k, v));
    else out[k] = v;
  }
  return out;
}
/** A hip hinge: lean the torso forward by deg with soft knees, back flat, eyes a little ahead. The thighs lean
 * further than the shins, so the hips sit back behind the heels, as in a real hinge. */
const hinge = (deg, knee = 18, extra = {}) => from(STAND, { hips: [deg, 0, 0], hip: [deg + knee * .62, 4, 0], knee, chest: [-4, 0, 0], neck: [-deg * .28, 0, 0], ...extra });

const seated = { hips: [-4, 0, 0], hip: [88, 6, 0], knee: 88, chest: [0, 0, 0] };

// heights the kit stands at (kit.js builds it to these): a bench's pad, a mat, the pull-up bar, the dip handles
export const BENCH = .45, MAT = .008, BAR = 2.3, DIP = 1.22;
const LIE = { hips: [-90, 0, 0], feet: 'floor', valgus: 0 };                  // on the back, face up
const BENCH_LEGS = { hip: [-14, 16, 0], knee: 82 };                           // feet down on the floor either side of the bench
const ON_BENCH = { rest: [['backside', BENCH], ['soles', 0], ['head', BENCH + .01]], free: ['hip', 'neck'], pin: { butt: [0, .1] } };   // (the head down too, a centimetre up for the hair)
const ON_MAT = { rest: [['backside', MAT], ['soles', MAT]], free: ['hip'], pin: { butt: [0, 0] } };
// on an incline bench: the seat under the hips, the back on the raised pad, the feet on the floor
const onIncline = deg => ({ rest: [['butt', BENCH], ['back', { tilt: deg, at: [0, BENCH, 0] }], ['soles', 0], ...(deg < 70 ? [['head', { tilt: deg, at: [0, BENCH + .01, 0] }]] : [])],
  free: ['pitch', 'hip', ...(deg < 70 ? ['neck'] : [])], pin: { butt: [0, .12] } });
const UPRIGHT_SEAT = onIncline(85);
const SIT_UP = { hips: [-6, 0, 0], feet: 'floor', valgus: 0, hip: [90, 12, 0], knee: 88 };
// face down on the hands and toes (a push-up's top): the palms flat, the body straight
const PRONE = { hips: [72, 0, 0], hip: [0, 4, 0], knee: 0, valgus: 0, hands: 'floor', grip: .12, wrist: [0, 70, 0] };
const PRONE_ON_HANDS = { rest: [['hands', MAT], ['toes', MAT]], free: ['pitch', 'shoulder'], pin: { hands: [0, 0], toes: 'start' } };
const HANG = { rest: [['grip', BAR]], pin: { grip: [0, 0] } };

/**
 * The moves. Each: name (how the film writes it), kit ('dumbbells' | 'bar' | 'cable' | 'machine' | null),
 * muscles (strength 0..1 of each group it works), rep (seconds, up and down), hold (share of the rep held at the peak),
 * start and peak poses, grip (dumbbell turn in the hand: 0 hammer, 90 across),
 * wide (optional: the hands hold a bar this far outside the shoulders, metres, the forearms upright: the elbows bend to keep them there),
 * view (optional: degrees the figure turns towards the camera's right so a front camera sees the move; bent-over
 * moves read best at about 40), cam (the first shot: yaw round the figure, 0 in front and 90 its left side; pitch from
 * above; frame 'full' | 'upper' | 'lower'), close (optional: the close-up's { yaw, pitch, fill } when the film's own
 * choice, toward the side the working muscles face, shows the move badly: a plank or a bridge from the side).
 */
export const MOVES = {
  frontRaise: {
    name: 'Front raise', kit: 'dumbbells', muscles: { deltFront: 1, deltSide: .35 }, rep: 1.9, hold: .1, grip: 90,
    start: from(STAND, { shoulder: [8, 11, 0], elbow: 8, wrist: [0, 90, 0] }),
    peak: from(STAND, { shoulder: [88, 4, 0], elbow: 6, wrist: [0, 90, 0], chest: [-2, 0, 0] }),   // the arms straight out in front, shoulder-width apart
  },
  lateralRaise: {
    name: 'Lateral raise', kit: 'dumbbells', muscles: { deltSide: 1, deltFront: .3, traps: .25 }, rep: 1.9, hold: .08, grip: 0,
    start: from(STAND, { shoulder: [12, 10, 0], elbow: 14 }),
    peak: from(STAND, { shoulder: [16, 86, 0], elbow: 16, wrist: [0, 0, 0] }),
  },
  bentOverFly: {
    name: 'Bent-over fly', kit: 'dumbbells', muscles: { deltRear: 1, upperBack: .8, traps: .35 }, rep: 2, hold: .1, grip: 0, view: 38,
    start: hinge(68, 26, { shoulder: [68, 6, 0], elbow: 16 }),
    peak: hinge(68, 26, { shoulder: [68, 84, 0], elbow: 20 }),
  },
  bicepsCurl: {
    name: 'Biceps curl', kit: 'dumbbells', muscles: { biceps: 1, forearms: .45 }, rep: 1.8, hold: .08, grip: 90,
    start: from(STAND, { shoulder: [4, 12, 0], elbow: 8, wrist: [0, -90, 0] }),
    peak: from(STAND, { shoulder: [14, 9, 0], elbow: 138, wrist: [-8, -90, 0] }),
  },
  tricepsKickback: {
    name: 'Bent-over triceps kickback', kit: 'dumbbells', muscles: { triceps: 1, deltRear: .3 }, rep: 1.8, hold: .14, grip: 0, view: 42,
    start: hinge(66, 34, { shoulder: [-4, 8, 0], elbow: 82 }),          // upper arms along the torso, forearms hanging
    peak: hinge(66, 34, { shoulder: [-18, 8, 0], elbow: 4 }),           // the arms straight back
  },
  shoulderPress: {
    name: 'Shoulder press', kit: 'dumbbells', muscles: { deltFront: 1, deltSide: .6, triceps: .55 }, rep: 1.9, hold: .08, grip: 90,
    start: from(STAND, { shoulder: [10, 74, 86], elbow: 106 }),
    peak: from(STAND, { shoulder: [6, 164, 86], elbow: 12 }),
  },
  hammerCurl: {
    name: 'Hammer curl', kit: 'dumbbells', muscles: { biceps: .8, forearms: 1 }, rep: 1.8, hold: .08, grip: 0,
    start: from(STAND, { shoulder: [4, 6, 0], elbow: 8 }),
    peak: from(STAND, { shoulder: [14, 6, 0], elbow: 136 }),
  },
  gobletSquat: {
    name: 'Goblet squat', kit: 'dumbbell', muscles: { quads: 1, glutes: .8, adductors: .4 }, rep: 2.4, hold: .05, grip: 0,
    start: from(STAND, { shoulder: [34, 6, -40], elbow: 120, hip: [0, 8, 0] }),   // the hands together under the dumbbell's top end, at the chest
    peak: from(STAND, { hips: [34, 0, 0], hip: [118, 14, 0], knee: 112, shoulder: [62, 8, -40], elbow: 116, chest: [-6, 0, 0], neck: [-18, 0, 0] }),
  },
  romanianDeadlift: {
    name: 'Romanian deadlift', kit: 'dumbbells', muscles: { hamstrings: 1, glutes: .8, lowerBack: .5 }, rep: 2.4, hold: .06, grip: 90, view: 60,
    start: from(STAND, { shoulder: [4, 4, 0], elbow: 4, wrist: [0, 90, 0] }),
    peak: hinge(78, 16, { shoulder: [76, 4, 0], elbow: 4, wrist: [0, 90, 0] }),
  },
  lunge: {
    name: 'Reverse lunge', kit: 'dumbbells', muscles: { quads: 1, glutes: .8 }, rep: 2.6, hold: .06, grip: 0, plant: 'L', view: 35,
    start: from(STAND, {}),
    peak: from(STAND, { hipL: [84, 4, 0], kneeL: 90, hipR: [-10, 4, 0], kneeR: 92, ankleR: -55, chest: [-2, 0, 0], shoulder: [4, 15, 0] }),
  },
  latPulldown: {
    name: 'Lat pulldown', kit: 'cable', attach: 'lat', muscles: { lats: 1, biceps: .45, upperBack: .5 }, rep: 2.2, hold: .08, grip: 90,
    station: { tower: { seat: 'pulldown', turn: 180, align: ['seat', 'butt'] } }, cam: { yaw: 180, pitch: 4, frame: 'upper' },
    support: { rest: [['butt', .5], ['soles', 0]], free: ['knee'], pin: { butt: [0, 0] } },
    wide: .24,
    start: from(STAND, { ...seated, shoulder: [4, 150, 88] }),
    peak: from(STAND, { ...seated, hips: [-16, 0, 0], shoulder: [-6, 40, 88], chest: [-8, 0, 0], neck: [6, 0, 0] }),
  },
  legExtension: {
    name: 'Leg extension', kit: null, muscles: { quads: 1 }, rep: 2, hold: .12, grip: 0,
    station: { legMachine: { kind: 'extension', align: ['knee', 'knees'] } }, cam: { yaw: -70, pitch: 8, frame: 'lower' },
    support: { rest: [['butt', .5]], pin: { butt: [0, 0] } },
    start: from(STAND, { ...seated, hips: [-8, 0, 0], hip: [79, 6, 0], shoulder: [10, 18, 0], elbow: 40, feet: 'free', ankle: 6 }),
    peak: from(STAND, { ...seated, hips: [-8, 0, 0], hip: [79, 6, 0], knee: 4, shoulder: [10, 18, 0], elbow: 40, feet: 'free', ankle: 12 }),
  },
  legCurl: {
    name: 'Seated leg curl', kit: null, muscles: { hamstrings: 1, calves: .3 }, rep: 2, hold: .12, grip: 0,
    station: { legMachine: { kind: 'curl', align: ['knee', 'knees'] } }, cam: { yaw: -70, pitch: 8, frame: 'lower' },
    support: { rest: [['butt', .5]], pin: { butt: [0, 0] } },
    start: from(STAND, { ...seated, hips: [-16, 0, 0], hip: [72, 6, 0], knee: 6, shoulder: [10, 18, 0], elbow: 40, feet: 'free', ankle: 8 }),   // legs out straight on the pad
    peak: from(STAND, { ...seated, hips: [-16, 0, 0], hip: [72, 6, 0], knee: 98, shoulder: [10, 18, 0], elbow: 40, feet: 'free', ankle: 8 }),
  },
  seatedRow: {
    name: 'Seated cable row', kit: 'cable', attach: 'vbar', muscles: { lats: .9, upperBack: 1, biceps: .4 }, rep: 2.2, hold: .1, grip: 0,
    station: { tower: { seat: 'row', turn: 180, align: ['footPlate', 'soles'] } }, cam: { yaw: -90, pitch: 6, frame: 'full' },
    support: { rest: [['butt', .42]], pin: { butt: [0, 0] } },
    start: from(STAND, { ...seated, hips: [10, 0, 0], hip: [90, 6, 0], knee: 30, shoulder: [92, 8, 0], elbow: 6, feet: 'free', ankle: 4 }),
    peak: from(STAND, { ...seated, hips: [-4, 0, 0], hip: [76, 6, 0], knee: 30, shoulder: [-8, 14, 0], elbow: 112, chest: [-6, 0, 0], feet: 'free', ankle: 4 }),
  },

  // —— resting on the floor, a bench or a bar (support: see setPose in body.js) ——
  pushUp: {
    name: 'Push-up', kit: null, muscles: { pecs: 1, triceps: .6, deltFront: .5, abs: .3 }, rep: 2, hold: .05, grip: 0,
    station: { mat: {} }, cam: { yaw: -38, pitch: 18, frame: 'full' }, close: { yaw: -78, pitch: 8 },
    support: PRONE_ON_HANDS,
    start: from(STAND, { ...PRONE, shoulder: [72, 12, 0], elbow: 3, neck: [-6, 0, 0] }),
    peak: from(STAND, { ...PRONE, hips: [86, 0, 0], shoulder: [20, 26, 0], elbow: 96, neck: [-10, 0, 0] }),
  },
  pushUpClose: {
    name: 'Close-grip push-up', kit: null, muscles: { triceps: 1, pecs: .65, deltFront: .45 }, rep: 2, hold: .05, grip: 0,
    station: { mat: {} }, cam: { yaw: -38, pitch: 18, frame: 'full' },
    support: PRONE_ON_HANDS,
    start: from(STAND, { ...PRONE, shoulder: [72, 2, 0], elbow: 3, neck: [-6, 0, 0], wrist: [0, 50, 0] }),
    peak: from(STAND, { ...PRONE, hips: [86, 0, 0], shoulder: [14, 8, 0], elbow: 104, neck: [-10, 0, 0], wrist: [0, 50, 0] }),
  },
  plank: {
    name: 'Plank', kit: null, muscles: { abs: 1, obliques: .6, deltFront: .3 }, rep: 3.2, hold: 0, grip: 0,
    station: { mat: {} }, cam: { yaw: -38, pitch: 16, frame: 'full' }, close: { yaw: -82, pitch: 5 },
    support: { rest: [['forearms', MAT], ['toes', MAT]], free: ['pitch'], pin: { forearms: [0, 0] } },
    start: from(STAND, { ...PRONE, hips: [80, 0, 0], shoulder: [80, 10, 0], elbow: 88, grip: .5, wrist: [0, 40, 0], neck: [-8, 0, 0] }),
    peak: from(STAND, { ...PRONE, hips: [80, 0, 0], shoulder: [80, 10, 0], elbow: 88, grip: .5, wrist: [0, 40, 0], neck: [-8, 0, 0], chest: [2, 0, 0] }),
  },
  mountainClimber: {
    name: 'Mountain climber', kit: null, muscles: { abs: 1, quads: .5, deltFront: .4, hips: .5 }, rep: .9, hold: 0, grip: 0, alt: true,
    station: { mat: {} }, cam: { yaw: -42, pitch: 18, frame: 'full' }, close: { yaw: -80, pitch: 8 },
    support: { rest: [['hands', MAT], ['toesR', MAT]], free: ['pitch'], pin: { hands: [0, 0], toesR: 'start' } },
    start: from(STAND, { ...PRONE, shoulder: [74, 12, 0], elbow: 3, neck: [-8, 0, 0] }),
    peak: from(STAND, { ...PRONE, shoulder: [74, 12, 0], elbow: 3, neck: [-8, 0, 0], hipL: [120, 4, 0], kneeL: 146 }),   // the knee in under the chest, the foot off the floor
  },
  benchPress: {
    name: 'Dumbbell bench press', kit: 'dumbbells', muscles: { pecs: 1, triceps: .55, deltFront: .5 }, rep: 2.2, hold: .06, grip: 90,
    station: { bench: {} }, cam: { yaw: 60, pitch: 18, frame: 'full' }, close: { pitch: 42 },
    support: ON_BENCH,
    start: from(STAND, { ...LIE, ...BENCH_LEGS, shoulder: [8, 74, 0], elbow: 96 }),
    peak: from(STAND, { ...LIE, ...BENCH_LEGS, shoulder: [86, 14, 0], elbow: 6 }),
  },
  benchPressBB: {
    name: 'Barbell bench press', kit: 'barbell', muscles: { pecs: 1, triceps: .55, deltFront: .5 }, rep: 2.4, hold: .06, grip: 90,
    station: { bench: {} }, cam: { yaw: 60, pitch: 18, frame: 'full' }, close: { pitch: 42 },
    support: ON_BENCH,
    start: from(STAND, { ...LIE, ...BENCH_LEGS, shoulder: [16, 66, 0], elbow: 88, wrist: [0, 90, 0] }),
    peak: from(STAND, { ...LIE, ...BENCH_LEGS, shoulder: [88, 20, 0], elbow: 6, wrist: [0, 90, 0] }),   // the hands as wide as at the chest
  },
  inclinePress: {
    name: 'Dumbbell incline bench press', kit: 'dumbbells', muscles: { pecs: 1, deltFront: .65, triceps: .5 }, rep: 2.2, hold: .06, grip: 90,
    station: { bench: { incline: 30 } }, cam: { yaw: 70, pitch: 12, frame: 'full' }, close: { pitch: 42 },
    support: onIncline(30),
    start: from(STAND, { hips: [-60, 0, 0], feet: 'floor', valgus: 0, hip: [70, 14, 0], knee: 86, shoulder: [40, 72, 0], elbow: 96 }),
    peak: from(STAND, { hips: [-60, 0, 0], feet: 'floor', valgus: 0, hip: [70, 14, 0], knee: 86, shoulder: [118, 14, 0], elbow: 6 }),
  },
  dumbbellFly: {
    name: 'Dumbbell fly', kit: 'dumbbells', muscles: { pecs: 1, deltFront: .45 }, rep: 2.4, hold: .06, grip: 0,
    station: { bench: {} }, cam: { yaw: 40, pitch: 22, frame: 'full' }, close: { pitch: 42 },
    support: ON_BENCH,
    start: from(STAND, { ...LIE, ...BENCH_LEGS, shoulder: [10, 82, 0], elbow: 22 }),
    peak: from(STAND, { ...LIE, ...BENCH_LEGS, shoulder: [86, 8, 0], elbow: 16 }),
  },
  inclineFly: {
    name: 'Dumbbell incline fly', kit: 'dumbbells', muscles: { pecs: 1, deltFront: .55 }, rep: 2.4, hold: .06, grip: 0,
    station: { bench: { incline: 30 } }, cam: { yaw: 50, pitch: 16, frame: 'full' }, close: { pitch: 42 },
    support: onIncline(30),
    start: from(STAND, { hips: [-60, 0, 0], feet: 'floor', valgus: 0, hip: [70, 14, 0], knee: 86, shoulder: [40, 84, 0], elbow: 22 }),
    peak: from(STAND, { hips: [-60, 0, 0], feet: 'floor', valgus: 0, hip: [70, 14, 0], knee: 86, shoulder: [118, 8, 0], elbow: 16 }),
  },
  skullCrusher: {
    name: 'Lying triceps extension', kit: 'ez', muscles: { triceps: 1, forearms: .3 }, rep: 2.2, hold: .06, grip: 90,
    station: { bench: {} }, cam: { yaw: 75, pitch: 16, frame: 'upper' },
    support: ON_BENCH,
    start: from(STAND, { ...LIE, ...BENCH_LEGS, shoulder: [104, 10, 0], elbow: 118, wrist: [0, 80, 0] }),
    peak: from(STAND, { ...LIE, ...BENCH_LEGS, shoulder: [94, 10, 0], elbow: 4, wrist: [0, 80, 0] }),
  },
  chestDip: {
    name: 'Chest dip', kit: null, muscles: { pecs: 1, triceps: .7, deltFront: .5 }, rep: 2.2, hold: .05, grip: 0,
    station: { pullUp: { align: ['dip', 'grip'] } }, cam: { yaw: -60, pitch: 2, frame: 'full' },
    support: { rest: [['grip', DIP]], pin: { grip: [0, 0] } },
    start: from(STAND, { hips: [14, 0, 0], shoulder: [-8, 14, 0], elbow: 4, hip: [26, 4, 0], knee: 74, valgus: 0, feet: 'free', ankle: -20, neck: [-6, 0, 0] }),
    peak: from(STAND, { hips: [30, 0, 0], shoulder: [-58, 30, 0], elbow: 96, hip: [36, 4, 0], knee: 80, valgus: 0, feet: 'free', ankle: -20, neck: [-10, 0, 0] }),
  },
  tricepsDip: {
    name: 'Triceps dip', kit: null, muscles: { triceps: 1, pecs: .5, deltFront: .45 }, rep: 2.2, hold: .05, grip: 0,
    station: { pullUp: { align: ['dip', 'grip'] } }, cam: { yaw: -70, pitch: 2, frame: 'full' },
    support: { rest: [['grip', DIP]], pin: { grip: [0, 0] } },
    start: from(STAND, { hips: [4, 0, 0], shoulder: [-6, 8, 0], elbow: 4, hip: [24, 4, 0], knee: 76, valgus: 0, feet: 'free', ankle: -20 }),
    peak: from(STAND, { hips: [8, 0, 0], shoulder: [-62, 12, 0], elbow: 100, hip: [30, 4, 0], knee: 80, valgus: 0, feet: 'free', ankle: -20 }),
  },
  benchDip: {
    name: 'Bench dip', kit: null, muscles: { triceps: 1, deltFront: .45, pecs: .35 }, rep: 2.2, hold: .05, grip: 0,
    station: { bench: { turn: 90, at: [.25, 0, -.2] } }, cam: { yaw: -75, pitch: 6, frame: 'full' },
    support: { rest: [['hands', BENCH], ['heels', 0]], free: ['hip', 'knee'], pin: { hands: [0, -.075], heels: 'start' } },   // fingers over the bench's front edge
    start: from(STAND, { hips: [2, 0, 0], shoulder: [-46, 12, 0], elbow: 3, hands: 'floor', grip: .2, wrist: [0, 70, 0], hip: [76, 6, 0], knee: 84, valgus: 0, feet: 'floor' }),
    peak: from(STAND, { hips: [10, 0, 0], shoulder: [-92, 16, 0], elbow: 88, hands: 'floor', grip: .2, wrist: [0, 70, 0], hip: [92, 6, 0], knee: 84, valgus: 0, feet: 'floor' }),
  },
  pullUp: {
    name: 'Pull-up', kit: null, muscles: { lats: 1, biceps: .55, upperBack: .6, forearms: .4 }, rep: 2.4, hold: .08, grip: 90,
    station: { pullUp: { align: ['bar', 'grip'] } }, cam: { yaw: -160, pitch: -4, frame: 'upper' },
    support: HANG,
    wide: .24,
    start: from(STAND, { hips: [-4, 0, 0], shoulder: [4, 152, 88], hip: [12, 4, 0], knee: 50, valgus: 0, feet: 'free', ankle: -30 }),
    peak: from(STAND, { hips: [-8, 0, 0], shoulder: [0, 36, 88], hip: [20, 4, 0], knee: 60, valgus: 0, feet: 'free', ankle: -30, chest: [-12, 0, 0], neck: [-14, 0, 0] }),
  },
  chinUp: {
    name: 'Chin-up', kit: null, muscles: { lats: 1, biceps: .8, upperBack: .5, forearms: .4 }, rep: 2.4, hold: .08, grip: 90,
    station: { pullUp: { align: ['bar', 'grip'] } }, cam: { yaw: -30, pitch: -4, frame: 'upper' },
    support: HANG,
    start: from(STAND, { hips: [-4, 0, 0], shoulder: [172, 9, 0], elbow: 6, hip: [12, 4, 0], knee: 50, valgus: 0, feet: 'free', ankle: -30, wrist: [0, -90, 0] }),
    peak: from(STAND, { hips: [-10, 0, 0], shoulder: [4, 14, 0], elbow: 148, hip: [20, 4, 0], knee: 60, valgus: 0, feet: 'free', ankle: -30, chest: [-10, 0, 0], neck: [-14, 0, 0], wrist: [0, -90, 0] }),
  },
  hangingLegRaise: {
    name: 'Hanging leg raise', kit: null, muscles: { abs: 1, hips: .7, obliques: .4, forearms: .3 }, rep: 2.4, hold: .08, grip: 90,
    station: { pullUp: { align: ['bar', 'grip'] } }, cam: { yaw: -70, pitch: -2, frame: 'full' },
    support: HANG,
    start: from(STAND, { hips: [-2, 0, 0], shoulder: [170, 20, 0], elbow: 4, hip: [4, 4, 0], knee: 4, valgus: 0, feet: 'free', ankle: -24, wrist: [0, 90, 0] }),
    peak: from(STAND, { hips: [-14, 0, 0], shoulder: [164, 20, 0], elbow: 6, hip: [94, 4, 0], knee: 8, valgus: 0, feet: 'free', ankle: -24, chest: [8, 0, 0], wrist: [0, 90, 0] }),
  },
  crunch: {
    name: 'Crunch', kit: null, muscles: { abs: 1, obliques: .4 }, rep: 2, hold: .1, grip: 0,
    station: { mat: {} }, cam: { yaw: 40, pitch: 24, frame: 'full' },
    support: ON_MAT,
    start: from(STAND, { ...LIE, shoulder: [150, 62, 0], elbow: 140, hip: [48, 8, 0], knee: 96, neck: [8, 0, 0] }),
    peak: from(STAND, { ...LIE, chest: [34, 0, 0], neck: [20, 0, 0], shoulder: [150, 62, 0], elbow: 140, hip: [48, 8, 0], knee: 96 }),
  },
  sitUp: {
    name: 'Sit-up', kit: null, muscles: { abs: 1, hips: .6, obliques: .4 }, rep: 2.6, hold: .06, grip: 0,
    station: { mat: {} }, cam: { yaw: 42, pitch: 22, frame: 'full' },
    support: ON_MAT,
    start: from(STAND, { ...LIE, shoulder: [20, -20, 0], elbow: 140, hip: [52, 8, 0], knee: 98, neck: [6, 0, 0] }),   // arms crossed on the chest
    peak: from(STAND, { ...LIE, hips: [-24, 0, 0], chest: [18, 0, 0], neck: [10, 0, 0], shoulder: [20, -20, 0], elbow: 140, hip: [118, 8, 0], knee: 98 }),
  },
  reverseCrunch: {
    name: 'Reverse crunch', kit: null, muscles: { abs: 1, hips: .5 }, rep: 2.2, hold: .08, grip: 0,
    station: { mat: {} }, cam: { yaw: 48, pitch: 22, frame: 'full' },
    support: { rest: [['backside', MAT]], pin: { upperBack: [0, -.3] } },
    start: from(STAND, { ...LIE, feet: 'free', shoulder: [0, 22, 0], elbow: 4, hip: [86, 6, 0], knee: 92 }),
    peak: from(STAND, { ...LIE, feet: 'free', hips: [-112, 0, 0], chest: [-26, 0, 0], shoulder: [0, 22, 0], elbow: 4, hip: [112, 6, 0], knee: 96 }),
  },
  russianTwist: {
    name: 'Russian twist', kit: null, muscles: { obliques: 1, abs: .7 }, rep: 1.2, hold: .05, grip: .9, alt: true,
    station: { mat: {} }, cam: { yaw: 30, pitch: 10, frame: 'full' },
    support: { rest: [['butt', MAT], ['heels', MAT]], free: ['hip'], pin: { butt: [0, 0] } },
    start: from(STAND, { hips: [-40, 0, 0], feet: 'free', valgus: 0, hip: [96, 10, 0], knee: 92, ankle: 10, shoulder: [15, 0, -30], elbow: 70, chest: [6, 0, 0] }),   // hands together over the belly
    peak: from(STAND, { hips: [-40, 0, 0], feet: 'free', valgus: 0, hip: [96, 10, 0], knee: 92, ankle: 10, chest: [6, 34, 0], neck: [0, 10, 0], shoulder: [15, 0, -30], elbow: 70 }),
  },
  deadBug: {
    name: 'Dead bug', kit: null, muscles: { abs: 1, hips: .4, obliques: .4 }, rep: 1.8, hold: .06, grip: .3, alt: true,
    station: { mat: {} }, cam: { yaw: 40, pitch: 26, frame: 'full' },
    support: { rest: [['backside', MAT]], pin: { butt: [0, 0] } },
    start: from(STAND, { ...LIE, feet: 'free', shoulder: [88, 10, 0], elbow: 4, hip: [88, 6, 0], knee: 90 }),
    peak: from(STAND, { ...LIE, feet: 'free', shoulderL: [168, 10, 0], shoulderR: [88, 10, 0], elbow: 4, hipR: [14, 6, 0], kneeR: 6, hipL: [88, 6, 0], kneeL: 90 }),
  },
  flutterKicks: {
    name: 'Flutter kicks', kit: null, muscles: { abs: 1, hips: .7, quads: .3 }, rep: .7, hold: 0, grip: .3, alt: true,
    station: { mat: {} }, cam: { yaw: 44, pitch: 24, frame: 'full' },
    support: { rest: [['backside', MAT]], pin: { butt: [0, 0] } },
    start: from(STAND, { ...LIE, feet: 'free', ankle: -30, shoulder: [0, 16, 0], elbow: 4, hip: [18, 4, 0], knee: 3, neck: [10, 0, 0] }),
    peak: from(STAND, { ...LIE, feet: 'free', ankle: -30, shoulder: [0, 16, 0], elbow: 4, hipL: [30, 4, 0], hipR: [8, 4, 0], knee: 3, neck: [10, 0, 0] }),
  },
  gluteBridge: {
    name: 'Glute bridge', kit: null, muscles: { glutes: 1, hamstrings: .6, lowerBack: .4 }, rep: 2.2, hold: .12, grip: .2,
    station: { mat: {} }, cam: { yaw: 55, pitch: 18, frame: 'full' }, close: { yaw: 95, pitch: 6 },
    support: { rest: [['upperBack', MAT], ['soles', MAT]], free: ['pitch', 'knee'], pin: { upperBack: [0, -.3], soles: 'start' } },
    start: from(STAND, { ...LIE, shoulder: [0, 20, 0], elbow: 4, hip: [52, 10, 0], knee: 104 }),
    peak: from(STAND, { ...LIE, hips: [-64, 0, 0], shoulder: [-20, 20, 0], elbow: 4, hip: [10, 10, 0], knee: 96 }),
  },
  hipThrust: {
    name: 'Barbell glute bridge', kit: 'barbell', barOn: 'lap', muscles: { glutes: 1, hamstrings: .6, lowerBack: .4 }, rep: 2.4, hold: .12, grip: 90,
    station: { mat: {} }, cam: { yaw: 55, pitch: 18, frame: 'full' }, close: { yaw: 95, pitch: 6 },
    support: { rest: [['upperBack', MAT], ['soles', MAT]], free: ['pitch', 'knee'], pin: { upperBack: [0, -.3], soles: 'start' } },
    start: from(STAND, { ...LIE, shoulder: [6, 14, 45], elbow: 20, wrist: [0, 90, 0], hip: [52, 12, 0], knee: 104 }),
    peak: from(STAND, { ...LIE, hips: [-64, 0, 0], shoulder: [16, 14, 90], elbow: 4, wrist: [0, 90, 0], hip: [10, 12, 0], knee: 96 }),
  },

  // —— standing ——
  altCurl: {
    name: 'Alternating biceps curl', kit: 'dumbbells', muscles: { biceps: 1, forearms: .45 }, rep: 1.6, hold: .08, grip: 90, alt: true, view: 30,
    start: from(STAND, { shoulder: [4, 12, 0], elbow: 8, wrist: [0, -90, 0] }),
    peak: from(STAND, { shoulderL: [14, 9, 0], elbowL: 138, wristL: [-8, -90, 0], shoulderR: [4, 12, 0], elbowR: 8, wristR: [0, -90, 0] }),
  },
  barbellCurl: {
    name: 'Barbell curl', kit: 'barbell', muscles: { biceps: 1, forearms: .5 }, rep: 1.9, hold: .08, grip: 90, view: 35,
    start: from(STAND, { shoulder: [6, 7, 0], elbow: 8, wrist: [0, -90, 0] }),
    peak: from(STAND, { shoulder: [16, 6, 0], elbow: 134, wrist: [-10, -90, 0] }),
  },
  ezCurl: {
    name: 'EZ-bar curl', kit: 'ez', muscles: { biceps: 1, forearms: .5 }, rep: 1.9, hold: .08, grip: 90, view: 35,
    start: from(STAND, { shoulder: [6, 3, 0], elbow: 8, wrist: [0, -64, 0] }),
    peak: from(STAND, { shoulder: [16, 2, 0], elbow: 134, wrist: [-10, -64, 0] }),
  },
  concentrationCurl: {
    name: 'Concentration curl', kit: 'dumbbellR', muscles: { biceps: 1, forearms: .4 }, rep: 2, hold: .1, grip: 90,
    station: { bench: {} }, cam: { yaw: -40, pitch: 8, frame: 'upper' },
    support: { rest: [['butt', BENCH], ['soles', 0]], free: ['knee'], pin: { butt: [0, .17] } },
    start: from(STAND, { hips: [30, 0, 0], hip: [118, 22, 0], knee: 96, valgus: 0, feet: 'floor', shoulderL: [44, 18, 0], elbowL: 64, shoulderR: [32, -4, 0], elbowR: 10, wristR: [0, -90, 0], neck: [-10, 0, 0] }),
    peak: from(STAND, { hips: [30, 0, 0], hip: [118, 22, 0], knee: 96, valgus: 0, feet: 'floor', shoulderL: [44, 18, 0], elbowL: 64, shoulderR: [34, -4, 0], elbowR: 136, wristR: [-10, -90, 0], neck: [-14, 0, 0] }),
  },
  cableCurl: {
    name: 'Cable curl', kit: 'cable', attach: 'bar', muscles: { biceps: 1, forearms: .5 }, rep: 2, hold: .08, grip: 90,
    station: { tower: { turn: 180, at: [0, 0, .62] } }, cam: { yaw: -70, pitch: 4, frame: 'full' }, pulley: 'low',
    start: from(STAND, { shoulder: [8, 7, 0], elbow: 10, wrist: [0, -90, 0] }),
    peak: from(STAND, { shoulder: [18, 6, 0], elbow: 132, wrist: [-10, -90, 0] }),
  },
  tricepsPushdown: {
    name: 'Cable pushdown', kit: 'cable', attach: 'bar', muscles: { triceps: 1, forearms: .3 }, rep: 1.9, hold: .08, grip: 90,
    station: { tower: { turn: 180, at: [0, 0, .62] } }, cam: { yaw: -128, pitch: 6, frame: 'upper' }, pulley: 'high',
    start: from(STAND, { hips: [10, 0, 0], shoulder: [-4, 8, 0], elbow: 98, wrist: [0, 90, 0], chest: [2, 0, 0], neck: [-8, 0, 0] }),
    peak: from(STAND, { hips: [10, 0, 0], shoulder: [-6, 8, 0], elbow: 6, wrist: [0, 90, 0], chest: [2, 0, 0], neck: [-8, 0, 0] }),
  },
  ropePushdown: {
    name: 'Rope pushdown', kit: 'cable', attach: 'rope', muscles: { triceps: 1, forearms: .3 }, rep: 1.9, hold: .1, grip: 0,
    station: { tower: { turn: 180, at: [0, 0, .62] } }, cam: { yaw: -128, pitch: 6, frame: 'upper' }, pulley: 'high',
    start: from(STAND, { hips: [10, 0, 0], shoulder: [-4, 4, 0], elbow: 98, chest: [2, 0, 0], neck: [-8, 0, 0] }),
    peak: from(STAND, { hips: [10, 0, 0], shoulder: [-8, 14, 0], elbow: 4, wrist: [0, 30, 0], chest: [2, 0, 0], neck: [-8, 0, 0] }),
  },
  overheadExtension: {
    name: 'Overhead triceps extension', kit: 'dumbbell', muscles: { triceps: 1, deltFront: .2 }, rep: 2, hold: .08, grip: 0, view: 55,
    start: from(STAND, { shoulder: [154, 0, -40], elbow: 144, neck: [-4, 0, 0] }),   // both hands under one dumbbell's top plate, behind the head
    peak: from(STAND, { shoulder: [172, -14, 0], elbow: 6 }),
  },
  seatedOverheadExtension: {
    name: 'Seated overhead triceps extension', kit: 'dumbbell', muscles: { triceps: 1, deltFront: .2 }, rep: 2, hold: .08, grip: 0,
    station: { bench: { incline: 85 } }, cam: { yaw: -55, pitch: 6, frame: 'upper' },
    support: UPRIGHT_SEAT,
    start: from(STAND, { ...SIT_UP, shoulder: [154, 0, -40], elbow: 144 }),
    peak: from(STAND, { ...SIT_UP, shoulder: [172, -14, 0], elbow: 6 }),
  },
  seatedShoulderPress: {
    name: 'Seated dumbbell shoulder press', kit: 'dumbbells', muscles: { deltFront: 1, deltSide: .6, triceps: .55 }, rep: 2, hold: .08, grip: 90,
    station: { bench: { incline: 85 } }, cam: { yaw: -30, pitch: 6, frame: 'upper' },
    support: UPRIGHT_SEAT,
    start: from(STAND, { ...SIT_UP, shoulder: [10, 74, 86], elbow: 106 }),
    peak: from(STAND, { ...SIT_UP, shoulder: [6, 164, 86], elbow: 12 }),
  },
  arnoldPress: {
    name: 'Arnold press', kit: 'dumbbells', muscles: { deltFront: 1, deltSide: .7, triceps: .5 }, rep: 2.4, hold: .06, grip: 90, view: 25,
    start: from(STAND, { shoulder: [74, 8, 0], elbow: 150, wrist: [0, -90, 0] }),
    peak: from(STAND, { shoulder: [6, 168, 0], elbow: 8, wrist: [0, 90, 0] }),
  },
  uprightRowBB: {
    name: 'Barbell upright row', kit: 'barbell', muscles: { deltSide: 1, traps: .7, deltFront: .5, biceps: .3 }, rep: 2, hold: .08, grip: 90, view: 20,
    start: from(STAND, { shoulder: [8, 3, 0], elbow: 8, wrist: [0, 90, 0] }),
    peak: from(STAND, { shoulder: [20, 74, -48], elbow: 136, shrug: 8, wrist: [0, 90, 0] }),   // elbows high, hands under the chin
  },
  uprightRowDB: {
    name: 'Dumbbell upright row', kit: 'dumbbells', muscles: { deltSide: 1, traps: .7, deltFront: .5, biceps: .3 }, rep: 2, hold: .08, grip: 90, view: 20,
    start: from(STAND, { shoulder: [8, 3, 0], elbow: 8, wrist: [0, 90, 0] }),
    peak: from(STAND, { shoulder: [20, 74, -48], elbow: 136, shrug: 8, wrist: [0, 90, 0] }),   // elbows high, hands under the chin
  },
  shrugDB: {
    name: 'Dumbbell shrug', kit: 'dumbbells', muscles: { traps: 1, upperBack: .4, forearms: .3 }, rep: 1.6, hold: .15, grip: 0, view: 20,
    start: from(STAND, { shoulder: [2, 8, 0], elbow: 6 }),
    peak: from(STAND, { shoulder: [2, 8, 0], elbow: 6, shrug: 22, neck: [-4, 0, 0] }),
  },
  shrugBB: {
    name: 'Barbell shrug', kit: 'barbell', muscles: { traps: 1, upperBack: .4, forearms: .3 }, rep: 1.6, hold: .15, grip: 90, view: 30,
    start: from(STAND, { shoulder: [10, 7, 0], elbow: 6, wrist: [0, 90, 0] }),
    peak: from(STAND, { shoulder: [10, 7, 0], elbow: 6, wrist: [0, 90, 0], shrug: 22, neck: [-4, 0, 0] }),
  },
  bentOverRowDB: {
    name: 'Dumbbell bent-over row', kit: 'dumbbells', muscles: { upperBack: 1, lats: .8, biceps: .4, deltRear: .45 }, rep: 2.1, hold: .1, grip: 0, view: 55,
    start: hinge(52, 24, { shoulder: [52, 6, 0], elbow: 6 }),
    peak: hinge(52, 24, { shoulder: [-14, 14, 0], elbow: 100 }),
  },
  bentOverRowBB: {
    name: 'Barbell bent-over row', kit: 'barbell', muscles: { upperBack: 1, lats: .8, biceps: .4, deltRear: .45 }, rep: 2.1, hold: .1, grip: 90, view: 60,
    start: hinge(48, 24, { shoulder: [48, 12, 0], elbow: 4, wrist: [0, 90, 0] }),
    peak: hinge(48, 24, { shoulder: [-16, 22, 0], elbow: 104, wrist: [0, 90, 0] }),
  },
  rdlBB: {
    name: 'Barbell Romanian deadlift', kit: 'barbell', muscles: { hamstrings: 1, glutes: .8, lowerBack: .5 }, rep: 2.4, hold: .06, grip: 90, view: 60,
    start: from(STAND, { shoulder: [6, 6, 0], elbow: 4, wrist: [0, 90, 0] }),
    peak: hinge(78, 16, { shoulder: [76, 6, 0], elbow: 4, wrist: [0, 90, 0] }),
  },
  deadlift: {
    name: 'Barbell deadlift', kit: 'barbell', muscles: { glutes: 1, hamstrings: .8, lowerBack: .7, quads: .6, traps: .4 }, rep: 2.8, hold: .08, grip: 90, view: 62,
    start: from(STAND, { hips: [68, 0, 0], hip: [136, 6, 8], knee: 86, shoulder: [56, 8, 0], elbow: 3, wrist: [0, 90, 0], chest: [-6, 0, 0], neck: [-26, 0, 0] }),   // the bar on the floor
    peak: from(STAND, { shoulder: [6, 10, 0], elbow: 3, wrist: [0, 90, 0], chest: [-2, 0, 0] }),
  },
  kettlebellSwing: {
    name: 'Kettlebell swing', kit: 'kettlebell', muscles: { glutes: 1, hamstrings: .8, lowerBack: .5, deltFront: .4 }, rep: 1.6, hold: .04, grip: 0, view: 70,
    start: hinge(62, 30, { shoulder: [12, -12, 0], elbow: 4, neck: [-14, 0, 0] }),   // the bell back between the legs
    peak: from(STAND, { hips: [-4, 0, 0], shoulder: [86, -16, 0], elbow: 4, chest: [-2, 0, 0] }),
  },
  backSquat: {
    name: 'Barbell squat', kit: 'barbell', muscles: { quads: 1, glutes: .85, adductors: .45, lowerBack: .3 }, rep: 2.6, hold: .04, grip: 90, view: 45,
    start: from(STAND, { shoulder: [15, 20, 120], elbow: 140, hip: [0, 10, 0], wrist: [0, 90, 0], neck: [4, 0, 0] }),   // the bar across the top of the back
    peak: from(STAND, { hips: [42, 0, 0], hip: [112, 16, 0], knee: 118, shoulder: [15, 20, 120], elbow: 140, wrist: [0, 90, 0], chest: [-10, 0, 0], neck: [-26, 0, 0] }),
  },
  dumbbellSquat: {
    name: 'Dumbbell squat', kit: 'dumbbells', muscles: { quads: 1, glutes: .85, adductors: .4 }, rep: 2.4, hold: .04, grip: 0, view: 40,
    start: from(STAND, { shoulder: [3, 8, 0], elbow: 6, hip: [0, 6, 0] }),
    peak: from(STAND, { hips: [36, 0, 0], hip: [112, 14, 0], knee: 116, shoulder: [34, 10, 0], elbow: 6, chest: [-10, 0, 0], neck: [-22, 0, 0] }),
  },
  forwardLunge: {
    name: 'Dumbbell lunge', kit: 'dumbbells', muscles: { quads: 1, glutes: .8, hamstrings: .35 }, rep: 2.6, hold: .06, grip: 0, view: 60,
    start: from(STAND, { plant: 'L' }),
    peak: from(STAND, { plant: 'L', hipR: [84, 4, 0], kneeR: 90, hipL: [-10, 4, 0], kneeL: 92, ankleL: -55, chest: [-2, 0, 0], shoulder: [4, 15, 0] }),
  },
  stepUp: {
    name: 'Dumbbell step-up', kit: 'dumbbells', muscles: { quads: 1, glutes: .9, hamstrings: .3 }, rep: 2.6, hold: .06, grip: 0,
    station: { box: { h: .4, at: [.12, 0, .38] } }, cam: { yaw: -70, pitch: 4, frame: 'full' },
    support: { rest: [['solesL', .4]], pin: { solesL: [.12, .34] } },
    start: from(STAND, { hipL: [90, 4, 0], kneeL: 104, hipR: [8, 4, 0], kneeR: 4, hips: [14, 0, 0], shoulder: [10, 8, 0], elbow: 6, feet: 'floor' }),
    peak: from(STAND, { hipL: [2, 4, 0], kneeL: 3, hipR: [62, 4, 0], kneeR: 78, hips: [2, 0, 0], shoulder: [3, 8, 0], elbow: 6, feet: 'floor' }),
  },
  calfRaise: {
    name: 'Standing calf raise', kit: 'dumbbells', muscles: { calves: 1 }, rep: 1.5, hold: .15, grip: 0, cam: { yaw: -70, pitch: 2, frame: 'lower' },
    support: { rest: [['toes', 0]], pin: { toes: 'start' } },
    start: from(STAND, { shoulder: [2, 8, 0], elbow: 6, feet: 'floor' }),
    peak: from(STAND, { shoulder: [2, 8, 0], elbow: 6, feet: 'floor', ankle: -28 }),
  },
  jumpSquat: {
    name: 'Jump squat', kit: null, muscles: { quads: 1, glutes: .8, calves: .6 }, rep: 1.3, hold: .04, grip: .6, view: 40,
    start: from(STAND, { hips: [34, 0, 0], hip: [106, 14, 0], knee: 108, shoulder: [-30, 10, 0], elbow: 20, chest: [-8, 0, 0], neck: [-20, 0, 0] }),
    peak: from(STAND, { shoulder: [150, 14, 0], elbow: 14, ankle: -26, root: [0, .22, 0] }),
  },
  highKnees: {
    name: 'High knees', kit: null, muscles: { quads: 1, hips: .65, calves: .5, abs: .4 }, rep: .55, hold: 0, grip: .7, alt: true, view: 50,
    start: from(STAND, { shoulder: [10, 8, 0], elbow: 90, plant: 'R' }),
    peak: from(STAND, { plant: 'R', hipL: [92, 4, 0], kneeL: 96, shoulderL: [-24, 8, 0], shoulderR: [44, 8, 0], elbow: 90, root: [0, .03, 0] }),
  },
};

const ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;   // a controlled lift: slow out, slow in

/** Mixes two poses (k = 0 → a, 1 → b), joint by joint. */
export function blendPose(a, b, k) {
  const out = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[key], y = b[key];
    if (Array.isArray(x) || Array.isArray(y)) {
      const xa = x || [0, 0, 0], ya = y || [0, 0, 0];
      out[key] = xa.map((v, i) => v + ((ya[i] ?? 0) - v) * k);
    } else if (typeof x === 'number' || typeof y === 'number') out[key] = (x ?? 0) + ((y ?? 0) - (x ?? 0)) * k;
    else out[key] = k < .5 ? x : y;
  }
  return out;
}

/** A pose seen in a mirror: left and right swapped, turns and tilts the other way. */
export function mirrorPose(p) {
  const out = {};
  for (const [k, v] of Object.entries(p)) {
    const m = /^(.*)([LR])$/.exec(k), key = m && /^(shoulder|elbow|wrist|hip|knee|ankle|grip)$/.test(m[1]) ? m[1] + (m[2] === 'L' ? 'R' : 'L') : k;
    out[key] = Array.isArray(v) && /^(hips|chest|neck|head)$/.test(k) ? [v[0], -(v[1] ?? 0), -(v[2] ?? 0)] : v;
  }
  if (p.plant) out.plant = p.plant === 'L' ? 'R' : 'L';
  return out;
}

/** The nearest frame of a 24-a-second film to t (seconds). */
export const onFrame = t => Math.round(t * 24) / 24;
/** A move's rep, in seconds: the whole of it, and when it reaches the peak. A rep lasts whole frames and goes down
 * just as it went up, so a film drawn in Blender draws each pose of a shot once: the way down and the next rep use the
 * same pictures (blender/render.py), about half the work. */
export function repOf(m) { const rep = Math.max(2 / 24, onFrame(m.rep)); return { rep, top: rep * (1 - (m.hold || 0)) / 2 }; }
const into = (t, span) => ((t % span) + span) % span;
/** How far into the lift a set is, t seconds in: 0 at the start pose, 1 at the peak. (A move that works one side
 * then the other, alt: true, takes two reps' time for the pair; side() says which half it's in.) */
export function liftAt(move, t) {
  const { rep, top } = repOf(typeof move === 'string' ? MOVES[move] : move), k = into(t, rep), x = Math.min(k, rep - k);
  return x >= top ? 1 : ease(x / top);
}
const side = (m, t) => { const { rep } = repOf(m); return m.alt && into(t + 1e-6, 2 * rep) >= rep; };

const swapLR = k => k.replace(/([a-z])([LR])$/, (_, a, s) => a + (s === 'L' ? 'R' : 'L'));
/** A support for the other side: places and angles left for right, pins across. */
function mirrorSupport(S) {
  return { ...S, rest: S.rest.map(([k, h]) => [swapLR(k), h]), free: S.free?.map(swapLR),
    pin: S.pin && Object.fromEntries(Object.entries(S.pin).map(([k, v]) => [swapLR(k), Array.isArray(v) ? [v[0] == null ? null : -v[0], v[1]] : v])) };
}

/** How far the elbows bend with the upper arms raised sideways by deg and the hands on a bar, out metres outside the shoulders. */
function onBar(out, deg) { const D = Math.PI / 180; return 180 - deg - Math.asin(Math.max(-1, Math.min(1, (out - .28 * Math.sin(deg * D)) / .3))) / D; }

/** The pose at a point of the lift (k: 0 the start, 1 the peak; mirrored: the other side's peak), ready for setPose. */
export function movePoseAt(move, k, mirrored = false) {
  const m = typeof move === 'string' ? MOVES[move] : move;
  const p = blendPose(m.start, mirrored ? (m.peakR ||= mirrorPose(m.peak)) : m.peak, k);
  if (m.wide) { p.elbowL = p.elbowR = onBar(m.wide, p.shoulderL[1]); }
  if (m.support) p.support = { ...(mirrored ? (m.supportR ||= mirrorSupport(m.support)) : m.support), start: m.start };
  if (m.seated) p.seat = m.seat || p.seat;
  return p;
}

/** The pose t seconds into a set of a move (by name or object), with a little breath in the chest on the way up and down. */
export function movePose(move, t) {
  const m = typeof move === 'string' ? MOVES[move] : move;
  const k = liftAt(m, t), p = movePoseAt(m, k, side(m, t));
  const br = Math.sin(k * Math.PI) * .8;   // from the lift, not the clock, so a pose comes round again exactly
  p.chest = [(p.chest?.[0] ?? 0) + br, p.chest?.[1] ?? 0, p.chest?.[2] ?? 0];
  return p;
}
