// The film: reads content.json (shots of beats: who speaks, the words, the mood, the arms, a caption), times every beat to its voice
// line, and draws each frame: the place, the camera, the cast reacting to whoever is talking, and the overlays.
import { clamp, lerp, ease, ramp, rng, noise1, hex } from './engine/util.js';
import { drawChar, kinds } from './engine/cast.js';
import { hills, vessel, vesselFront, stage, motes, GROUND } from './engine/world.js';
import { card, caption, stat, title, flash } from './engine/fx.js';
import { drift } from './engine/props.js';
import { restage } from './portrait.js';

let C, SHOTS = [], TOTAL = 0, MOUTH = { fps: 60 }, EVENTS = [], CUES = [];
const LEAD = .35, GAP = .32, CAP_MIN = 3.3, TAIL = 1.4, BLEND = .22;

export async function setup(Q, v) {
  C = await (await fetch(Q.get('content') || 'content.json')).json();
  let durs = {};
  try { durs = await (await fetch('voices/dur.json')).json(); MOUTH = await (await fetch('voices/mouth.json')).json(); } catch (e) {}
  let t = 0;
  C.shots.forEach((s, si) => {
    const shot = { ...s, i: si, t0: t, beats: [] };
    EVENTS.push({ t, type: 'scene', bg: s.card ? 'card' : s.bg, look: s.look || '' });
    if (s.card) { shot.dur = s.dur || 1.6; EVENTS.push({ t, type: 'card', icon: s.card.icon }); t += shot.dur; SHOTS.push(shot); return; }
    let bt = t + LEAD;
    (s.beats || []).forEach((b, bi) => {
      const id = `s${String(si).padStart(2, '0')}b${bi}`;
      const ids = b.who === 'all' ? b.lines.map(w => [`${id}_${w}`, w]) : [[id, b.who]];
      const vo = Math.max(...ids.map(([i]) => durs[i] || Math.max(.8, b.say.split(' ').length * .32)));
      let dur = vo + (b.gap == null ? GAP : b.gap);
      if (b.cap) dur = Math.max(dur, CAP_MIN);
      const beat = { ...b, id, ids, t0: bt, vo, dur };
      shot.beats.push(beat);
      ids.forEach(([i, w]) => EVENTS.push({ t: +bt.toFixed(3), type: 'vo', id: i, who: w }));
      if (b.hop) EVENTS.push({ t: bt, type: 'boing' });
      if (b.cap) EVENTS.push({ t: bt + .05, type: 'ding', gain: .5 });
      if (b.stat) EVENTS.push({ t: bt + .1, type: 'pop' });
      if (b.prop && b.prop !== 'none') EVENTS.push({ t: bt, type: 'pop', gain: .7 });
      if (b.enter) EVENTS.push({ t: bt, type: 'whoosh' });
      CUES.push({ t0: +bt.toFixed(3), t1: +(bt + vo).toFixed(3), text: b.say });
      bt += dur;
    });
    for (const [id, o] of Object.entries(s.on || {})) if (o.enter) EVENTS.push({ t: t + .1, type: 'steps', who: id });
    shot.dur = bt - t + (si === C.shots.length - 1 ? TAIL : .25);
    if (si > 0) EVENTS.push({ t, type: 'cut' });
    t += shot.dur; SHOTS.push(shot);
  });
  TOTAL = t;
  if (v && v.portrait) SHOTS = SHOTS.map(s => s.card ? s : restage(s, C.cast, v));     // 9:16: the cast closes up, the cameras re-frame
}
export const DUR = () => +TOTAL.toFixed(3);
export const events = () => EVENTS.sort((a, b) => a.t - b.t);
export const srtCues = () => CUES;

function talkAt(id, lt) {
  const a = MOUTH[id]; if (!a) return lt > 0 && lt < 1 ? .5 + .4 * Math.sin(lt * 26) : 0;
  const f = lt * MOUTH.fps, i = Math.floor(f); if (i < 0 || i >= a.length - 1) return 0;
  return lerp(a[i], a[i + 1], f - i);
}
function blink(seed, t) {      // a blink every 2–5 s, each about 0.14 s
  const r = rng(seed); let at = r() * 2;
  while (at < t + 1) { const d = t - at; if (d >= 0 && d < .14) return Math.sin(d / .14 * Math.PI); at += 2 + r() * 3; }
  return 0;
}

// what a cast member is doing at time t inside a shot: mood, arms, mouth, look
function stateOf(shot, id, t) {
  const o = shot.on[id], K = kinds[o.kind || C.cast[id].kind];
  let mood = 'neutral', moodFrom = 'neutral', moodAt = -9, arms = ['down', 'down'], armsFrom = ['down', 'down'], armsAt = -9, talk = 0, fx = null, wave = [0, 0];
  let speaker = null, hopAt = null, wobble = 0, prop = o.prop ? { kind: o.prop, at: -9 } : null;
  for (const b of shot.beats) {
    if (b.t0 > t) break;
    const isMe = b.who === id || (b.who === 'all' && b.lines.includes(id));
    const m = isMe ? b.mood : (b.react || {})[id];
    if (m && m !== mood) { moodFrom = mood; mood = m; moodAt = b.t0 - (isMe ? .08 : -.15); }
    const a = isMe ? b.arms : null;
    if (a) { armsFrom = arms; arms = a; armsAt = b.t0; wave = b.wave || [0, 0]; }
    else if (!isMe && b.who !== id && armsAt < b.t0 && arms !== armsFrom && t - b.t0 > 0) { /* listeners keep their last pose */ }
    fx = (b.fx || {})[id] || (isMe ? null : fx);
    if (isMe) {
      const lt = t - b.t0; const ids = b.ids.find(([, w]) => w === id);
      if (ids && lt < b.vo + .1) talk = talkAt(ids[0], lt);
      if (b.hop) hopAt = b.t0;
      if (b.prop) prop = b.prop === 'none' ? null : { kind: b.prop, at: b.t0, hand: arms[0] === 'hold' ? 0 : 1 };     // a prop taken in hand stays for the rest of the shot
      wobble = b.wobble || 0;
    }
    if (t < b.t0 + b.dur) speaker = b.who === 'all' ? null : b.who;
    // a listener drops a raised pose when someone else starts talking
    if (!isMe && b.who !== 'all' && arms.some(p => p === 'up' || p === 'cheer' || p === 'point' || p === 'wave' || p === 'stop' || p === 'head' || p === 'fist') && t >= b.t0 && armsAt < b.t0) { armsFrom = arms; arms = ['down', 'down']; armsAt = b.t0 + .15; wave = [0, 0]; }
  }
  const mk = clamp((t - moodAt) / BLEND), ak = ease.out(clamp((t - armsAt) / .3));
  let x = o.x, walk = null, lift = 0, squash = 0, tilt = 0;
  if (o.enter) {       // walks in from off-screen at the start of the shot (or of its beat)
    const beat = shot.beats.find(b => b.enter && (b.who === id)); const t0 = beat ? beat.t0 - .9 : shot.t0;
    const k = clamp((t - t0) / .9), from = o.enter === 'left' ? -500 : 2420;
    x = lerp(from, o.x, ease.out(k)); if (k < 1) walk = (t - t0) * 14; if (k <= 0) x = from;
  }
  if (hopAt != null) { const k = (t - hopAt) / .5; if (k >= 0 && k < 1) { lift = Math.sin(k * Math.PI) * 60; squash = k < .15 ? -.08 : (k > .85 ? .1 * Math.sin((k - .85) / .15 * Math.PI) : -.04); } }
  if (talk > 0) { lift += talk * 5; squash += talk * .025; }
  if (wobble) tilt = Math.sin(t * 2.4) * .12;
  if (o.float) lift += 40 + Math.sin(t * 2.1) * 14;
  const look = speaker && speaker !== id && shot.on[speaker] ? [Math.sign(shot.on[speaker].x - x) * .85, .1] : [Math.sin(t * .7 + x) * .15, 0];
  return { x, y: o.y || GROUND, size: o.size || 1, mood, moodFrom, moodK: mk, arms: [[armsFrom[0], arms[0]], [armsFrom[1], arms[1]]], armK: [ak, ak], wave,
    talk, look, blink: blink(id, t), walk, lift, squash, tilt, fx, seed: x * .01, float: o.float, flip: false,
    prop: prop && { kind: prop.kind, hand: prop.hand ?? (arms[0] === 'hold' ? 0 : 1), k: ease.back(clamp((t - prop.at) / .35)) } };
}

function camAt(shot, t) {
  const lt = t - shot.t0, k = clamp(lt / shot.dur);
  let c = shot.cam[0].map((v, i) => lerp(v, shot.cam[1][i], ease.inOut(k)));
  for (const b of shot.beats) if (b.cam && t >= b.t0 - .1) { const kk = ease.inOut(clamp((t - b.t0 + .1) / .55)); c = c.map((v, i) => lerp(v, b.cam[i], kk)); }
  return { x: c[0], y: c[1], z: c[2] };
}

export function renderFilm(g, v, t) {
  t = clamp(t, 0, TOTAL - 1e-4);
  const shot = SHOTS.find(s => t >= s.t0 && t < s.t0 + s.dur) || SHOTS[SHOTS.length - 1], lt = t - shot.t0;
  if (shot.card) { stage(g, v); card(g, v, lt, shot.card); return; }
  const view = { ...v, cam: camAt(shot, t) };
  if (shot.bg === 'vessel') vessel(g, view, t); else hills(g, view, t, shot.look || 'day', v.portrait ? { anchor: shot.cam[0][0] } : {});
  if (shot.drift) drift(g, v, t, shot.drift);     // props drifting past behind the cast (sugar cubes in the bloodstream)
  g.save(); const z = view.cam.z;
  g.translate(v.W / 2, v.H / 2); g.scale(v.u * z, v.u * z); g.translate(-view.cam.x, -view.cam.y);
  const ids = Object.keys(shot.on).sort((a, b) => (shot.on[a].z || 0) - (shot.on[b].z || 0));
  for (const id of ids) drawChar(g, shot.on[id].kind || C.cast[id].kind, stateOf(shot, id, t), t);
  g.restore();
  if (shot.bg === 'vessel') vesselFront(g, view, t); else motes(g, view, t, shot.look);
  // overlays: the caption stays from its beat to the end of the shot; a stat for its beat
  for (const b of shot.beats) {
    if (b.cap && t >= b.t0) { const end = shot.t0 + shot.dur - .1; caption(g, v, t - b.t0, b.cap, end - b.t0); }
    if (b.stat && t >= b.t0) stat(g, v, t - b.t0, b.stat, b.dur);
  }
  if (shot.title) title(g, v, Math.max(0, t - (shot.beats[shot.beats.length - 1].t0 - 1.2)), C.title);
  if (v.portrait && shot.i === 0) { const end = shot.t0 + shot.dur, a2 = clamp((end - t) / .4); if (a2 > 0) { g.save(); g.globalAlpha = a2; title(g, v, lt + .2, C.title); g.restore(); } }   // 9:16: the title as the opening hook
  // vignette
  const vg = v.portrait ? g.createRadialGradient(v.W / 2, v.H / 2, v.W * .45, v.W / 2, v.H / 2, v.H * .62) : g.createRadialGradient(v.W / 2, v.H / 2, v.H * .45, v.W / 2, v.H / 2, v.W * .72); vg.addColorStop(0, hex('#3a0d2a', 0)); vg.addColorStop(1, hex('#3a0d2a', .22));
  g.fillStyle = vg; g.fillRect(0, 0, v.W, v.H);
}
