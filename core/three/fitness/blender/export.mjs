// Hand a fitness film to Blender: node core/three/fitness/blender/export.mjs <demo> [--size 720x1280] [--fps 24] [--out DIR] [--no-hud] [--q k=v]
// Reads the demo's window.BLENDER (core/three/fitness/blender.js) and writes into DIR (default <demo>/out/blender):
//   scene.glb               the set, the kit and the props, as three.js builds them
//   scene.json              lights, environment, background; the film's size, fps and number of frames
//   env.bin                 the environment light as a float panorama (RGBA, Blender's layout), when the scene has one
//   body.json, body/*.bin   the figure (render.py's mesh and shader inputs)
//   frames.json, bones.bin  per frame: camera, muscles, props and kit, shot; the skinning matrices (float32, frames × bones × 16)
//   hud/00000.png …         the overlay alone (titles, thumbnails, ticks) on a transparent background, one per frame
// render.py then draws the frames with Cycles, and render.sh lays the overlay over them.
import fs from 'fs'; import path from 'path';
import { openDemo, closeServer, requireDemo, takeSize } from '../../../render/page.mjs';

const args = process.argv.slice(2), { w, h } = takeSize(args.includes('--size') ? args : [...args, '--size', '720x1280']);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const dir = args[0]; requireDemo(dir);
const FPS = +opt('--fps', 24), out = path.resolve(opt('--out', path.join(dir, 'out', 'blender'))), HUD = !args.includes('--no-hud');
if (!(FPS > 0)) { console.error('bad --fps'); process.exit(2); }
fs.mkdirSync(path.join(out, 'body'), { recursive: true });
const t0 = Date.now(), say = s => console.log(`[export ${((Date.now() - t0) / 1000).toFixed(1)}s] ${s}`);

// the film: set, body and frames, from a page that draws nothing it doesn't have to (thumbs=skip: the thumbnails aren't
// drawn, but the shots still leave room for them, as the overlay laid over them has them)
const Q = opt('--q', ''), and = Q ? '&' + Q : '';   // --q 'def=1.4': the page's own checking settings
const { browser, page } = await openDemo(dir, { w, h, q: (Q ? Q + '&' : '') + 'thumbs=skip' });
const has = await page.evaluate(() => !!window.BLENDER);
if (!has) { console.error(`${dir} has no window.BLENDER: this demo can't be rendered in Blender (see core/three/fitness/blender.js)`); process.exit(2); }
const DUR = await page.evaluate(() => window.DUR), N = Math.max(1, Math.round(DUR * FPS));

const sc = await page.evaluate(() => window.BLENDER.scene());
fs.writeFileSync(path.join(out, 'scene.glb'), Buffer.from(sc.glb, 'base64'));
let envMap = null;
if (sc.env) { fs.writeFileSync(path.join(out, 'env.bin'), Buffer.from(sc.env.data, 'base64')); envMap = { file: 'env.bin', width: sc.env.width, height: sc.env.height }; }
fs.writeFileSync(path.join(out, 'scene.json'), JSON.stringify({ lights: sc.lights, environment: sc.environment, envMap, background: sc.background, tune: sc.tune, statics: sc.statics || [], width: w, height: h, fps: FPS, frames: N, duration: DUR }, null, 1));
say(`set: ${(Buffer.byteLength(sc.glb, 'base64') / 1e6).toFixed(1)} MB, ${sc.lights.length} lights`);

const body = await page.evaluate(() => window.BLENDER.body());
const meta = {};
for (const [k, v] of Object.entries(body)) {
  if (v && typeof v === 'object' && 'dtype' in v && 'data' in v) {
    fs.writeFileSync(path.join(out, 'body', k + '.bin'), Buffer.from(v.data, 'base64'));
    meta[k] = { file: `body/${k}.bin`, dtype: v.dtype };
  } else meta[k] = v;
}
if (body.person) {   // the person's skin, hair and muscle map go along with the film's data
  const from = path.join(dir, body.person.dir), to = path.join(out, 'person'); fs.mkdirSync(to, { recursive: true });
  for (const f of ['person.npz', 'skin.jpg', 'bump.jpg']) fs.copyFileSync(path.join(from, f), path.join(to, f));
}
fs.writeFileSync(path.join(out, 'body.json'), JSON.stringify(meta, null, 1));
say(`body: ${body.count} vertices, ${body.bones} bones`);

const frames = [], bones = [];
for (let f = 0; f < N; f++) {
  const fr = await page.evaluate(t => window.BLENDER.frame(t), f / FPS);
  bones.push(Buffer.from(fr.bones, 'base64')); delete fr.bones; frames.push(fr);
}
fs.writeFileSync(path.join(out, 'bones.bin'), Buffer.concat(bones));
fs.writeFileSync(path.join(out, 'frames.json'), JSON.stringify(frames));
say(`frames: ${N} at ${FPS} fps`);
await browser.close();

// the overlay alone, one transparent PNG per frame
if (HUD) {
  const hudDir = path.join(out, 'hud'); fs.rmSync(hudDir, { recursive: true, force: true }); fs.mkdirSync(hudDir, { recursive: true });
  const o = await openDemo(dir, { w, h, q: 'hud=only' + and });
  const made = new Map();   // a page that says what its overlay looks like (window.HUDKEY(t), a line of text) has each one drawn once
  let drawn = 0;
  for (let f = 0; f < N; f++) {
    const file = path.join(hudDir, String(f).padStart(5, '0') + '.png'), key = await o.page.evaluate(t => window.HUDKEY?.(t) ?? null, f / FPS);
    if (made.has(key)) { fs.copyFileSync(made.get(key), file); continue; }
    await o.page.evaluate(t => window.render(t), f / FPS);
    await o.page.screenshot({ path: file, omitBackground: true, type: 'png' });
    if (key != null) made.set(key, file);
    drawn++;
  }
  await o.browser.close();
  say(`overlay: ${N} frames (${drawn} different)`);
}
closeServer();
console.log(out);
