// The score of the performance. Each season is a list of phases written as
// coroutines; every phase is a checkpoint.
import { SEASONS } from '../world/seasons.js';
import { TAU } from '../core/util.js';
import { BOSSES } from './bosses/index.js';

const clear = (g, max = 16, left = 0) => (t) => g.foes.alive <= left || t > max;
const TIP = {
  move: { mouse: 'Move the mouse. She follows the pearl.', touch: 'Drag anywhere. She follows the pearl.', keys: 'Steer the pearl. She follows it.', pad: 'Steer the pearl. She follows it.' },
  circle: { mouse: 'Draw a circle around the lost one.', touch: 'Draw a circle around the lost one.', keys: 'Draw a circle around the lost one.', pad: 'Draw a circle around the lost one.' },
  dash: { mouse: 'Click to dash. Nothing can touch you.', touch: 'Tap a second finger to dash. Nothing can touch you.', keys: 'Space to dash. Nothing can touch you.', pad: 'A to dash. Nothing can touch you.' },
  still: { mouse: 'Hold right-click for stillness.', touch: 'Hold the still pool for stillness.', keys: 'Hold Shift for stillness.', pad: 'Hold X for stillness.' },
};
const tip = (g, k, s = 5) => g.ui.say(TIP[k][g.input?.mode || 'mouse'], s, 'tip');

// ---------------------------------------------------------------- Spring
function* learn(g) {
  const F = g.foes; let far = 0, lx = g.dragon.pos.x, ly = g.dragon.pos.y;
  yield 3.4; tip(g, 'move', 6);
  yield (t) => { far += Math.hypot(g.dragon.pos.x - lx, g.dragon.pos.y - ly); lx = g.dragon.pos.x; ly = g.dragon.pos.y; return (far > 70 && t > 2.2) || t > 8; };
  F.group('blot', 1, 'still', { pts: [[0.0, 0.12]], hold: 9999, z: -16, size: 1.25 });
  yield 1.4; if (F.alive) { tip(g, 'circle', 9); g.guide = { f: F.list[F.list.length - 1] }; }
  yield (t) => { if (t > 14 && t % 12 < 0.02) tip(g, 'circle', 8); return F.alive === 0; };
  g.guide = null; yield 0.9; g.ui.say('What is encircled is remembered.', 4); yield 2.6;
  F.group('blot', 3, 'ring', { R: 0.24, spin: 0.5, hold: 30, z: -20, cx: -0.3, sway: 0 }); yield 0.7; g.ui.say('One circle can hold many.', 3.6); yield clear(g, 22); yield 0.7;
  F.group('blot', 5, 'ring', { R: 0.34, spin: 0.7, hold: 16, z: -22, cx: 0.28, cy: 0.05 }); yield clear(g, 16); yield 0.8;
  g.ui.say('The rounder the circle, the further the colour runs.', 4.6); g.gates.lay(4, { amp: 0.45 }); yield 1.4;
  F.group('blot', 6, 'line', { R: 0.42, phase: 0, hold: 14, cy: 0.25 }); yield clear(g, 16);
}
function* springTwo(g) {
  const F = g.foes; yield 0.8;
  F.group('blot', 8, 'conga', { dir: 1, R: 0.3, freq: 2.6, z: -22 }); yield clear(g, 9); yield 0.5;
  F.group('blot', 4, 'ring', { R: 0.22, cx: -0.5, cy: 0.2, spin: 0.9 }); F.group('blot', 4, 'ring', { R: 0.22, cx: 0.5, cy: -0.15, spin: -0.9, delay: 0.7 }); yield clear(g, 14); yield 0.7;
  F.group('eye', 1, 'still', { pts: [[0, 0.32]], z: -34, hold: 18 }); F.group('blot', 4, 'ring', { R: 0.3, cy: 0.3, z: -32, spin: 0.6, hold: 16 }); yield 2.2; g.ui.say('Their ink can be encircled too.', 4); yield clear(g, 17); yield 0.6;
  g.gates.lay(5, { amp: 0.6 }); F.group('eye', 2, 'line', { R: 0.55, phase: 0, cy: 0.35, z: -36, hold: 14 }); yield clear(g, 13); yield 1.6; tip(g, 'dash', 5);
  F.group('blot', 7, 'conga', { dir: -1, R: 0.42, freq: 3.4 }); yield clear(g, 9);
}
function* springThree(g) {
  const F = g.foes; yield 0.8;
  F.group('daruma', 1, 'still', { pts: [[0.05, 0.1]], z: -24, hold: 24 }); yield 1.2; g.ui.say('Some need three strokes. Keep turning.', 4.4); yield clear(g, 24); yield 0.7;
  F.group('blot', 8, 'lissa', { R: 0.62, speed: 0.8, hold: 14 }); yield clear(g, 14); yield 0.6;
  F.group('eye', 1, 'still', { pts: [[-0.55, 0.3]], z: -36 }); F.group('eye', 1, 'still', { pts: [[0.55, 0.3]], z: -36, delay: 0.6 }); F.group('blot', 6, 'ring', { R: 0.36, cy: -0.12, spin: 1.0 }); yield clear(g, 14); yield 0.8;
  F.group('blot', 12, 'ring', { R: 0.62, sx: 0.95, spin: 0.45, hold: 13, sway: 0 }); yield clear(g, 14);
}
// ---------------------------------------------------------------- Summer
function* summerOne(g) {
  const F = g.foes; yield 3.6;
  F.group('fox', 7, 'conga', { dir: 1, R: 0.34, freq: 3.2, speed: 0.95, gap: 0.2 }); yield clear(g, 8); yield 0.5;
  F.group('blot', 5, 'ring', { R: 0.34, cx: -0.3, spin: 0.8 }); F.group('thorn', 1, 'still', { pts: [[0.42, 0.2]], z: -18, hold: 15 }); yield 1.1; g.ui.say('Thorns snap the line. Draw around them, or dash through.', 5.2); yield clear(g, 15, 1); yield 0.4;
  F.group('fox', 6, 'line', { R: 0.55, phase: 0.2, cy: 0.2 }); F.group('thorn', 2, 'line', { R: 0.2, phase: 0.2, cy: -0.12, z: -18, hold: 14 }); yield clear(g, 14, 2); g.gates.lay(6, { amp: 0.6, gap: 54 }); yield 2.2;
}
function* summerTwo(g) {
  const F = g.foes; yield 0.6; g.stormT = 0.55; g.world.drift.setRain(true); g.audio.cue('thunder'); g.bolt = 1; yield 0.8; tip(g, 'still', 6);
  F.group('oni', 2, 'line', { R: 0.6, phase: 0, cy: 0.35, z: -36, hold: 15 }); F.group('blot', 5, 'ring', { R: 0.3, spin: 0.9, cy: -0.1, delay: 0.5 }); yield clear(g, 15); yield 0.6;
  F.group('eel', 1, 'lissa', { R: 0.7, speed: 1.15, z: -22, hold: 17 }); yield clear(g, 17); yield 0.6;
  F.group('fox', 8, 'conga', { dir: -1, R: 0.45, freq: 4, speed: 1.0, gap: 0.18 }); F.group('eye', 1, 'still', { pts: [[0, 0.45]], z: -40, hold: 12 }); yield clear(g, 11);
}
function* summerThree(g) {
  const F = g.foes; g.stormT = 0.7; g.world.drift.setRain(true); yield 0.8;
  F.group('daruma', 1, 'still', { pts: [[0, 0.1]], z: -24, hold: 22 }); F.group('thorn', 3, 'ring', { R: 0.46, spin: 1.1, z: -20, hold: 20, sway: 0, sx: 0.7 }); yield clear(g, 22, 3); yield 0.6;
  F.group('noh', 1, 'still', { pts: [[0, 0.38]], z: -40, hold: 15 }); F.group('blot', 6, 'pair', { R: 0.55, spin: 1.2, cy: -0.05 }); yield clear(g, 15); yield 0.6; g.gates.lay(5, { amp: 0.7 });
  F.group(['fox', 'blot'], 12, 'ring', { R: 0.62, sx: 0.95, spin: 0.7, hold: 14 }); F.group('oni', 1, 'still', { pts: [[0, 0.06]], z: -34, hold: 13 }); yield clear(g, 14);
}
// ---------------------------------------------------------------- Autumn
function* autumnOne(g) {
  const F = g.foes; yield 3.4; g.gates.lay(9, { amp: 0.5, gap: 50, from: 190 }); F.group('fox', 9, 'conga', { dir: 1, R: 0.4, freq: 3.4, speed: 1.0, gap: 0.17, delay: 1 }); yield clear(g, 10); yield 0.8;
  F.group('fox', 5, 'ring', { R: 0.26, cx: -0.52, cy: 0.18, spin: 1.3 }); F.group('fox', 5, 'ring', { R: 0.26, cx: 0.52, cy: 0.18, spin: -1.3 }); F.group('thorn', 1, 'still', { pts: [[0, 0.05]], z: -18, hold: 14 }); yield clear(g, 14, 1); yield 0.5;
  F.group('daruma', 2, 'line', { R: 0.45, phase: 0, z: -26, hold: 22, sway: 0.05 }); F.group('eye', 1, 'still', { pts: [[0, 0.5]], z: -40, hold: 18, delay: 3 }); yield clear(g, 22);
}
function* autumnTwo(g) {
  const F = g.foes; yield 0.8; F.group('eel', 2, 'lissa', { R: 0.72, speed: 1.05, z: -24, hold: 18 }); yield clear(g, 18); yield 0.6;
  F.group('oni', 3, 'line', { R: 0.62, phase: 0, cy: 0.36, z: -38, hold: 15 }); F.group('fox', 8, 'lissa', { R: 0.58, speed: 1.1, delay: 1 }); yield clear(g, 15); yield 0.5; g.gates.lay(6, { amp: 0.7, gap: 50 });
  F.group('thorn', 5, 'ring', { R: 0.28, spin: 0.8, z: -18, hold: 13, sway: 0 }); F.group('blot', 10, 'ring', { R: 0.64, sx: 0.95, spin: -0.6, hold: 13, sway: 0 }); yield clear(g, 13, 5);
}
function* autumnThree(g) {
  const F = g.foes; yield 0.8; F.group('noh', 2, 'line', { R: 0.6, phase: 0, cy: 0.35, z: -40, hold: 17 }); F.group('daruma', 1, 'still', { pts: [[0, -0.05]], z: -24, hold: 20, delay: 0.6 }); yield clear(g, 18); yield 0.5;
  F.group('fox', 14, 'conga', { dir: -1, R: 0.5, freq: 3.6, speed: 1.05, gap: 0.15 }); yield clear(g, 9); yield 0.5;
  F.group(['fox', 'blot', 'oni'], 9, 'ring', { R: 0.42, spin: 0.9, hold: 14 }); F.group('eye', 2, 'line', { R: 0.75, phase: 0, cy: 0.4, z: -38, hold: 14 }); yield clear(g, 14);
}
// ---------------------------------------------------------------- Winter
function* winterOne(g) {
  const F = g.foes; yield 4.4; F.group('noh', 3, 'ring', { R: 0.4, spin: 0.4, z: -36, hold: 18, cy: 0.15 }); yield clear(g, 18); yield 0.6;
  F.group('blot', 8, 'conga', { dir: 1, R: 0.45, freq: 3, gap: 0.18 }); F.group('blot', 8, 'conga', { dir: -1, R: 0.45, freq: 3, gap: 0.18, phase: 3, delay: 0.6 }); yield clear(g, 10); yield 0.6; g.gates.lay(6, { amp: 0.7 });
  F.group('oni', 2, 'line', { R: 0.6, phase: 0, cy: 0.38, z: -38, hold: 15 }); F.group('eel', 1, 'lissa', { R: 0.65, speed: 1.2, hold: 15 }); yield clear(g, 15);
}
function* winterTwo(g) {
  const F = g.foes; yield 0.8; F.group('daruma', 3, 'ring', { R: 0.42, spin: 0.35, z: -28, hold: 26, sway: 0 }); F.group('eye', 1, 'still', { pts: [[0, 0.05]], z: -40, hold: 22 }); yield clear(g, 26); yield 0.6;
  F.group('fox', 12, 'lissa', { R: 0.68, speed: 1.15, hold: 13 }); F.group('thorn', 3, 'line', { R: 0.6, phase: 1.57, z: -18, hold: 13 }); yield clear(g, 13, 3); yield 0.5;
  F.group(['noh', 'oni', 'eye'], 3, 'line', { R: 0.68, phase: 0, cy: 0.42, z: -40, hold: 17 }); F.group('blot', 10, 'ring', { R: 0.5, spin: 0.8, hold: 15 }); yield clear(g, 17); yield 0.5;
  F.group('eel', 3, 'lissa', { R: 0.75, speed: 0.95, z: -24, hold: 18 }); yield clear(g, 18);
}
function* hush(g) { yield 5.2; g.ui.say('Someone else is drawing here.', 4.2); yield 3.4; }
function* bossOnly(g) { yield 0.5; }

export const ACTS = [
  { phases: [learn, springTwo, springThree] }, { phases: [summerOne, summerTwo, summerThree] }, { phases: [autumnOne, autumnTwo, autumnThree] }, { phases: [winterOne, winterTwo] }, { phases: [hush] },
];

export class Director {
  constructor(g) { this.g = g; this.co = null; this.act = 0; this.phase = 0; }
  begin(act) { this.act = act; this.phase = 0; this.inBoss = false; this.load(); }
  load() { const A = ACTS[this.act]; this.co = (A.phases[this.phase] || bossOnly)(this.g); this.w = 0; this.wt = 0; this.g.guide = null; this.g.flowFloor = (0.34 * this.phase) / A.phases.length; }
  jump(boss = true) { this.phase = ACTS[this.act].phases.length - 1; this.co = (function* () {})(); this.w = 0; }
  retry() { if (this.inBoss) { this.g.boss?.retry(); return; } this.load(); }
  update(dt) {
    const g = this.g;
    if (this.inBoss) { if (!g.boss || g.boss.gone) this.after(); return; }
    if (!this.co) return;
    if (typeof this.w === 'number') { this.w -= dt; if (this.w > 0) return; } else { this.wt += dt; if (!this.w(this.wt)) return; }
    const r = this.co.next();
    if (!r.done) { this.w = r.value; this.wt = 0; return; }
    if (++this.phase < ACTS[this.act].phases.length) return this.load();
    this.co = null; const B = BOSSES[this.act]; if (!B) return this.after();
    this.inBoss = true; g.flowFloor = 0.34; g.world.quiet = 0.75; g.boss = (g.next?.act === this.act ? g.next : new B(g)).wake(); g.next = null; g.audio.boss?.(this.act);
  }
  // The guardian is itself again: open the way to the next season.
  after() {
    const g = this.g, next = this.act + 1; this.inBoss = false; this.co = null; g.flowFloor = 0.6;
    if (next >= SEASONS.length) { g.end(); return; }
    g.gates.open(() => g.turn(next)); g.audio.calm?.();
  }
}
export { TAU };
