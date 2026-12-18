// Page contract: window.READY, window.render(t), window.DUR, window.EV (sound events), window.SRT (subtitle cues)
const Q = new URLSearchParams(location.search);
const cv = document.getElementById('c'), g = cv.getContext('2d');
cv.width = innerWidth; cv.height = innerHeight;
// 16:9 is drawn for 1920 × 1080; a tall frame (9:16) for 1080 × 1920, re-staged by portrait.js
const portrait = cv.height > cv.width;
const v = { W: cv.width, H: cv.height, portrait, u: portrait ? cv.width / 1080 : Math.min(cv.width / 1920, cv.height / 1080) };
await Promise.all(['500 40px Fredoka', '600 40px Fredoka', '700 40px Fredoka'].map(f => document.fonts.load(f)));
const test = Q.get('test');
if (test) {
  const { drawSheet } = await import('./sheet.js');
  window.DUR = 4; window.EV = []; window.render = async t => { g.setTransform(1, 0, 0, 1, 0, 0); drawSheet(g, v, t, Q); };
} else {
  const film = await import('./film.js');
  await film.setup(Q, v);
  window.DUR = film.DUR(); window.EV = film.events(); window.SRT = film.srtCues();
  window.render = async t => { g.setTransform(1, 0, 0, 1, 0, 0); film.renderFilm(g, v, t); };
}
window.READY = true;
