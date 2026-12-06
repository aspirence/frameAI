// The exercise library fitness films pick from: the Exercises Dataset's 1,324 exercises (names, body parts, kit,
// target and helper muscles, step-by-step instructions; core/three/fitness/exercises, under the MIT License, built by
// tools/get_exercises.py) and which of them the mannequin can do: ANIMATED maps a dataset id to a move in motions.js.
//
//   const cat = await loadCatalog();                        // in a page (node: makeCatalog(JSON.parse(file)))
//   cat.pick({ focus: 'chest', count: 5 })                  // "a chest workout": five exercises, best first
//   cat.pick({ focus: 'legs', equipment: 'dumbbell' })      // "legs with dumbbells"
//   cat.find('0289') · cat.find('benchPress') · cat.find('incline dumbbell press')
//
// Each exercise comes back as { id, name (as a film writes it), move, kit, attach, part, equipment, target, muscles,
// label (the muscles in plain words), sets, steps }. Only the dataset's words are used: its pictures and animations
// (© Gym visual) are not part of it and never are.
import { MOVES } from './motions.js';

/** Dataset id → the move that shows it, best first within each part of the body (pick() keeps this order; a Map, so
 * the order is the one written). A value can also change the move's kit ('barbell', 'dumbbells', 'kettlebell', null for
 * none) or its cable attachment. */
export const ANIMATED = new Map([
  // chest
  ['0025', 'benchPressBB'], ['0289', 'benchPress'], ['0314', 'inclinePress'], ['0308', 'dumbbellFly'], ['0662', 'pushUp'],
  ['0251', 'chestDip'], ['0319', 'inclineFly'], ['1311', 'pushUp'],
  // back
  ['0652', 'pullUp'], ['0198', 'latPulldown'], ['0027', 'bentOverRowBB'], ['0861', 'seatedRow'], ['0293', 'bentOverRowDB'],
  ['1326', 'chinUp'], ['0406', 'shrugDB'], ['0095', 'shrugBB'], ['1429', 'pullUp'], ['2330', 'latPulldown'], ['0150', 'latPulldown'], ['0180', 'seatedRow'],
  // shoulders
  ['0426', 'shoulderPress'], ['0334', 'lateralRaise'], ['0310', 'frontRaise'], ['0378', 'bentOverFly'], ['2137', 'arnoldPress'],
  ['0405', 'seatedShoulderPress'], ['0120', 'uprightRowBB'], ['0437', 'uprightRowDB'], ['0380', 'bentOverFly'], ['2292', 'bentOverFly'],
  // arms
  ['0294', 'bicepsCurl'], ['0201', 'tricepsPushdown'], ['0313', 'hammerCurl'], ['0031', 'barbellCurl'], ['0430', 'overheadExtension'],
  ['0297', 'concentrationCurl'], ['0200', 'ropePushdown'], ['0060', { move: 'skullCrusher', kit: 'barbell' }], ['0285', 'altCurl'],
  ['0333', 'tricepsKickback'], ['0030', 'benchPressBB'], ['0447', 'ezCurl'], ['0868', 'cableCurl'], ['0814', 'tricepsDip'], ['0129', 'benchDip'],
  ['0241', { move: 'tricepsPushdown', attach: 'vbar' }], ['2188', 'seatedOverheadExtension'], ['0351', { move: 'skullCrusher', kit: 'dumbbells' }],
  ['0259', 'pushUpClose'], ['0283', 'pushUpClose'],
  // legs and hips
  ['0043', 'backSquat'], ['0032', 'deadlift'], ['1760', 'gobletSquat'], ['0336', 'forwardLunge'], ['0085', 'rdlBB'], ['0585', 'legExtension'],
  ['0599', 'legCurl'], ['1409', 'hipThrust'], ['0431', 'stepUp'], ['0413', 'dumbbellSquat'], ['1459', 'romanianDeadlift'],
  ['0381', 'lunge'], ['0549', 'kettlebellSwing'], ['3013', 'gluteBridge'], ['0417', 'calfRaise'], ['0534', { move: 'gobletSquat', kit: 'kettlebell' }],
  ['1460', { move: 'forwardLunge', kit: null }], ['1373', { move: 'calfRaise', kit: null }], ['0514', 'jumpSquat'],
  // core
  ['0274', 'crunch'], ['0872', 'reverseCrunch'], ['0687', 'russianTwist'], ['0472', 'hangingLegRaise'], ['0276', 'deadBug'],
  ['3679', 'sitUp'], ['0459', 'flutterKicks'], ['0267', 'crunch'], ['0475', 'hangingLegRaise'],
  // cardio
  ['0630', 'mountainClimber'], ['3636', 'highKnees'],
]);

/** Moves that look alike on the mannequin (the same movement with other kit or a slight change): a workout takes one of each. */
export const FAMILY = {
  hipThrust: 'bridge', gluteBridge: 'bridge', lunge: 'lunge', forwardLunge: 'lunge', rdlBB: 'rdl', romanianDeadlift: 'rdl',
  shrugDB: 'shrug', shrugBB: 'shrug', bentOverRowDB: 'bentRow', bentOverRowBB: 'bentRow', uprightRowBB: 'uprightRow', uprightRowDB: 'uprightRow',
  bicepsCurl: 'dbCurl', altCurl: 'dbCurl', barbellCurl: 'barCurl', ezCurl: 'barCurl', shoulderPress: 'dbPress', seatedShoulderPress: 'dbPress',
  overheadExtension: 'overheadExt', seatedOverheadExtension: 'overheadExt', tricepsPushdown: 'pushdown', ropePushdown: 'pushdown',
  dumbbellFly: 'fly', inclineFly: 'fly', tricepsDip: 'dip', benchDip: 'dip',
};

/** Exercises the dataset doesn't have but the mannequin does, written the dataset's way (ids start with x-). */
export const EXTRA = [
  { id: 'x-plank', name: 'plank', part: 'waist', equipment: 'body weight', target: 'abs', muscles: ['obliques', 'shoulders'], move: 'plank',
    steps: { en: ['Lie face down, then lift onto your forearms and toes, elbows under your shoulders.',
      'Hold your body in one straight line from head to heels: brace your stomach and squeeze your glutes.',
      'Keep your neck long and your hips level, neither sagging nor piking up.', 'Breathe steadily and hold for the time set.'] } },
];

// how a film writes a dataset name: its own words where they read badly on screen, else the name in sentence case
const NAMES = {
  'crunch floor': 'Crunch', 'crunch (hands overhead)': 'Crunch, hands overhead', 'barbell full squat': 'Barbell back squat',
  'barbell lying triceps extension skull crusher': 'Skull crusher', 'dumbbell lying triceps extension': 'Dumbbell skull crusher',
  'cable pushdown': 'Cable triceps pushdown', 'cable pushdown (with rope attachment)': 'Rope pushdown', 'cable triceps pushdown (v-bar)': 'V-bar pushdown',
  'cable pulldown': 'Lat pulldown', 'cable lat pulldown full range of motion': 'Lat pulldown', 'cable bar lateral pulldown': 'Wide-grip lat pulldown',
  'high knee against wall': 'High knees', 'sit-up with arms on chest': 'Sit-up', 'low glute bridge on floor': 'Glute bridge',
  'bench dip (knees bent)': 'Bench dip', 'lever leg extension': 'Leg extension', 'lever seated leg curl': 'Seated leg curl',
  'wide hand push up': 'Wide push-up', 'dumbbell standing overhead press': 'Dumbbell shoulder press', 'dumbbell rear fly': 'Rear delt fly',
  'dumbbell rear lateral raise': 'Rear lateral raise', 'dumbbell rear delt raise': 'Rear delt raise', 'barbell glute bridge': 'Barbell glute bridge',
  'dumbbell standing triceps extension': 'Overhead triceps extension', 'dumbbell seated triceps extension': 'Seated overhead triceps extension',
  'dumbbell kickback': 'Triceps kickback', 'cable low seated row': 'Low cable row', 'walking lunge': 'Walking lunge',
  'bodyweight standing calf raise': 'Calf raise', 'kettlebell goblet squat': 'Kettlebell goblet squat', 'plank': 'Plank',
};
/** A dataset name as a film writes it: "dumbbell bench press" → "Dumbbell bench press". */
export function filmName(name) {
  const n = String(name).trim().toLowerCase();
  if (NAMES[n]) return NAMES[n];
  const s = n.replace(/\s*\((male|female)\)\s*/g, ' ').replace(/\s+v\.\s*\d+\s*$/, '').replace(/\s+/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// the dataset's muscle words, as people say them (for the line under a title: "Chest · triceps, shoulders")
const SAY = { pectorals: 'chest', delts: 'shoulders', 'upper back': 'upper back', 'cardiovascular system': 'heart and lungs', spine: 'lower back',
  'serratus anterior': 'serratus', 'levator scapulae': 'neck', quadriceps: 'quads', deltoids: 'shoulders', 'rear deltoids': 'rear shoulders',
  'latissimus dorsi': 'lats', trapezius: 'traps', core: 'core', abdominals: 'abs', 'lower abs': 'lower abs' };
const say = m => SAY[m] || m;
/** The muscles an exercise works, in plain words: { target: 'chest', also: ['triceps', 'shoulders'] }. */
export function muscleWords(e) {
  const t = say(e.target), also = [...new Set((e.muscles || []).map(say))].filter(m => m !== t).slice(0, 3);
  return { target: t, also };
}

// —— focus: the words people use for a part of the body, each a test on an exercise. part: the dataset's body part;
// target: its main muscle; also: a helper muscle (counts for less); moves: moves that count as this part whatever the dataset says;
// first: the moves made for this part, which lead its workouts (the dataset makes glutes the target of every squat) ——
const F = (part = [], target = [], also = [], moves = [], first = []) => ({ part: new Set(part), target: new Set(target), also: new Set(also), moves: new Set(moves), first: new Set(first) });
export const FOCUS = {
  chest: F(['chest'], ['pectorals'], ['chest', 'upper chest']),
  back: F(['back'], ['lats', 'upper back', 'traps'], ['rhomboids', 'latissimus dorsi', 'back', 'upper back']),
  lats: F([], ['lats'], ['latissimus dorsi', 'lats']),
  'upper back': F([], ['upper back'], ['rhomboids', 'upper back']),
  traps: F([], ['traps'], ['trapezius', 'traps']),
  shoulders: F(['shoulders'], ['delts'], ['deltoids', 'rear deltoids']),
  arms: F(['upper arms', 'lower arms'], ['biceps', 'triceps', 'forearms']),
  biceps: F([], ['biceps'], ['biceps', 'brachialis']),
  triceps: F([], ['triceps'], ['triceps']),
  forearms: F(['lower arms'], ['forearms'], ['forearms', 'grip muscles']),
  legs: F(['upper legs', 'lower legs'], ['quads', 'glutes', 'hamstrings', 'calves', 'adductors', 'abductors'], ['quadriceps', 'hamstrings']),
  quads: F([], ['quads'], ['quadriceps']),
  glutes: F([], ['glutes', 'abductors'], ['glutes'], [], ['hipThrust', 'gluteBridge']),
  hamstrings: F([], ['hamstrings'], ['hamstrings']),
  calves: F(['lower legs'], ['calves'], ['calves', 'soleus']),
  core: F(['waist'], ['abs', 'spine'], ['core', 'obliques', 'lower abs', 'abdominals']),
  obliques: F([], [], ['obliques'], ['russianTwist']),
  cardio: F(['cardio'], ['cardiovascular system'], [], ['jumpSquat', 'mountainClimber', 'highKnees']),
};
// other words for the same parts, and the mixes people ask for
const ALIAS = { pecs: 'chest', pectorals: 'chest', delts: 'shoulders', deltoids: 'shoulders', bicep: 'biceps', tricep: 'triceps',
  'lower body': 'legs', leg: 'legs', thighs: 'quads', quadriceps: 'quads', butt: 'glutes', booty: 'glutes', bum: 'glutes', hips: 'glutes',
  hamstring: 'hamstrings', calf: 'calves', abs: 'core', ab: 'core', abdominals: 'core', stomach: 'core', belly: 'core', waist: 'core',
  'six pack': 'core', 'six-pack': 'core', midsection: 'core', hiit: 'cardio', 'fat burn': 'cardio', conditioning: 'cardio', lat: 'lats', trap: 'traps',
  arm: 'arms', shoulder: 'shoulders', delt: 'shoulders', pec: 'chest', glute: 'glutes', quad: 'quads', forearm: 'forearms', oblique: 'obliques',
  'upper arms': 'arms', triceps: 'triceps', biceps: 'biceps', gluteus: 'glutes', abdomen: 'core', torso: 'core', cardiovascular: 'cardio' };
export const MIXES = {
  'full body': ['legs', 'chest', 'back', 'shoulders', 'core', 'arms'], 'total body': ['legs', 'chest', 'back', 'shoulders', 'core', 'arms'],
  'upper body': ['chest', 'back', 'shoulders', 'biceps', 'triceps'], push: ['chest', 'shoulders', 'triceps'], pull: ['back', 'biceps', 'traps'],
  'arms and shoulders': ['shoulders', 'biceps', 'triceps'], 'shoulders and arms': ['shoulders', 'biceps', 'triceps'],
  'chest and triceps': ['chest', 'triceps'], 'back and biceps': ['back', 'biceps'], 'legs and glutes': ['quads', 'glutes', 'hamstrings'],
  'glutes and legs': ['glutes', 'quads', 'hamstrings'], 'core and cardio': ['core', 'cardio'],
};
/** The focus words a request names, in order: "Chest & triceps" → ['chest', 'triceps']; 'full body' → its mix. */
export function focusOf(text) {
  const s = String(text || '').toLowerCase().replace(/[&+,/]/g, ' and ').replace(/\s+/g, ' ').trim();
  if (!s) return [];
  if (MIXES[s]) return MIXES[s];
  for (const [k, v] of Object.entries(MIXES)) if (s.includes(k)) return v;
  const out = [];
  for (const part of s.split(/\band\b|\bwith\b/).map(x => x.trim()).filter(Boolean)) {
    const words = [part, ...part.split(' ')];
    const hit = words.map(w => FOCUS[w] ? w : ALIAS[w]).find(Boolean);
    if (hit && !out.includes(hit)) out.push(hit);
  }
  return out.flatMap(p => SPLIT[p] || [p]);
}
// a part asked for on its own that is better as its halves in turn ("arms": a biceps move, a triceps move, …)
const SPLIT = { arms: ['biceps', 'triceps'] };
// the kit words people use → the dataset's equipment
const KIT = { dumbbell: ['dumbbell'], dumbbells: ['dumbbell'], barbell: ['barbell', 'ez barbell', 'olympic barbell'], bar: ['barbell', 'ez barbell'],
  kettlebell: ['kettlebell'], cable: ['cable'], machine: ['cable', 'leverage machine'], machines: ['cable', 'leverage machine'], gym: null,
  bodyweight: ['body weight'], 'body weight': ['body weight'], 'no equipment': ['body weight'], none: ['body weight'], home: ['body weight', 'dumbbell'] };
const kitSet = eq => {
  if (!eq) return null;
  const list = Array.isArray(eq) ? eq : String(eq).toLowerCase().split(/\s*(?:,|\band\b|\bor\b|&|\+)\s*/);
  const out = new Set();
  for (const w of list.map(x => x.trim()).filter(Boolean)) { const k = KIT[w]; if (k === null) return null; (k || [w]).forEach(x => out.add(x)); }
  return out.size ? out : null;
};

/** The equipment a request names in its own words ("legs with dumbbells", "a full body workout at home"), or null. */
export function kitOf(text) {
  const s = ' ' + String(text || '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  const found = [['no equipment', 'bodyweight'], ['body weight', 'bodyweight'], ['bodyweight', 'bodyweight'], ['at home', 'home'], ['home', 'home'],
    ['dumbbells', 'dumbbell'], ['dumbbell', 'dumbbell'], ['barbells', 'barbell'], ['barbell', 'barbell'], ['kettlebells', 'kettlebell'],
    ['kettlebell', 'kettlebell'], ['cables', 'cable'], ['cable', 'cable'], ['machines', 'machine'], ['machine', 'machine']]
    .filter(([w]) => s.includes(' ' + w + ' ')).map(([, k]) => k);
  return found.length ? [...new Set(found)].join(', ') : null;
}

/** How many sets and reps a film writes under a title, by the kind of exercise. */
export function setsFor(e) {
  const m = MOVES[e.move] || {};
  if (e.move === 'plank') return '3 × 45 s';
  if (e.part === 'cardio' || ['jumpSquat', 'highKnees', 'mountainClimber'].includes(e.move)) return '3 × 30 s';
  if (e.part === 'waist') return '3 × 15–20';
  if (m.alt) return '3 × 10 each side';
  if (/barbell/.test(e.equipment) && ['deadlift', 'backSquat', 'benchPressBB', 'bentOverRowBB', 'rdlBB'].includes(e.move)) return '4 × 6–8';
  if (e.equipment === 'body weight') return '3 × 12–15';
  return '3 × 10–12';
}

/** The library: rows from exercises.json (and EXTRA), with which ones the mannequin can do. */
export function makeCatalog(rows) {
  const all = [...rows, ...EXTRA].map(r => {
    const a = ANIMATED.get(r.id) ?? r.move, spec = typeof a === 'string' ? { move: a } : a || null;
    const move = spec && MOVES[spec.move] ? spec.move : null;
    const e = { ...r, move, kit: move ? ('kit' in spec ? spec.kit : MOVES[move].kit) : null, attach: move ? spec.attach ?? MOVES[move].attach ?? null : null };
    e.title = filmName(r.name); e.label = muscleWords(e); e.sets = move ? setsFor(e) : null;
    return e;
  });
  const byId = new Map(all.map(e => [e.id, e]));
  const order = new Map([...ANIMATED.keys()].map((id, i) => [id, i]));
  const animated = all.filter(e => e.move).sort((a, b) => (order.get(a.id) ?? 1e6) - (order.get(b.id) ?? 1e6));

  /** How well an exercise fits a focus: 4 a move made for it, 3 its main muscle, 2 its body part (or a move named for it), 1 a helper muscle, 0 not at all. */
  const fit = (e, f) => (f.first.has(e.move) ? 4 : 0) || (f.target.has(e.target) ? 3 : 0) || (f.part.has(e.part) || f.moves.has(e.move) ? 2 : 0) || ((e.muscles || []).some(m => f.also.has(m)) ? 1 : 0);

  return {
    all, animated,
    /** One exercise by dataset id ('0289'), move name ('benchPress', its first exercise) or words ('incline dumbbell press'). */
    find(q) {
      if (q == null) return null;
      const s = String(q).trim();
      if (byId.has(s)) return byId.get(s);
      const m = animated.find(e => e.move === s); if (m) return m;
      // every word in the dataset's name, the film's title, or the name or key of the move that shows it ("hip thrust" → the glute bridge hipThrust shows)
      const words = s.toLowerCase().split(/[\s-]+/).filter(Boolean), text = e => `${e.name} ${e.title} ${MOVES[e.move]?.name || ''} ${e.move || ''}`.toLowerCase();
      const has = e => words.every(w => text(e).includes(w));
      return animated.find(has) || all.find(has) || null;
    },
    /**
     * A workout: count exercises the mannequin can do for the focus ("chest", "legs and glutes", "full body", or a list),
     * with the kit asked for ("dumbbells", "no equipment", "barbell, cable"), best first, no move twice, none of exclude
     * (ids or moves). A mix (full body, push …) takes one from each part in turn.
     */
    pick({ focus = 'full body', equipment = null, count = 5, exclude = [] } = {}) {
      const parts = Array.isArray(focus) ? focus.flatMap(focusOf) : focusOf(focus);
      if (!parts.length) throw new Error(`catalog: no part of the body in "${focus}" (try: ${Object.keys(FOCUS).join(', ')}, or full body, upper body, push, pull)`);
      const kit = kitSet(equipment ?? kitOf(focus)), ex = new Set(exclude.map(String)), used = new Set(), out = [];   // no equipment given: what the words name
      const fam = e => FAMILY[e.move] || e.move, fams = new Set();   // no move twice, nor two of a family (a hip thrust and a glute bridge)
      const free = e => !ex.has(e.id) && !ex.has(e.move) && !used.has(e.move) && (!kit || kit.has(e.equipment)), ok = e => free(e) && !fams.has(fam(e));
      const lists = parts.map(p => animated.map(e => [e, fit(e, FOCUS[p])]).filter(([, s]) => s >= (parts.length > 1 ? 2 : 1))
        .sort((a, b) => b[1] - a[1]));
      // asked for several kinds of kit (at home: bodyweight and dumbbells), take them in turn: of the best-fitting, the
      // first whose kind has been used least
      const mix = kit && kit.size > 1, uses = new Map(), n = e => uses.get(e.equipment) || 0;
      for (let round = 0; out.length < count && round < 40; round++) {
        let added = false;
        for (const list of lists) {
          if (out.length >= count) break;
          let c = list.filter(([e]) => ok(e));
          const twin = list.filter(([e]) => free(e) && fams.has(fam(e)));   // a look-alike, when all else left is a poor fit (a fourth curl, not a row, for biceps)
          if (twin.length && (!c.length || twin[0][1] >= c[0][1] + 2)) c = twin;
          if (!c.length) continue;
          const e = mix ? c.filter(([, s]) => s === c[0][1]).reduce((b, x) => n(x[0]) < n(b[0]) ? x : b)[0] : c[0][0];
          out.push(e); used.add(e.move); fams.add(fam(e)); uses.set(e.equipment, n(e) + 1); added = true;
        }
        if (!added) break;
      }
      return out;
    },
    /** Every exercise for a focus, the ones the mannequin can do first (for showing a user what there is). */
    list({ focus = null, equipment = null, animatedOnly = false } = {}) {
      const parts = focus ? focusOf(focus) : [], kit = kitSet(equipment ?? kitOf(focus));
      return (animatedOnly ? animated : all).filter(e => (!kit || kit.has(e.equipment)) && (!parts.length || parts.some(p => fit(e, FOCUS[p]) > 0)))
        .sort((a, b) => (!!b.move - !!a.move) || (order.get(a.id) ?? 1e6) - (order.get(b.id) ?? 1e6));
    },
  };
}

/** The library in a page: fetches exercises.json (served with the rest of core/). */
export async function loadCatalog(url = '/core/three/fitness/exercises/exercises.json') {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`catalog: can't load ${url} (${res.status})`);
  return makeCatalog(await res.json());
}
