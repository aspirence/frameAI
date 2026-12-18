// Subtitle cues straight from the page's timeline: node styles/homeostasis/demo/tools/cues.mjs > out/cues.json
import path from 'path'; import { fileURLToPath } from 'url';
const D = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const m = await import(path.join(D, '../../../core/render/page.mjs'));
const { browser, page } = await m.openDemo(path.relative(process.cwd(), D), { w: 640, h: 360 });
console.log(JSON.stringify(await page.evaluate(() => window.SRT), null, 1));
await browser.close(); m.closeServer();
