// Autumn. Nine tails, nine brushes, and not one of them hers any more.
import * as THREE from 'three';
import { Builder } from '../../world/geo.js';
import { creatureMaterial } from '../creature.js';
import { S, fuse, sculpt } from '../sculpt.js';
import { Spine } from '../spine.js';
import { Boss, KIND, TAU, clamp, damp, lerp, rnd, smooth } from './boss.js';

const WHITE = [1.0, 0.965, 0.9], RED = [0.88, 0.12, 0.07], GOLD = [1.0, 0.76, 0.26], TN = 9, TL = 40;
let GEO;
function build() {
  if (GEO) return GEO;
  const body = sculpt({
    step: 0.5, min: [-8.6, -14.4, -9.6], max: [8.6, 12, 10.4],
    sdf: (p) => {
      const q = [Math.abs(p[0]), p[1], p[2]]; let d = S.ell(q, 0, -5, -2, 5.8, 7.4, 6.4);
      d = S.add(d, S.ell(q, 0, 1.4, 1.6, 4.6, 6.8, 4.4), 2.4); d = S.add(d, S.cap(q, [0, 5.4, 1.6], [0, 10, 2.8], 3.5, 2.7), 1.6);
      d = S.add(d, S.cap(q, [2.2, -0.6, 4], [2.4, -9.4, 5.0], 1.75, 1.15), 1.0); d = S.add(d, S.ell(q, 2.45, -11.9, 6.0, 1.5, 1.1, 2.1), 0.7);
      d = S.add(d, S.ell(q, 4.7, -8.2, 1.4, 2.5, 4.0, 4.3), 1.0); return S.add(d, S.ell(q, 4.6, -12.2, 4.4, 1.5, 1.0, 2.6), 0.7);
    },
    paint: (p, n) => { const paw = smooth(-10.2, -11.4, p[1]); return [...[0, 1, 2].map((i) => lerp(WHITE[i], RED[i], paw * 0.9)), 0.95]; },
  });
  const head = sculpt({
    step: 0.33, min: [-6.4, -4.2, -4.4], max: [6.4, 11.4, 9.4],
    sdf: (p) => {
      const q = [Math.abs(p[0]), p[1], p[2]]; let d = S.ell(q, 0, 1.6, 0.6, 3.8, 3.1, 3.5);
      d = S.add(d, S.ell(q, 2.5, 0.5, 0.8, 2.3, 1.8, 2.3), 0.9); d = S.add(d, S.cap(q, [0, 0.8, 3.2], [0, 0.0, 7.2], 1.7, 0.72), 1.2); d = S.add(d, S.cap(q, [0, 2.2, 3.0], [0, 0.6, 6.8], 0.8, 0.42), 0.7);
      d = S.add(d, S.cap(q, [2.3, 3.8, -0.2], [3.7, 9.6, -1.2], 1.75, 0.2), 0.8); d = S.cut(d, S.cap(q, [2.55, 4.7, 1.2], [3.7, 8.8, -0.1], 0.85, 0.14), 0.4);
      d = S.add(d, S.cap(q, [3.4, 0.2, 0.2], [5.4, -1.8, -1.0], 1.3, 0.12), 0.8); return S.cut(d, S.box(q, 0, -0.75, 6.0, 0.9, 0.09, 2.2, 0.06), 0.15);
    },
    paint: (p) => { const q = [Math.abs(p[0]), p[1], p[2]], ear = smooth(1.0, 0.4, S.cap(q, [2.55, 4.7, 1.2], [3.7, 8.8, -0.1], 0.85, 0.14)) * smooth(4.0, 4.8, p[1]), nose = smooth(0.75, 0.6, Math.hypot(p[0], p[1] - 0.42, p[2] - 7.6)); let c = [0, 1, 2].map((i) => lerp(WHITE[i], RED[i], ear)); c = c.map((v) => v * (1 - nose * 0.94)); return [...c, 0.95]; },
  });
  // Sacred rope, paper streamers, a bell.
  const b = new Builder(), rope = []; for (let i = 0; i <= 30; i++) { const a = (i / 30) * TAU; rope.push([Math.cos(a) * 3.9, 7.4 - Math.sin(a) * 0.9 + 0.0, 2.6 + Math.sin(a) * 3.7]); }
  b.tube(rope, rope.map((_, i) => 0.62 + 0.12 * Math.sin(i * 2.6)), GOLD, 0.6, 8);
  for (const x of [-2.6, 0, 2.6]) { const z = 2.6 + Math.sqrt(Math.max(0.2, 1 - (x / 3.9) ** 2)) * 3.9 + 0.35, y = 7.4 - Math.sqrt(1 - (x / 3.9) ** 2) * 0.9; for (let k = 0; k < 3; k++) b.at(x + (k % 2 ? 0.34 : -0.1), y - 1.15 - k * 1.05, z + 0.1, 0.05, 0, 0.12 * (k % 2 ? 1 : -1)).box(0.95, 1.15, 0.07, [1.0, 0.98, 0.94], 0.1).pop(); }
  b.at(0, 6.0, 7.1).add(new THREE.SphereGeometry(0.95, 14, 10), GOLD, 0.45).pop();
  // One brush of a tail, root at z = 0.
  const K = 30, J = 14, pos = [], nor = [], col = [], idx = [], rad = (u) => 0.75 + 3.3 * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.02) ** 1.35) ** 1.15;
  for (let k = 0; k <= K; k++) for (let j = 0; j <= J; j++) { const u = k / K, a = (j / J) * TAU, r = u > 0.985 ? 0.02 : rad(u) * smooth(1.02, 0.86, u); pos.push(Math.cos(a) * r, Math.sin(a) * r, u * TL); nor.push(Math.cos(a), Math.sin(a), smooth(0.6, 1, u) * 0.6); col.push(1, 1, 1, 0.9); if (k < K && j < J) { const o = k * (J + 1) + j; idx.push(o, o + 1, o + J + 1, o + 1, o + J + 2, o + J + 1); } }
  const tail = new THREE.BufferGeometry(); tail.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tail.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); tail.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); tail.setIndex(idx);
  return (GEO = { body: fuse([body, b.build()]), head, tail });
}

export class Kitsune extends Boss {
  constructor(g) { super(g, { kanji: '狐', name: 'The Nine-Tailed Fox', sub: 'who wore too many faces', line: 'The fox remembers her own face.' }); }
  get phases() { return 3; }
  build() {
    this.act = 2; this.tint = 1; const G = build(); this.root = new THREE.Group(); this.group.add(this.root); this.pos = new THREE.Vector3(0, -6, -200); this.goal = new THREE.Vector3(0, -1, -66); this.fade = 0; this.fadeT = 1; this.paintR = 60; this.look = new THREE.Vector3(0, 0, 1); this.calm = { value: 0 }; this.K = 1.12; this.lean = 0;
    const fur = `float st = texture(tNoise, vec2(atan(op.x, op.z) * .9 + op.y * .03, op.y * .06)).b; base *= .86 + st * .26; tone = sat(tone * (.72 + st * .55)); gloss = .12;`;
    this.mb = this.own(creatureMaterial({ fog: 0.5, fbody: fur }));
    this.mh = this.own(creatureMaterial({ fog: 0.5, uniforms: { uCalm: this.calm }, fhead: 'uniform float uCalm;', fbody: fur + `
      vec2 q = vec2(abs(op.x), op.y); float fr = step(1.2, op.z);
      vec2 e = (q - vec2(1.78, 2.05)) * mat2(.86, .51, -.51, .86); float lid = length(e * vec2(1., 2.5)); // almond eyes
      float liner = smoothstep(1.62, 1.5, length((e - vec2(.18, .0)) * vec2(1., 2.1))) * fr; vec3 rd = vec3(.88, .1, .06);
      base = mix(base, rd, liner); tone = mix(tone, .0, liner * .7);
      float eye = smoothstep(1.02, .94, lid) * fr; vec3 ec = mix(vec3(2.6, .7, .16), vec3(1., .72, .18), uCalm); base = mix(base, ec, eye); base = mix(base, vec3(.02), smoothstep(.2, .14, abs(e.x + .05)) * eye); tone = mix(tone, .2, eye); emit = mix(emit, (1. - uCalm), eye * step(uCalm, .6)) ;
      float br = smoothstep(.34, .22, abs(length(q - vec2(.2, .2)) - 4.35)) * step(.35, q.x) * step(2.8, q.y) * step(q.x, 2.4) * fr; // painted brows
      float ck = smoothstep(.2, .1, abs(q.y - .35 + (q.x - 2.9) * .5)) * smoothstep(2.0, 2.3, q.x) * smoothstep(4.4, 4.0, q.x) + smoothstep(.17, .08, abs(q.y + .55 + (q.x - 2.9) * .5)) * smoothstep(2.1, 2.4, q.x) * smoothstep(4.2, 3.8, q.x);
      float dt2 = smoothstep(.62, .5, length((op.xy - vec2(0., 3.6)) * vec2(1.6, .8))) * fr; float mk = sat(br + ck * fr + dt2); base = mix(base, rd, mk); tone = mix(tone, .05, mk * .85);` }));
    this.body = new THREE.Mesh(G.body, this.mb); this.head = new THREE.Mesh(G.head, this.mh); this.body.frustumCulled = this.head.frustumCulled = false; this.root.add(this.body, this.head);
    this.tails = Array.from({ length: TN }, (_, i) => {
      const sp = new Spine(10, 0, TL), m = this.own(creatureMaterial({ fog: 0.5, side: THREE.DoubleSide, uniforms: { ...sp.uniforms, uTip: { value: 0 } }, vhead: sp.vhead + 'uniform sampler2D tNoise; uniform float uTip;', vbody: 'float an = atan(p.y, p.x), u = p.z / 40.; float f = texture(tNoise, vec2(an * .9549, u * .35 + ' + (i * 0.13).toFixed(2) + ')).b; p.xy *= .8 + f * .5 * smoothstep(.1, .6, u); bend(p, nn);',
        fhead: 'uniform float uTip;', fbody: `float u = op.z / 40., an = atan(op.y, op.x); float st = texture(tNoise, vec2(an * .9549, u * .7)).b; if (st < smoothstep(.72, 1.06, u) * .72) discard;
          float tp = smoothstep(.6, .76, u + (st - .5) * .34); base = mix(vec3(1., .965, .9), mix(vec3(.93, .2, .06), vec3(1., .6, .12), smoothstep(.76, 1., u)), tp); base *= .78 + st * .36; tone = sat(.55 + st * .55 + tp * .25); gloss = .1; base += vec3(.15, .5, 1.3) * uTip * smoothstep(.62, 1., u);` }));
      const mesh = new THREE.Mesh(G.tail, m); mesh.frustumCulled = false; this.group.add(mesh); return { sp, m, i, a: ((i / (TN - 1)) * 2 - 1) * 1.32, tip: new THREE.Vector3(), k: 0, kT: 0, lit: 0, tx: 0, ty: 0 };
    });
    this.fr = Spine.frame(); this.jab = [];
  }
  layout(i) {
    const on = (k) => (n) => { const F = this.tails[k].sp.at(0.7, this.fr); _v.copy(this.g.eye).sub(F.p).normalize(); n.x = F.p.x + _v.x * 3.4; n.y = F.p.y + _v.y * 3.4; n.z = F.p.z + _v.z * 3.4; };
    if (i === 0) for (const k of [1, 4, 7]) this.seal({ r: 3.5, hp: 2, at: on(k) });
    if (i === 1) for (const k of [0, 2, 3, 5, 6, 8]) this.seal({ r: 3.2, hp: 1, at: on(k) });
    if (i === 2) this.seal({ r: 4.4, hp: 6, at: (n) => { _v.set(0, 2.4, 7.6).applyMatrix4(this.head.matrixWorld0 || this.head.matrix); n.x = _v.x; n.y = _v.y + 4.4; n.z = _v.z + 1; } });
  }
  *script(i) {
    const g = this.g, F = g.foes; yield 1.6;
    for (;;) {
      this.goal.set(rnd.range(-15, 15), rnd.range(-3, 2), -64); yield 0.7;
      if (i === 0) { yield* this.volley(9, 0.15); yield 1.3; yield* this.noose(9); yield 1.5; if (this.pt < 20) g.ui.say('Foxfire closes in. Slip out, or encircle it.', 4.4); yield* this.volley(9, 0.12); yield 1.2; }
      if (i === 1) { yield* this.vanish(); this.fan(...this.tipOf(4), 7, 6, { sp: 28 }); yield 1.1; yield* this.stab(3, 0.4); yield 0.7; yield* this.vanish(); yield* this.volley(9, 0.09); yield 0.9; if (F.alive < 3) F.group('fox', 6, 'ring', { R: 0.55, spin: 1.1, hold: 11, z: -26 }); yield* this.noose(11); yield 1.2; }
      if (i === 2) { yield* this.stab(5, 0.3); yield 0.6; yield* this.vanish(); for (let k = 0; k < 18; k++) { const t = this.tails[(k * 2) % 9], a = k * 0.7; t.lit = 1; this.aim(t.tip.x, t.tip.y, t.tip.z, { ox: Math.cos(a) * 10, oy: Math.sin(a) * 8, sp: 26 }); if (k % 3 === 0) g.cue('shoot', t.tip.x); yield 0.12; } yield 0.9; yield* this.noose(12); yield 0.8; yield* this.vanish(); yield* this.stab(4, 0.18); yield 1; }
    }
  }
  tipOf(k) { const p = this.tails[k].tip; return [p.x, p.y, p.z]; }
  *volley(n, gap) { for (let k = 0; k < n; k++) { const t = this.tails[k % 9]; t.lit = 1; yield gap; this.aim(t.tip.x, t.tip.y, t.tip.z, { ox: rnd.range(-3, 3), oy: rnd.range(-3, 3), sp: 26, turn: 7 }); this.g.cue('shoot', t.tip.x); } }
  // A ring of foxfire on the dragon's own plane, drawing shut.
  *noose(n) {
    const g = this.g, h = g.dragon.pos, cx = clamp(h.x, -g.bx * 0.6, g.bx * 0.6), cy = clamp(h.y, -g.by * 0.4, g.by * 0.4), R = 15; for (const t of this.tails) t.lit = 1;
    this.warn(0, 0.9, (t) => { const a = t * TAU; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R, 0]; }); g.audio.cue('noose'); yield 0.75; this.warns[0].want = 0;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, v = 6.4 * g.shotSpeed; g.foes.shot(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 0, -Math.cos(a) * v, -Math.sin(a) * v, 0, { tint: 1, r: 1.2, span: R / 6.4 + 1.1 }); }
  }
  *vanish() { this.fadeT = 0; this.smoke(); this.g.audio.cue('vanish'); yield 0.6; const p = this.pos; p.x = p.x > 0 ? rnd.range(-22, -8) : rnd.range(8, 22); p.y = rnd.range(-5, 3); p.z = -60; this.goal.set(p.x * 0.7, p.y, -60); for (const t of this.tails) this.rest(t, 1); this.smoke(); this.fadeT = 1; yield 0.5; }
  smoke() { const p = this.pos, g = this.g; for (let i = 0; i < 40; i++) g.particles.put(i % 2 ? KIND.petal : KIND.smoke, p.x + rnd.range(-14, 14), p.y + rnd.range(-12, 18), p.z + rnd.range(-3, 8), rnd.range(-10, 10), rnd.range(-3, 12), rnd.range(0, 12), rnd.range(0.7, 1.6), i % 2 ? 0.9 : rnd.range(3, 7), i % 2 ? g.world.season.leafA : [0, 0, 0], { drag: 1.4, spin: rnd.range(-3, 3) }); }
  *stab(n, gap) { const g = this.g; for (let k = 0; k < n; k++) { const t = this.tails[[4, 2, 6, 1, 7, 3, 5][k % 7]], h = g.dragon.pos, v = g.dragon.vel; this.jab.push({ t, i: k % 3, u: 0, x: clamp(h.x + v.x * 0.22 + (k ? rnd.range(-6, 6) : 0), -g.bx, g.bx), y: clamp(h.y + v.y * 0.22 + (k ? rnd.range(-4, 4) : 0), -g.by, g.by) }); yield gap; } yield () => !this.jab.length; }

  live(dt) {
    const g = this.g, p = this.pos, G = this.goal, t = this.t; if (this.mode === 'enter' && t > 2.8) this.begin(0); if (this.mode === 'enter' && t < 0.05) { this.smoke(); }
    if (this.mode !== 'fight') { this.fadeT = 1; for (const j of this.jab) j.t.kT = 0; this.jab.length = 0; }
    if (this.mode === 'free') { const q = this.ft; G.set(Math.sin(q * 0.8) * 16, q < 5.5 ? 0 : 14, q < 5.5 ? -50 : -150); if (q > 7) this.fadeT = 0; if (q > 11) this.group.visible = false; if (rnd() < 0.6) { const T = this.tails[Math.floor(rnd() * 9)].tip; g.particles.put(KIND.spark, T.x, T.y, T.z, rnd.range(-3, 3), rnd.range(0, 7), rnd.range(0, 8), rnd.range(0.7, 1.5), rnd.range(0.6, 1.5), [1.6, 0.9, 0.3], { drag: 1 }); } }
    const k = this.mode === 'enter' ? 1.3 : 1.5; p.x = damp(p.x, G.x, k, dt); p.y = damp(p.y, G.y + Math.sin(t * 1.1) * 1.6, k, dt); p.z = damp(p.z, G.z, k, dt); this.fade = damp(this.fade, this.fadeT, 6, dt); this.setU('uFade', this.fade); this.calm.value = damp(this.calm.value, this.done ? 1 : 0, 2, dt);
    const vx = (p.x - (this.lx ?? p.x)) / Math.max(dt, 1e-3); this.lx = p.x; this.lean = damp(this.lean, clamp(-vx * 0.012, -0.3, 0.3), 4, dt);
    const R = this.root; R.position.copy(p); R.rotation.set(0, clamp((g.dragon.pos.x - p.x) * 0.008, -0.4, 0.4), this.lean); R.scale.setScalar(this.K * (1 + Math.sin(t * 2) * 0.008)); R.updateMatrix();
    // Head follows the pearl.
    const H = this.head; H.position.set(0, 11.0, 3.0); _v.set(g.dragon.pos.x - p.x, g.dragon.pos.y - p.y - 12, -p.z).normalize(); this.look.x = damp(this.look.x, _v.x * 1.3, 3, dt); this.look.y = damp(this.look.y, _v.y, 3, dt); H.rotation.set(-this.look.y * 0.8 + (this.mode === 'stagger' ? 0.35 : 0) + (this.mode === 'free' ? smooth(1, 2.4, this.ft) * smooth(4.4, 3, this.ft) * 0.55 : 0), this.look.x * 0.9, Math.sin(t * 0.8) * 0.07); H.updateMatrix(); H.matrixWorld0 = _m.multiplyMatrices(R.matrix, H.matrix);
    // Tails: a fan at rest, a spear when thrown.
    for (const j of [...this.jab]) { j.u += dt; const T = j.t, lead = 0.85; T.lit = 1; T.tx = j.x; T.ty = j.y; this.warn(j.i, j.u < lead ? smooth(0, 0.2, j.u) : 0, (q) => { const a = q * TAU, r = lerp(8, 4.2, smooth(0, lead, j.u)); return [j.x + Math.cos(a) * r, j.y + Math.sin(a) * r, 0]; }); T.kT = j.u < lead ? -0.35 : j.u < lead + 0.5 ? 1 : 0; if (j.u > lead + 0.1 && !j.hit) { j.hit = 1; g.audio.cue('dive', j.x / g.bx); g.shake = Math.max(g.shake, 0.35); } if (j.u > lead + 0.1 && j.u < lead + 0.42) this.touch(j.x, j.y, 0, 3.7); if (j.u > lead + 0.75) this.jab.splice(this.jab.indexOf(j), 1); }
    for (const T of this.tails) { T.k = damp(T.k, T.kT, T.kT > 0.5 ? 22 : 6, dt); T.lit = Math.max(0, T.lit - dt * 1.6); T.m.uniforms.uTip.value = T.lit * (1 - this.paint); this.rest(T, 1 - Math.exp(-dt * 9)); }
  }
  rest(T, q) {
    const t = this.t, sp = T.sp, n = sp.n, p = this.pos, K = this.K, i = T.i, ang = T.a + Math.sin(t * 0.9 + i * 1.3) * 0.09, L = TL * (1.02 - Math.abs(T.a) * 0.1) * (this.mode === 'free' ? 1.12 : 1);
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1), a = ang * (0.62 + 0.62 * u) + Math.sin(t * 1.7 - u * 3 + i * 0.9) * 0.17 * u, d = L * u;
      _v.set(p.x + Math.sin(a) * d * 0.96 * K, p.y - 6 * K + Math.cos(a) * d * K * (0.92 - 0.1 * u), p.z - (5 + Math.sin(u * 2.6) * 7) * K + u * u * 9 + Math.cos(t * 1.3 - u * 2.4 + i) * u * 2.4);
      if (Math.abs(T.k) > 0.01) { const e = T.k; if (e > 0) { const s = smooth(0, 1, u); _w.set(lerp(p.x, T.tx, u) + Math.sin(u * 3.14) * (i - 4) * 3 * (1 - e * 0.5), lerp(p.y - 6, T.ty, u) + Math.sin(u * 3.14) * 9, lerp(p.z - 5, 3, s * 0.35 + u * 0.65)); _v.lerp(_w, e); } else { _v.y += -e * u * 9; _v.z += e * u * 16; } }
      sp.p[k].lerp(_v, q);
    }
    sp.settle(t); T.tip.copy(sp.p[n - 1]).lerp(sp.p[n - 2], 0.4);
  }
  sprites2(A) { if (this.fade < 0.5) return; for (const T of this.tails) { const f = 0.55 + T.lit * 1.1 + 0.12 * Math.sin(this.t * 7 + T.i * 2); A.spr.put(T.tip.x, T.tip.y, T.tip.z + 2, 2.6 + T.lit * 2.6, 4, f * this.fade, this.done ? 1 : 0, this.done ? 0 : 1); } }
  skin() {}
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4();
