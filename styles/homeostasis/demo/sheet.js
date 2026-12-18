// Model sheet: every member of the cast in a few moods, on the day hills (?test=sheet), or one kind in every mood (?test=moods&kind=brain)
import { drawChar, MOODS, kinds } from './engine/cast.js';
import { hills, motes, GROUND } from './engine/world.js';
export function drawSheet(g, v, t, Q) {
  const view = { ...v, cam: { x: 960, y: 540, z: 1 } };
  hills(g, view, t, Q.get('look') || 'day', { cells: false });
  g.save(); g.scale(v.u, v.u);
  if (Q.get('test') === 'one') {
    drawChar(g, Q.get('kind') || 'brain', { x: 960, y: 1000, size: +(Q.get('size') || 1.6), mood: Q.get('mood') || 'happy', talk: +(Q.get('talk') || 0), look: [0, 0], arms: [['up', 'up'], ['up', 'up']] }, t);
  } else if (Q.get('test') === 'moods') {
    const kind = Q.get('kind') || 'brain', ms = Object.keys(MOODS);
    ms.forEach((m, i) => { const x = 140 + (i % 7) * 274, y = i < 7 ? 500 : 1030;
      drawChar(g, kind, { x, y, size: .42, mood: m, talk: 0, look: [0, 0], arms: [['down', 'down'], ['down', 'down']] }, t);
      g.font = '600 26px Fredoka'; g.fillStyle = '#211a3f'; g.textAlign = 'center'; g.fillText(m, x, y + 36); });
  } else {
    const list = Object.keys(kinds), moods = ['happy', 'worried', 'angry', 'tired', 'shocked', 'excited', 'smug', 'joy', 'sly'];
    const arms = [['wave', 'wave'], ['chin', 'chin'], ['hip', 'hip'], ['down', 'down'], ['up', 'up'], ['cheer', 'cheer'], ['point', 'point'], ['shrug', 'shrug'], ['stop', 'stop']];
    list.forEach((k, i) => { const x = 150 + (i % 5) * 405, y = i < 5 ? 520 : 1040;
      drawChar(g, k, { x, y, size: .62, mood: moods[i % moods.length], look: [.3, 0], arms: [[arms[i][0], arms[i][0]], [arms[(i + 3) % 9][1], arms[(i + 3) % 9][1]]], wave: [i === 0, 0], talk: i === 2 ? .6 : 0, fx: i === 3 ? ['sweat'] : null }, t);
    });
  }
  g.restore();
  motes(g, view, t);
}
