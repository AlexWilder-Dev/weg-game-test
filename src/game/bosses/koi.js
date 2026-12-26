// Spring. A river's worth of fish.
import * as THREE from 'three';
import { Builder } from '../../world/geo.js';
import { creatureMaterial } from '../creature.js';
import { Chain, Ribbons } from '../ribbons.js';
import { S, fuse, sculpt } from '../sculpt.js';
import { Membrane, Spine } from '../spine.js';
import { Boss, KIND, TAU, clamp, damp, lerp, rnd, smooth } from './boss.js';

const PROF = [[-26, 0.2], [-24.6, 2.3], [-21, 3.9], [-16, 5.1], [-9, 6.0], [-1, 6.15], [7, 5.0], [14, 3.4], [20, 2.0], [25, 1.35], [28, 1.2]];
const prof = (z) => { if (z <= PROF[0][0]) return PROF[0][1]; for (let i = 1; i < PROF.length; i++) if (z < PROF[i][0]) { const a = PROF[i - 1], b = PROF[i], t = (z - a[0]) / (b[0] - a[0]); return lerp(a[1], b[1], t * t * (3 - 2 * t) * 0.5 + t * 0.5); } return PROF[PROF.length - 1][1]; };
const Z0 = -26, LEN = 52, BIG = 1.4;
let GEO;
function body() {
  if (GEO) return GEO;
  const sdf = (p) => {
    const q = [Math.abs(p[0]), p[1], p[2]], z = p[2], r = prof(z), w = lerp(0.86, 0.5, smooth(4, 24, z)), h = lerp(1.0, 1.25, smooth(-20, 10, z));
    let d = Math.max((Math.hypot(q[0] / w, q[1] / h) - r) * 0.78, -(z + 25.4), z - 27);
    d = S.add(d, S.ell(q, 0, -0.5, -24.2, 2.1, 1.6, 2.0), 1.2);
    d = S.cut(d, S.ell(q, 0, -0.75, -26.4, 1.25, 0.95, 1.9), 0.5);
    d = S.add(d, S.ell(q, 2.9, 0.4, -15.6, 1.7, 3.6, 3.4), 1.0);
    d = S.add(d, S.sphere(q, 3.05, 1.35, -20.2, 1.25), 0.6);
    return S.cut(d, S.box(q, 5.0, -0.4, -11.4, 1.2, 4.2, 0.35, 0.3), 0.6);
  };
  const g = sculpt({ sdf, min: [-6.6, -8.4, -27.4], max: [6.6, 8.4, 27.8], step: 0.62, paint: (p, n) => [1, 1, 1, lerp(0.35, 0.95, smooth(-0.5, 0.6, n[1]))] });
  return (GEO = g);
}
const LOOK = {
  fhead: /* glsl */ `uniform float uCalm;
float hx(vec2 g, float r, out vec2 q){ float o = mod(r, 2.) * .5; float c = floor(g.y + o) + .5 - o; q = vec2((g.x - r - .3) / 1.18, (g.y - c) / .6); return length(q); }`,
  fbody: /* glsl */ `
  float an = atan(op.x, op.y) / 3.14159265, up = cos(an * 3.14159265), rad = length(op.xy);
  float wob = texture(tNoise, vec2(op.z * .022, an * .6)).r - .5;
  vec3 white = vec3(1.0, .965, .9), red = mix(vec3(.93, .16, .06), vec3(1., .36, .1), smoothstep(-.2, .5, wob + .1));
  float crown = smoothstep(.25, -.25, length(vec2(op.x, op.z + 18.6) * vec2(1., .82)) - 3.0 + wob * 1.2) * step(0., op.y);
  vec2 sd = vec2(an * 6.5, op.z); float pt = min(min(length((sd - vec2(-.4, -7.)) * vec2(1., .62)) - 3.0, length((sd - vec2(.8, 5.5)) * vec2(1.1, .8)) - 3.1), length((sd - vec2(-.2, 17.)) * vec2(1., .9)) - 2.5) + wob * 5.;
  float redK = max(crown, smoothstep(.25, -.25, pt) * step(-13.4, op.z));
  float sumi = smoothstep(.62, .68, texture(tNoise, vec2(op.z * .034 + .4, an * .9 + .1)).g + smoothstep(.2, 1., up) * .1) * step(-12., op.z) * step(-.3, up);
  vec3 body = mix(white, red, redK); body = mix(body, vec3(.07, .07, .1), sumi);
  vec2 g = vec2((op.z + 11.) * .82, an * 11.), q; float sk = step(-11., op.z) * smoothstep(25., 20., op.z), lod = smoothstep(1., .35, fwidth(g.x) + fwidth(an * 11.) * .5) * sk; float r0 = floor(g.x);
  float l = hx(g, r0 - 1., q), over = 1.; if (l > 1.) { over = smoothstep(1., 1.3, l); l = hx(g, r0, q); }
  float rim = smoothstep(.76, .92, l) * smoothstep(1.02, .96, l) * lod;
  body *= mix(1., .74 + .26 * over, lod); body = mix(body, mix(vec3(1., .82, .5), vec3(.9, .55, .25), redK), rim * .7);
  float gill = smoothstep(.5, .1, abs(op.z + 11.4 + op.y * op.y * .03)) * step(-.75, up); body *= 1. - gill * .4;
  base = body; float bk = smoothstep(-.55, .75, up); tone = mix(.12, .96, bk) * mix(1., .72, redK * .6); tone = max(tone, sumi); tone = mix(tone, tone * .45, rim); tone = max(tone, (1. - over) * lod * .8); gloss = .7;
  vec3 eC = vec3(sign(op.x) * 3.75, 1.45, -20.4); float ed = distance(op, eC);
  if (ed < 1.35) { base = mix(vec3(1., .75, .25), vec3(.03), smoothstep(.72, .62, ed)); base = mix(base, vec3(.05), smoothstep(1.1, 1.3, ed)); tone = ed < .7 ? 1. : .15; gloss = 1.5; emit = 0.; if (ed > .3 && ed < 1.05) { base = mix(vec3(2.6, .45, .15), base, uCalm); emit = (1. - uCalm) * step(uCalm, .5); } }`,
};

export class Koi extends Boss {
  constructor(g) { super(g, { kanji: '鯉', name: 'The Koi', sub: 'who forgot the river', line: 'The koi remembers the river.' }); this.act = 0; }
  get phases() { return 3; }
  build() {
    this.act = 0; const sp = (this.sp = new Spine(18, Z0, LEN, BIG)); this.calm = { value: 0 };
    const m = this.own(creatureMaterial({ fog: 0.55, uniforms: { ...sp.uniforms, uCalm: this.calm }, vhead: sp.vhead, vbody: 'bend(p, nn);', ...LOOK }));
    this.body = new THREE.Mesh(body(), m); this.body.frustumCulled = false; this.group.add(this.body);
    const W = [1, 0.96, 0.9], R = [0.96, 0.24, 0.08], mix = (t) => [...[0, 1, 2].map((i) => lerp(R[i], W[i], t))];
    this.tail = new Membrane(this.group, 15, 11, { fog: 0.55, rays: 3, color: (u, t) => [...mix(smooth(0.05, 0.7, t)), lerp(0.95, 0.5, t)] });
    this.dors = new Membrane(this.group, 12, 6, { fog: 0.55, rays: 2.4, color: (u, t) => [...mix(smooth(0, 0.8, t)), 0.9] });
    this.pec = [-1, 1].map(() => new Membrane(this.group, 9, 8, { fog: 0.55, rays: 2, color: (u, t) => [...mix(smooth(-0.2, 0.5, t)), lerp(0.9, 0.45, t)] }));
    this.pel = [-1, 1].map(() => new Membrane(this.group, 7, 6, { fog: 0.55, rays: 2, color: (u, t) => [...mix(smooth(-0.2, 0.5, t)), lerp(0.9, 0.45, t)] }));
    for (const x of [this.tail, this.dors, ...this.pec, ...this.pel]) this.own(x.material);
    this.barb = new Ribbons(this.group, 4, 12, { fog: 0.55, tuft: 0, color: (s, t) => [1, 0.75, 0.4, 0.9] }); this.own(this.barb.material); this.ch = [0, 1, 2, 3].map((i) => new Chain(12, i < 2 ? 11 : 6.5));
    this.fr = Spine.frame(); this.pos = new THREE.Vector3(0, -40, -150); this.a = 2.4; this.sp.place(0, -40, -150, 0, -0.6, -0.8); this.move = 'circle'; this.k = 1.4; this.u = 0; this.swim = 1.4;
  }
  rad(f) { return prof(Z0 + f * LEN) * BIG; }
  // Seals ride on the side the player can see.
  ride(f, up = 0.25) { return (n) => { const F = this.sp.at(f, this.fr), e = this.g.eye, r = this.rad(f) * 0.92; _v.set(e.x - F.p.x, e.y - F.p.y, e.z - F.p.z); _v.addScaledVector(F.t, -_v.dot(F.t)).normalize().addScaledVector(F.u, up).normalize(); n.x = F.p.x + _v.x * r; n.y = F.p.y + _v.y * r; n.z = F.p.z + _v.z * r; }; }
  layout(i) {
    if (i === 0) for (const f of [0.3, 0.5, 0.7]) this.seal({ r: 3.6, at: this.ride(f) });
    if (i === 1) for (const f of [0.18, 0.36, 0.54, 0.72]) this.seal({ r: 3.4, hp: 2, at: this.ride(f, 0.5) });
    if (i === 2) this.seal({ r: 5, hp: 4, at: (n) => { const F = this.sp.at(0.17, this.fr); n.x = F.p.x + F.u.x * 8.4; n.y = F.p.y + F.u.y * 8.4; n.z = F.p.z + F.u.z * 8.4; } });
  }
  mouth() { const p = this.sp.o[0]; return [p.x, p.y, p.z]; }
  *script(i) {
    const g = this.g, F = g.foes;
    if (i === 0) { this.move = 'circle'; yield 2.6; g.ui.say('Seals bind the guardian. Encircle them.', 5); }
    for (;;) {
      if (i < 2) {
        this.move = 'circle';
        for (let k = 0; k < (i ? 3 : 2); k++) { yield i ? 1.5 : 2.0; this.spit(i ? 5 : 3, i ? 6 : 7); }
        if (i) { yield 1.0; this.wheel(...this.mouth(), 9, 10, { sp: 22 }); if (F.alive < 4) F.group('blot', 5, 'ring', { R: 0.55, spin: 0.7, hold: 12, z: -26 }); }
        yield 1.5; const n = i ? 2 : 1; for (let k = 0; k < n; k++) { this.leap(k % 2 ? -this.dir : g.dragon.pos.x > 0 ? 1 : -1); yield () => this.move === 'circle'; }
        yield 0.4;
      } else {
        this.move = 'face'; yield 2.2;
        for (let k = 0; k < 14; k++) { const a = k * 0.62; this.aim(...this.mouth(), { ox: Math.cos(a) * (4 + k * 0.4), oy: Math.sin(a) * (4 + k * 0.4), sp: 25 }); if (k % 3 === 0) g.cue('shoot', this.pos.x); yield 0.13; }
        yield 1.2; this.spit(7, 5); yield 1.4;
        this.move = 'charge'; this.u = 0; yield () => this.move !== 'charge'; yield 0.8;
      }
    }
  }
  spit(n, w) { this.fan(...this.mouth(), n, w, { sp: 26 }); this.swim = 2.6; }
  leap(dir) { this.dir = dir; this.move = 'dive'; this.u = 0; const wy = (this.wy = -this.g.world.path.pos(this.g.s, _v).y - 3), top = clamp(this.g.dragon.pos.y + 1, -6, 9); this.arc = (u) => [dir * lerp(-46, 46, u), wy + (top - wy) * (1 - (2 * u - 1) ** 2), lerp(-9, 1.5, smooth(0, 0.5, u))]; }
  splash(x, z = -4, n = 46) {
    const g = this.g, y = this.wy ?? -30; g.audio.cue('splash', x / g.bx); g.shake = Math.max(g.shake, 0.5);
    for (let i = 0; i < n; i++) { const a = rnd() * TAU, v = rnd.range(3, 20); g.particles.put(i % 3 ? KIND.drop : KIND.ink, x + Math.cos(a) * 4, y, z + Math.sin(a) * 4, Math.cos(a) * v, rnd.range(18, 66), Math.sin(a) * v, rnd.range(0.8, 1.7), rnd.range(0.12, 0.42), this.paint > 0.3 ? [0.85, 0.97, 1] : [0.94, 0.93, 0.9], { drag: 0.35, grav: 58 }); }
  }
  live(dt) {
    const g = this.g, p = this.pos, sp = this.sp; this.swim = damp(this.swim, this.mode === 'stagger' ? 3.4 : 1.4, 1.6, dt); this.calm.value = damp(this.calm.value, this.done ? 1 : 0, 2, dt);
    if (this.mode === 'enter') { if (this.t > 0.2 && !this.sp0) { this.sp0 = 1; this.splash(10, -90, 60); } if (this.t > 2.6) this.begin(0); }
    if (this.mode === 'free') this.move = 'free'; else if (this.mode === 'stagger' && this.move !== 'circle' && this.move !== 'face') this.move = 'circle';
    if (this.move === 'circle') {
      const w = this.mode === 'stagger' ? 0.25 : this.phase === 1 ? 0.72 : 0.56; this.a += dt * w;
      const x = Math.cos(this.a) * 34, y = 5 + Math.sin(this.a * 2) * 4.5, z = -58 + Math.sin(this.a) * 21; const k = this.mode === 'enter' ? 1.2 : 1.9;
      p.x = damp(p.x, x, k, dt); p.y = damp(p.y, y, k, dt); p.z = damp(p.z, z, k, dt);
    } else if (this.move === 'dive') {
      this.u += dt / 1.25; const a = this.arc(0), q = smooth(0, 1, this.u); p.x = damp(p.x, a[0] * 0.8, 2.4, dt); p.y = damp(p.y, this.wy - 14, 2.6, dt); p.z = damp(p.z, -34, 1.5, dt); this.warn(0, q, this.arc);
      if (this.u >= 1) { this.move = 'leap'; this.u = 0; p.set(...this.arc(-0.12)); sp.place(p.x, p.y, p.z, -this.dir * 0.35, -0.9, -0.25); this.splash(this.arc(0.03)[0]); this.warns[0].want = 0; }
    } else if (this.move === 'leap') {
      this.u += dt / (this.phase ? 1.35 : 1.6); const a = this.arc(this.u); p.set(a[0], a[1], a[2]); this.swim = 0.6;
      for (const f of [0.03, 0.14, 0.26, 0.4, 0.55]) { const o = sp.at(f, this.fr).p; if (this.touch(o.x, o.y, o.z, this.rad(f) * 0.72)) break; }
      if (this.u > 0.5 && !this.rain) { this.rain = 1; for (let i = 0; i < 8; i++) { const q = (i / 7) * Math.PI; g.foes.shot(p.x, p.y, 0, Math.cos(q) * 17, Math.sin(q) * 12 - 13, 0, {}); } g.cue('shoot', p.x); }
      if (this.u > 1 && !this.out) { this.out = 1; this.splash(a[0]); }
      if (this.u > 1.42) { this.out = this.rain = 0; this.move = 'circle'; this.a = this.dir > 0 ? 0.2 : Math.PI - 0.2; p.set(this.dir * 62, this.wy - 20, -60); sp.place(p.x, p.y, p.z, this.dir * 0.4, -0.7, -0.4); }
    } else if (this.move === 'face') {
      const x = Math.sin(this.t * 0.7) * 13, y = 3 + Math.sin(this.t * 1.13) * 4; if (p.z > -20) { p.set(0, this.wy ?? -40, -130); sp.place(0, p.y, -130, 0, -0.4, -0.9); } p.x = damp(p.x, x, 1.5, dt); p.y = damp(p.y, y, 1.6, dt); p.z = damp(p.z, -44, 1.5, dt);
    } else if (this.move === 'charge') {
      if (this.u === 0) { this.tx = g.dragon.pos.x; this.ty = g.dragon.pos.y; this.sx = p.x; this.sy = p.y; this.sz = p.z; }
      this.u += dt; const q = this.u; this.warn(0, q < 0.95 ? smooth(0, 0.4, q) : 0, (t) => { const a = t * TAU; return [this.tx + Math.cos(a) * 7, this.ty + Math.sin(a) * 7, 0]; });
      if (q < 0.95) { p.z = damp(p.z, this.sz - 16, 3, dt); if (q < 0.6) { this.tx = damp(this.tx, g.dragon.pos.x, 3, dt); this.ty = damp(this.ty, g.dragon.pos.y, 3, dt); } p.x = damp(p.x, this.tx * 0.7, 3, dt); p.y = damp(p.y, this.ty * 0.7, 3, dt); this.swim = 3; } else {
        const v = (q - 0.95) * 96; p.z += (30 + v) * dt; p.x = damp(p.x, this.tx, 5, dt); p.y = damp(p.y, this.ty + (p.z > 8 ? 14 : 0), 5, dt); for (const f of [0, 0.12, 0.25, 0.4]) { const o = sp.at(f, this.fr).p; if (this.touch(o.x, o.y, o.z, 5.2)) break; }
        if (p.z > 60) { this.move = 'back'; this.u = 0; p.set(0, this.wy ?? -40, -150); sp.place(0, p.y, -150, 0, -0.4, -0.9); }
      }
    } else if (this.move === 'free') {
      // One lap round its rescuer, then up and away with the current.
      const q = this.ft; if (q < 5) { this.a += dt * lerp(0.5, 1.0, smooth(0, 2, q)); const h = g.dragon.pos; p.x = damp(p.x, h.x * 0.3 + Math.cos(this.a) * 32, 2, dt); p.y = damp(p.y, h.y * 0.3 + 4 + Math.sin(this.a * 2 + 1) * 6, 2, dt); p.z = damp(p.z, -44 + Math.sin(this.a) * 26, 2, dt); } else { p.x += Math.sin(q * 1.3) * 14 * dt; p.y += lerp(8, 34, smooth(5, 8, q)) * dt; p.z -= lerp(10, 90, smooth(5, 8, q)) * dt; }
      if (rnd() < 0.7) { const o = sp.at(rnd(), this.fr); g.particles.put(KIND.petal, o.p.x + rnd.range(-5, 5), o.p.y + rnd.range(-5, 5), o.p.z, rnd.range(-6, 6), rnd.range(-2, 8), rnd.range(0, 12), rnd.range(1, 2.4), rnd.range(0.5, 1.1), rnd() < 0.5 ? g.world.season.leafA : g.world.season.leafB, { drag: 1, grav: 3 }); }
      if (q > 11) this.group.visible = false;
    }
    if (this.move === 'back') { this.move = 'face'; }
    sp.lead(p.x, p.y, p.z); sp.settle(this.t, this.swim * 3.1 * BIG, 0.13 / BIG, 3.2 + this.swim * 1.3, 1.5);
  }
  skin(eye) {
    const t = this.t, sp = this.sp, F = this.fr;
    // Veil tail.
    { const M = this.tail, S0 = M.S, K = M.K; for (let s = 0; s < S0; s++) { const u = (s / (S0 - 1)) * 2 - 1, L = lerp(12, 26, Math.abs(u) ** 0.8), an = u * 0.95; for (let k = 0; k < K; k++) { const q = k / (K - 1), a = sp.at(1, F), w = Math.sin(t * (3.2 + this.swim * 1.3) - 6.8 - q * 2.6 + u * 0.4) * q * (2.2 + this.swim * 1.6), y = u * 1.6 + Math.sin(an) * L * q * (1 - 0.18 * q), z = Math.cos(an) * L * q; M.set(s, k, a.p.x + a.t.x * z + a.u.x * y + a.r.x * w, a.p.y + a.t.y * z + a.u.y * y + a.r.y * w - q * q * 1.4, a.p.z + a.t.z * z + a.u.z * y + a.r.z * w); } } M.commit(); }
    { const M = this.dors, S0 = M.S, K = M.K; for (let s = 0; s < S0; s++) { const u = s / (S0 - 1), f = lerp(0.36, 0.7, u), r = this.rad(f) * 1.08, H = (1 - u) ** 0.6 * 9 * smooth(-0.12, 0.12, u) + 1.8, a = sp.at(f, F); for (let k = 0; k < K; k++) { const q = k / (K - 1), y = r + H * q, z = q * q * H * 0.75, w = Math.sin(t * 3.4 - u * 3 - q * 2) * q * 1.1; M.set(s, k, a.p.x + a.u.x * y + a.t.x * z + a.r.x * w, a.p.y + a.u.y * y + a.t.y * z + a.r.y * w, a.p.z + a.u.z * y + a.t.z * z + a.r.z * w); } } M.commit(); }
    const side = (M, sd, f, L, spread, tilt, ph) => { const S0 = M.S, K = M.K, a = sp.at(f, F), r = this.rad(f); for (let s = 0; s < S0; s++) { const u = s / (S0 - 1), an = lerp(-0.25, spread, u), l = L * (1 - 0.35 * Math.abs(u - 0.35)); for (let k = 0; k < K; k++) { const q = k / (K - 1), out = r * 0.72 + Math.cos(an) * l * q, z = (u - 0.4) * 3.4 + Math.sin(an) * l * q + q * q * l * 0.32, y = -r * 0.5 + tilt * l * q + Math.sin(t * 2.6 + ph - q * 2.2) * q * 2.0 - q * q * 1.2; M.set(s, k, a.p.x + a.r.x * out * sd + a.u.x * y + a.t.x * z, a.p.y + a.r.y * out * sd + a.u.y * y + a.t.y * z, a.p.z + a.r.z * out * sd + a.u.z * y + a.t.z * z); } } M.commit(); };
    this.pec.forEach((M, i) => side(M, i ? 1 : -1, 0.31, 18, 1.15, -0.2, i)); this.pel.forEach((M, i) => side(M, i ? 1 : -1, 0.56, 10.5, 1.1, -0.45, 2 + i));
    const dt = Math.min(0.05, this.dt || 0.016), h = sp.at(0.015, F);
    this.ch.forEach((c, i) => { const s = i % 2 ? 1 : -1, x = h.p.x + h.r.x * s * 2.2 - h.u.x * 2, y = h.p.y + h.r.y * s * 2.2 - h.u.y * 2, z = h.p.z + h.r.z * s * 2.2 - h.u.z * 2; if (c.fresh || Math.hypot(c.p[0] - x, c.p[1] - y, c.p[2] - z) > 40) c.fresh = true; c.step(dt, x, y, z, [h.t.x * 40 + h.r.x * s * 30, h.t.y * 40 - 14, h.t.z * 40 + h.r.z * s * 30], t, i * 2); for (let k = 0; k < 12; k++) this.barb.set(i, k, c.p[k * 3], c.p[k * 3 + 1], c.p[k * 3 + 2], 0.34 * (1 - k / 13)); });
    this.barb.commit(eye);
  }
}
const _v = new THREE.Vector3();
export { fuse, Builder };
