// The last brushstroke. The head chases a point; the body is the line it drew.
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, makeRng, smooth } from '../core/util.js';
import { Builder } from '../world/geo.js';
import { creatureMaterial } from './creature.js';
import { Chain, Ribbons } from './ribbons.js';
import { S, fuse, sculpt } from './sculpt.js';

const RINGS = 230, SIDES = 16, CAP = 1400, STEP = 0.3;
export const HEAD = 6.4;

export const VERMILION = {
  deep: [0.4, 0.025, 0.045], base: [0.86, 0.12, 0.06], gold: [0.98, 0.7, 0.24], belly: [0.98, 0.82, 0.52], horn: [0.95, 0.8, 0.5],
  maneA: [0.13, 0.02, 0.05], maneB: [1.0, 0.55, 0.13], eye: [1.9, 1.5, 0.45], tooth: [1, 0.97, 0.88],
};
// The other dragon. As ink she is black; remembered, she is the unpainted white.
export const PEARL = {
  deep: [0.5, 0.6, 0.82], base: [0.98, 0.965, 0.93], gold: [1.0, 0.78, 0.3], belly: [1.0, 0.92, 0.78], horn: [1.0, 0.84, 0.5],
  maneA: [0.95, 0.6, 0.25], maneB: [1.0, 0.93, 0.74], eye: [2.6, 0.42, 0.18], tooth: [1, 0.98, 0.92],
};
export const SHADOW = {
  deep: [0.015, 0.015, 0.022], base: [0.05, 0.05, 0.065], gold: [0.3, 0.3, 0.34], belly: [0.16, 0.16, 0.19], horn: [0.72, 0.7, 0.66],
  maneA: [0.01, 0.01, 0.014], maneB: [0.16, 0.16, 0.2], eye: [3.0, 0.35, 0.2], tooth: [0.95, 0.93, 0.88],
};

function buildHead(C) {
  const brow = (q) => S.cap(q, [0.075, 0.185, 0.2], [0.235, 0.255, -0.17], 0.05, 0.026);
  const lip = (q) => Math.min(S.cap(q, [0.07, -0.075, 0.56], [0.165, -0.085, 0.06], 0.036, 0.042), S.cap(q, [0.165, -0.085, 0.06], [0.215, -0.01, -0.15], 0.042, 0.028));
  const ridge = (q) => S.cap(q, [0, 0.125, 0.44], [0, 0.25, -0.14], 0.026, 0.05);
  const sdf = (p) => {
    const q = [Math.abs(p[0]), p[1], p[2]];
    let d = S.ell(q, 0, 0.055, -0.18, 0.215, 0.185, 0.29);
    d = S.add(d, S.ell(q, 0, 0.012, 0.24, 0.135, 0.105, 0.37), 0.12);
    d = S.add(d, S.ell(q, 0, 0.045, 0.54, 0.12, 0.085, 0.1), 0.06);
    d = S.add(d, S.sphere(q, 0.08, 0.09, 0.54, 0.052), 0.035);
    d = S.add(d, ridge(q), 0.05);
    d = S.add(d, brow(q), 0.04);
    d = S.add(d, S.ell(q, 0.175, -0.03, -0.1, 0.1, 0.13, 0.18), 0.07);
    d = S.add(d, lip(q), 0.025);
    d = S.add(d, S.cap(q, [0.1, 0.02, 0.38], [0.15, 0.03, 0.18], 0.03, 0.02), 0.04);
    d = S.cut(d, S.sphere(q, 0.2, 0.118, 0.085, 0.066), 0.03);
    d = S.cut(d, S.sphere(q, 0.108, 0.108, 0.6, 0.026), 0.015);
    return S.cut(d, S.box(q, 0, -0.235, 0.3, 0.13, 0.12, 0.5, 0.03), 0.03);
  };
  const paint = (p, n) => {
    const q = [Math.abs(p[0]), p[1], p[2]];
    const g = Math.max(smooth(0.012, -0.004, brow(q)), smooth(0.008, -0.004, lip(q)) * 0.9, smooth(0.008, -0.006, ridge(q)) * 0.75);
    const mott = 0.5 + 0.5 * Math.sin(p[2] * 62 + Math.sin(q[0] * 48) * 1.6) * Math.sin(q[0] * 55 + p[1] * 40);
    let c = [0, 1, 2].map((i) => lerp(C.base[i], C.deep[i], clamp(smooth(0.1, 0.95, n[1]) * 0.45 + smooth(-0.2, -0.5, p[2]) * 0.4 + mott * 0.32 * smooth(0.2, -0.2, p[2]))));
    c = c.map((v, i) => lerp(v, C.belly[i], smooth(-0.1, -0.7, n[1]) * 0.8));
    c = c.map((v, i) => lerp(v, C.gold[i], g));
    const eye = smooth(0.09, 0.06, Math.hypot(q[0] - 0.2, q[1] - 0.118, q[2] - 0.085));
    return [...c.map((v) => v * (1 - eye * 0.85)), lerp(0.86, 0.45, g)];
  };
  const skull = sculpt({ sdf, paint, min: [-0.36, -0.28, -0.56], max: [0.36, 0.36, 0.72], step: 0.0235 });
  const parts = [skull];
  const b = new Builder();
  for (const x of [-1, 1]) {
    // Antlers.
    b.tube([[x * 0.1, 0.2, -0.16], [x * 0.17, 0.36, -0.32], [x * 0.2, 0.47, -0.56], [x * 0.17, 0.56, -0.84], [x * 0.21, 0.68, -1.08]], [0.052, 0.044, 0.034, 0.022, 0.004], C.horn, 0.5, 8);
    b.tube([[x * 0.185, 0.41, -0.42], [x * 0.3, 0.52, -0.5], [x * 0.37, 0.67, -0.62]], [0.03, 0.022, 0.003], C.horn, 0.5, 7);
    b.tube([[x * 0.19, 0.53, -0.76], [x * 0.28, 0.6, -0.88], [x * 0.33, 0.66, -1.02]], [0.02, 0.014, 0.003], C.horn, 0.5, 6);
    // Eyes.
    b.at(x * 0.178, 0.122, 0.085).add(new THREE.SphereGeometry(0.047, 12, 10), C.eye, 0.2).pop();
    b.at(x * 0.216, 0.128, 0.1, 0, 0, 0, [0.35, 1.25, 0.5]).add(new THREE.SphereGeometry(0.026, 8, 6), [0.02, 0.01, 0.01], 1).pop();
    // Upper teeth.
    for (const [u, z, l] of [[0.066, 0.55, 0.13], [0.1, 0.46, 0.06], [0.118, 0.38, 0.055], [0.134, 0.29, 0.055], [0.148, 0.2, 0.05], [0.158, 0.12, 0.05]]) b.at(x * u, -0.1 - l / 2, z, 0, -0.12).cyl(0.004, 0.02 + l * 0.07, l, C.tooth, 0.1, 6).pop();
    // Cheek frill: a fan of flame.
    for (let i = 0; i < 6; i++) {
      const a = lerp(-0.85, 0.75, i / 5), l = 0.34 + 0.18 * Math.sin((i / 5) * Math.PI), oy = lerp(-0.12, 0.13, i / 5);
      const e = [x * (0.2 + l * 0.52), oy + Math.sin(a) * l * 0.8, -0.2 - l * 0.85], m = [x * (0.23 + l * 0.2), oy + Math.sin(a) * l * 0.45, -0.2 - l * 0.38];
      b.tube([[x * 0.17, oy, -0.12], m, e], [0.045, 0.04, 0.003], i % 2 ? C.gold : C.base, i % 2 ? 0.45 : 0.85, 5);
    }
    // Ears.
    b.tube([[x * 0.18, 0.18, -0.2], [x * 0.33, 0.27, -0.33], [x * 0.45, 0.3, -0.52]], [0.05, 0.045, 0.003], C.base, 0.85, 5);
  }
  parts.push(b.build());

  const jawSdf = (p) => {
    const q = [Math.abs(p[0]), p[1], p[2]];
    let d = S.cap(q, [0, -0.045, 0.02], [0, -0.05, 0.56], 0.062, 0.04);
    d = S.add(d, S.cap(q, [0.15, 0.01, -0.03], [0.062, -0.012, 0.56], 0.044, 0.034), 0.05);
    d = S.add(d, S.ell(q, 0, -0.045, 0.57, 0.07, 0.05, 0.06), 0.04);
    return S.add(d, S.ell(q, 0, -0.05, -0.1, 0.16, 0.08, 0.16), 0.06);
  };
  const jaw = sculpt({ sdf: jawSdf, min: [-0.26, -0.2, -0.32], max: [0.26, 0.1, 0.7], step: 0.0235, paint: (p, n) => { const g = smooth(0.2, 0.7, n[1]); return [...[0, 1, 2].map((i) => lerp(lerp(C.base[i], C.belly[i], smooth(0.1, -0.7, n[1])), C.gold[i], g * 0.7)), 0.7]; } });
  const j = new Builder();
  for (const x of [-1, 1]) for (const [u, z, l] of [[0.055, 0.54, 0.1], [0.085, 0.45, 0.05], [0.1, 0.36, 0.045], [0.114, 0.27, 0.045], [0.126, 0.18, 0.04]]) j.at(x * u, 0.02 + l / 2, z).cyl(0.018 + l * 0.05, 0.003, l, C.tooth, 0.1, 6).pop();
  j.tube([[0, 0.02, 0.05], [0, 0.045, 0.3], [0, 0.03, 0.5]], [0.05, 0.05, 0.02], [0.75, 0.12, 0.2], 0.6, 7);
  return { head: fuse(parts), jaw: fuse([jaw, j.build()]) };
}

function buildLeg(C) {
  const b = new Builder();
  b.tube([[0, 0.1, 0.1], [0.55, -0.15, -0.55], [1.0, -0.45, -1.1]], [0.6, 0.46, 0.3], C.base, 0.85, 9);
  b.tube([[1.0, -0.45, -1.15], [1.35, -0.95, -0.65], [1.55, -1.3, -0.1]], [0.31, 0.27, 0.2], C.base, 0.85, 8);
  b.tube([[1.0, -0.42, -1.05], [1.15, -0.1, -1.75], [1.1, 0.25, -2.4]], [0.24, 0.16, 0.01], C.maneB, 0.7, 5);
  b.tube([[0.95, -0.5, -1.1], [1.25, -0.45, -1.9], [1.35, -0.3, -2.7]], [0.2, 0.14, 0.01], C.gold, 0.5, 5);
  for (let i = 0; i < 4; i++) {
    const a = lerp(-0.85, 0.85, i / 3), c = Math.cos(a), s = Math.sin(a), k = i === 3 ? -0.5 : 1;
    const m = [1.55 + s * 0.48, -1.4 + 0.08 * c, -0.1 + c * 0.55 * k], e = [1.55 + s * 0.78, -1.82, 0.0 + c * 0.85 * k];
    b.tube([[1.55, -1.3, -0.12], m, [lerp(m[0], e[0], 0.5), -1.5, lerp(m[2], e[2], 0.55)]], [0.17, 0.13, 0.1], C.base, 0.85, 6);
    b.tube([[lerp(m[0], e[0], 0.4), -1.47, lerp(m[2], e[2], 0.45)], [lerp(m[0], e[0], 0.85), -1.58, lerp(m[2], e[2], 0.95)], e], [0.095, 0.07, 0.004], C.horn, 0.3, 6);
  }
  return b.build();
}

const SCALES = {
  vhead: 'in vec2 ab; out vec2 uvb; uniform float uLen;',
  vbody: 'uvb = vec2(ab.x * uLen, ab.y);',
  fhead: /* glsl */ `
in vec2 uvb; uniform float uLen, uPulse, uPulseK; uniform vec3 cDeep, cBase, cGold, cBelly;
float inScale(vec2 g, float r, out vec2 q){ float o = mod(r, 2.) * .5; float c = floor(g.y + o) + .5 - o; q = vec2((g.x - r - .3) / 1.18, (g.y - c) / .6); return length(q); }`,
  fbody: /* glsl */ `
  float side = abs(uvb.y);
  vec2 g = vec2(uvb.x * 1.28, uvb.y * 6.);
  float lod = smoothstep(.95, .3, fwidth(g.x) + fwidth(uvb.y * 6.) * .6);
  vec2 q; float r0 = floor(g.x);
  float l = inScale(g, r0 - 1., q); float over = 1.;
  if (l > 1.) { over = smoothstep(1., 1.3, l); l = inScale(g, r0, q); }
  float rimS = smoothstep(.74, .9, l) * smoothstep(1.02, .96, l) * lod;
  vec3 body = mix(cBase, cDeep, smoothstep(.34, .0, side) * .75 + .16 * sin(uvb.x * .22));
  body *= mix(1., .62 + .38 * over, lod) * mix(1., .8 + .35 * (q.x * .5 + .5), lod);
  body = mix(body, cGold, rimS * .85);
  float plate = smoothstep(.69, .72, side), pl = fract(uvb.x * .95);
  vec3 belly = mix(cBelly, cGold * .72, smoothstep(.72, .98, pl) * lod + smoothstep(.72, .69, side + .012) );
  base = mix(body, belly, plate);
  tone = mix(.9 - rimS * .55, .3 + .4 * smoothstep(.72, .98, pl), plate);
  gloss = .55 + rimS * .9;
  uGlowAdd = cGold * uPulseK * exp(-pow((uvb.x - uPulse) * .16, 2.));
  emit = 0.;`,
};

// Two passes of a running mean: a hairpin becomes a bend the body can follow.
const SUM = new Float64Array((RINGS + 1) * 3), MID = new Float32Array(RINGS * 3), RAW = new Float32Array(RINGS * 3);
function pass(a, b, w) { for (let i = 0; i < RINGS * 3; i++) SUM[i + 3] = SUM[i] + a[i]; for (let i = 0; i < RINGS; i++) { const h = Math.min(w, i, RINGS - 1 - i), k = 1 / (2 * h + 1), p = (i + h + 1) * 3, m = (i - h) * 3, o = i * 3; b[o] = (SUM[p] - SUM[m]) * k; b[o + 1] = (SUM[p + 1] - SUM[m + 1]) * k; b[o + 2] = (SUM[p + 2] - SUM[m + 2]) * k; } }
function ease(src, out, w) { pass(src, MID, w); pass(MID, out, w); }

export class Dragon {
  constructor(parent, C = VERMILION, opts = {}) {
    this.C = C;
    this.group = new THREE.Group();
    parent.add(this.group);
    this.R = opts.radius ?? 1.18;
    this.len = this.lenTarget = opts.length ?? 62;
    this.px = new Float32Array(CAP); this.py = new Float32Array(CAP); this.pz = new Float32Array(CAP);
    this.hd = 0; this.cnt = 0;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.c = new Float32Array(RINGS * 3); this.T = new Float32Array(RINGS * 3); this.B = new Float32Array(RINGS * 3); this.N = new Float32Array(RINGS * 3);
    this.t = 0; this.jaw = 0; this.jawT = 0; this.wave = 1; this.pulse = -99; this.pulseK = 0; this.dip = opts.dip ?? 1;

    // Body.
    const g = new THREE.BufferGeometry(), n = RINGS * (SIDES + 1), ab = new Float32Array(n * 2), idx = [];
    this.bp = new Float32Array(n * 3); this.bn = new Float32Array(n * 3);
    for (let i = 0; i < RINGS; i++) for (let j = 0; j <= SIDES; j++) {
      const k = i * (SIDES + 1) + j; ab[k * 2] = i / (RINGS - 1); ab[k * 2 + 1] = (j / SIDES) * 2 - 1;
      if (i < RINGS - 1 && j < SIDES) { const a = k, b = k + SIDES + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    this.aP = new THREE.BufferAttribute(this.bp, 3).setUsage(THREE.DynamicDrawUsage); this.aN = new THREE.BufferAttribute(this.bn, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aP); g.setAttribute('normal', this.aN); g.setAttribute('ab', new THREE.BufferAttribute(ab, 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 4)); g.setIndex(idx);
    const u3 = (a) => ({ value: new THREE.Vector3(...a) });
    const m = creatureMaterial({
      fog: 0.4, ...SCALES,
      fbody: 'vec3 uGlowAdd = vec3(0.);' + SCALES.fbody, ftail: 'c += uGlowAdd;',
      uniforms: { uLen: { value: 60 }, uPulse: { value: -99 }, uPulseK: { value: 0 }, cDeep: u3(C.deep), cBase: u3(C.base), cGold: u3(C.gold), cBelly: u3(C.belly) },
    });
    this.bodyMat = m;
    this.body = new THREE.Mesh(g, m); this.body.frustumCulled = false;
    this.group.add(this.body);

    // Dorsal spines, one dynamic buffer.
    this.spN = 64;
    const sg = new THREE.BufferGeometry(), sn = this.spN * 4, sc = new Float32Array(sn * 4), si = [];
    this.sp = new Float32Array(sn * 3); this.spn = new Float32Array(sn * 3);
    for (let i = 0; i < this.spN; i++) { const o = i * 4; sc.set([...C.gold, 0.6, ...C.base, 0.8, ...C.maneB, 0.55, ...C.gold, 0.6], o * 4); si.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    this.sP = new THREE.BufferAttribute(this.sp, 3).setUsage(THREE.DynamicDrawUsage); this.sN = new THREE.BufferAttribute(this.spn, 3).setUsage(THREE.DynamicDrawUsage);
    sg.setAttribute('position', this.sP); sg.setAttribute('normal', this.sN); sg.setAttribute('color', new THREE.BufferAttribute(sc, 4)); sg.setIndex(si);
    const plain = (this.partMat = creatureMaterial({ side: THREE.DoubleSide, fog: 0.4 }));
    this.spines = new THREE.Mesh(sg, plain); this.spines.frustumCulled = false; this.group.add(this.spines);

    const h = opts.shareHead || buildHead(C);
    this.headGeo = h;
    this.head = new THREE.Mesh(h.head, plain); this.jawM = new THREE.Mesh(h.jaw, plain);
    this.jawM.position.set(0, -0.135, -0.02);
    this.head.add(this.jawM); this.head.matrixAutoUpdate = false; this.head.frustumCulled = false; this.jawM.frustumCulled = false;
    this.group.add(this.head);
    const leg = buildLeg(C);
    this.legs = [0, 1, 2, 3].map(() => { const l = new THREE.Mesh(leg, plain); l.matrixAutoUpdate = false; l.frustumCulled = false; this.group.add(l); return l; });

    const r = makeRng(31), mix = (a, b, t) => [0, 1, 2].map((i) => lerp(a[i], b[i], t));
    this.mane = Array.from({ length: 74 }, (_, i) => { const q = i / 74; return { a: lerp(-0.6, 8.5, q) + r.range(-0.4, 0.4), f: r.range(-1.55, 1.55) * lerp(1.1, 0.45, q), l: r.range(3.4, 7.6), p: r() * TAU, w: r.range(0.1, 0.23), lift: r.range(0.35, 1.7) * lerp(1.15, 0.7, q) }; });
    this.tail = Array.from({ length: 22 }, (_, i) => ({ f: (i / 22) * TAU * 3, l: r.range(4, 11.5), p: r() * TAU, w: r.range(0.12, 0.26), o: r.range(0.5, 1.6) }));
    const K = 10;
    this.hair = new Ribbons(this.group, this.mane.length + this.tail.length, K, { fog: 0.4, color: (s, t) => { const q = s < this.mane.length ? smooth(0.15 + (s % 3) * 0.12, 1, t) : smooth(0, 0.8, t); return [...mix(C.maneA, C.maneB, q), lerp(0.95, 0.6, q)]; } });
    this.wk = 15;
    this.whisk = new Ribbons(this.group, 7, this.wk, { fog: 0.4, tuft: 0, color: (s, t) => [...(s < 2 ? mix(C.gold, C.horn, t) : mix(C.maneB, C.gold, t)), 0.55] });
    this.chains = [new Chain(this.wk, 10.5), new Chain(this.wk, 10.5), ...Array.from({ length: 5 }, (_, i) => new Chain(this.wk, 3 + (i % 3)))];
    this.basis = new THREE.Matrix4(); this.anchor = new THREE.Vector3();
    this.reset(0, 0, 0); this.skin({ x: 0, y: 4, z: 34 });
  }

  reset(x, y, z) {
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.cnt = 0; this.hd = 0;
    for (let i = CAP - 200; i >= 0; i--) this.pushPoint(x, y, z + i * STEP);
    this.chains.forEach((c) => (c.fresh = true));
    this.sample();
  }
  // Begin with a line already drawn: fn(d) is the point d behind the head.
  prime(fn) { const p = fn(0); this.pos.set(...p); this.vel.set(0, 0, 0); this.cnt = 0; this.hd = 0; for (let i = CAP - 2; i >= 0; i--) this.pushPoint(...fn(i * STEP)); this.chains.forEach((c) => (c.fresh = true)); this.sample(); }
  pushPoint(x, y, z) { this.hd = (this.hd + CAP - 1) % CAP; this.px[this.hd] = x; this.py[this.hd] = y; this.pz[this.hd] = z; if (this.cnt < CAP) this.cnt++; }

  // Chase a point on the plane. Older ink drifts back towards the viewer.
  step(dt, tx, ty, tz = 0, { k = 8.5, vmax = 78, drift = null } = {}) {
    this.t += dt;
    const p = this.pos, v = this.vel;
    let dx = (tx - p.x) * k, dy = (ty - p.y) * k, dz = (tz - p.z) * k;
    const l = Math.hypot(dx, dy, dz); if (l > vmax) { dx *= vmax / l; dy *= vmax / l; dz *= vmax / l; }
    const a = 1 - Math.exp(-dt * 16);
    v.x += (dx - v.x) * a; v.y += (dy - v.y) * a; v.z += (dz - v.z) * a;
    const sp = Math.hypot(v.x, v.y);
    const dr = (drift ?? lerp(15, 3.2, smooth(4, 26, sp))) * dt;
    for (let i = 0; i < this.cnt; i++) this.pz[(this.hd + i) % CAP] += dr;
    const ox = this.px[this.hd], oy = this.py[this.hd], oz = this.pz[this.hd];
    p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
    const d = Math.hypot(p.x - ox, p.y - oy, p.z - oz), m = Math.min(40, Math.floor(d / STEP));
    for (let i = 1; i <= m; i++) { const q = (i * STEP) / d; this.pushPoint(lerp(ox, p.x, q), lerp(oy, p.y, q), lerp(oz, p.z, q)); }
    this.moved = Math.hypot(v.x * dt, v.y * dt);
    this.len = damp(this.len, this.lenTarget, 3.2, dt);
    this.jaw = damp(this.jaw, this.jawT, 14, dt);
    if (this.pulseK > 0) { this.pulse += dt * 130; if (this.pulse > this.len + 20) this.pulseK = 0; }
    this.sample();
  }
  fire(k = 1.6) { this.pulse = -4; this.pulseK = k; }

  // Lay evenly spaced rings along the drawn line.
  sample() {
    const { c, px, py, pz, hd, cnt } = this, ds = this.len / (RINGS - 1);
    this.ds = ds;
    let x = this.pos.x, y = this.pos.y, z = this.pos.z, i = 0, need = 0, acc = 0, k = 0;
    c[0] = x; c[1] = y; c[2] = z; k = 1; need = ds;
    while (k < RINGS && i < cnt) {
      const j = (hd + i) % CAP, nx = px[j], ny = py[j], nz = pz[j], l = Math.hypot(nx - x, ny - y, nz - z);
      if (l < 1e-5) { i++; continue; }
      while (k < RINGS && acc + l >= need) { const q = (need - acc) / l; c[k * 3] = lerp(x, nx, q); c[k * 3 + 1] = lerp(y, ny, q); c[k * 3 + 2] = lerp(z, nz, q); k++; need += ds; }
      acc += l; x = nx; y = ny; z = nz; i++;
    }
    for (; k < RINGS; k++) { c[k * 3] = c[k * 3 - 3]; c[k * 3 + 1] = c[k * 3 - 2]; c[k * 3 + 2] = c[k * 3 - 1] + ds; }
  }
  radius(a) { const t = a / this.len; return this.R * lerp(0.74, 1, smooth(0, 10, a)) * Math.max(0.05, (1 - smooth(0.42, 1.02, t)) ** 0.75); }

  // Everything below only matters when a frame is actually drawn.
  skin(cam) {
    const { T, B, N, ds } = this, t = this.t, D = this.disp || (this.disp = new Float32Array(RINGS * 3)), c = this.eased || (this.eased = new Float32Array(RINGS * 3));
    ease(this.c, c, Math.max(1, Math.round(1.6 / ds)));
    for (let i = 0; i < RINGS; i++) { // swim + dip beneath the viewer
      const a = i * ds, o = i * 3, i0 = Math.max(0, i - 2) * 3, i1 = Math.min(RINGS - 1, i + 2) * 3;
      let tx = c[i0] - c[i1], ty = c[i0 + 1] - c[i1 + 1], tz = c[i0 + 2] - c[i1 + 2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      const amp = this.wave * smooth(2, 18, a) * 0.85, s = Math.sin(a * 0.24 - t * 5.2) * amp, w = Math.cos(a * 0.17 - t * 3.9) * amp * 0.6;
      // perpendicular to the stroke in the plane, and in depth
      const sl = Math.hypot(tx, ty) + 0.25, sx = -ty / sl, sy = tx / sl, z = c[o + 2], dip = this.dip * smooth(9, 32, z);
      D[o] = c[o] + sx * s + (Math.abs(tz) > 0.8 ? s : 0) * 0.8 + Math.sign(c[o] || 1) * dip * 3; D[o + 1] = c[o + 1] + sy * s - dip * 17; D[o + 2] = z + w;
    }
    // Directions, averaged along the body. Where they cancel the line has doubled back,
    // so turn through depth there: the fold gets a round end instead of a cut one.
    for (let i = 0; i < RINGS; i++) { const o = i * 3, i0 = Math.max(0, i - 1) * 3, i1 = Math.min(RINGS - 1, i + 1) * 3, ex = D[i0] - D[i1], ey = D[i0 + 1] - D[i1 + 1], ez = D[i0 + 2] - D[i1 + 2], l = Math.hypot(ex, ey, ez) || 1; RAW[o] = ex / l; RAW[o + 1] = ey / l; RAW[o + 2] = ez / l; }
    pass(RAW, T, Math.max(2, Math.round((1.3 * this.R) / ds)));
    const bp = this.bp, bn = this.bn, W = SIDES + 1;
    for (let i = 0, bx = 0, by = 0.6, bz = 0.8; i < RINGS; i++) {
      const o = i * 3; let tx = T[o], ty = T[o + 1], tz = T[o + 2], l = Math.hypot(tx, ty, tz); tz -= 1 - l; l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      // Carry the last ring's frame along the line, then let its back settle upwards.
      let q = bx * tx + by * ty + bz * tz; bx -= tx * q; by -= ty * q; bz -= tz * q; l = Math.hypot(bx, by, bz) || 1; bx /= l; by /= l; bz /= l;
      let nx = ty * bz - tz * by, ny = tz * bx - tx * bz, nz = tx * by - ty * bx; q = 0.6 * ty + 0.8 * tz; const ux = -tx * q, uy = 0.6 - ty * q, uz = 0.8 - tz * q, sure = Math.hypot(ux, uy, uz);
      const an = Math.atan2(ux * nx + uy * ny + uz * nz, ux * bx + uy * by + uz * bz) * (i ? Math.min(1, 0.34 * ds * sure) : 1), cw = Math.cos(an), sw = Math.sin(an); bx = bx * cw + nx * sw; by = by * cw + ny * sw; bz = bz * cw + nz * sw; nx = ty * bz - tz * by; ny = tz * bx - tx * bz; nz = tx * by - ty * bx;
      T[o] = tx; T[o + 1] = ty; T[o + 2] = tz; B[o] = bx; B[o + 1] = by; B[o + 2] = bz; N[o] = nx; N[o + 1] = ny; N[o + 2] = nz;
      const r = this.radius(i * ds);
      for (let j = 0; j <= SIDES; j++) {
        const a = ((j / SIDES) * 2 - 1) * Math.PI, ca = Math.cos(a), sa = Math.sin(a), k = (i * W + j) * 3, rr = r * (ca < -0.4 ? 0.9 : 1 + 0.07 * Math.max(0, ca) ** 6);
        const vx = bx * ca + nx * sa, vy = by * ca + ny * sa, vz = bz * ca + nz * sa;
        bp[k] = D[o] + vx * rr; bp[k + 1] = D[o + 1] + vy * rr; bp[k + 2] = D[o + 2] + vz * rr; bn[k] = vx; bn[k + 1] = vy; bn[k + 2] = vz;
      }
    }
    this.aP.needsUpdate = this.aN.needsUpdate = true;
    this.bodyMat.uniforms.uLen.value = this.len; this.bodyMat.uniforms.uPulse.value = this.pulse; this.bodyMat.uniforms.uPulseK.value = this.pulseK;

    // Spines.
    const F = this.F || (this.F = {}), sp = this.sp, sn = this.spn;
    for (let i = 0; i < this.spN; i++) {
      const a = lerp(1.5, this.len * 0.93, i / (this.spN - 1)), f = this.at(a, F), r = this.radius(a), h = (1.15 + 0.35 * Math.sin(i * 1.7)) * r * 0.85 + 0.12, w = (this.len / this.spN) * 0.62, k = i * 12;
      const sway = Math.sin(a * 0.4 - t * 6) * 0.25;
      const base = r * 0.9;
      const put = (m, fw, up, sd) => { sp[k + m * 3] = f.x + f.bx * up + f.tx * fw + f.nx * sd; sp[k + m * 3 + 1] = f.y + f.by * up + f.ty * fw + f.ny * sd; sp[k + m * 3 + 2] = f.z + f.bz * up + f.tz * fw + f.nz * sd; };
      put(0, w * 0.5, base, 0); put(1, -w * 0.5, base, 0); put(2, -w * 0.7, base + h * 0.75, sway * 0.4); put(3, -w * 1.5, base + h, sway);
      for (let m = 0; m < 4; m++) { sn[k + m * 3] = f.nx + f.bx; sn[k + m * 3 + 1] = f.ny + f.by; sn[k + m * 3 + 2] = f.nz + f.bz; }
    }
    this.sP.needsUpdate = this.sN.needsUpdate = true;

    // Head sits just ahead of the first ring.
    const f = this.at(0, F), H = HEAD * (this.R / 1.18), e = this.head.matrix.elements;
    const nod = Math.sin(t * 2.3) * 0.06;
    _z.set(f.tx, f.ty + nod, f.tz); if (this.look) _z.addScaledVector(this.look, 0.35); _z.normalize();
    _y.set(f.bx, f.by, f.bz); _y.addScaledVector(_z, -_y.dot(_z)).normalize(); _x.crossVectors(_y, _z);
    e[0] = _x.x * H; e[1] = _x.y * H; e[2] = _x.z * H; e[4] = _y.x * H; e[5] = _y.y * H; e[6] = _y.z * H; e[8] = _z.x * H; e[9] = _z.y * H; e[10] = _z.z * H;
    e[12] = f.x + _z.x * H * 0.32; e[13] = f.y + _z.y * H * 0.32; e[14] = f.z + _z.z * H * 0.32;
    this.head.matrixWorldNeedsUpdate = true;
    this.jawM.rotation.x = 0.1 + this.jaw * 0.62 + Math.sin(t * 1.7) * 0.03;

    // Legs paddle.
    [[0.13, 1], [0.13, -1], [0.52, 1], [0.52, -1]].forEach(([q, s], i) => {
      const a = i < 2 ? 9 + this.len * q * 0.55 : this.len * q, g = this.at(a, F), r = this.radius(a), l = this.legs[i], sc = r * 1.2, sw = Math.sin(t * 3.1 + i * 1.9) * 0.28;
      _z.set(g.tx, g.ty, g.tz); _y.set(g.bx, g.by, g.bz); _x.set(g.nx, g.ny, g.nz).multiplyScalar(s);
      _m.makeBasis(_x, _y, _z); _m2.makeRotationX(sw); _m.multiply(_m2); _m2.makeRotationZ(sw * 0.4 - 0.15); _m.multiply(_m2); _m2.makeScale(sc, sc, sc); _m.multiply(_m2);
      _m.setPosition(g.x + _x.x * r * 0.55 - _y.x * r * 0.35, g.y + _x.y * r * 0.55 - _y.y * r * 0.35, g.z + _x.z * r * 0.55 - _y.z * r * 0.35);
      l.matrix.copy(_m); l.matrixWorldNeedsUpdate = true;
    });

    // Mane streams along the neck; tail tuft off the end.
    const K = this.hair.K; let s = 0;
    for (const m of this.mane) {
      for (let k = 0; k < K; k++) {
        const u = k / (K - 1), a = m.a + u * m.l, g = this.at(a, F), r = this.radius(a), an = m.f + Math.sin(t * 5 + m.p + u * 3.4) * 0.22 * u, up = r * 0.75 + (m.lift * u + Math.sin(t * 6.3 + m.p * 2 - u * 5) * 0.34 * u) * (this.R / 1.18);
        const ca = Math.cos(an) * up, sa = Math.sin(an) * up;
        this.hair.set(s, k, g.x + g.bx * ca + g.nx * sa, g.y + g.by * ca + g.ny * sa, g.z + g.bz * ca + g.nz * sa, m.w * Math.sin(Math.min(1, u * 1.4 + 0.18) * Math.PI * 0.92) * (this.R / 1.18));
      }
      s++;
    }
    const g = this.at(this.len * 0.97, F), ex = g.x, ey = g.y, ez = g.z, bx = g.bx, by = g.by, bz = g.bz, nx = g.nx, ny = g.ny, nz = g.nz, tx = g.tx, ty = g.ty, tz = g.tz;
    for (const m of this.tail) {
      for (let k = 0; k < K; k++) {
        const u = k / (K - 1), sp2 = Math.sin(u * 2.4) * m.o, an = m.f + Math.sin(t * 3.4 + m.p + u * 2.5) * 0.4, ca = Math.cos(an) * sp2, sa = Math.sin(an) * sp2, w = Math.sin(t * 5 - u * 4 + m.p) * u * 0.8;
        this.hair.set(s, k, ex - tx * u * m.l + bx * (ca + w) + nx * sa, ey - ty * u * m.l + by * (ca + w) + ny * sa, ez - tz * u * m.l + bz * (ca + w) + nz * sa, m.w * Math.sin(Math.min(1, u + 0.12) * Math.PI) * 1.1);
      }
      s++;
    }
    this.hair.commit(cam);

    // Whiskers and beard.
    const dt = clamp(this.t - (this.wt ?? this.t), 0, 0.05); this.wt = this.t;
    const wind = [-this.vel.x * 0.5, -this.vel.y * 0.5 - 4, 34];
    this.chains.forEach((ch, i) => {
      if (i < 2) _x.set(i ? 0.1 : -0.1, 0.03, 0.55); else _x.set((i - 4) * 0.035, -0.23, 0.5 - Math.abs(i - 4) * 0.08);
      _x.applyMatrix4(this.head.matrix);
      if (dt > 0 || ch.fresh) ch.step(Math.max(dt, 1 / 240), _x.x, _x.y, _x.z, i < 2 ? [wind[0] + (i ? 14 : -14), wind[1] + 8, wind[2]] : wind, t, i * 1.7);
      for (let k = 0; k < this.wk; k++) this.whisk.set(i, k, ch.p[k * 3], ch.p[k * 3 + 1], ch.p[k * 3 + 2], (i < 2 ? 0.15 : 0.17) * (1 - (k / this.wk) * 0.8));
    });
    this.whisk.commit(cam);
  }

  // Interpolated frame at an arc distance from the head.
  at(a, o = {}) {
    const x = clamp(a / this.ds, 0, RINGS - 1.001), i = Math.floor(x), q = x - i, A = i * 3, Z = A + 3, { disp: D, T, B, N } = this;
    o.x = lerp(D[A], D[Z], q); o.y = lerp(D[A + 1], D[Z + 1], q); o.z = lerp(D[A + 2], D[Z + 2], q);
    o.tx = lerp(T[A], T[Z], q); o.ty = lerp(T[A + 1], T[Z + 1], q); o.tz = lerp(T[A + 2], T[Z + 2], q);
    o.bx = lerp(B[A], B[Z], q); o.by = lerp(B[A + 1], B[Z + 1], q); o.bz = lerp(B[A + 2], B[Z + 2], q);
    o.nx = lerp(N[A], N[Z], q); o.ny = lerp(N[A + 1], N[Z + 1], q); o.nz = lerp(N[A + 2], N[Z + 2], q);
    return o;
  }
  materials() { return [this.bodyMat, this.partMat, this.hair.material, this.whisk.material]; }
  setU(k, v) { for (const m of this.materials()) m.uniforms[k].value = v; }
}
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
export { RINGS };
