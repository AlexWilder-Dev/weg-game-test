// A guardian that forgot itself. Paper seals bind it; circle them and it wakes.
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smooth } from '../../core/util.js';
import { Hint, KIND, rnd } from '../fx.js';
import { MASK } from '../masks.js';

export class Boss {
  constructor(g, info) {
    this.g = g; this.info = info; this.group = new THREE.Group(); g.rail.add(this.group);
    this.nodes = []; this.mats = []; this.t = 0; this.pt = 0; this.phase = -1; this.paint = 0; this.paintT = 0; this.flash = 0; this.ft = 0;
    this.mode = 'enter'; this.done = false; this.gone = false; this.co = null; this.w = 0; this.wt = 0; this.warns = [];
    for (let i = 0; i < 3; i++) { const h = new Hint(g.rail); h.u.uC = h.mesh.material.uniforms.uC = { value: new THREE.Vector3(1.75, 0.24, 0.1) }; this.warns.push(h); }
    this.build();
  }
  wake() { this.group.visible = true; this.g.ui.boss?.(this.info, this); return this; }
  own(...ms) { this.mats.push(...ms); return ms[0]; }
  setU(k, v) { for (const m of this.mats) if (m.uniforms[k]) m.uniforms[k].value = v; }
  get slack() { return 1 / this.g.aggro; }

  // ---------------------------------------------------------------- seals
  seal(o = {}) { const n = { x: 0, y: 0, z: -300, r: 3, hp: 1, alive: true, closed: false, hl: 0, show: 0, gold: 0, hit: 0, p: rnd(), vx: 0, vy: 0, ...o }; n.max = n.hp; this.nodes.push(n); return n; }
  get left() { let k = 0; for (const n of this.nodes) if (n.alive && !n.closed) k++; return k; }
  begin(i) { this.phase = i; this.pt = 0; this.nodes.length = 0; this.mode = 'fight'; this.layout(i); this.co = this.script(i); this.w = 0; this.g.ui.tally?.(this.left, this.nodes.length); }
  retry() { for (const h of this.warns) h.show(0, 1); this.g.foes.clear(); this.begin(Math.max(0, this.phase)); this.w = 1.6; }
  wound(n, L, perfect) {
    n.hp -= perfect ? 2 : 1; n.hit = 1; this.flash = 0.5; const g = this.g;
    if (n.hp > 0) { this.burst(n, 14); g.audio.cue('crack', n.x / g.bx); return; }
    n.closed = true; const s = g.audio.grid?.() || { t0: g.clock + 0.05, d: 0.11 }; n.pop = s.t0 + s.d * (this.nodes.filter((q) => q.closed && q.alive).length - 1); n.i = this.nodes.filter((q) => q.closed).length - 1; n.L = L;
    g.ui.tally?.(this.left, this.nodes.length);
  }
  burst(n, k = 40) {
    const g = this.g; for (let i = 0; i < k; i++) { const a = rnd() * TAU, v = rnd.range(8, 46); g.particles.put(i % 3 ? KIND.petal : KIND.ink, n.x, n.y, n.z, Math.cos(a) * v, Math.sin(a) * v, rnd.range(-8, 22), rnd.range(0.8, 1.9), rnd.range(0.5, 1.3), i % 3 ? (i % 2 ? [0.9, 0.16, 0.09] : g.world.season.leafB) : [0, 0, 0], { drag: 1.6, grav: 8, spin: rnd.range(-5, 5) }); }
  }
  unbound(n) {
    const g = this.g; n.alive = false; this.burst(n); this.flash = 1; g.audio.note(n.i, this.nodes.length, n.x / g.bx, true); g.pour(n.x, n.y, n.z * 0.4, 240); g.foes.drop(n.x, n.y, n.z, 4); g.shake = Math.max(g.shake, 0.5); g.stop = 0.06; g.flow = Math.min(1, g.flow + 0.06);
    for (let i = 0; i < 2; i++) g.particles.put(KIND.spark, n.x, n.y, n.z + 2, 0, 0, 0, 0.45, n.r * (3 + i * 2), [1.5, 1.1, 0.6]);
    const N = this.phases, q = this.nodes.filter((o) => !o.alive).length / this.nodes.length; this.paintT = ((this.phase + q) / N) * 0.62; this.onUnbound?.(n);
    if (this.nodes.every((o) => !o.alive)) { this.mode = 'stagger'; this.st = 0; this.co = null; for (const s of g.foes.shots) if (s.kind === 0) s.caught = { at: g.clock + rnd() * 0.5 }; for (const h of this.warns) h.want = 0; g.audio.cue('stagger'); this.onStagger?.(); }
  }
  free() {
    const g = this.g, n = this.nodes[0] || this.pos0(); this.mode = 'free'; this.done = true; this.ft = 0; this.paintT = 1; this.nodes.length = 0; g.bullet?.(0.22, 1.5); g.flow = 1; g.flowFloor = 0.62; g.stormT = 0; g.eclipseT = 0;
    const p = this.pos0(); g.pour(p.x, p.y, p.z, 1500); g.pour(p.x * 0.3, 0, -20, 900); g.shake = 1; g.score += 5000 * (this.act + 1); g.ui.score(g.score); g.ui.freed?.(this.info); g.audio.cue('free'); g.foes.clear(); g.dragon.lenTarget = Math.min(112, g.dragon.lenTarget + 16); this.onFree?.(n);
    for (let i = 0; i < 120; i++) { const a = rnd() * TAU, v = rnd.range(12, 80); g.particles.put(i % 4 ? KIND.petal : KIND.spark, p.x, p.y, p.z, Math.cos(a) * v, Math.sin(a) * v, rnd.range(0, 50), rnd.range(1.4, 3.4), rnd.range(0.6, 1.5), i % 4 ? (i % 2 ? g.world.season.leafA : g.world.season.leafB) : [1.5, 1.1, 0.5], { drag: 1.1, grav: 4, spin: rnd.range(-5, 5) }); }
  }
  pos0() { return this.pos || { x: 0, y: 0, z: -60 }; }

  // ---------------------------------------------------------------- time
  update(dt) {
    this.dt = dt; this.t += dt; this.pt += dt; const g = this.g;
    if (this.co && this.mode === 'fight' && g.playing) {
      let go = false; if (typeof this.w === 'number') { this.w -= dt; go = this.w <= 0; } else { this.wt += dt; go = this.w(this.wt); }
      if (go) { const r = this.co.next(); this.w = r.done ? 1e9 : typeof r.value === 'number' ? r.value * this.slack : r.value; this.wt = 0; }
    }
    if (this.mode === 'stagger') { this.st += dt; if (this.st > (this.staggerT || 2)) { if (this.phase + 1 < this.phases) this.begin(this.phase + 1); else this.free(); } }
    if (this.mode === 'free') { this.ft += dt; if (this.ft > (this.farT || 6)) this.gone = true; }
    this.paint = damp(this.paint, this.paintT, this.done ? 1.4 : 2.2, dt); this.flash = Math.max(0, this.flash - dt * 2.4);
    this.setU('uPaint', this.paint); this.setU('uHurt', this.flash * 0.35); this.setU('uGlow', this.done ? Math.max(0, 0.38 - this.ft * 0.2) : 0);
    this.live(dt);
    for (const n of this.nodes) {
      if (!n.alive) continue; const px = n.x, py = n.y; n.at?.(n); n.vx = damp(n.vx, (n.x - px) / Math.max(dt, 1e-3), 8, dt); n.vy = damp(n.vy, (n.y - py) / Math.max(dt, 1e-3), 8, dt);
      n.show = Math.min(1, n.show + dt * 1.4); n.hit = Math.max(0, n.hit - dt * 3); if (n.closed) { n.gold = Math.min(1, n.gold + dt * 7); if (g.clock >= n.pop) this.unbound(n); }
    }
  }
  // Circular contact on the dragon's own plane.
  touch(x, y, z, r, by = 'boss', dmg = 14) { const g = this.g, h = g.dragon.pos; if (this.done || g.dashing || Math.abs(z) > 3.2 + r * 0.6) return false; return Math.hypot(x - h.x, y - h.y) < r + 0.9 ? g.hurt(x, y, by, dmg) : false; }

  // ---------------------------------------------------------------- brushwork used as a weapon
  aim(x, y, z, { ox = 0, oy = 0, sp = 27, ...o } = {}) { const g = this.g, h = g.dragon.pos, dx = h.x + ox - x, dy = h.y + oy - y, dz = -z, l = Math.hypot(dx, dy, dz) || 1, v = sp * g.shotSpeed; g.foes.shot(x, y, z, (dx / l) * v, (dy / l) * v, (dz / l) * v, { tint: this.tint, ...o }); }
  fan(x, y, z, n, w, o) { for (let i = 0; i < n; i++) this.aim(x, y, z, { ox: (i - (n - 1) / 2) * w, ...o }); this.g.cue('shoot', x); }
  wheel(x, y, z, n, R, o = {}) { const a0 = o.a ?? rnd() * TAU; for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU; this.aim(x, y, z, { ox: Math.cos(a) * R, oy: Math.sin(a) * R, ...o }); } this.g.cue('shoot', x); }
  warn(i, k, fn) { const h = this.warns[i]; for (let j = 0; j < h.n; j++) { const p = fn(j / (h.n - 1)); h.p[j * 3] = p[0]; h.p[j * 3 + 1] = p[1]; h.p[j * 3 + 2] = p[2] || 0; } h.mesh.geometry.attributes.position.needsUpdate = true; h.want = k; }

  sprites(A) {
    const e = this.g.eye;
    for (const n of this.nodes) {
      if (!n.alive || n.show <= 0) continue; const l = Math.hypot(e.x - n.x, e.y - n.y, e.z - n.z), fx = (e.x - n.x) / l, fy = (e.y - n.y) / l, fz = (e.z - n.z) / l, r = n.r * (0.3 + 0.7 * n.show) * (1 + 0.04 * Math.sin(this.t * 5 + n.p * 9)), sp = clamp(Math.hypot(n.vx, n.vy) / 30, 0, 1);
      A.body.put(n.x, n.y, n.z, r * 0.86, -n.vx * 0.02 - fx * 0.5, -n.vy * 0.02 + 0.3, -0.75 - sp * 0.2, n.p, n.gold, n.hl, n.show, n.hit);
      A.mask.put(n.x, n.y, n.z, r * 0.9, fx, fy, fz, MASK.seal, n.gold, n.hl + 0.25 + 0.2 * Math.sin(this.t * 4 + n.p * 7), n.show, n.hit);
      if (n.max > 1 && !n.closed) A.spr.put(n.x + fx * r, n.y + fy * r, n.z + fz * r, r * 1.75, 2, n.hp, n.hl, 0);
      A.spr.put(n.x - fx * r, n.y - fy * r, n.z - fz * r, r * 2.7, 4, 0.5 * n.show, n.gold, 0);
    }
    this.sprites2?.(A);
  }
  draw(eye) {
    for (const h of this.warns) h.show(h.want || 0, 1 / 60);
    const c = this.pos0(); _c.set(c.x, c.y, c.z).applyMatrix4(this.g.rail.matrix); for (const m of this.mats) if (m.uniforms.uPaintAt) { m.uniforms.uPaintAt.value.copy(_c); m.uniforms.uPaintR.value = this.paintR || 90; }
    this.skin(eye);
  }
  dispose() { this.g.rail.remove(this.group); for (const h of this.warns) { this.g.rail.remove(h.mesh); h.mesh.geometry.dispose(); } this.group.traverse((o) => o.geometry?.dispose()); this.g.ui.boss?.(null); }
}
const _c = new THREE.Vector3();
export { TAU, clamp, damp, lerp, smooth, KIND, rnd };
