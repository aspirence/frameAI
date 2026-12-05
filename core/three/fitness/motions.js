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

/**
 * The moves. Each: name (how the film writes it), kit ('dumbbells' | 'bar' | 'cable' | 'machine' | null),
 * muscles (strength 0..1 of each group it works), rep (seconds), up (share of the rep spent lifting),
 * hold (share held at the peak), start and peak poses, grip (dumbbell turn in the hand: 0 hammer, 90 across),
 * view (optional: degrees the figure turns towards the camera's right so a front camera sees the move; bent-over
 * moves read best at about 40).
 */
export const MOVES = {
  frontRaise: {
    name: 'Front raise', kit: 'dumbbells', muscles: { deltFront: 1, deltSide: .35 }, rep: 1.9, up: .4, hold: .1, grip: 90,
    start: from(STAND, { shoulder: [8, 11, 0], elbow: 8, wrist: [0, 90, 0] }),
    peak: from(STAND, { shoulder: [88, -9, 0], elbow: 6, wrist: [0, 90, 0], chest: [-2, 0, 0] }),   // the hands meet in front of the chest
  },
  lateralRaise: {
    name: 'Lateral raise', kit: 'dumbbells', muscles: { deltSide: 1, deltFront: .3, traps: .25 }, rep: 1.9, up: .42, hold: .08, grip: 0,
    start: from(STAND, { shoulder: [12, 10, 0], elbow: 14 }),
    peak: from(STAND, { shoulder: [16, 86, 0], elbow: 16, wrist: [0, 0, 0] }),
  },
  bentOverFly: {
    name: 'Bent-over fly', kit: 'dumbbells', muscles: { deltRear: 1, upperBack: .8, traps: .35 }, rep: 2, up: .42, hold: .1, grip: 0, view: 38,
    start: hinge(68, 26, { shoulder: [68, 6, 0], elbow: 16 }),
    peak: hinge(68, 26, { shoulder: [68, 84, 0], elbow: 20 }),
  },
  bicepsCurl: {
    name: 'Biceps curl', kit: 'dumbbells', muscles: { biceps: 1, forearms: .45 }, rep: 1.8, up: .42, hold: .08, grip: 90,
    start: from(STAND, { shoulder: [4, 12, 0], elbow: 8, wrist: [0, -90, 0] }),
    peak: from(STAND, { shoulder: [14, 9, 0], elbow: 138, wrist: [-8, -90, 0] }),
  },
  tricepsKickback: {
    name: 'Bent-over triceps kickback', kit: 'dumbbells', muscles: { triceps: 1, deltRear: .3 }, rep: 1.8, up: .38, hold: .14, grip: 0, view: 42,
    start: hinge(66, 34, { shoulder: [-4, 8, 0], elbow: 82 }),          // upper arms along the torso, forearms hanging
    peak: hinge(66, 34, { shoulder: [-18, 8, 0], elbow: 4 }),           // the arms straight back
  },
  shoulderPress: {
    name: 'Shoulder press', kit: 'dumbbells', muscles: { deltFront: 1, deltSide: .6, triceps: .55 }, rep: 1.9, up: .42, hold: .08, grip: 90,
    start: from(STAND, { shoulder: [12, 86, 0], elbow: 96, wrist: [0, 90, 0] }),
    peak: from(STAND, { shoulder: [6, 168, 0], elbow: 8, wrist: [0, 90, 0] }),
  },
  hammerCurl: {
    name: 'Hammer curl', kit: 'dumbbells', muscles: { biceps: .8, forearms: 1 }, rep: 1.8, up: .42, hold: .08, grip: 0,
    start: from(STAND, { shoulder: [4, 6, 0], elbow: 8 }),
    peak: from(STAND, { shoulder: [14, 6, 0], elbow: 136 }),
  },
  gobletSquat: {
    name: 'Goblet squat', kit: 'dumbbell', muscles: { quads: 1, glutes: .8, adductors: .4 }, rep: 2.4, up: .45, hold: .05, grip: 0,
    start: from(STAND, { shoulder: [38, 22, 0], elbow: 128, hip: [0, 8, 0] }),
    peak: from(STAND, { hips: [34, 0, 0], hip: [118, 14, 0], knee: 112, shoulder: [70, 26, 0], elbow: 120, chest: [-6, 0, 0], neck: [-18, 0, 0] }),
  },
  romanianDeadlift: {
    name: 'Romanian deadlift', kit: 'dumbbells', muscles: { hamstrings: 1, glutes: .8, lowerBack: .5 }, rep: 2.4, up: .45, hold: .06, grip: 90, view: 60,
    start: from(STAND, { shoulder: [4, 4, 0], elbow: 4, wrist: [0, 90, 0] }),
    peak: hinge(78, 16, { shoulder: [76, 4, 0], elbow: 4, wrist: [0, 90, 0] }),
  },
  lunge: {
    name: 'Reverse lunge', kit: 'dumbbells', muscles: { quads: 1, glutes: .8 }, rep: 2.6, up: .5, hold: .06, grip: 0, plant: 'L', view: 35,
    start: from(STAND, {}),
    peak: from(STAND, { hipL: [80, 4, 0], kneeL: 92, hipR: [-28, 4, 0], kneeR: 96, ankleR: 30, chest: [-2, 0, 0] }),
  },
  latPulldown: {
    name: 'Lat pulldown', kit: 'cable', muscles: { lats: 1, biceps: .45, upperBack: .5 }, rep: 2.2, up: .42, hold: .08, grip: 90, seated: true,
    start: from(STAND, { ...seated, shoulder: [164, 22, 0], elbow: 10, wrist: [0, 90, 0] }),
    peak: from(STAND, { ...seated, hips: [-12, 0, 0], shoulder: [-6, 52, 0], elbow: 118, wrist: [0, 90, 0], chest: [-8, 0, 0], neck: [6, 0, 0] }),
  },
  legExtension: {
    name: 'Leg extension', kit: 'machine', muscles: { quads: 1 }, rep: 2, up: .42, hold: .12, grip: 0, seated: true,
    start: from(STAND, { ...seated, shoulder: [10, 18, 0], elbow: 40 }),
    peak: from(STAND, { ...seated, knee: 4, shoulder: [10, 18, 0], elbow: 40 }),
  },
  seatedRow: {
    name: 'Seated cable row', kit: 'cable', muscles: { lats: .9, upperBack: 1, biceps: .4 }, rep: 2.2, up: .42, hold: .1, grip: 0, seated: true,
    start: from(STAND, { ...seated, hips: [10, 0, 0], hip: [76, 6, 0], knee: 30, shoulder: [92, 8, 0], elbow: 6 }),
    peak: from(STAND, { ...seated, hips: [-4, 0, 0], hip: [76, 6, 0], knee: 30, shoulder: [-8, 14, 0], elbow: 112, chest: [-6, 0, 0] }),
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

/** How far into the lift a set is, t seconds in: 0 at the start pose, 1 at the peak. */
export function liftAt(move, t) {
  const m = typeof move === 'string' ? MOVES[move] : move;
  const k = ((t % m.rep) + m.rep) % m.rep / m.rep, up = m.up, hold = m.hold;
  if (k < up) return ease(k / up);
  if (k < up + hold) return 1;
  return 1 - ease((k - up - hold) / (1 - up - hold));
}

/** The pose t seconds into a set of a move (by name or object), plus a little breathing so it never freezes. */
export function movePose(move, t) {
  const m = typeof move === 'string' ? MOVES[move] : move;
  const p = blendPose(m.start, m.peak, liftAt(m, t));
  const br = Math.sin(t * 1.7) * .8;
  p.chest = [(p.chest?.[0] ?? 0) + br, p.chest?.[1] ?? 0, p.chest?.[2] ?? 0];
  if (m.seated) p.seat = m.seat || p.seat;
  return p;
}
