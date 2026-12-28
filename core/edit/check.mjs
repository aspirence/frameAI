// Check where the text goes: node core/edit/check.mjs <project> [--step 0.2]
// Draws the edit every --step seconds and reports text or a B-roll panel (a window, a card, the circle) that covers the speaker's
// face (their eyes, nose and mouth, from the points person.py found), runs into another piece of text, runs off the frame, or sits
// where the apps put their own buttons and words (the safe area for 9:16: clear of the top 11.5%, the bottom 23.5%, and the
// right-hand buttons). Exits 1 when something needs fixing; each line says when, which text, and what's wrong. A callout or behind
// word marked "overFace": true in edit.json is meant to cross the face, and isn't reported for it. Medical B-roll (anatomy, bloodflow,
// cells, cell, tissue, procedure) is checked twice: its labels with the rest of the text, then its timing: 2–5 s each (a procedure up
// to 6), none in the first 1.5 s or over the closing line, none overlapping, about one every 6–10 s, all B-roll under about 40%.
import { openDemo, closeServer, requireDemo } from '../render/page.mjs';
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const args = process.argv.slice(2), dir = args[0]; requireDemo(dir);
const step = +(args[args.indexOf('--step') + 1] || 0) || .2;
const src = JSON.parse(fs.readFileSync(path.join(dir, 'source.json'), 'utf8'));
const { browser, page } = await openDemo(dir, { w: src.w, h: src.h, gl: false });
const found = new Map();
const inter = (a, r) => Math.max(0, Math.min(a.x + a.w, r.x + r.w) - Math.max(a.x, r.x)) * Math.max(0, Math.min(a.y + a.h, r.y + r.h) - Math.max(a.y, r.y));
const note = (t, s, why) => { const k = `${s}|${why}`; if (!found.has(k)) found.set(k, { t, s, why, n: 0 }); found.get(k).n++; };
for (let i = 0; i * step < src.dur; i++) {
  const t = Math.round(i * step * 1000) / 1000;   // counted, not added up: 90 steps of .05 make 4.4999999, a moment no frame shows
  const r = await page.evaluate(async t => { await window.render(t); return { boxes: window.BOXES(), face: window.FACE(t), safe: window.SAFE() }; }, t);
  const { boxes, face, safe } = r;
  for (const b of boxes) {
    if (b.w < 4 || !b.s.trim()) continue;
    if (!b.moving) {   // text sliding in or out may pass the edges on its way
    if (b.x < -2 || b.x + b.w > safe.W + 2) note(t, b.s, 'runs off the side of the frame');
    else if (b.x < safe.side * .6 || b.x + b.w > safe.W - safe.side * .6) note(t, b.s, 'is too close to the side');
    if (b.y < safe.top - 4) note(t, b.s, 'is in the top band, under the app\'s header');
    if (b.y + b.h > safe.bottom + 4) note(t, b.s, 'is in the bottom band, under the caption and buttons');
    if (safe.tall && b.x + b.w > safe.W * .9 && b.y + b.h > safe.H * .6) note(t, b.s, 'is under the like and share buttons');
    }
    if (face && b.face) {
      const over = inter(b, face) / Math.max(1, face.w * face.h);
      // the eyes, nose and mouth (from the face's points; a guess inside the head's box where they weren't found): even a small label there is in the way
      const fr = face.feat || { x: face.x + face.w * .15, y: face.y + face.h * .28, w: face.w * .7, h: face.h * .62 };
      const on = inter(b, fr), onBox = on / Math.max(1, b.w * b.h), onFeat = on / Math.max(1, fr.w * fr.h);
      if (b.panel) { if (onFeat > .02) note(t, b.s, 'covers part of the face (eyes, nose or mouth)'); }
      else if (over > .15) note(t, b.s, `covers ${Math.round(over * 100)}% of the face`);   // the head, hair to chin: a word on the forehead may cross it
      else if (onBox > .25 || onFeat > .06) note(t, b.s, 'sits on the face (eyes, nose or mouth)');
    }
  }
  // two pieces on top of each other: a caption and a callout, a label and a B-roll window
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], c = boxes[j];
    if (!a.who || !c.who || a.who === c.who || a.moving || c.moving || a.w < 4 || c.w < 4 || !a.s.trim() || !c.s.trim()) continue;
    if (inter(a, c) > .15 * Math.min(a.w * a.h, c.w * c.h)) { const [p, q] = a.panel ? [c, a] : [a, c]; note(t, p.s, `runs into ${q.panel ? q.s : `"${q.s.slice(0, 30)}" (${q.who})`}`); }
  }
}
await browser.close(); closeServer();
// the medical scenes' timing (plugin/skills/edit/broll.md, "Medical and health videos"): their labels were checked above with the
// rest of the text (on the face, off the safe area, into a caption); here, when they come and go
const E = JSON.parse(fs.readFileSync(path.join(dir, 'edit.json'), 'utf8')), MED = ['anatomy', 'bloodflow', 'cells', 'cell', 'tissue', 'procedure'];
const B = (E.broll || []).filter(b => b && typeof b.t0 === 'number' && typeof b.t1 === 'number').sort((a, b) => a.t0 - b.t0), med = B.filter(b => MED.includes(b.kind));
if (med.length) {
  let close = null;   // where the closing line starts: medical.py's own rule (the last sentence, or a call to action)
  try {
    const wf = path.join(dir, 'words.json'), ws = fs.existsSync(wf) ? JSON.parse(fs.readFileSync(wf, 'utf8')).words : (E.captions || []).flatMap(c => c.words || []);
    const here = path.dirname(new URL(import.meta.url).pathname), venv = path.join(here, '../../.venv/bin/python'), py = fs.existsSync(venv) ? venv : 'python3';
    const out = execFileSync(py, ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(here)}); import medical; print(medical.closing(json.load(sys.stdin)))`], { input: JSON.stringify(ws) }).toString().trim();
    close = out === 'None' ? null : +out;
  } catch { close = null; }
  const name = b => `the ${b.kind} B-roll at ${b.t0.toFixed(2)} s`;
  B.forEach((b, i) => { if (i && B[i - 1].t1 > b.t0 + .01) note(b.t0, name(b), `overlaps the ${B[i - 1].kind} B-roll before it (never two at once)`); });
  med.forEach((b, i) => {
    const d = b.t1 - b.t0, top = b.kind === 'procedure' ? 6.5 : 5.2;
    if (d < 1.9 || d > top) note(b.t0, name(b), `lasts ${d.toFixed(1)} s (2–${b.kind === 'procedure' ? 6 : 5} s)`);
    if (b.t0 < 1.5) note(b.t0, name(b), 'starts in the hook\'s first 1.5 s');
    if (close != null && Number.isFinite(close) && b.t1 > close + .1) note(b.t0, name(b), `runs over the closing line (from ${close.toFixed(2)} s)`);
    if (i && b.t0 - med[i - 1].t0 < 4) note(b.t0, name(b), `comes ${(b.t0 - med[i - 1].t0).toFixed(1)} s after the last one (about one every 6–10 s)`);
  });
  const share = B.reduce((s, b) => s + b.t1 - b.t0, 0) / src.dur;
  if (share > .4) note(0, 'the B-roll', `covers ${Math.round(share * 100)}% of the video (keep it to about 35–40%)`);
}
const list = [...found.values()].sort((a, b) => a.t - b.t);
for (const f of list) console.log(`✗ ${f.t.toFixed(1)} s  "${f.s.slice(0, 40)}" ${f.why}${f.n > 1 ? ` (${f.n} frames)` : ''}`);
console.log(list.length ? `${list.length} to fix` : '✓ all text clear of the face and inside the safe area');
process.exit(list.length ? 1 : 0);
