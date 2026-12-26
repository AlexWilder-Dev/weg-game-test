// The last circle. The other hand on the brush.
import * as THREE from 'three';
import { Dragon, PEARL } from '../dragon.js';
import { inside } from '../stroke.js';
import { Boss, KIND, TAU, clamp, damp, lerp, rnd, smooth } from './boss.js';

export class Shadow extends Boss {
  constructor(g) { super(g, { kanji: '影', name: 'The Shadow', sub: 'who drew you', line: 'It was only afraid of the end.' }); }
  get phases() { return 3; }
  build() {
    this.act = 4; this.tint = 3; const d = (this.d = new Dragon(this.group, PEARL, { length: 40, radius: 1.42, dip: 0 })); this.own(...d.materials()); d.reset(0, 60, -90); d.lenTarget = 88; d.wave = 1; this.pos = d.pos; this.paintR = 120; this.tx = 0; this.ty = 14; this.tz = -40; this.a = 0; this.k = 6; this.vm = 60; this.move = 'enter'; this.staggerT = 2.2; this.farT = 7;
    for (const m of d.materials()) m.uniforms.uFogMul.value = 0.3;
  }
  arc(f) { return this.d.at(f * this.d.len, this.o || (this.o = {})); }
  layout(i) {
    const on = (f) => (n) => { const o = this.arc(f); n.x = o.x; n.y = o.y; n.z = o.z + 2.4; };
    if (i === 0) for (const f of [0.16, 0.36, 0.56]) this.seal({ r: 3.0, hp: 2, at: on(f) });
    if (i === 1) for (const f of [0.1, 0.27, 0.44]) this.seal({ r: 3.0, hp: 2, at: on(f) });
    if (i === 2) this.seal({ r: 4.0, hp: 6, at: (n) => { const p = this.d.pos; n.x = p.x; n.y = p.y + 0.4; n.z = p.z + 3; } });
  }
  *script(i) {
    const g = this.g; this.move = 'mirror'; if (i === 0) { yield 1.2; g.ui.say('It does what you do, the other way round.', 5); } if (i === 2) { g.eclipseT = 1; g.audio.cue('eclipse'); } yield 1.6;
    for (;;) {
      if (i === 0) { for (let k = 0; k < 3; k++) { yield 1.5; this.spit(5, 5); } yield 1.2; yield* this.noose(10, 15); yield 1.6; yield* this.lunge(); yield 0.6; if (this.pt < 26) g.ui.say('It is drawing you.', 3.6); yield* this.draw1(10.5, 2.5); yield 0.6; }
      if (i === 1) { yield* this.draw1(10.5, 2.9); yield 0.5; this.spit(7, 4.5); yield 0.9; yield* this.lunge(); yield 0.35; yield* this.lunge(); yield 0.6; yield* this.noose(12, 16); yield 1.0; yield* this.draw1(9.5, 3.3); yield 0.6; }
      if (i === 2) {
        for (let k = 0; k < 26; k++) { const a = k * 0.62, p = this.d.pos; this.aim(p.x, p.y, p.z, { ox: Math.cos(a) * 9, oy: Math.sin(a) * 9, sp: 24 }); this.aim(p.x, p.y, p.z, { ox: Math.cos(a + Math.PI) * 9, oy: Math.sin(a + Math.PI) * 9, sp: 24 }); if (k % 3 === 0) g.cue('shoot', p.x); yield 0.11; }
        yield 0.7; yield* this.draw1(10, 3.4); yield 0.25; yield* this.draw1(10, 3.6); yield 0.4; yield* this.lunge(); yield 0.25; yield* this.lunge(); yield 0.25; yield* this.lunge(); yield 0.5; yield* this.noose(14, 15); yield 0.9;
      }
    }
  }
  spit(n, w) { const p = this.d.pos; this.d.fire(0.6); this.fan(p.x, p.y, p.z, n, w, { sp: 25 }); }
  *noose(n, R) {
    const g = this.g, h = g.dragon.pos, cx = clamp(h.x, -g.bx * 0.6, g.bx * 0.6), cy = clamp(h.y, -g.by * 0.4, g.by * 0.4); this.warn(1, 0.9, (t) => { const a = t * TAU; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R, 0]; }); g.audio.cue('noose'); yield 0.75; this.warns[1].want = 0;
    const gap = Math.floor(rnd() * n); for (let i = 0; i < n; i++) { if (i === gap) continue; const a = (i / n) * TAU, v = 6.8 * g.shotSpeed; g.foes.shot(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 0, -Math.cos(a) * v, -Math.sin(a) * v, 0, { tint: 3, r: 1.2, span: R / 6.8 + 1.0 }); }
  }
  *lunge() { this.move = 'aim'; this.u = 0; yield () => this.move === 'mirror'; }
  // It draws its own circle, with you in it.
  *draw1(R, w) { const h = this.g.dragon.pos, g = this.g; this.rr = R; this.av = w; this.cx = clamp(h.x, -g.bx * 0.7, g.bx * 0.7); this.cy = clamp(h.y, -g.by * 0.5, g.by * 0.5); this.a0 = Math.atan2(this.d.pos.y - this.cy, this.d.pos.x - this.cx); this.a = 0; this.move = 'approach'; this.u = 0; yield () => this.move === 'mirror'; }

  live(dt) {
    const g = this.g, d = this.d, h = g.dragon.pos, t = this.t; let k = 5, vm = 58, tz = -8;
    if (this.mode === 'enter') { this.tx = Math.cos(t * 1.1) * 20; this.ty = 12 - t * 2 + Math.sin(t * 1.1) * 8; tz = lerp(-70, -10, smooth(0, 3, t)); if (t > 3.2) this.begin(0); }
    if (this.mode === 'stagger') { this.move = 'mirror'; this.tx = Math.sin(t * 9) * 6; this.ty = 8 + Math.cos(t * 7) * 4; tz = -16; for (const w of this.warns) w.want = 0; } else if (this.move === 'mirror' && this.mode === 'fight') { // Everything you do, the other way round.
      const q = this.phase === 2 ? 0.45 : 0.7; this.tx = -h.x * q + Math.cos(t * 0.8) * 7; this.ty = -h.y * q + 3 + Math.sin(t * 1.1) * 6; tz = -11; k = 3.4; vm = 34;
    } else if (this.move === 'rest') { // Spent. This is the moment.
      this.u += dt; const e = this.t * 1.25; this.tx = Math.cos(e) * 7; this.ty = 2 + Math.sin(e) * 5; tz = -7; k = 3; vm = 17; if (this.u > this.restT) this.move = 'mirror';
    } else if (this.move === 'aim') {
      this.u += dt; const s = Math.sign(this.d.pos.x - h.x) || 1; if (this.u < 0.55) { this.lx = h.x; this.ly = h.y; } this.tx = this.lx + s * 24; this.ty = this.ly + 4; k = 5; tz = -3; this.warn(0, smooth(0.1, 0.5, this.u), (q) => [lerp(d.pos.x, this.lx - s * 18, q), lerp(d.pos.y, this.ly - 1.5, q), 0]); d.jawT = 1;
      if (this.u > 1.05) { this.move = 'cut'; this.u = 0; this.sx = d.pos.x; this.sy = d.pos.y; this.ds = s; g.audio.cue('dive', d.pos.x / g.bx); d.fire(1.4); }
    } else if (this.move === 'cut') {
      this.u += dt; this.warns[0].want = 0; this.tx = this.lx - this.ds * 24; this.ty = this.ly - 2; tz = 0; k = 15; vm = 105; this.touch(d.pos.x, d.pos.y, d.pos.z, 2.6); if (this.u > 0.62) { this.move = 'rest'; this.u = 0; this.restT = this.phase === 2 ? 0.5 : 0.9; d.jawT = 0; }
    } else if (this.move === 'approach' || this.move === 'ring') {
      if (this.move === 'approach') { this.u += dt; if (Math.hypot(d.pos.x - this.cx - Math.cos(this.a0) * this.rr, d.pos.y - this.cy - Math.sin(this.a0) * this.rr) < 3.4 || this.u > 1.2) { this.move = 'ring'; this.a = 0; d.fire(1.2); g.audio.cue('noose'); } } else this.a += dt * this.av * Math.min(1.1, g.shotSpeed);
      const a = this.a0 + this.a + 0.3; this.tx = this.cx + Math.cos(a) * this.rr * 1.1; this.ty = this.cy + Math.sin(a) * this.rr * 1.1; tz = -2.5; k = 14; vm = 74; d.jawT = 0.6;
      this.warn(0, 0.95, (q) => { const b = this.a0 + q * TAU; return [this.cx + Math.cos(b) * this.rr, this.cy + Math.sin(b) * this.rr, 0]; });
      if (this.a > TAU * 0.97) this.shut();
    }
    if (this.mode === 'free') { const q = this.ft; this.a += dt * lerp(1.2, 1.9, smooth(0, 3, q)); const R = 10; this.tx = Math.cos(this.a) * R + h.x * 0.25; this.ty = 3 + Math.sin(this.a) * R + h.y * 0.25; tz = -7; k = 7; vm = 40; if (rnd() < 0.7) { const o = this.arc(rnd()); g.particles.put(KIND.spark, o.x, o.y, o.z, rnd.range(-3, 3), rnd.range(-2, 5), 5, rnd.range(0.6, 1.4), rnd.range(0.5, 1.2), [1.6, 1.3, 0.7], { drag: 1 }); } }
    if (this.fin) { this.tx = this.fin[0]; this.ty = this.fin[1]; tz = this.fin[2] ?? -7; k = this.fin[3] ? 9.2 : 7; vm = 60; }
    d.step(dt, this.tx, this.ty, tz, { k, vmax: vm, drift: this.fin?.[3] ? 0.7 : 7 }); d.skin(g.eye);
  }
  // The circle shuts. Anything still inside is painted over.
  shut() {
    const g = this.g, p = []; for (let i = 0; i < 64; i++) { const a = this.a0 - (i / 64) * TAU; p.push(this.cx + Math.cos(a) * this.rr, this.cy + Math.sin(a) * this.rr); }
    g.rings.draw(p, { cx: this.cx, cy: this.cy, r: this.rr }, { width: 2.1, life: 1.2 }); g.audio.cue('slam', this.cx / g.bx); g.shake = Math.max(g.shake, 0.6); this.warns[0].want = 0; this.move = 'rest'; this.u = 0; this.restT = 2.7; this.d.jawT = 0;
    for (let i = 0; i < 46; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * this.rr; g.particles.put(KIND.ink, this.cx + Math.cos(a) * r, this.cy + Math.sin(a) * r, 0, Math.cos(a) * -8, Math.sin(a) * -8, rnd.range(0, 10), rnd.range(0.4, 0.9), rnd.range(0.8, 2.6), [0, 0, 0], { drag: 2 }); }
    if (inside(p, g.dragon.pos.x, g.dragon.pos.y) && !g.dashing) g.hurt(g.dragon.pos.x, g.dragon.pos.y, 'drawn', 17);
  }
  onFree() { this.g.eclipseT = 0; this.a = Math.atan2(this.d.pos.y, this.d.pos.x); this.d.eyeCalm = 1; }
  skin() {}
}
