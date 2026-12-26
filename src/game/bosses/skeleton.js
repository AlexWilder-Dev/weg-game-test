// Winter. Made of everyone who starved, and still so hungry.
import * as THREE from 'three';
import { Builder } from '../../world/geo.js';
import { creatureMaterial } from '../creature.js';
import { S, fuse, sculpt } from '../sculpt.js';
import { Boss, KIND, TAU, clamp, damp, lerp, rnd, smooth } from './boss.js';

const BONE = [0.93, 0.9, 0.82], OLD = [0.72, 0.62, 0.5], mixc = (a, b, t) => [0, 1, 2].map((i) => lerp(a[i], b[i], t));
let GEO;
function build() {
  if (GEO) return GEO;
  const eyes = (q) => S.ell(q, 3.9, -0.5, 9.2, 2.65, 2.5, 4.4), nose = (q) => S.cap(q, [0.7, -4.0, 10.4], [1.0, -5.6, 10.2], 0.75, 0.6);
  const skull = sculpt({
    step: 0.62, min: [-11.6, -12, -13.6], max: [11.6, 14.6, 13.4],
    sdf: (p) => {
      const q = [Math.abs(p[0]), p[1], p[2]]; let d = S.ell(q, 0, 4, -1, 10, 9.4, 11.6); d = S.add(d, S.ell(q, 0, -3.2, 4.6, 6.8, 6.0, 5.8), 2.2); d = S.add(d, S.ell(q, 6.1, -2.8, 5.0, 2.5, 1.6, 3.6), 1.4);
      d = S.add(d, S.cap(q, [1.2, 2.2, 10.1], [6.6, 1.6, 7.3], 1.35, 1.1), 1.0); d = S.add(d, S.ell(q, 0, -7.4, 6.4, 4.7, 2.6, 4.4), 1.4); d = S.cut(d, S.ell(q, 8.6, -1.4, 2.6, 2.0, 2.4, 3.0), 1.2);
      d = S.cut(d, eyes(q), 0.7); d = S.cut(d, nose(q), 0.5); return S.cut(d, S.ell(q, 0, -9.8, 0.2, 5.6, 3.8, 6.0), 1.2);
    },
    paint: (p) => { const q = [Math.abs(p[0]), p[1], p[2]], dk = Math.max(smooth(0.9, -0.6, eyes(q)), smooth(0.6, -0.3, nose(q))); return [...mixc(mixc(BONE, OLD, smooth(2, -9, p[1]) * 0.6), [0.05, 0.03, 0.05], dk), lerp(0.9, 0.02, dk)]; },
  });
  const jaw = sculpt({
    step: 0.55, min: [-8, -6.6, -4], max: [8, 5, 12.6],
    sdf: (p) => { const q = [Math.abs(p[0]), p[1], p[2]]; let d = S.cap(q, [6.2, 3.2, -1.6], [5.7, -2.2, 0.6], 1.25, 1.35); d = S.add(d, S.cap(q, [5.7, -2.2, 0.6], [3.5, -3.7, 7.6], 1.35, 1.4), 1.0); return S.add(d, S.cap(q, [3.5, -3.7, 7.6], [0, -4.0, 9.8], 1.4, 1.6), 1.0); },
    paint: (p) => [...mixc(BONE, OLD, smooth(-1, -5, p[1]) * 0.7), 0.9],
  });
  const tooth = (b, y, len, sgn, W, z0, n) => { for (let i = 0; i < n; i++) { const a = lerp(-1.25, 1.25, i / (n - 1)), w = 0.62 + 0.18 * Math.cos(a); b.at(Math.sin(a) * W, y + (sgn * len) / 2, z0 + Math.cos(a) * 4.0, a).add(new THREE.CapsuleGeometry(w, len * 0.55, 3, 8), [0.98, 0.95, 0.85], 0.25).pop(); } };
  const u = new Builder(), l = new Builder(); tooth(u, -8.9, 2.3, -1, 4.0, 5.9, 11); tooth(l, -2.6, 2.1, 1, 3.7, 5.6, 10);
  // Spine, ribs, collar.
  const t = new Builder(); for (let i = 0; i < 9; i++) t.at(0, -13 - i * 4.1, -5 - Math.sin(i * 0.3) * 2, 0, 0.1).box(4.4, 2.9, 3.6, mixc(BONE, OLD, 0.4), 0.85).pop();
  for (const x of [-1, 1]) { t.tube([[0, -15.6, 3], [x * 9, -14.2, 3.6], [x * 19, -13.4, -1.6]], [1.0, 1.15, 1.5], BONE, 0.85, 8); for (let i = 0; i < 7; i++) { const y = -18.4 - i * 4.0, w = 14.6 - Math.abs(i - 2) * 1.05, p = []; for (let k = 0; k <= 12; k++) { const a = lerp(-1.35, 1.32, k / 12); p.push([x * Math.cos(a) * w * (0.95 + 0.05 * Math.cos(a)), y - (k / 12) * 4.4 + Math.sin((k / 12) * Math.PI) * -1.5, Math.sin(a) * 9.4 - 1.0]); } t.tube(p, p.map((_, k) => lerp(1.0, 0.62, k / 12)), mixc(BONE, OLD, i * 0.07), 0.88, 7); } }
  t.tube([[0, -18, 8], [0, -30, 8.6], [0, -36, 7.6]], [1.3, 1.7, 0.7], BONE, 0.85, 8);
  // One long bone, along +y.
  const prof = [[0, 0.02], [0.35, 0.0], [0.92, 0.03], [1.12, 0.09], [0.86, 0.17], [0.58, 0.3], [0.52, 0.5], [0.58, 0.7], [0.88, 0.83], [1.12, 0.91], [0.9, 0.97], [0.35, 1.0], [0, 0.98]].map((p) => new THREE.Vector2(p[0], p[1])), bone = new THREE.LatheGeometry(prof, 9); { const n = bone.attributes.position.count, c = new Float32Array(n * 4); for (let i = 0; i < n; i++) c.set([...mixc(BONE, OLD, 0.35 + 0.3 * Math.abs(bone.attributes.position.getY(i) - 0.5)), 0.88], i * 4); bone.setAttribute('color', new THREE.BufferAttribute(c, 4)); }
  // Camellia.
  const f = new Builder(); for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) { const a = (i / 6 + r * 0.083) * TAU, g = new THREE.SphereGeometry(1, 7, 5, 0, TAU, 0, Math.PI / 2); f.at(Math.cos(a) * (0.62 - r * 0.24), 0.12 + r * 0.22, Math.sin(a) * (0.62 - r * 0.24), -a, 0, -0.5 - r * 0.3, [0.62, 0.16, 0.5]).add(g, r ? [0.98, 0.34, 0.36] : [0.86, 0.1, 0.16], 0.5).pop(); } f.at(0, 0.34, 0).add(new THREE.SphereGeometry(0.24, 8, 6), [1, 0.8, 0.28], 0.2).pop();
  return (GEO = { skull: fuse([skull, u.build()]), jaw: fuse([jaw, l.build()]), torso: t.build(), bone, flower: f.build() });
}

export class Skeleton extends Boss {
  constructor(g) { super(g, { kanji: '骸', name: 'The Gashadokuro', sub: 'who was never buried', line: 'Someone finally brought it flowers.' }); }
  get phases() { return 3; }
  build() {
    this.act = 3; const G = build(); this.root = new THREE.Group(); this.group.add(this.root); this.K = 1.85; this.pos = new THREE.Vector3(0, -86, -112); this.goal = new THREE.Vector3(0, 8, -98); this.paintR = 70; this.jawT = 0; this.jaw = 0; this.eye = { value: new THREE.Vector4(1, 0.24, 0.12, 1) }; this.staggerT = 2.4; this.farT = 7.5; this.look = new THREE.Vector2();
    const bone = `float st = texture(tNoise, vec2(op.x * .021 + op.z * .017, op.y * .034)).b, cr = texture(tNoise, vec2(op.x * .03 + op.z * .02, op.y * .03 + .4)).g; float crack = smoothstep(.055, .02, abs(cr - .5)); base *= (.84 + st * .3) * (1. - crack * .35); tone = sat(tone * (.6 + st * .7) - crack * .5); gloss = .18;`;
    this.ms = this.own(creatureMaterial({ fog: 0.42, uniforms: { uEye: this.eye }, fhead: 'uniform vec4 uEye;', fbody: bone + `{ float e = length((vec3(abs(op.x), op.yz) - vec3(3.9, -.6, 6.4)) * vec3(1., 1., .8)); float g2 = smoothstep(2.5, .5, e) * uEye.w; base = mix(base, uEye.rgb * 2.4, g2); emit = max(emit, g2 * step(.05, g2)); tone *= 1. - g2; }` }));
    this.mj = this.own(creatureMaterial({ fog: 0.42, fbody: bone })); this.mi = this.own(creatureMaterial({ fog: 0.42, vhead: '', vbody: 'p = (instanceMatrix * vec4(p, 1.)).xyz; nn = normalize(mat3(instanceMatrix) * nn);', fbody: `float st = texture(tNoise, op.xy * vec2(.3, .5) + vec2(vz * .001, op.z * .2)).b; base *= .84 + st * .3; tone = sat(tone * (.6 + st * .7)); gloss = .18;` }));
    this.skull = new THREE.Mesh(G.skull, this.ms); this.jm = new THREE.Mesh(G.jaw, this.mj); this.jm.position.set(0, -8.4, 0.4); this.torso = new THREE.Mesh(G.torso, this.mj); this.skull.add(this.jm); this.root.add(this.skull, this.torso);
    this.bones = new THREE.InstancedMesh(G.bone, this.mi, 56); this.bones.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(this.bones);
    const r = [], add = (x, y, z, s, nx, ny, nz, on) => r.push({ p: new THREE.Vector3(x, y, z), s, q: new THREE.Quaternion().setFromUnitVectors(_y.set(0, 1, 0), _w.set(nx, ny, nz).normalize()), d: rnd() * 1.6, on });
    for (const x of [-1, 1]) for (let i = 0; i < 9; i++) { const a = i * 2.4, q = Math.sqrt(i / 9) * 2.6; add(x * 3.9 + Math.cos(a) * q, -0.5 + Math.sin(a) * q, 8.6 - q * 0.3, rnd.range(1.3, 2.1), Math.cos(a) * 0.4, Math.sin(a) * 0.4, 1, 0); }
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, h = 0.9 + 0.12 * Math.sin(i * 5); add(Math.cos(a) * 9.4, 7.6 + Math.sin(a * 2) * 0.7 + h, -1 + Math.sin(a) * 10.6, rnd.range(1.5, 2.6), Math.cos(a), 0.8, Math.sin(a), 0); }
    for (let i = 0; i < 30; i++) { const x = rnd.sign(), a = rnd.range(0.1, 1.3); add(x * Math.cos(a) * 14.4, -18 - rnd() * 26, Math.sin(a) * 10, rnd.range(1.4, 2.8), x * Math.cos(a), 0.4, 1, 1); }
    this.fl = r; this.mf = creatureMaterial({ fog: 0.42, vbody: 'p = (instanceMatrix * vec4(p, 1.)).xyz; nn = normalize(mat3(instanceMatrix) * nn);' }); this.flowers = [new THREE.InstancedMesh(G.flower, this.mf, r.length), new THREE.InstancedMesh(G.flower, this.mf, r.length)]; this.skull.add(this.flowers[0]); this.torso.add(this.flowers[1]); for (const F of this.flowers) F.visible = false;
    this.group.traverse((o) => (o.frustumCulled = false));
    this.hands = [-1, 1].map((s) => ({ s, p: new THREE.Vector3(s * 34, -60, -60), to: new THREE.Vector3(s * 24, -2, -34), k: 2.4, curl: 0.25, curlT: 0.25, flat: 0, flatT: 0, act: null, u: 0 })); this.H = Array.from({ length: 2 }, () => new THREE.Vector3());
  }
  layout(i) {
    const hand = (k) => (n) => { const h = this.hands[k]; n.x = h.p.x; n.y = h.p.y + 1; n.z = h.p.z + 3.4; }, sk = (x, y, z) => (n) => { _v.set(x, y, z).applyMatrix4(this.skM); n.x = _v.x; n.y = _v.y; n.z = _v.z; };
    if (i === 0) { this.seal({ r: 3.4, hp: 3, at: hand(0) }); this.seal({ r: 3.4, hp: 3, at: hand(1) }); }
    if (i === 1) { this.seal({ r: 4.6, hp: 3, at: sk(-3.9, -0.4, 10.4) }); this.seal({ r: 4.6, hp: 3, at: sk(3.9, -0.4, 10.4) }); this.seal({ r: 4.4, hp: 2, at: sk(0, 9.4, 9.4) }); }
    if (i === 2) this.seal({ r: 5.6, hp: 8, at: (n) => { _v.set(0, -25, 10.4).applyMatrix4(this.root.matrix); n.x = _v.x; n.y = _v.y; n.z = _v.z; } });
  }
  *script(i) {
    const g = this.g, F = g.foes; yield 1.4;
    for (;;) {
      this.goal.set(rnd.range(-9, 9), rnd.range(5, 10), -98);
      if (i === 0) { yield* this.swipe(0); yield 0.9; yield* this.swipe(1); yield 0.9; yield* this.breath(12, 0.14); yield 0.9; yield* this.clap(); yield 1.2; }
      if (i === 1) { yield* this.breath(20, 0.1); yield 0.7; yield* this.swipe(rnd() < 0.5 ? 0 : 1); yield 0.35; yield* this.slam(); yield 0.7; if (F.alive < 3) F.group('noh', 2, 'line', { R: 0.62, phase: 0, cy: 0.3, z: -36, hold: 12 }); yield* this.clap(); yield 1.0; }
      if (i === 2) { yield* this.swipe(0, 0.8); yield* this.swipe(1, 0.8); yield 0.4; yield* this.breath(26, 0.085); yield 0.5; yield* this.slam(); yield 0.3; yield* this.slam(); yield 0.5; yield* this.clap(); yield 0.8; }
    }
  }
  use(k, act, o) { const h = this.hands[k]; h.act = act; h.u = 0; h.hit = 0; Object.assign(h, o); }
  *swipe(k, slow = 1) { const g = this.g; this.use(k, 'swipe', { y: clamp(g.dragon.pos.y, -g.by * 0.75, g.by * 0.75), sp: slow }); yield () => !this.hands[k].act; }
  *clap() { const g = this.g; for (const k of [0, 1]) this.use(k, 'clap', { y: clamp(g.dragon.pos.y, -g.by * 0.7, g.by * 0.7), x: clamp(g.dragon.pos.x, -g.bx * 0.5, g.bx * 0.5) }); yield () => !this.hands[0].act; }
  *slam() { const g = this.g, k = g.dragon.pos.x > 0 ? 1 : 0; this.use(k, 'slam', { x: clamp(g.dragon.pos.x + g.dragon.vel.x * 0.2, -g.bx, g.bx) }); yield () => !this.hands[k].act; }
  *breath(n, gap) { this.jawT = 1; this.g.audio.cue('roar'); yield 0.6; const sweep = rnd.sign(); for (let k = 0; k < n; k++) { _v.set(0, -7.4, 11).applyMatrix4(this.skM); const a = lerp(-1, 1, k / (n - 1)) * sweep; for (const o of n > 22 ? [-1, 1] : [0]) this.aim(_v.x, _v.y, _v.z, { ox: a * 15 + o * 5, oy: Math.sin(k * 0.8) * 6, sp: 34 }); if (k % 3 === 0) this.g.cue('shoot', 0); yield gap; } this.jawT = 0; }

  live(dt) {
    const g = this.g, p = this.pos, G = this.goal, t = this.t; if (this.mode === 'enter') { if (t < 0.1) g.audio.cue('rumble'); g.shake = Math.max(g.shake, t < 3 ? 0.42 : 0); this.jawT = t > 2.4 ? 1 : 0; if (t > 2.4 && !this.rr) { this.rr = 1; g.audio.cue('roar'); } if (t > 4) { this.jawT = 0; this.begin(0); } }
    if (this.mode === 'stagger') { this.jawT = 0.8; for (const h of this.hands) h.act = null; }
    if (this.mode === 'free') { const q = this.ft; G.set(Math.sin(q * 0.5) * 5, q < 6.4 ? 4 : -90, -92); this.jawT = 0; this.eye.value.w = damp(this.eye.value.w, 0, 3, dt); if (q > 12) this.group.visible = false; if (rnd() < 0.7) g.particles.put(KIND.petal, p.x + rnd.range(-30, 30), p.y + rnd.range(-20, 26), p.z + 20, rnd.range(-4, 4), rnd.range(-3, 5), rnd.range(4, 18), rnd.range(1.6, 3.2), rnd.range(0.7, 1.4), rnd() < 0.6 ? [0.95, 0.2, 0.26] : [1, 0.86, 0.86], { drag: 0.6, grav: 3, spin: 2 }); }
    const k = this.mode === 'enter' ? 0.95 : 1.1; p.x = damp(p.x, G.x, k, dt); p.y = damp(p.y, G.y + Math.sin(t * 0.8) * 2, k, dt); p.z = damp(p.z, G.z, k, dt); this.jaw = damp(this.jaw, this.jawT, 7, dt);
    const R = this.root; R.position.copy(p); R.rotation.set(0.05, 0, Math.sin(t * 0.5) * 0.03); R.scale.setScalar(this.K); R.updateMatrix(); this.look.x = damp(this.look.x, clamp((g.dragon.pos.x - p.x) * 0.012, -0.5, 0.5), 2.4, dt); this.look.y = damp(this.look.y, clamp((g.dragon.pos.y - p.y) * 0.012, -0.35, 0.35), 2.4, dt);
    const sk = this.skull; sk.rotation.set(-this.look.y - this.jaw * 0.14 + (this.mode === 'free' ? 0.24 * smooth(1, 3, this.ft) : 0) + (this.mode === 'stagger' ? Math.sin(t * 30) * 0.03 : 0), this.look.x, Math.sin(t * 0.7) * 0.05); sk.updateMatrix(); this.skM = _m.multiplyMatrices(R.matrix, sk.matrix); this.jm.rotation.x = 0.04 + this.jaw * 0.5;
    for (const h of this.hands) this.drive(h, dt);
  }
  drive(h, dt) {
    const g = this.g, s = h.s, t = this.t, by = g.by, bx = g.bx; h.u += dt; h.k = 2.4; h.flatT = 0; h.curlT = 0.3 + 0.12 * Math.sin(t * 1.3 + s);
    const line = (i, k, y) => this.warn(i, k, (q) => { const e = q < 0.5 ? -1 : 1, v = q < 0.5 ? q * 2 : q * 2 - 1; return [lerp(-bx - 5, bx + 5, v), y + e * 4.4, 0]; });
    if (h.act === 'swipe') {
      const w = 1.05, d = 0.95 / (h.sp || 1); h.flatT = 1; h.curlT = 0.12;
      if (h.u < w) { h.to.set(s * (bx + 17), h.y, -10); h.k = 4.4; line(s > 0 ? 1 : 0, smooth(0, 0.25, h.u), h.y); } else { this.warns[s > 0 ? 1 : 0].want = 0; const q = (h.u - w) / d; if (!h.hit) { h.hit = 1; g.audio.cue('dive', s); } h.p.set(s * lerp(bx + 17, -bx - 15, q * q * (3 - 2 * q)), h.y + Math.sin(q * 3.1) * 1.5, -1.5); h.k = 0; this.touch(h.p.x, h.p.y, 0, 5.4); if (rnd() < 0.8) g.particles.put(KIND.smoke, h.p.x + s * 5, h.p.y + rnd.range(-5, 5), 0, s * 8, 0, 6, 0.8, 4, [0, 0, 0], { drag: 1 }); if (q >= 1) h.act = null; }
    } else if (h.act === 'clap') {
      const w = 1.15, i = s > 0 ? 1 : 0; h.flatT = 0.6; h.curlT = 0.05;
      if (h.u < w) { h.to.set(clamp(h.x + s * 27, -bx - 14, bx + 14), h.y, -5); h.k = 4.6; this.warn(i, smooth(0, 0.25, h.u), (q) => { const a = q * TAU; return [h.x + Math.cos(a) * 6.5, h.y + Math.sin(a) * 6.5, 0]; }); } else { this.warns[i].want = 0; const q = clamp((h.u - w) / 0.24); const x0 = clamp(h.x + s * 27, -bx - 14, bx + 14); h.p.set(lerp(x0, h.x + s * 3.0, q * q), h.y, -1); h.k = 0; if (q < 1 || h.u < w + 0.5) this.touch(h.p.x, h.p.y, 0, 4.8); if (q >= 1 && !h.hit) { h.hit = 1; if (s > 0) { g.shake = 0.9; g.audio.cue('clap'); for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; g.foes.shot(h.x, h.y, 0, Math.cos(a) * 17 * g.shotSpeed, Math.sin(a) * 17 * g.shotSpeed, 0, { span: 3.4 }); } for (let k = 0; k < 40; k++) { const a = rnd() * TAU; g.particles.put(KIND.ink, h.x, h.y, 0, Math.cos(a) * rnd.range(8, 40), Math.sin(a) * rnd.range(8, 40), rnd.range(0, 14), rnd.range(0.4, 1), rnd.range(0.4, 1.4), [0, 0, 0], { drag: 2, grav: 10 }); } } } if (h.u > w + 0.75) h.act = null; }
    } else if (h.act === 'slam') {
      const w = 0.95; h.curlT = 0.95;
      if (h.u < w) { h.to.set(h.x, by + 19, -5); h.k = 5.5; this.warn(2, smooth(0, 0.25, h.u), (q) => { const e = q < 0.5 ? -1 : 1, v = q < 0.5 ? q * 2 : q * 2 - 1; return [h.x + e * 4.8, lerp(by + 6, -by - 6, v), 0]; }); } else { this.warns[2].want = 0; const q = clamp((h.u - w) / 0.3); h.p.set(h.x, lerp(by + 19, -by + 2, q * q), -1); h.k = 0; if (h.u < w + 0.45) this.touch(h.p.x, h.p.y, 0, 5.4); if (q >= 1 && !h.hit) { h.hit = 1; g.shake = 1; g.audio.cue('slam', h.x / bx); for (const e of [-1, 1]) for (let k = 0; k < 5; k++) g.foes.shot(h.x, -by + 3, 0, e * (13 + k * 4) * g.shotSpeed, (6 + k * 3.4) * g.shotSpeed, 0, { span: 3.2 }); } if (h.u > w + 0.8) h.act = null; }
    } else if (this.mode === 'free') { h.to.set(s * 21, -6 + Math.sin(t) * 2 - (this.ft > 6.4 ? 90 : 0), -46); h.curlT = 0.18; h.k = 1.6; h.flatT = 0; } else { const e = this.mode === 'enter'; h.to.set(s * (this.phase === 0 ? 17 : 25) + Math.sin(t * 0.9 + s) * 2.5 + this.pos.x * 0.3, (this.phase === 0 ? 2 : -5) + Math.sin(t * 1.2 + s * 2) * 2.5, -34); if (e && t < 1.2) h.to.y = -50; h.k = e ? 2 : 2.6; }
    if (h.k) { h.p.x = damp(h.p.x, h.to.x, h.k, dt); h.p.y = damp(h.p.y, h.to.y, h.k, dt); h.p.z = damp(h.p.z, h.to.z, h.k, dt); } h.curl = damp(h.curl, h.curlT, 9, dt); h.flat = damp(h.flat, h.flatT, 8, dt);
  }
  skin() {
    let n = 0; const B = this.bones, bone = (a, b, r) => { _d.subVectors(b, a); const l = _d.length() || 0.01; _q.setFromUnitVectors(_y.set(0, 1, 0), _d.multiplyScalar(1 / l)); _m2.compose(a, _q, _w.set(r, l, r)); if (n < 56) B.setMatrixAt(n++, _m2); };
    for (const h of this.hands) {
      // Shoulder → elbow → wrist, elbow hanging low and wide.
      const s = h.s; _a.set(s * 19, -14, -2).applyMatrix4(this.root.matrix); _b.set(h.p.x + s * 2, h.p.y - 7.5, h.p.z - 7); _c.copy(_a).lerp(_b, 0.5); _c.x += s * 16; _c.y -= 14; bone(_a, _c, 2.6); _e.set(_b.x + s * 0.8, _b.y, _b.z - 1.2); bone(_c, _e, 1.7); _e.x -= s * 2.2; _e.z += 1.6; bone(_c, _e, 1.4);
      // Palm faces the viewer; `flat` turns the fingers along the sweep.
      const tilt = lerp(0.12, 1.35, h.flat) * s, cx = Math.cos(tilt), sx = Math.sin(tilt), P = h.p, at = (x, y, z, o) => o.set(P.x + (x * cx + y * sx * -1) , P.y + (x * sx * 1 + y * cx), P.z + z);
      for (let f = 0; f < 5; f++) {
        const th = f === 4, u = (f - 1.5) / 1.5, spread = th ? s * -1.05 : u * 0.24 + 0.02, L = th ? [3.4, 2.8, 2.3] : [4.3 - Math.abs(u - 0.2) * 0.4, 3.0, 2.3], bxs = th ? -s * 2.4 : u * 2.9, y0 = th ? -4.2 : -6.2; let x = bxs * 0.55, y = y0, z = 0; at(x, y, z, _a); let ang = spread, c = 0; x = bxs * 1.1; y = th ? -2.4 : 0.3; z = 0.6; at(x, y, z, _b); bone(_a, _b, 0.78);
        for (let j = 0; j < 3; j++) { c += h.curl * (0.55 + j * 0.35); const dx = Math.sin(ang) * Math.cos(c), dy = Math.cos(ang) * Math.cos(c), dz = Math.sin(c); x += dx * L[j]; y += dy * L[j]; z += dz * L[j]; _a.copy(_b); at(x, y, z, _b); bone(_a, _b, 0.74 - j * 0.12); }
      }
    }
    B.count = n; B.instanceMatrix.needsUpdate = true;
    if (this.done) this.flowers.forEach((F, k) => { F.visible = true; let i = 0; for (const o of this.fl) { if (o.on !== k) continue; const e = clamp((this.ft - 0.4 - o.d) / 0.9), sc = o.s * (e < 1 ? 1 + 2.2 * (e - 1) ** 3 + 1.2 * (e - 1) ** 2 : 1); _m2.compose(o.p, o.q, _w.setScalar(Math.max(0.001, sc))); F.setMatrixAt(i++, _m2); } F.count = i; F.instanceMatrix.needsUpdate = true; });
  }
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _y = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();
