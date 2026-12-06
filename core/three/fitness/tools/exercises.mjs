// What the exercise library has, for planning a fitness film with a user:
//   node core/three/fitness/tools/exercises.mjs chest                  the exercises for a part of the body (ones the
//                                                                      mannequin can do marked ●, best first)
//   node core/three/fitness/tools/exercises.mjs legs --kit dumbbell    only with that kit (dumbbell, barbell, cable,
//                                                                      machine, kettlebell, bodyweight)
//   node core/three/fitness/tools/exercises.mjs --pick "full body" -n 6 the workout a film would pick (catalog.js pick)
//   node core/three/fitness/tools/exercises.mjs --all                  every exercise the mannequin can do
//   node core/three/fitness/tools/exercises.mjs 0289 --steps           one exercise, with its steps
//   … --json                                                           the same as JSON
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { makeCatalog, FOCUS, MIXES } from '../catalog.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const cat = makeCatalog(JSON.parse(fs.readFileSync(path.join(here, '..', 'exercises', 'exercises.json'), 'utf8')));
const a = process.argv.slice(2), flag = k => a.includes(k), opt = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const words = a.filter((x, i) => !x.startsWith('-') && !['--kit', '-n', '--pick'].includes(a[i - 1])).join(' ');
const line = e => `${e.move ? '●' : '·'} ${e.id}  ${e.title.padEnd(36)} ${e.equipment.padEnd(16)} ${e.label.target}${e.label.also.length ? ' · ' + e.label.also.join(', ') : ''}${e.move ? `   [${e.move}${e.kit !== undefined && e.kit !== (null) ? ', ' + e.kit : ''}] ${e.sets}` : ''}`;
let out;
if (opt('--pick')) out = cat.pick({ focus: opt('--pick'), equipment: opt('--kit'), count: +opt('-n', 5) });
else if (flag('--all')) out = cat.animated;
else if (/^(x-)?\w*\d\w*$/.test(words) || (words && !Object.keys(FOCUS).includes(words) && cat.find(words) && !cat.list({ focus: words }).length)) out = [cat.find(words)].filter(Boolean);
else if (words) out = cat.list({ focus: words, equipment: opt('--kit') });
else { console.log(`parts of the body: ${Object.keys(FOCUS).join(', ')}\nmixes: ${Object.keys(MIXES).join(', ')}\n${cat.animated.length} of ${cat.all.length} exercises can be shown (--all lists them)`); process.exit(0); }
if (flag('--json')) { console.log(JSON.stringify(out.map(({ steps, ...e }) => flag('--steps') ? { ...e, steps } : e), null, 1)); process.exit(0); }
if (!out.length) { console.log('nothing found'); process.exit(1); }
const shown = flag('--every') ? out : out.slice(0, 60);
for (const e of shown) { console.log(line(e)); if (flag('--steps')) (e.steps?.en || []).forEach((s, i) => console.log(`      ${i + 1}. ${s}`)); }
if (shown.length < out.length) console.log(`… and ${out.length - shown.length} more (--every shows them all); ● the mannequin can do it`);
