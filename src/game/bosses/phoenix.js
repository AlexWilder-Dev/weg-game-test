// Summer. The storm is only a bird that cannot find its fire.
import * as THREE from 'three';
import { Builder } from '../../world/geo.js';
import { creatureMaterial } from '../creature.js';
import { Ribbons } from '../ribbons.js';
import { S, fuse, sculpt } from '../sculpt.js';
import { preserveDepth, mat } from '../../render/shared.js';
import { Boss, KIND, TAU, clamp, damp, lerp, rnd, smooth } from './boss.js';

const RED = [0.86, 0.1, 0.06], FIRE = [1.0, 0.42, 0.08], GOLD = [1.0, 0.78, 0.28], TEAL = [0.05, 0.55, 0.6], NAVY = [0.08, 0.14, 0.4], mix = (a, b, t) => [0, 1, 2].map((i) => lerp(a[i], b[i], t));
function bodyGeo() {
  const neck = [[0, 2.4, 0.6], [0, 5.2, 0.2], [0, 7.8, 0.9], [0, 9.6, 2.6]];
  const sdf = (p) => {
    const q = [Math.abs(p[0]), p[1], p[2]]; let d = S.ell(q, 0, -0.4, 0, 2.7, 4.0, 2.8);
    d = S.add(d, S.cap(q, neck[0], neck[1], 2.1, 1.5), 1.2); d = S.add(d, S.cap(q, neck[1], neck[2], 1.5, 1.15), 0.7); d = S.add(d, S.cap(q, neck[2], neck[3], 1.15, 1.05), 0.6);
    d = S.add(d, S.ell(q, 0, 10.0, 3.3, 1.15, 1.2, 1.6), 0.6); d = S.add(d, S.ell(q, 0.55, 10.5, 3.7, 0.55, 0.4, 0.9), 0.3);
    d = S.add(d, S.cap(q, [0, 9.95, 4.4], [0, 9.55, 6.3], 0.6, 0.16), 0.25); d = S.add(d, S.cap(q, [0, 9.55, 6.3], [0, 8.95, 6.75], 0.16, 0.04), 0.2);
    d = S.add(d, S.cap(q, [0, -3.4, -0.4], [0, -6.6, -1.6], 1.6, 0.5), 1.0); return S.add(d, S.ell(q, 2.2, 1.7, -0.4, 1.4, 1.6, 1.5), 1.0);
  };
  const paint = (p) => { const bk = smooth(4.5, 5.0, p[2]) * smooth(8.6, 9, p[1]); let c = mix(RED, FIRE, smooth(-4, 3, p[1])); c = mix(c, TEAL, smooth(4.2, 6.4, p[1]) * smooth(9.2, 7.6, p[1]) * 0.85); c = mix(c, GOLD, smooth(1.2, -1.6, p[1]) * smooth(-0.4, 2, p[2]) * 0.8); c = mix(c, [1, 0.72, 0.2], bk); return [...c, bk ? 0.3 : 0.88]; };
  const skin = sculpt({ sdf, paint, min: [-4.4, -7.8, -4], max: [4.4, 12.4, 7.4], step: 0.36 }), b = new Builder();
  for (const x of [-1, 1]) {
    b.at(x * 0.98, 10.25, 3.95).add(new THREE.SphereGeometry(0.34, 10, 8), [2.6, 0.9, 0.2], 0.2).pop(); b.at(x * 1.14, 10.28, 4.12).add(new THREE.SphereGeometry(0.17, 8, 6), [0.02, 0.02, 0.02], 1).pop();
    b.tube([[x * 0.35, 9.3, 4.5], [x * 0.5, 8.5, 4.8], [x * 0.35, 7.8, 4.5]], [0.12, 0.42, 0.05], [0.9, 0.08, 0.08], 0.8, 6);
    // Talons tucked under the belly.
    b.tube([[x * 1.2, -2.8, 1.2], [x * 1.5, -5.0, 1.0], [x * 1.4, -6.4, 2.2]], [0.8, 0.45, 0.3], GOLD, 0.7, 7);
    for (const a of [-0.7, 0, 0.7]) b.tube([[x * 1.4, -6.3, 2.2], [x * 1.4 + Math.sin(a) * 1.1, -6.9, 3.4], [x * 1.4 + Math.sin(a) * 1.5, -8.1, 3.9]], [0.3, 0.24, 0.03], GOLD, 0.6, 5);
  }
  return fuse([skin, b.build()]);
}
let GEO;

// Flat blades placed by the CPU, shaped and barbed in the shader.
class Feathers {
  constructor(parent, cap) {
    const g = new THREE.InstancedBufferGeometry(), P = [], N = [], I = [], C = [], K = 9; for (let k = 0; k < K; k++) for (const e of [-1, 0, 1]) { P.push(e, k / (K - 1), 0); N.push(0, 0, 1); C.push(1, 1, 1, 0.9); }
    for (let k = 0; k < K - 1; k++) for (let e = 0; e < 2; e++) { const a = k * 3 + e; I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
    this.at = ['fA', 'fB', 'fC', 'fD'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); this.cap = cap; this.n = 0;
    this.material = creatureMaterial({ side: THREE.DoubleSide, fog: 0.5, vhead: 'in vec4 fA, fB, fC, fD; out vec4 ft; out vec3 fc;',
      vbody: `vec3 D = normalize(fB.xyz), M = normalize(fC.xyz - D * dot(fC.xyz, D)), X = cross(D, M); float y = p.y, bow = y * y;
        float w = sin(min(1., y * .86 + .16) * 3.14159) * .5 + .5 * smoothstep(0., .5, y); vec3 q = fA.xyz + D * y * fA.w + X * p.x * fB.w * w + M * (abs(p.x) * -.22 * fB.w - bow * fA.w * .1) - X * bow * fC.w * fA.w;
        ft = vec4(p.x, y, fD.w, fA.w); fc = fD.rgb; nn = normalize(M + X * p.x * .5); op = vec3(p.x * 2., y * fA.w * .5, fD.w * 20.); p = q;`,
      fhead: 'in vec4 ft; in vec3 fc;',
      fbody: `float ex = abs(ft.x), tip = length(vec2(ft.x, max(0., ft.y - .8) * 5.)); float barb = texture(tNoise, vec2(ex * .5 - ft.y * .9 + ft.z, ft.y * .15 + ex * .35 + ft.z * 3.)).b;
        if (tip > 1. - (barb - .3) * .55 * smoothstep(.1, .8, ft.y)) discard;
        vec3 b0 = fc; base = mix(b0 * .72, b0, smoothstep(.0, .5, ft.y)); base = mix(base, vec3(1., .74, .24), smoothstep(.78, .95, ft.y + ex * .12)); base *= .72 + barb * .55; float rac = smoothstep(.09, .04, ex) * smoothstep(1., .85, ft.y); base = mix(base, vec3(1., .86, .5), rac * .8);
        tone = sat(.45 + barb * .75 + smoothstep(.75, 1., ft.y) * .3) * (1. - rac * .6); gloss = .22;` });
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  put(p, len, d, w, n, bend, col, seed) { if (this.n >= this.cap) return; const o = this.n++ * 4, [a, b, c, e] = this.at.map((x) => x.array); a[o] = p[0]; a[o + 1] = p[1]; a[o + 2] = p[2]; a[o + 3] = len; b[o] = d[0]; b[o + 1] = d[1]; b[o + 2] = d[2]; b[o + 3] = w; c[o] = n[0]; c[o + 1] = n[1]; c[o + 2] = n[2]; c[o + 3] = bend; e[o] = col[0]; e[o + 1] = col[1]; e[o + 2] = col[2]; e[o + 3] = seed; }
  end() { this.mesh.geometry.instanceCount = this.n; for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
}

// A bolt from sky to water on the dragon's plane.
export class Bolts {
  constructor(parent, n = 5) {
    this.list = Array.from({ length: n }, () => {
      const K = 34, g = new THREE.BufferGeometry(), uv = [], idx = []; for (let i = 0; i < K; i++) { uv.push(i / (K - 1), -1, i / (K - 1), 1); if (i < K - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(K * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const u = { uK: { value: 0 } };
      const m = preserveDepth(mat({ uniforms: u, side: THREE.DoubleSide, depthTest: false, vert: 'out vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', frag: 'in vec2 q; uniform float uK; void main(){ float r = abs(q.y); float core = smoothstep(.24, .12, r), halo = exp(-r * r * 5.); vec3 c = mix(vec3(.35, .75, 1.6), vec3(2.4, 2.4, 2.1), core); float a = max(core, halo * .55) * uK; if (a < .01) discard; outColor = vec4(c, a); }' }));
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 31; mesh.visible = false; parent.add(mesh); return { mesh, g, u, K, t: 0 };
    }); this.i = 0;
  }
  strike(x, y0 = 40, y1 = -34, z = 0) { const B = this.list[this.i++ % this.list.length], P = B.g.attributes.position.array; for (let i = 0; i < B.K; i++) { const t = i / (B.K - 1), j = i && i < B.K - 1 ? rnd.range(-1.5, 1.5) * (1 + Math.sin(i * 1.9)) : 0, w = 2.1 * (1 - 0.3 * t); P.set([x + j - w, lerp(y0, y1, t), z, x + j + w, lerp(y0, y1, t), z], i * 6); } B.g.attributes.position.needsUpdate = true; B.t = 1; }
  update(dt) { for (const B of this.list) { B.t = Math.max(0, B.t - dt * 2.9); B.mesh.visible = B.t > 0; B.u.uK.value = B.t * (0.7 + 0.3 * Math.sin(B.t * 60)); } }
  dispose() { for (const B of this.list) { B.mesh.parent?.remove(B.mesh); B.g.dispose(); } }
}

export class Phoenix extends Boss {
  constructor(g) { super(g, { kanji: '鳳', name: 'The Phoenix', sub: 'who swallowed the storm', line: 'The phoenix remembers the sun.' }); }
  get phases() { return 3; }
  build() {
    this.act = 1; this.root = new THREE.Group(); this.group.add(this.root); this.pos = new THREE.Vector3(0, 60, -210); this.goal = new THREE.Vector3(0, 9, -62); this.k = 1.3; this.yaw = 0; this.bank = 0; this.beat = 0; this.rate = 3.0; this.K = 1.25; this.open = 0.35;
    const m = this.own(creatureMaterial({ fog: 0.5, fbody: `vec2 g = vec2(op.y * .95, atan(op.x, op.z + .5) * 2.6); float r0 = floor(g.x), o = mod(r0, 2.) * .5; vec2 q = vec2(fract(g.x), fract(g.y + o) - .5); float sc = length(vec2(1. - q.x, q.y * 1.5)); float sk = step(emit, .01) * step(op.z, 4.4) * step(-5., op.y); float rim = smoothstep(.12, .0, abs(sc - .82)) * sk; base = mix(base, vec3(1., .8, .35), rim * .6); base *= 1. - .3 * smoothstep(.7, 1.1, sc) * sk; tone = sat(tone - rim * .45); gloss = .4;` }));
    this.body = new THREE.Mesh((GEO ||= bodyGeo()), m); this.body.frustumCulled = false; this.root.add(this.body);
    this.fe = new Feathers(this.root, 150); this.own(this.fe.material);
    this.N = 11; this.Q = 24;
    const pl = creatureMaterial({ side: THREE.DoubleSide, fog: 0.5, vhead: 'in vec4 rib; out vec4 rb;', vbody: 'rb = rib;', fhead: 'in vec4 rb;', fbody: `float e = abs(rb.y), barb = texture(tNoise, vec2(e * .55 - rb.x * 3.2 + rb.z, rb.x * .8 + e * .3)).b; float fine = texture(tNoise, vec2(e * .9 - rb.x * 9. + rb.z, rb.x * 2.6 + e * .4)).b; float sh = .09 + smoothstep(.34, .62, fine) * mix(.3, .8, smoothstep(.0, .5, rb.x)); vec2 ec = vec2((rb.x - .86) * 7.4, rb.y); float ed = length(ec); if (ed > 1.02 - (barb - .35) * .5 && (rb.x > .8 || e > sh)) discard;
      base = mix(vec3(.86, .12, .05), vec3(1., .62, .14), rb.x); base = mix(base, vec3(.05, .5, .5), smoothstep(1.05, .8, ed)); base = mix(base, vec3(1., .8, .25), smoothstep(.62, .52, ed)); base = mix(base, vec3(.08, .12, .45), smoothstep(.42, .34, ed)); base *= .75 + barb * .5; tone = sat(.5 + barb * .6); tone = mix(tone, .1, smoothstep(.62, .52, ed)); tone = mix(tone, 1., smoothstep(.42, .34, ed)); gloss = .2;` });
    this.plume = new Ribbons(this.root, this.N + 5, this.Q, { material: this.own(pl), color: () => [1, 1, 1, 0.9] }); this.bolts = new Bolts(this.g.rail); this.wr = [new THREE.Vector3(), new THREE.Vector3()]; this.tl = [0, 1, 2].map(() => new THREE.Vector3()); this.mark = [0, 0, 0];
  }
  onWorld(x, y, z, o) { o.x = _v.set(x, y, z).applyMatrix4(this.root.matrix).x; o.y = _v.y; o.z = _v.z; }
  layout(i) {
    const w = (s) => (n) => this.onWorld(this.wr[s].x, this.wr[s].y, this.wr[s].z + 1.5, n), t = (k) => (n) => this.onWorld(this.tl[k].x, this.tl[k].y, this.tl[k].z + 1, n);
    if (i === 0) { this.seal({ r: 3.7, hp: 2, at: w(0) }); this.seal({ r: 3.7, hp: 2, at: w(1) }); }
    if (i === 1) { this.seal({ r: 3.5, hp: 2, at: w(0) }); this.seal({ r: 3.5, hp: 2, at: w(1) }); this.seal({ r: 3.5, hp: 2, at: t(1) }); this.seal({ r: 3.3, hp: 1, at: (n) => this.onWorld(0, 13.6, 2.4, n) }); }
    if (i === 2) this.seal({ r: 4.9, hp: 5, at: (n) => this.onWorld(0, 0.4, 4.6, n) });
  }
  *script(i) {
    const g = this.g, F = g.foes; g.stormT = 0.75 + i * 0.12; g.world.drift.setRain(true); this.move = 'hover'; yield 2.2;
    for (;;) {
      this.goal.set(rnd.range(-13, 13), rnd.range(7, 13), i === 2 ? -52 : -62);
      if (i < 2) { for (let k = 0; k < 2 + i; k++) { yield 1.25; this.rate = 7; yield 0.35; this.volley(i ? 7 : 5, i ? 5.5 : 7); this.rate = 3; } }
      if (i === 0) { yield 1.2; yield* this.storm(3, 0.55); if (this.pt < 14) g.ui.say('Lightning marks its place first.', 4); }
      if (i === 1) { yield 0.8; yield* this.storm(4, 0.32); yield 0.8; yield* this.swoop(rnd.sign()); if (F.alive < 3) F.group('fox', 5, 'conga', { dir: rnd.sign(), R: 0.4, freq: 3.4, gap: 0.2 }); }
      if (i === 2) {
        this.rate = 6; for (let k = 0; k < 24; k++) { const a = k * 0.55, c = this.pos; this.aim(c.x, c.y, c.z + 8, { ox: Math.cos(a) * 11, oy: Math.sin(a) * 9, sp: 25 }); if (k % 2) this.aim(c.x, c.y, c.z + 8, { ox: Math.cos(a + 3.14) * 5, oy: Math.sin(a + 3.14) * 5, sp: 25 }); if (k % 4 === 0) g.cue('shoot', c.x); yield 0.12; }
        this.rate = 3; yield 1; yield* this.storm(6, 0.24); yield 0.9; yield* this.swoop(rnd.sign()); yield 0.5; yield* this.swoop(rnd.sign());
      }
      yield 0.8;
    }
  }
  volley(n, w) { const c = this.pos, a = this.g.dragon.pos; for (let k = 0; k < n; k++) { const u = k - (n - 1) / 2, s = this.wr[k % 2]; this.onWorld(s.x, s.y, s.z, _w); this.aim(_w.x, _w.y, _w.z, { ox: u * w, oy: Math.abs(u) * -1.2, sp: 29 }); } this.g.cue('shoot', c.x + a.x * 0); }
  *storm(n, gap) { const g = this.g; for (let k = 0; k < n; k++) { const x = clamp(k % 2 ? rnd.range(-g.bx, g.bx) * 0.9 : g.dragon.pos.x + g.dragon.vel.x * 0.25, -g.bx, g.bx), i = k % 3; this.mark[i] = { x, t: 0 }; yield gap; } yield 1.0; }
  *swoop(d) { this.dir = d; this.move = 'wind'; this.u = 0; this.hy = clamp(this.g.dragon.pos.y, -9, 9); yield () => this.move === 'hover'; }
  live(dt) {
    const g = this.g, p = this.pos; if (this.mode === 'enter') { if (this.t < 0.1) { g.bolt = 1; g.audio.cue('thunder'); g.stormT = 0.8; } this.open = damp(this.open, 1, 1.4, dt); if (this.t > 3) this.begin(0); }
    if (this.mode === 'stagger') { this.move = 'hover'; this.goal.y = 3; this.rate = 6; this.mark = [0, 0, 0]; }
    this.mark.forEach((m, i) => { if (!m) return; m.t += dt; if (m.t < 0.95) this.warn(i, smooth(0, 0.2, m.t) * (m.t > 0.7 ? 0.5 + 0.5 * Math.sin(m.t * 70) : 0.8), (t) => [m.x, lerp(g.by + 6, -g.by - 6, t), 0]); else { this.warns[i].want = 0; this.mark[i] = 0; this.bolts.strike(m.x); g.bolt = 1; g.shake = Math.max(g.shake, 0.55); g.audio.cue('bolt', m.x / g.bx); if (!this.done && !g.dashing && Math.abs(g.dragon.pos.x - m.x) < 2.7) g.hurt(m.x, 0, 'bolt'); for (let k = 0; k < 16; k++) g.particles.put(KIND.spark, m.x, rnd.range(-g.by, g.by), 0, rnd.range(-24, 24), rnd.range(-20, 20), rnd.range(-5, 20), rnd.range(0.2, 0.6), rnd.range(0.5, 1.2), [0.7, 1.1, 1.8], { drag: 2 }); } });
    this.bolts.update(dt);
    if (this.move === 'wind') { this.u += dt; p.x = damp(p.x, -this.dir * 62, 2.6, dt); p.y = damp(p.y, this.hy + 6, 2.6, dt); p.z = damp(p.z, -40, 2.2, dt); this.warn(0, smooth(0.2, 0.7, this.u), (t) => [lerp(-g.bx - 4, g.bx + 4, t), this.hy + Math.sin(t * 40) * 0.25, 0]); if (this.u > 1.45) { this.move = 'cut'; this.u = 0; p.set(-this.dir * 64, this.hy + 2, -7); this.warns[0].want = 0; g.audio.cue('dive'); this.rate = 9; } } else if (this.move === 'cut') {
      this.u += dt; p.x += this.dir * 104 * dt; p.y = damp(p.y, this.hy - 1, 3, dt); p.z = damp(p.z, -2, 3, dt); this.touch(p.x, p.y, p.z, 6.4); this.touch(p.x - this.dir * 9, p.y, p.z, 4); for (let k = 0; k < 2; k++) g.particles.put(KIND.spark, p.x + rnd.range(-8, 8), p.y + rnd.range(-6, 6), p.z, rnd.range(-8, 8), rnd.range(-6, 10), 6, 0.7, rnd.range(0.6, 1.6), [1.5, 0.55, 0.15], { drag: 1 });
      if (Math.abs(p.x) > 66 && this.u > 0.4) { this.move = 'hover'; this.rate = 3; p.set(this.dir * 70, 26, -90); }
    } else if (this.mode === 'free') { const q = this.ft; this.rate = 4.4; if (q < 5.4) { const h = g.dragon.pos; p.x = damp(p.x, Math.sin(q * 0.9) * 24 + h.x * 0.2, 1.7, dt); p.y = damp(p.y, 8 + Math.sin(q * 1.4) * 5, 1.7, dt); p.z = damp(p.z, -52 + Math.cos(q * 0.9) * 10, 1.5, dt); } else { p.y += lerp(4, 46, smooth(5.4, 8, q)) * dt; p.z -= lerp(4, 80, smooth(5.4, 8, q)) * dt; } if (rnd() < 0.8) g.particles.put(KIND.spark, p.x + rnd.range(-26, 26), p.y + rnd.range(-8, 8), p.z, 0, rnd.range(-4, 6), 8, rnd.range(0.7, 1.6), rnd.range(0.6, 1.8), [1.6, 0.8, 0.2], { drag: 1 }); if (q > 11) this.group.visible = false; } else {
      const G = this.goal, bob = Math.sin(this.beat) * -1.6; p.x = damp(p.x, G.x, this.k, dt); p.y = damp(p.y, G.y + bob, this.k * 1.3, dt); p.z = damp(p.z, G.z, this.k, dt);
    }
    const vx = (p.x - (this.lx ?? p.x)) / Math.max(dt, 1e-3); this.lx = p.x; this.yaw = damp(this.yaw, clamp(vx * 0.013, -1.25, 1.25), 5, dt); this.bank = damp(this.bank, clamp(-vx * 0.008, -0.7, 0.7), 4, dt); this.rateS = damp(this.rateS ?? 3, this.rate, 4, dt); this.beat += dt * this.rateS;
    const R = this.root; R.position.copy(p); R.rotation.set(-0.08 + (this.mode === 'free' ? -smooth(5.4, 7, this.ft) * 0.7 : 0), this.yaw + clamp((g.dragon.pos.x - p.x) * 0.006, -0.3, 0.3), this.bank); R.scale.setScalar(this.K); R.updateMatrix(); this.pose();
  }
  // Bones, then feathers off the bones.
  pose() {
    const b = this.beat, fold = 1 - this.open, F = this.fe; F.begin(); const D = [0, 0, 0], N = [0, 0.1, 1];
    for (let s = 0; s < 2; s++) {
      const x = s ? 1 : -1, a1 = 0.62 + 0.42 * Math.sin(b) - fold * 0.9, a2 = a1 - 0.42 + 0.34 * Math.sin(b - 0.7), a3 = a2 - 0.12 + 0.42 * Math.sin(b - 1.35), z1 = -Math.cos(b) * 1.6, z2 = -Math.cos(b - 0.7) * 4, z3 = -Math.cos(b - 1.3) * 4.5;
      const A = [2.1, 2.2, -0.3], B = [A[0] + Math.cos(a1) * 8.5, A[1] + Math.sin(a1) * 8.5, A[2] + z1], C = [B[0] + Math.cos(a2) * 11, B[1] + Math.sin(a2) * 11, B[2] + z2 * 0.6], E = [C[0] + Math.cos(a3) * 6.5, C[1] + Math.sin(a3) * 6.5, C[2] + z3 * 0.4];
      const put = (P, Q, t, ang, len, w, dz, col, seed, bend = 0.05) => { const p = [x * lerp(P[0], Q[0], t), lerp(P[1], Q[1], t), lerp(P[2], Q[2], t) + dz]; D[0] = x * Math.cos(ang); D[1] = Math.sin(ang); D[2] = -0.1 - 0.16 * Math.cos(b - 1.6); F.put(p, len, D, w, [x * -0.12, 0.12, 1], bend * -x, col, seed); };
      for (let i = 0; i < 11; i++) { const t = i / 10; put(C, E, t, lerp(a3 - 1.75, a3 + 0.16, t ** 0.85), lerp(17.5, 26, Math.sin(t * 2.2)), 1.75, -0.4 - i * 0.05, mix(mix(FIRE, RED, t), NAVY, 0.25 * t), i * 0.37 + s, 0.08); }
      for (let i = 0; i < 10; i++) { const t = i / 9; put(B, C, t, lerp(a2 - 1.95, a2 - 1.62, t), lerp(14, 18, t), 1.7, -0.3 - i * 0.04, mix(FIRE, GOLD, 0.3 * (1 - t)), i * 0.61 + 3 + s, 0.04); }
      for (let i = 0; i < 6; i++) { const t = i / 5; put(A, B, t, lerp(a1 - 2.25, a1 - 2.0, t), lerp(9, 13, t), 1.6, -0.2, mix(RED, FIRE, t), i * 0.23 + 7 + s); }
      for (let i = 0; i < 11; i++) { const t = i / 10; put(B, t < 0.62 ? C : C, Math.min(1, t * 1.05), a2 - 1.7 + t * 0.35, 8.6, 1.45, 0.35 + i * 0.02, mix(TEAL, NAVY, 0.4 + 0.3 * Math.sin(i * 2)), i * 0.47 + 11 + s); }
      for (let i = 0; i < 7; i++) { const t = i / 6; put(C, E, t, a3 - 1.45 + t * 1.2, 9, 1.4, 0.4, mix(TEAL, NAVY, 0.5), i * 0.29 + 17 + s); }
      for (let i = 0; i < 16; i++) { const t = i / 15, q = t < 0.4 ? t / 0.4 : t < 0.8 ? (t - 0.4) / 0.4 : (t - 0.8) / 0.2; put(t < 0.4 ? A : t < 0.8 ? B : C, t < 0.4 ? B : t < 0.8 ? C : E, q, (t < 0.4 ? a1 : t < 0.8 ? a2 : a3) - 1.5 + t * 0.4, 4.6, 1.35, 0.8, mix(RED, GOLD, 0.25 + 0.2 * Math.sin(i)), i * 0.19 + 23 + s); }
      this.wr[s].set(x * C[0], C[1], C[2]);
    }
    F.end();
  }
  skin() {
    const t = this.t, R = this.plume, M = this.N, Q = this.Q; _m.copy(this.root.matrix).invert(); _w.copy(this.g.eye).applyMatrix4(_m);
    for (let s = 0; s < M; s++) { const u = (s / (M - 1)) * 2 - 1, L = 46 - Math.abs(u) * 15, sp = u * 0.78 + Math.sin(t * 0.9 + s) * 0.05; for (let k = 0; k < Q; k++) { const q = k / (Q - 1), a = sp * (0.35 + q * 0.75), w = Math.sin(t * 2.2 - q * 5 + s * 0.8) * q * 3.2; const x = Math.sin(a) * L * q + w * 0.7, y = -5.4 - Math.cos(a) * L * q * 0.82 + Math.sin(q * 3.1) * 3 * Math.abs(u), z = -1.6 - q * 13 + Math.cos(t * 1.8 - q * 4 + s) * q * 3; R.set(s, k, x, y, z, 1.25 + smooth(0.68, 0.86, q) * 1.5); if (k === 15) { if (s === 2) this.tl[0].set(x, y, z); if (s === 5) this.tl[1].set(x, y, z); if (s === 8) this.tl[2].set(x, y, z); } } }
    for (let s = 0; s < 5; s++) { const u = (s - 2) / 2; for (let k = 0; k < Q; k++) { const q = k / (Q - 1), w = Math.sin(t * 3 - q * 4 + s) * q * 0.7; R.set(M + s, k, u * 2.2 * q + w, 11 + Math.sin(q * 1.9) * (6.4 - Math.abs(u)) , 3 - q * 5.4 * (0.6 + q), 0.3 + smooth(0.68, 0.86, q) * 0.5); } }
    R.commit(_w);
  }
  dispose() { super.dispose(); this.bolts.dispose(); }
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4();
