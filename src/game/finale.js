// One last circle, round the sun.
import * as THREE from 'three';
import { KIND, rnd } from './fx.js';
import { inside } from './stroke.js';
import { TAU, clamp, damp, lerp, smooth } from '../core/util.js';
import { Koi } from './bosses/koi.js';
import { Phoenix } from './bosses/phoenix.js';
import { Kitsune } from './bosses/kitsune.js';
import { Skeleton } from './bosses/skeleton.js';
import { P } from '../world/materials.js';

// Places round the ring, for a wide sheet and for a tall one.
const CAST = [[Phoenix, [56, 22, -40], 0.95, [8, 62, -72]], [Kitsune, [-50, -9, -24], 0.95, [-23, -36, -30]], [Koi, [46, -18, -22], 0.84, [20, -50, -30]], [Skeleton, [-150, 0, -70], 1.25, [0, 26, -170]]];
export class Finale {
  constructor(g) {
    this.g = g; this.t = 0; this.stage = 'ask'; this.cast = []; this.sun = { x: 0, y: 4 }; this.a = 0; this.b = 0;
    g.mode = 'finale'; g.speedT = 26; g.world.quiet = 1; g.eclipseT = g.stormT = 0; g.flowFloor = 0.55; g.foes.clear(); g.boss.nodes.length = 0; g.ui.boss(null); g.audio.finale?.('ask'); this.pal = g.boss;
  }
  aim() { const g = this.g; _d.fromArray(g.world.season.sunDir).normalize(); _n.setFromMatrix4(g.rail.matrix).invert(); _d.applyMatrix3(_n); const k = g.camL.z / Math.max(0.05, -_d.z); this.sun.x = damp(this.sun.x, clamp(g.camL.x + _d.x * k, -g.bx * 0.6, g.bx * 0.6), 4, 1 / 60); this.sun.y = damp(this.sun.y, clamp(g.camL.y + _d.y * k, -4, g.top - (this.R || 12) * 0.8), 4, 1 / 60); }
  update(dt, real) {
    const g = this.g, S = this.sun; this.t += real; this.aim();
    const R = Math.min(12, g.by * 0.74, g.bx * 0.72); this.R = R; const hug = R * (this.b > 2 ? lerp(1, 1.16, smooth(2, 6, this.b)) : 1); P.uSunR.value = damp(P.uSunR.value, (hug * 0.76) / g.camD, 2.4, real); // the sun always sits inside the ring
    if (this.stage === 'ask') { g.dragon.lenTarget = Math.max(g.dragon.lenTarget, R * TAU * 1.36);
      if (this.t > 1.6 && !this.said) { this.said = 1; g.ui.say('One stroke is missing. Draw the last circle, around the sun.', 9, 'big'); }
      if (this.said && this.t > 16 && this.t % 14 < real) g.ui.say('Draw one circle around the sun.', 7, 'big');
      g.guide = this.t > 2 ? { x: S.x, y: S.y, r: R } : null; const a = this.t * 1.1; this.pal.fin = [S.x + Math.cos(a) * (R + 9), S.y + Math.sin(a) * (R + 5), -26];
    } else {
      this.b += real; g.guide = null; this.a += dt * 1.35; const q = this.a, r = R * lerp(1, 1.16, smooth(2, 6, this.b)); if (this.b > 2.5) { g.dragon.lenTarget = this.pal.d.lenTarget = damp(g.dragon.lenTarget, r * Math.PI * 0.97, 0.9, real); g.dragon.wave = this.pal.d.wave = damp(g.dragon.wave, 0.35, 1, real); }
      g.auto = () => [S.x + Math.cos(q) * r * 1.02, S.y + Math.sin(q) * r * 1.02]; this.pal.fin = [S.x + Math.cos(q + Math.PI) * r * 1.03, S.y + Math.sin(q + Math.PI) * r * 1.03, 0, 1];
      if (this.stage === 'bloom' && this.b > 0.5 && this.cast.length < CAST.length) this.enter(CAST[this.cast.length]);
      if (this.b > 3 && !this.said2) { this.said2 = 1; g.ui.say('The world remembers.', 5, 'big'); g.camDT = 43; } if (this.b > 9.5 && !this.said3) { this.said3 = 1; g.ui.say('So will you.', 4.5, 'big'); }
      if (this.b > 1 && rnd() < 0.55) { const x = rnd.range(-50, 50); g.particles.put(rnd() < 0.8 ? KIND.petal : KIND.spark, x, rnd.range(-26, 34), rnd.range(-70, 4), rnd.range(-5, 5), rnd.range(-3, 5), rnd.range(4, 20), rnd.range(2, 4), rnd.range(0.6, 1.3), PET[Math.floor(rnd() * PET.length)], { drag: 0.4, grav: 2, spin: 3 }); }
      if (this.b > 1 && rnd() < 0.2) g.flock.add(rnd.range(-40, 40), rnd.range(-20, 20), rnd.range(-60, -10), PET[Math.floor(rnd() * PET.length)]);
      if (this.stage === 'bloom' && this.b > 15) { this.stage = 'end'; g.ui.results(g); g.audio.finale?.('end'); g.onEnd?.(); }
    }
    const wide = smooth(0.62, 1.4, g.pipe.cssW / g.pipe.cssH), at = (c, i) => lerp(c.tall[i], c.at[i], wide); for (const c of this.cast) { c.b.ft = c.i === 3 ? Math.min(5, c.b.ft) : c.i === 2 ? 2.5 : 2.7 + 2.4 * Math.sin(this.t * 0.42 + c.i * 2); c.b.update(dt); c.k = Math.min(1, c.k + real * 0.4); const e = 1 - (1 - c.k) ** 3, G = c.b.group; G.position.set(at(c, 0) * (0.6 + 0.4 * e), at(c, 1) - 40 * (1 - e) * (c.i === 0 ? -1 : 1), at(c, 2) - 60 * (1 - e)); G.scale.setScalar(c.s); }
  }
  enter([B, at, s, tall]) { const g = this.g; g.cameo = true; const b = new B(g); g.cameo = false; b.mode = 'free'; b.done = true; b.paint = b.paintT = 1; b.move = 'free'; b.setU('uPaint', 1); if (b.calm) b.calm.value = 1; if (b.open !== undefined) b.open = 1; if (b.fade !== undefined) b.fade = 1; if (b.eye) b.eye.value.w = 0; b.group.position.set(0, -300, 0); this.cast.push({ b, at, tall, s, k: 0, i: this.cast.length }); }
  // Any loop that holds the sun will do; its roundness is the signature.
  closed(L) {
    const g = this.g, S = this.sun; if (this.stage !== 'ask' || this.t < 1.2 || !inside(L.poly, S.x, S.y) || L.r < Math.min(6, this.R * 0.6)) { g.rings.draw(L.poly, L, { width: 0.7, life: 0.8 }); g.audio.cue('circle', 0.35); return; }
    this.stage = 'bloom'; this.b = 0; this.a = Math.atan2(g.dragon.pos.y - S.y, g.dragon.pos.x - S.x); const k = Math.round(L.round * 100); g.signature = { p: g.normal(L), k, n: 9, a: 4 }; g.bestRound = Math.max(g.bestRound, k); g.score += k * 100; g.circles++; g.guide = null;
    g.ui.say(''); g.rings.draw(L.poly, L, { width: 1.9, life: 6 }); g.rings.draw(L.poly, L, { gold: 1, width: 0.8, life: 1.4, z: -1 }); g.bullet(0.12, 1.4); g.white = 1; g.shake = 1; g.flow = 1; g.flowFloor = 1; g.pour(S.x, S.y, -60, 2600); g.pour(0, -10, 0, 1800); g.dragon.fire(2.4); g.ui.pop(g.screen(S.x, S.y), k, k >= 94 ? 'perfect' : 'fine', 0, k * 100); g.audio.finale?.('bloom');
    for (let i = 0; i < 200; i++) { const a = rnd() * TAU, v = rnd.range(14, 90); g.particles.put(i % 3 ? KIND.petal : KIND.spark, S.x + Math.cos(a) * L.r, S.y + Math.sin(a) * L.r, -2, Math.cos(a) * v, Math.sin(a) * v, rnd.range(-20, 40), rnd.range(1.4, 4), rnd.range(0.6, 1.6), i % 3 ? PET[i % PET.length] : [1.6, 1.2, 0.5], { drag: 1, grav: 3, spin: rnd.range(-5, 5) }); }
  }
  draw(eye) { for (const c of this.cast) c.b.draw(eye); }
  dispose() { for (const c of this.cast) c.b.dispose(); this.cast.length = 0; this.g.auto = null; this.g.signature = null; }
}
const PET = [[0.95, 0.5, 0.62], [1, 0.84, 0.88], [0.55, 0.8, 0.35], [0.95, 0.42, 0.16], [1, 0.74, 0.25], [0.72, 0.86, 0.98]], _d = new THREE.Vector3(), _n = new THREE.Matrix3();
export { lerp, smooth };
