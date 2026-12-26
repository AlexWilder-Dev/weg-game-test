import * as THREE from 'three';
import { TAU, clamp, damp, lerp, makeRng, smooth } from '../core/util.js';
import { BLOOMS, U } from '../render/shared.js';
import { Pipeline } from '../render/pipeline.js';
import { World } from '../world/world.js';
import { SEASONS } from '../world/seasons.js';
import { P } from '../world/materials.js';
import { Dragon } from './dragon.js';
import { RINGS } from './dragon.js';
import { Stroke, edgeDistance, inside, project } from './stroke.js';
import { Flock, Hint, KIND, Particles, Pearl, Rings } from './fx.js';
import { Foes } from './foes.js';
import { Director } from './director.js';
import { Gates } from './gates.js';
import { Finale } from './finale.js';
import { BOSSES } from './bosses/index.js';

const rnd = makeRng(31337);
export const LEN0 = 62, LEN_MIN = 30, LEN_MAX = 112;
const CRUISE = 44, TALL = 1.42; // tall screens stand further back
const RING = { r: 12.3, y: 7.4, w: 0.96, len: 71, lag: 0.17 }; // the circle she draws on the title page
const NOPE = () => {};
const STUB = new Proxy({}, { get: () => NOPE });

export class Game {
  constructor({ canvas, tier, ui, audio, input }) {
    this.tier = tier; this.ui = ui || STUB; this.audio = audio || STUB; this.input = input;
    this.splat = this.white = 0; this.pipe = new Pipeline(canvas); this.pipe.samples = tier.msaa; this.pipe.shafts = tier.shafts;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(62, 1.6, 0.6, 3600); this.cam.matrixAutoUpdate = false;
    this.world = new World(this.scene, tier);
    this.rail = new THREE.Group(); this.rail.matrixAutoUpdate = false; this.scene.add(this.rail);
    this.dragon = new Dragon(this.rail, undefined, { length: LEN0 });
    this.stroke = new Stroke();
    this.particles = new Particles(this.rail, tier.mobile ? 700 : 1500);
    this.rings = new Rings(this.rail); this.hint = new Hint(this.rail);
    this.flock = new Flock(this.rail, tier.mobile ? 60 : 130);
    this.pearl = new Pearl(this.rail);
    this.foes = new Foes(this.rail, this);
    this.gates = new Gates(this.scene, this);
    this.director = new Director(this);
    this.camL = new THREE.Vector3(0, 4, 34); this.look = new THREE.Vector3(0, 0, -50); this.eye = new THREE.Vector3();
    this.camD = 34; this.camDT = 34; this.bx = 30; this.by = 16; this.top = 17.5; this.fov = 62;
    this.blooms = U.uBloom.value.map((v) => ({ v, r: 0, to: 0, front: 0 })); this.bi = 0;
    this.s = 0; this.speed = 12; this.speedT = 12; this.clock = 0; this.time = 0; this.real = 0;
    this.px = 0; this.py = 0; this.mode = 'title'; this.boss = null; this.opts = { mercy: 1, shake: 1 };
    this.fade = 1; this.fadeT = 1; this.reveal = 0; this.kick = 0; this.shake = 0; this.roll = 0; this.stop = 0; this.ts = 1; this.bolt = 0; this.storm = 0; this.stormT = 0; this.eclipse = 0; this.eclipseT = 0;
    this.gallery = [];
    this.freshRun();
    this.title();
  }

  freshRun() { Object.assign(this, { score: 0, chain: 0, chainT: 0, flow: 0, flowFloor: 0, flowS: 0, meter: 0.6, still: 0, dashT: 0, dashCd: 0, inv: 0, bestRound: 0, bestCount: 0, freedN: 0, circles: 0, falls: 0, bestPoly: null }); this.gallery = []; }
  get playing() { return (this.mode === 'play' || this.mode === 'finale') && !this.dead; }
  get held() { return !!this.fin && this.fin.stage !== 'ask'; } // the last ring flies itself
  get dashing() { return this.dashT > 0; }
  get aggro() { return [0.62, 1, 1.35][this.opts.mercy] ?? 1; }
  get shotSpeed() { return [0.82, 1, 1.18][this.opts.mercy] ?? 1; }

  // ---------------------------------------------------------------- lifecycle
  title() {
    this.mode = 'title'; this.dead = false; this.freshRun(); this.foes.clear(); this.gates.clear(); this.flock.clear(); this.fin?.dispose(); this.fin = null; this.auto = null; this.camDT = 34; this.turning = null; this.boss?.dispose(); this.boss = null; this.prepare(0); this.clearFlood();
    this.world.quiet = 1; this.world.straight = true; this.world.path.reset(new THREE.Vector3(0, 34, 0), 0); this.s = 0; this.world.setSeason(0, 0); this.storm = this.stormT = this.eclipse = this.eclipseT = 0;
    this.speed = this.speedT = 11; this.reveal = -0.1; this.fade = this.fadeT = 1; this.camDT = 34; this.dragon.wave = 0.35; this.dragon.len = this.dragon.lenTarget = RING.len; this.ta = 2.2; this.dragon.prime((d) => { const a = this.ta - RING.lag - d / RING.r; return [Math.cos(a) * RING.r, RING.y + Math.sin(a) * RING.r, d * 0.05]; }); this.stroke.reset(); this.dragon.setU('uFade', 1);
  }
  start(act = 0) {
    this.freshRun(); this.mode = 'play'; this.dead = false; this.dragon.wave = 1; this.dragon.lenTarget = LEN0; this.speedT = CRUISE; this.px = this.dragon.pos.x; this.py = this.dragon.pos.y; this.stroke.reset();
    this.world.quiet = 0.5; this.foes.clear(); this.gates.clear();
    this.world.straight = false; if (act === 0) { this.world.reroute(this.s, this.s + 640); this.enter(0); } else this.turn(act, true);
  }
  // Build the coming guardian while the page is blank, so nothing stutters later.
  prepare(i) { if (this.next && this.next.act !== i) { this.next.dispose(); this.next = null; } if (!this.next && BOSSES[i]) { this.next = new BOSSES[i](this); this.next.group.visible = false; } this.warm = true; }
  end() { this.fin = new Finale(this); }
  normal(L) { return normal(L); }
  enter(i) { this.act = i; this.flow = this.flowFloor = 0; this.ui.card(SEASONS[i], i); this.audio.season(i); this.director.begin(i); }

  // Turn to a new sheet: blank paper, new land, ink bleeding back in.
  turn(i, quick = false) {
    this.turning = { i, t: 0, at: quick ? 0.35 : 0.8, done: false }; this.fadeT = 0; this.audio.cue('turn');
  }
  land(i) {
    this.boss?.dispose(); this.boss = null; this.prepare(i); this.foes.clear(); this.gates.clear(); this.clearFlood(); this.world.quiet = 1;
    this.stormT = this.storm = this.eclipseT = this.eclipse = 0; P.uStorm.value = P.uEclipse.value = 0;
    // Straighten the rail so every season opens on its own sun.
    const o = this.world.path.pos(this.s), S = SEASONS[i]; this.world.straight = false; this.world.season = S; this.world.index = i; this.world.path.reset(new THREE.Vector3(o.x, S.alt + 4, o.z), 0); this.s = 0;
    this.world.setSeason(i, 0); this.reveal = -0.15; this.fadeT = 1; this.speedT = CRUISE; this.dragon.lenTarget = Math.max(LEN0, this.dragon.lenTarget); this.enter(i); this.world.quiet = 0.6; this.portal = null;
  }
  clearFlood() { for (const b of this.blooms) { b.r = b.to = b.front = 0; b.v.w = 0; } U.uFront.value.fill(0); this.flow = this.flowS = 0; U.uSkyFlood.value.w = 0; }

  fell() {
    if (this.dead) return;
    this.dead = true; this.deadT = 0; this.falls++; this.chain = 0; this.fadeT = 0; this.audio.cue('fell'); this.ui.say('The stroke breaks.', 2.2); this.foes.shots.length = 0; this.dragon.jawT = 1;
    for (let i = 0; i < 70; i++) { const f = this.dragon.at(rnd() * this.dragon.len); this.particles.put(KIND.ink, f.x, f.y, f.z, rnd.range(-20, 20), rnd.range(-20, 20), rnd.range(-10, 20), rnd.range(0.6, 1.5), rnd.range(0.5, 2.2), [0, 0, 0], { drag: 1.5, grav: 14 }); }
  }
  rise() {
    this.dead = false; this.fadeT = 1; this.dragon.jawT = 0; this.inv = 3; this.dragon.len = 20; this.dragon.lenTarget = LEN0; this.meter = 0.8; this.foes.clear(); this.gates.clear(); this.stroke.reset(); this.flow = Math.max(this.flowFloor, this.flow * 0.6);
    this.ui.say('Dip the brush. Begin again.', 2.4); this.audio.cue('rise'); this.director.retry();
  }

  bullet(k, secs) { this.slowmo = k; this.slowT = secs; }

  // ---------------------------------------------------------------- frame logic
  step(real) {
    real = Math.min(real, 0.05); this.real += real; this.clock += real;
    const I = this.input; I?.poll();
    if (this.stop > 0) this.stop -= real;
    if (this.slowT > 0) this.slowT -= real; else this.slowmo = Math.min(1, (this.slowmo ?? 1) + real * 0.9);
    const wantStill = I?.still && this.playing && this.meter > 0.02 && !(this.stillLock && I.still);
    if (!I?.still) this.stillLock = false;
    this.still = damp(this.still, wantStill ? 1 : 0, 9, real);
    if (wantStill) { this.meter = Math.max(0, this.meter - real * 0.24); if (this.meter <= 0.02) { this.stillLock = true; this.audio.cue('stillOut'); } if (!this.wasStill) this.audio.cue('still'); } else this.meter = Math.min(1, this.meter + real * 0.03);
    this.wasStill = wantStill;
    const frz = this.stop > 0 ? 0.05 : 1, slow = this.slowmo ?? 1, dt = real * frz * lerp(1, 0.3, this.still) * slow, me = real * frz * lerp(1, 0.74, this.still) * lerp(1, slow, 0.5);
    this.dt = dt; this.time += dt; U.uTime.value += dt; this.particles.time.value += dt;

    // Rail.
    const push = this.dashing ? 1.75 : 1;
    this.speed = damp(this.speed, this.speedT * push, 2.2, dt); this.s += this.speed * dt;
    this.world.path.frame(this.s, this.rail.matrix); this.rail.matrixWorldNeedsUpdate = true; this.rail.updateMatrixWorld(true);

    this.steer(real, me);
    this.follow(real);
    this.circle();
    if (this.dashT > 0) { this.dashT -= real; if (rnd() < 0.8) this.wake(); } this.dashCd = Math.max(0, this.dashCd - real); this.inv = Math.max(0, this.inv - dt);
    this.foes.update(dt); this.gates.update(dt); this.boss?.update(dt); this.fin?.update(dt, real * frz * slow);
    if (this.mode === 'play' && !this.dead && !this.turning) this.director.update(dt);
    this.rings.update(real); this.flood(dt); this.weather(real);
    if (this.chainT > 0) { this.chainT -= dt; if (this.chainT <= 0 && this.chain > 1) { this.chain = 0; this.ui.chain(0); } }

    if (this.dead) { this.deadT += real; if (this.deadT > 2.1) this.rise(); }
    if (this.turning) { const T = this.turning; T.t += real; if (!T.done && T.t > T.at + 0.45) { T.done = true; this.land(T.i); this.turning = null; } }
    this.fade = damp(this.fade, this.fadeT, this.fadeT < 0.5 ? 6.5 : 2.4, real); this.reveal = Math.min(1.4, this.reveal + real * 0.42);
    this.splat = Math.max(0, (this.splat || 0) - real * 0.75); this.white = Math.max(0, (this.white || 0) - real * 0.62);
    this.audio.mood?.(this);
    if (this.dragon.lenTarget < LEN_MIN && this.playing && !this.fin) this.fell();
  }

  steer(real, me) {
    const I = this.input, d = this.dragon;
    if (this.mode === 'title') { // She draws the circle while she waits.
      const r = RING.r, a = (this.ta += real * RING.w); this.px = Math.cos(a) * r * 1.012; this.py = RING.y + Math.sin(a) * r * 1.012; d.lenTarget = RING.len;
      d.step(me, this.px, this.py, 0, { k: 9, drift: 0.62 }); this.pearl.group.position.set(Math.cos(a + 0.36) * r, RING.y + Math.sin(a + 0.36) * r, 0); return;
    }
    if (this.auto) { const t = this.auto(real); this.px = t[0]; this.py = t[1]; } else if (I) {
      if (I.mode === 'mouse') { const t = this.unproject(I.nx, I.ny); this.px = t.x; this.py = t.y; } else if (I.mode === 'touch') { const u = (2 * this.by * 1.55) / this.pipe.cssH; this.px += I.dx * u * 1.25; this.py -= I.dy * u * 1.25; } else {
        const v = 54 * (this.dashing ? 1.4 : 1); this.ix = damp(this.ix || 0, I.ax * v, 14, real); this.iy = damp(this.iy || 0, I.ay * v, 14, real); this.px += this.ix * real * lerp(1, 0.74, this.still); this.py += this.iy * real * lerp(1, 0.74, this.still);
        const dx = this.px - d.pos.x, dy = this.py - d.pos.y, l = Math.hypot(dx, dy); if (l > 15) { this.px = d.pos.x + (dx / l) * 15; this.py = d.pos.y + (dy / l) * 15; }
      }
      I.dx = I.dy = 0;
      if (I.take('dash') && this.playing) this.dash();
    }
    if (!this.held) { this.px = clamp(this.px, -this.bx, this.bx); this.py = clamp(this.py, -this.by, this.top); }
    const z = this.dashing;
    d.step(me, this.px, this.py, 0, z ? { k: 17, vmax: 170 } : { k: 9.2, vmax: 84, drift: this.held ? 0.7 : null });
    this.pearl.group.position.set(damp(this.pearl.group.position.x, this.px, 40, real), damp(this.pearl.group.position.y, this.py, 40, real), 0.6);
  }
  unproject(nx, ny) {
    _v.set(nx, ny, 0.5).unproject(this.cam).applyMatrix4(_m.copy(this.rail.matrix).invert());
    const e = this.camL, k = e.z / Math.max(0.01, e.z - _v.z); return { x: e.x + (_v.x - e.x) * k, y: e.y + (_v.y - e.y) * k };
  }

  follow(real) {
    const p = this.held ? this.fin.sun : this.dragon.pos, c = this.camL, title = this.mode === 'title', k = title ? 0 : 1;
    const asp = this.pipe.cssW / this.pipe.cssH, fit = title ? Math.max(34, 15.8 / (Math.tan((this.fov * Math.PI) / 360) * asp)) : this.camDT * (asp < 0.8 ? TALL : 1); this.camD = damp(this.camD, fit, title && this.real < 0.5 ? 60 : 1.6, real);
    c.x = damp(c.x, p.x * 0.3 * k, 4.2, real); c.y = damp(c.y, 3.6 + (p.y * 0.27 - 0.4) * k, 4.2, real); c.z = this.camD - (title ? 0 : 0);
    // Look a little way into the turn.
    this.world.path.pos(this.s + 130, _v).applyMatrix4(_m.copy(this.rail.matrix).invert());
    const lx = title ? 0 : p.x * 0.42 + _v.x * 0.3, ly = title ? 3.4 : p.y * 0.34 + clamp(_v.y, -30, 30) * 0.32 + 0.4;
    this.look.x = damp(this.look.x, lx, 3.4, real); this.look.y = damp(this.look.y, ly, 3.4, real);
    this.roll = damp(this.roll, title ? 0 : -this.dragon.vel.x * 0.0016, 3, real);
    this.shake = Math.max(0, this.shake - real * 2.2); this.kick = damp(this.kick, (this.dashing ? 9 : 0) + this.still * -7, 7, real);
    const sh = this.shake * this.shake * 1.5 * this.opts.shake, t = this.real * 31; this.eye.set(c.x + Math.sin(t * 1.1) * sh, c.y + Math.sin(t * 1.37 + 2) * sh, c.z);
    _m2.lookAt(this.eye, _w.set(this.look.x, this.look.y, -58), _u.set(Math.sin(this.roll), Math.cos(this.roll), 0)); _m2.setPosition(this.eye);
    this.cam.matrix.multiplyMatrices(this.rail.matrix, _m2); this.cam.position.setFromMatrixPosition(this.cam.matrix);
    // On the title page the picture sits to one side of the lettering.
    const wide = this.pipe.cssW > this.pipe.cssH * 1.12; this.ox = damp(this.ox ?? 0, title && wide ? 0.2 : 0, title ? 9 : 1.5, real); this.oy = damp(this.oy ?? 0, title && !wide ? 0.2 : 0, title ? 9 : 1.5, real);
    const fov = this.fov + this.kick + (this.pulseFov || 0); this.pulseFov = damp(this.pulseFov || 0, 0, 5, real);
    if (Math.abs(this.cam.fov - fov) > 0.01 || Math.abs(this.ox - (this.oxL ?? 9)) + Math.abs(this.oy - (this.oyL ?? 9)) > 1e-4) { this.cam.fov = fov; this.oxL = this.ox; this.oyL = this.oy; if (this.ox + this.oy > 1e-3) this.cam.setViewOffset(1000, 1000, -this.ox * 1000, this.oy * 1000, 1000, 1000); else this.cam.clearViewOffset(); this.cam.aspect = this.pipe.cssW / this.pipe.cssH; this.cam.updateProjectionMatrix(); }
    this.cam.updateMatrixWorld(true);
  }

  // ---------------------------------------------------------------- the circle
  circle() {
    const d = this.dragon; if (this.mode === 'title' || this.dead) { this.hint.show(0, this.real); return; }
    const L = this.stroke.update(d.c, RINGS, d.ds, d.len, this.eye, d.moved);
    for (const f of this.foes.list) f.hl = 0; if (this.boss) for (const n of this.boss.nodes) n.hl = 0;
    if (L) this.fin ? this.fin.closed(L) : this.close(L);
    const pv = this.stroke.preview;
    if (pv && this.playing) {
      const hits = this.gather(pv.poly).foes.filter((h) => h.f.type !== 'thorn'), k = 1 - pv.gap / 15; for (const h of hits) h.f.hl = k; for (const n of this.gather(pv.poly).nodes) n.hl = k;
      this.dragon.jawT = pv.gap < 7 ? 1 : 0.15; if (hits.length || pv.gap < 9) { this.hint.line(this.stroke.q[0], this.stroke.q[1], pv.tx, pv.ty); this.hint.show(k * 0.9, 1 / 60); } else this.hint.show(0, 1 / 60);
    } else { this.dragon.jawT = this.dashing ? 1 : 0; if (!this.guide) this.hint.show(0, 1 / 60); }
    if (this.guide && !pv) { const g = this.guide; if (g.f) { if (!g.f.caught && !g.f.dead) { const q = project(g.f.x, g.f.y, g.f.z, this.eye); this.hint.circle(q[0], q[1], 7.5, this.real * 1.6, 0.82); this.hint.show(0.8, 1 / 60); } else this.hint.show(0, 1 / 60); } else { this.hint.circle(g.x, g.y, g.r, this.real * 0.9, 0.9); this.hint.show(0.95, 1 / 60); } }
  }
  gather(poly) {
    const e = this.eye, foes = [], shots = [], nodes = [];
    for (const f of this.foes.list) { if (f.caught || f.g.t < 0 || f.z < -135 || f.z > 14) continue; const [x, y, k] = project(f.x, f.y, f.z, e); if (inside(poly, x, y) || edgeDistance(poly, x, y) < f.r * k * (f.type === 'thorn' ? 0 : 0.5)) foes.push({ f, x, y }); }
    for (const s of this.foes.shots) { if (s.caught || s.z < -100 || s.z > 16) continue; const [x, y] = project(s.x, s.y, s.z, e); if (inside(poly, x, y)) shots.push(s); }
    if (this.boss) for (const n of this.boss.nodes) { if (!n.alive || n.closed) continue; const [x, y, k] = project(n.x, n.y, n.z, e); if (inside(poly, x, y) || edgeDistance(poly, x, y) < n.r * k * 0.35) nodes.push(n); }
    return { foes, shots, nodes };
  }

  close(L) {
    const hit = this.gather(L.poly), pct = Math.round(L.round * 100), thorns = hit.foes.filter((h) => h.f.type === 'thorn');
    this.circles++; this.dragon.fire(1.2);
    if (thorns.length && this.playing) { // the line snaps
      this.rings.draw(L.poly, L, { width: 0.7, life: 0.5 }); for (const t of thorns) t.f.hit = 1; this.chain = 0; this.flow = Math.max(this.flowFloor, this.flow - 0.05); this.audio.cue('snap'); this.shake = 0.5; this.ui.pop(this.screen(L.cx, L.cy), 'Broken', 'bad'); this.ui.chain(0); return;
    }
    const caught = [], struck = [];
    for (const h of hit.foes) { const f = h.f; f.hp--; if (f.hp <= 0) caught.push(f); else { f.hit = 1; struck.push(f); } }
    const nodes = hit.nodes, n = caught.length, total = n + nodes.length + struck.length, bul = hit.shots.filter((s) => s.kind === 0);
    const perfect = pct >= 94, value = total + bul.length * 0.25;
    this.rings.draw(L.poly, L, { gold: perfect ? 1 : value ? 0.0 : 0, width: value ? 1.15 : 0.6, life: value ? (perfect ? 1.7 : 1.25) : 0.6 });
    if (!value) { this.audio.cue('circle', 0.35); return; }

    const step = this.audio.grid?.() || { t0: this.clock + 0.06, d: 0.11 }, d = n > 7 ? step.d / 2 : step.d;
    // Release order sweeps round the ring so the notes spiral.
    caught.sort((a, b) => Math.atan2(a.y - L.cy, a.x - L.cx) - Math.atan2(b.y - L.cy, b.x - L.cx));
    caught.forEach((f, i) => { f.caught = { x: L.cx, y: L.cy, at: step.t0 + i * d, i, n, L }; }); hit.shots.forEach((s, i) => { s.caught = { at: step.t0 + i * 0.03 }; });
    const base = caught.reduce((a, f) => a + f.T.score, 0) + struck.length + nodes.length * 4;
    this.chain++; this.chainT = 7; const quality = lerp(0.6, 1.6, smooth(0.55, 0.96, L.round)) * (perfect ? 1.4 : 1), pts = Math.round(((base * (1 + total) * 25 * quality) * (1 + Math.min(this.chain - 1, 12) * 0.12) + bul.length * 20) / 10) * 10;
    this.score += pts; this.freedN += n;
    if (total) { if (pct > this.bestRound) { this.bestRound = pct; this.bestPoly = normal(L); } this.gallery.push({ p: normal(L), k: pct, n: total, a: this.act }); if (this.gallery.length > 160) this.gallery.splice(1, 1); this.bestCount = Math.max(this.bestCount, total); }
    this.flow = Math.min(1, this.flow + (0.028 + 0.03 * total) * lerp(0.7, 1.25, L.round) + bul.length * 0.004); this.meter = Math.min(1, this.meter + 0.05 * total + 0.01 * bul.length + (perfect ? 0.12 : 0));
    this.dragon.lenTarget = Math.min(LEN_MAX, this.dragon.lenTarget + n * 0.95 + nodes.length * 1.2 + (perfect ? 3 : 0));
    this.pour(L.cx, L.cy, -18, 46 + 26 * total * (0.6 + L.round * 0.6) + (perfect ? 130 : 0));
    this.stop = Math.min(0.13, 0.03 + total * 0.008 + (perfect ? 0.05 : 0)); this.pulseFov = -(2 + Math.min(5, total)); this.shake = Math.max(this.shake, 0.18 + total * 0.03);
    this.audio.cue('circle', 1, { n: total, perfect }); this.ui.pop(this.screen(L.cx, L.cy), pct, perfect ? 'perfect' : pct >= 85 ? 'fine' : '', total, pts); this.ui.score(this.score); this.ui.chain(this.chain);
    const gold = perfect ? 26 : 10; for (let i = 0; i < gold; i++) { const a = rnd() * TAU; this.particles.put(KIND.spark, L.cx + Math.cos(a) * L.r, L.cy + Math.sin(a) * L.r, 0, Math.cos(a) * rnd.range(4, 22), Math.sin(a) * rnd.range(4, 22), rnd.range(-10, 6), rnd.range(0.4, 1.1), rnd.range(0.35, 0.9), [1.3, 0.9, 0.35], { drag: 2 }); }
    for (const nd of nodes) this.boss.wound(nd, L, perfect);
    this.director.onCircle?.(L, total);
  }

  freed(f) { // one spirit remembers what it was
    const c = f.caught, S = this.world.season, A = S.leafA, B = S.leafB, big = f.T.score > 2;
    for (let i = 0; i < (big ? 34 : 17); i++) { const a = rnd() * TAU, v = rnd.range(5, big ? 34 : 24), t = rnd(); this.particles.put(KIND.petal, f.x, f.y, f.z, Math.cos(a) * v, Math.sin(a) * v + 3, rnd.range(-6, 16), rnd.range(0.9, 2.1), rnd.range(0.35, 0.8), [lerp(A[0], B[0], t) * 1.1, lerp(A[1], B[1], t) * 1.1, lerp(A[2], B[2], t) * 1.1], { spin: rnd.range(-5, 5), drag: 1.7, grav: 5 }); }
    for (let i = 0; i < 7; i++) { const a = rnd() * TAU, v = rnd.range(8, 30); this.particles.put(KIND.spark, f.x, f.y, f.z, Math.cos(a) * v, Math.sin(a) * v, rnd.range(-4, 14), rnd.range(0.25, 0.6), rnd.range(0.5, 1.4), [1.5, 1.0, 0.4], { drag: 3 }); }
    this.particles.put(KIND.spark, f.x, f.y, f.z, 0, 0, 0, 0.35, f.r * 3.4, [1.5, 1.2, 0.7]);
    const pal = [A, B, [1, 0.74, 0.26], [0.98, 0.95, 0.88], [0.2, 0.5, 0.72], [0.9, 0.2, 0.13]]; for (let i = 0; i < (big ? 3 : 1); i++) this.flock.add(f.x, f.y, f.z, pal[Math.floor(rnd() * pal.length)]);
    if (big) this.foes.drop(f.x, f.y, f.z, 3);
    this.audio.note(c.i, c.n, f.x / this.bx, big);
  }
  freedShot(s) { this.particles.put(KIND.spark, s.x, s.y, s.z, 0, 0, 0, 0.3, 1.6, [1.5, 1, 0.4]); if (s.kind === 0) { for (let i = 0; i < 3; i++) this.particles.put(KIND.petal, s.x, s.y, s.z, rnd.range(-9, 9), rnd.range(-9, 9), 3, 0.9, 0.4, this.world.season.leafB, { drag: 2 }); if (rnd() < 0.3) this.foes.drop(s.x, s.y, s.z, 1); } else this.drink(s); }
  drink(s) { this.dragon.lenTarget = Math.min(LEN_MAX, this.dragon.lenTarget + 0.8); this.meter = Math.min(1, this.meter + 0.02); this.score += 20; this.dragon.fire(0.7); this.audio.cue('drop'); this.particles.put(KIND.spark, s.x, s.y, s.z, 0, 0, 0, 0.25, 1.8, [1.6, 1.1, 0.4]); }
  struck(f) { this.score += 40; this.audio.cue('crack', f.x / this.bx); this.stop = 0.04; this.shake = Math.max(this.shake, 0.35); for (let i = 0; i < 16; i++) this.particles.put(KIND.ink, f.x, f.y, f.z, rnd.range(-22, 22), rnd.range(-22, 22), rnd.range(-5, 20), rnd.range(0.4, 0.9), rnd.range(0.4, 1.3), [0, 0, 0], { drag: 2, grav: 12 }); if (rnd() < 0.5) this.foes.drop(f.x, f.y, f.z, 1); }
  struckShot(s) { this.score += 10; this.meter = Math.min(1, this.meter + 0.01); this.audio.cue('drop'); for (let i = 0; i < 4; i++) this.particles.put(KIND.spark, s.x, s.y, s.z, rnd.range(-14, 14), rnd.range(-14, 14), 2, 0.35, 0.8, [1.5, 0.8, 0.3], { drag: 2 }); }

  dash() {
    if (this.dashCd > 0) return; this.dashT = 0.3; this.dashCd = 0.62; this.inv = Math.max(this.inv, 0.42); this.audio.cue('dash'); this.dragon.fire(0.8);
    const d = this.dragon.pos, dx = this.px - d.x, dy = this.py - d.y, l = Math.hypot(dx, dy); if (l < 9 && l > 0.5) { this.px += (dx / l) * 6; this.py += (dy / l) * 6; }
  }
  wake() { const f = this.dragon.at(rnd() * 14); for (let i = 0; i < 2; i++) this.particles.put(KIND.spark, f.x + rnd.range(-1, 1), f.y + rnd.range(-1, 1), f.z, rnd.range(-4, 4), rnd.range(-4, 4), rnd.range(6, 24), rnd.range(0.25, 0.6), rnd.range(0.5, 1.2), [1.5, 0.62, 0.18], { drag: 1 }); }

  hurt(x, y, by, dmg = 13) {
    if (this.inv > 0 || !this.playing || this.fin) return false;
    const k = [0.55, 1, 1.35][this.opts.mercy] ?? 1; this.inv = 1.7; this.dragon.lenTarget -= dmg * k; this.flow = Math.max(this.flowFloor, this.flow - 0.13); this.chain = 0; this.splat = 1; this.shake = 1; this.stop = 0.07;
    this.audio.cue('hurt'); this.flock.scatter(0.55); this.ui.chain(0); this.dragon.fire(-1.1);
    const p = this.dragon.pos; for (let i = 0; i < 26; i++) this.particles.put(KIND.ink, p.x, p.y, p.z, rnd.range(-28, 28), rnd.range(-24, 28), rnd.range(-6, 24), rnd.range(0.5, 1.2), rnd.range(0.5, 1.9), [0, 0, 0], { drag: 1.8, grav: 16 });
    return true;
  }

  // ---------------------------------------------------------------- colour
  pour(x, y, z, r) { // colour spreads from a point in rail space
    const b = this.blooms[this.bi]; this.bi = (this.bi + 1) % BLOOMS; _v.set(x, y - 6, z - 40).applyMatrix4(this.rail.matrix); b.v.set(_v.x, _v.y, _v.z, 1); b.r = 6; b.to = r; b.front = 1;
    if (this.flowS < 0.25) { _v.sub(this.cam.position).normalize(); U.uSkyFlood.value.x = _v.x; U.uSkyFlood.value.y = Math.max(0.05, _v.y); U.uSkyFlood.value.z = _v.z; }
  }
  flood(dt) {
    for (let i = 0; i < BLOOMS; i++) { const b = this.blooms[i]; if (b.to <= 0) continue; b.r = damp(b.r, b.to, 1.5, dt); b.v.w = b.r; b.front = Math.max(0, b.front - dt * 0.75); U.uFront.value[i] = b.front * b.front; }
    if (this.playing && !this.boss?.done && !this.fin) this.flow = Math.max(this.flowFloor, this.flow - dt * 0.0085);
    this.flowS = damp(this.flowS, this.flow, 1.3, dt); U.uFlow.value = this.flowS * 1.18; U.uSkyFlood.value.w = damp(U.uSkyFlood.value.w, this.flowS < 0.02 ? 0 : 0.1 + this.flowS * 1.08, 1.2, dt);
  }
  weather(real) {
    this.bolt = Math.max(0, this.bolt - real * 3.2); this.storm = damp(this.storm, this.stormT, 0.7, real); this.eclipse = damp(this.eclipse, this.eclipseT, 0.6, real);
    P.uStorm.value = this.storm; P.uBolt.value = this.bolt * (0.6 + 0.4 * Math.sin(this.real * 70)); P.uEclipse.value = this.eclipse;
  }

  screen(x, y, z = 0) { _v.set(x, y, z).applyMatrix4(this.rail.matrix).project(this.cam); return [(_v.x * 0.5 + 0.5) * this.pipe.cssW, (0.5 - _v.y * 0.5) * this.pipe.cssH]; }
  cue(k, x = 0) { this.audio.cue(k, x / this.bx); }

  // ---------------------------------------------------------------- picture
  resize(w, h, ratio) {
    this.pipe.setSize(w, h, ratio); const a = w / h; this.cam.aspect = a; this.fov = a < 0.8 ? 74 : a < 1.25 ? 68 : 62; this.cam.fov = this.fov; this.cam.updateProjectionMatrix();
    const D = 34 * (a < 0.8 ? TALL : 1), hh = Math.tan((this.fov * Math.PI) / 360) * D; this.by = Math.min(17, hh * 0.8); this.bx = Math.min(33, hh * a * 0.9); this.top = a < 0.8 ? Math.min(24, hh * 0.66) : this.by + 1.5;
  }
  draw(real) {
    const f = this.pipe.fx, S = SEASONS[this.world.index];
    this.world.update(this.s, this.dt || 0, this.cam.position);
    this.dragon.skin(this.eye); this.flock.update(this.dt || 0, this.dragon, this.time); this.foes.draw(); this.boss?.draw(this.eye); this.fin?.draw(this.eye); if (this.warm) { this.warm = false; this.pipe.renderer.compile(this.scene, this.cam); } this.gates.draw(); this.particles.flush();
    const vis = this.inv > 0 && !this.dashing && this.inv < 1.65 ? 0.62 + 0.38 * Math.sin(this.real * 34) : 1; this.dragon.setU('uFade', this.dead ? Math.max(0, 1 - this.deadT * 1.1) : vis); this.dragon.setU('uHurt', Math.max(0, this.inv - 1.45) * 2.4);
    this.hint.u.uS.value = this.pipe.h / 720; this.pearl.u.uMeter.value = this.meter; this.pearl.u.uStill.value = this.still; this.pearl.u.uK.value = damp(this.pearl.u.uK.value, this.dead ? 0 : 1, 6, real);
    U.uReveal.value = clamp(this.reveal, 0, 1.4);
    f.splat = this.splat * 0.72; f.fadeIn = this.fade; f.still = this.still; f.rush = damp(f.rush, this.dashing ? 1 : (this.speed - 60) * 0.012 > 0 ? (this.speed - 60) * 0.012 : 0, 8, real);
    f.shaftK = this.flowS * (S.night ? 0.25 : 0.55); f.bloomK = S.night ? 0.95 : 0.78; f.flash = Math.max(Math.max(0, this.bolt - 0.72) * 0.5, this.white * this.white); f.gray = this.dead ? 0.6 : 0; f.vig = lerp(0.5, 0.85, this.still);
    this.pipe.render(this.scene, this.cam);
  }
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
// Unit-size copy of a stroke, kept for the painting at the end.
function normal(L) { const o = [], n = L.poly.length / 2, st = Math.max(1, Math.floor(n / 44)); for (let i = 0; i < n; i += st) o.push(+((L.poly[i * 2] - L.cx) / L.r).toFixed(3), +((L.poly[i * 2 + 1] - L.cy) / L.r).toFixed(3)); return o; }
export { CRUISE };
