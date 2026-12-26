// Everything that bursts, blooms, trails or follows.
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, makeRng, smooth } from '../core/util.js';
import { U, mat, preserveDepth } from '../render/shared.js';

const rnd = makeRng(424242);
export const KIND = { petal: 0, ink: 1, spark: 2, smoke: 3, drop: 4 };

// ---------------------------------------------------------------- particles
export class Particles {
  constructor(parent, cap) {
    this.cap = cap; this.i = 0; this.time = { value: 0 };
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = ['a', 'b', 'c', 'd'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k + '4', a); return a; });
    this.at[0].array.fill(-99);
    g.instanceCount = cap;
    const m = preserveDepth(mat({
      uniforms: { uT: this.time }, side: THREE.DoubleSide,
      vert: /* glsl */ `
in vec4 a4, b4, c4, d4; uniform float uT; out vec2 q; out vec4 col; out float k, age, sd, sh; out vec3 wp;
void main(){
  float t = uT - a4.w; age = t / max(b4.w, .001);
  if (age < 0. || age >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  k = floor(c4.w); sd = fract(c4.w); q = position.xy; col = vec4(c4.rgb, 1.);
  float dr = d4.z, e = dr > .001 ? (1. - exp(-dr * t)) / dr : t;
  vec3 p = a4.xyz + b4.xyz * e + vec3(0., -d4.w, 0.) * t * t * .5;
  if (k < .5) p += vec3(sin(t * 3. + sd * 40.), cos(t * 2.3 + sd * 17.), 0.) * .7 * min(t, 1.);
  vec4 w = modelMatrix * vec4(p, 1.);
  float s = d4.x * (k > .5 && k < 1.5 ? smoothstep(0., .12, age) : k > 2.5 && k < 3.5 ? .5 + age * 1.6 : 1.);
  float an = d4.y * t + sd * 50.; vec3 c = vec3(position.xy * s, 0.);
  c.xy = mat2(cos(an), -sin(an), sin(an), cos(an)) * c.xy;
  sh = 1.;
  if (k < .5) { float f = t * (4. + sd * 5.) + sd * 30.; c.yz = mat2(cos(f), -sin(f), sin(f), cos(f)) * c.yz; sh = .72 + .28 * sin(f); }
  if (k > 3.5) { // stretched along its flight
    vec3 v = mat3(viewMatrix * modelMatrix) * (b4.xyz * exp(-dr * t) + vec3(0., -d4.w * t, 0.)); vec2 n = normalize(v.xy + 1e-4); float l = clamp(length(v) * .035, 1., 5.);
    c = vec3(n * position.y * s * l + vec2(-n.y, n.x) * position.x * s, 0.);
  }
  vec4 mv = viewMatrix * w; mv.xyz += c; wp = w.xyz;
  col.a = smoothstep(1.5, 5., -mv.z);
  gl_Position = projectionMatrix * mv;
}`,
      frag: /* glsl */ `
in vec2 q; in vec4 col; in float k, age, sd, sh; in vec3 wp;
void main(){
  float a = 0.; vec3 c = col.rgb; float add = 0.; float r = length(q);
  if (k < .5) { // petal
    vec2 p = q; float e = length(p * vec2(1.3, .82) - vec2(0., .04));
    a = smoothstep(.84, .72, e) * (1. - smoothstep(.17, .07, length(p - vec2(0., .97)))); c *= sh * (.86 + .2 * p.y); a *= smoothstep(1., .75, age);
  } else if (k < 1.5) { // ink splat
    float n = texture(tNoise, q * .17 + sd * 7.).r * .75 + texture(tNoise, vec2(atan(q.y, q.x) * .32, sd * 9.)).g * .5;
    a = smoothstep(.0, .06, .92 - r - n * .62 - smoothstep(.45, 1., age) * .8 * n); c = uInk;
  } else if (k < 2.5) { // spark
    a = exp(-r * r * 5.) * (1. - age); add = 1.; c *= 1.5;
  } else if (k < 3.5) { // smoke
    float n = texture(tNoise, q * .2 + sd * 5. + age * .12).r; a = smoothstep(1., .1, r + n * .55) * (1. - age) * .5; c = mix(uInk, c, step(.02, dot(c, vec3(1.))));
  } else { // streak
    a = (1. - smoothstep(.35, 1., abs(q.x))) * (1. - q.y * q.y) * (1. - age * age); add = step(1., max(c.r, max(c.g, c.b)));
  }
  a *= col.a;
  if (a < .004) discard;
  outColor = vec4(c * a, a * (1. - add * .85));
}`,
    }));
    m.blendSrc = THREE.OneFactor;
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 30;
    parent.add(this.mesh);
    this.lo = cap; this.hi = 0;
  }
  put(kind, x, y, z, vx, vy, vz, life, size, rgb, { spin = 0, drag = 0, grav = 0 } = {}) {
    const i = this.i, o = i * 4, [a, b, c, d] = this.at.map((t) => t.array);
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = this.time.value;
    b[o] = vx; b[o + 1] = vy; b[o + 2] = vz; b[o + 3] = life;
    c[o] = rgb[0]; c[o + 1] = rgb[1]; c[o + 2] = rgb[2]; c[o + 3] = kind + rnd() * 0.98;
    d[o] = size; d[o + 1] = spin; d[o + 2] = drag; d[o + 3] = grav;
    this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i + 1);
    this.i = (i + 1) % this.cap;
    if (this.i === 0) { this.lo = 0; this.hi = this.cap; }
  }
  flush() {
    if (this.hi <= this.lo) return;
    for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * 4, (this.hi - this.lo) * 4); a.needsUpdate = true; }
    this.lo = this.cap; this.hi = 0;
  }
}

// ---------------------------------------------------------------- ensō strokes
const SEGS = 132;
export class Rings {
  constructor(parent, n = 7) {
    this.list = Array.from({ length: n }, () => {
      const g = new THREE.BufferGeometry(), pos = new Float32Array(SEGS * 2 * 3), uv = new Float32Array(SEGS * 4), idx = [];
      for (let i = 0; i < SEGS; i++) { uv.set([i / (SEGS - 1), -1, i / (SEGS - 1), 1], i * 4); if (i < SEGS - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
      const u = { uAge: { value: 1 }, uSeed: { value: 0 }, uLenK: { value: 1 }, uGold: { value: 0 }, uTint: { value: new THREE.Vector3(1, 0.8, 0.35) } };
      const m = preserveDepth(mat({
        uniforms: u, side: THREE.DoubleSide, depthTest: false,
        vert: 'out vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        frag: /* glsl */ `
in vec2 q; uniform float uAge, uSeed, uLenK, uGold; uniform vec3 uTint;
void main(){
  float draw = smoothstep(.0, .16, uAge);
  if (q.x > draw * 1.02) discard;
  float along = q.x * uLenK;
  float br = texture(tNoise, vec2(q.y * .34 + uSeed, along * .16 + uSeed * 3.)).b;
  float fi = texture(tNoise, vec2(q.y * 1.15 + uSeed * 2., along * .3)).b;
  float hair = br * .5 + fi * .6;
  float dry = mix(.16, .98, smoothstep(.02, .95, q.x)) + smoothstep(.35, 1., uAge) * .85;
  float edge = 1. - smoothstep(.62, 1., abs(q.y) + (br - .5) * .62);
  float a = smoothstep(dry - .1, dry + .1, hair + .3 + (1. - abs(q.y)) * .12) * edge;
  if (a < .01) discard;
  vec3 c = mix(uInk, uTint * (1. + .9 * (1. - uAge)), uGold);
  outColor = vec4(c, a * smoothstep(1., .82, uAge));
}`,
      }));
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 28; mesh.visible = false; parent.add(mesh);
      // Paper flash inside the circle.
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEGS + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage));
      const fr = new Float32Array(SEGS + 1); fr.fill(1, 1); fg.setAttribute('rr', new THREE.BufferAttribute(fr, 1)); const fi = []; for (let i = 0; i < SEGS; i++) fi.push(0, 1 + i, 1 + ((i + 1) % SEGS)); fg.setIndex(fi);
      const fm = preserveDepth(mat({ uniforms: u, side: THREE.DoubleSide, depthTest: false, vert: 'in float rr; out float r; out vec2 p; void main(){ r = rr; p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        frag: /* glsl */ `in float r; in vec2 p; uniform float uAge, uGold, uSeed; uniform vec3 uTint;
void main(){ float n = texture(tNoise, p * .02 + uSeed).r; float a = exp(-uAge * 10.) * (.1 + .5 * smoothstep(.35, 1., r + (n - .5) * .5)); vec3 c = mix(vec3(1.02, 1., .94), uTint * 1.25, .2 + uGold * .6); outColor = vec4(c, a * .6); }` }));
      const fill = new THREE.Mesh(fg, fm); fill.frustumCulled = false; fill.renderOrder = 27; fill.visible = false; parent.add(fill);
      return { g, fg, mesh, fill, u, age: 9, life: 1 };
    });
    this.i = 0;
  }
  // poly: closed polygon on the z = 0 plane.
  draw(poly, m, { gold = 0, width = 1, life = 1.15, tint = [1, 0.78, 0.32], z = 0 } = {}) {
    const R = this.list[this.i]; this.i = (this.i + 1) % this.list.length;
    const n = poly.length / 2, L = []; let tot = 0;
    for (let i = 0; i <= n; i++) { L.push(tot); const a = i % n, b = (i + 1) % n; tot += Math.hypot(poly[b * 2] - poly[a * 2], poly[b * 2 + 1] - poly[a * 2 + 1]); }
    tot = L[n];
    const over = 1.05, P = R.g.attributes.position.array, F = R.fg.attributes.position.array, W = clamp(m.r * 0.16, 0.7, 2.5) * width, sd = rnd();
    const at = (d) => { d = ((d % tot) + tot) % tot; let i = 0; while (i < n - 1 && L[i + 1] < d) i++; const t = (d - L[i]) / (L[i + 1] - L[i] || 1), a = i % n, b = (i + 1) % n; return [lerp(poly[a * 2], poly[b * 2], t), lerp(poly[a * 2 + 1], poly[b * 2 + 1], t)]; };
    for (let i = 0; i < SEGS; i++) {
      const t = i / (SEGS - 1), d = tot * (1 - t * over), a = at(d), b = at(d - 0.6);
      let nx = a[1] - b[1], ny = b[0] - a[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const w = W * (0.55 + 0.75 * Math.exp(-((t - 0.06) ** 2) * 60) + 0.35 * Math.sin(t * 9 + sd * 6) * 0.4) * (1 - 0.35 * t), spir = 1 + (t - 0.5) * 0.05;
      const x = m.cx + (a[0] - m.cx) * spir, y = m.cy + (a[1] - m.cy) * spir;
      P.set([x - nx * w, y - ny * w, z, x + nx * w, y + ny * w, z], i * 6); F.set([x, y, z], (i + 1) * 3);
    }
    F.set([m.cx, m.cy, z], 0);
    R.g.attributes.position.needsUpdate = R.fg.attributes.position.needsUpdate = true;
    R.u.uSeed.value = sd; R.u.uLenK.value = tot / 14; R.u.uGold.value = gold; R.u.uTint.value.set(...tint);
    R.age = 0; R.life = life; R.cx = m.cx; R.cy = m.cy; R.z = z; R.mesh.visible = R.fill.visible = true;
    return R;
  }
  circle(x, y, r, opt) { const p = []; for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU - Math.PI / 2; p.push(x + Math.cos(a) * r, y + Math.sin(a) * r); } return this.draw(p, { cx: x, cy: y, r }, opt); }
  update(dt) {
    for (const R of this.list) {
      if (!R.mesh.visible) continue;
      R.age += dt / R.life;
      if (R.age >= 1) { R.mesh.visible = R.fill.visible = false; continue; }
      R.u.uAge.value = R.age;
      const s = 1 + 0.16 * (1 - Math.exp(-R.age * 4)), dz = -26 * smooth(0.12, 1, R.age);
      for (const o of [R.mesh, R.fill]) { o.scale.set(s, s, 1); o.position.set(R.cx * (1 - s), R.cy * (1 - s), dz); }
    }
  }
}

// Dotted promise of a circle about to close.
export class Hint {
  constructor(parent) {
    this.n = 40;
    const g = new THREE.BufferGeometry(); this.p = new Float32Array(this.n * 3); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    const id = new Float32Array(this.n); for (let i = 0; i < this.n; i++) id[i] = i / this.n; g.setAttribute('id', new THREE.BufferAttribute(id, 1));
    this.u = { uA: { value: 0 }, uS: { value: 1 } };
    const m = preserveDepth(mat({ uniforms: this.u, depthTest: false, vert: 'in float id; uniform float uS; out float f; void main(){ f = id; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(560. / -mv.z, 4., 30.) * uS * (.8 + .3 * sin(uTime * 9. - id * 40.)); }',
      // Vermilion on a rim of paper by day, gold by night: legible over anything.
      frag: 'in float f; uniform float uA; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .8, r) * uA; if (a < .01) discard; outColor = vec4(mix(uPaper, mix(vec3(.88, .13, .05), vec3(1.6, 1.2, .5), uNight), smoothstep(.74, .6, r)), a); }' }));
    this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 29; parent.add(this.mesh);
    this.a = 0;
  }
  line(ax, ay, bx, by, bend = 0.12) { for (let i = 0; i < this.n; i++) { const t = (i + 0.5) / this.n, h = Math.sin(t * Math.PI) * bend, dx = bx - ax, dy = by - ay; this.p[i * 3] = ax + dx * t - dy * h; this.p[i * 3 + 1] = ay + dy * t + dx * h; this.p[i * 3 + 2] = 0; } this.mesh.geometry.attributes.position.needsUpdate = true; }
  circle(x, y, r, phase, part = 1) { for (let i = 0; i < this.n; i++) { const a = phase + (i / this.n) * TAU * part; this.p[i * 3] = x + Math.cos(a) * r; this.p[i * 3 + 1] = y + Math.sin(a) * r; this.p[i * 3 + 2] = 0; } this.mesh.geometry.attributes.position.needsUpdate = true; }
  show(a, dt) { this.a = damp(this.a, a, 12, dt); this.u.uA.value = this.a; this.mesh.visible = this.a > 0.01; }
}

// ---------------------------------------------------------------- freed spirits
// What is remembered folds itself into a paper crane and keeps the dragon company.
function craneGeo() {
  const P = [], W = [], H = [];
  const tri = (a, b, c, sh) => { for (const v of [a, b, c]) { P.push(v[0], v[1], v[2]); W.push(v[3] || 0); H.push(sh); } };
  for (const s of [-1, 1]) {
    const f = [s * 0.05, 0.1, -0.3], k = [s * 0.05, 0.1, 0.34], m = [s * 0.62, 0.1, -0.24, 0.5], n = [s * 0.62, 0.1, 0.26, 0.5], t = [s * 1.42, 0.1, 0.1, 1];
    s < 0 ? (tri(f, m, k, 1), tri(k, m, n, 0.84), tri(m, t, n, 0.94)) : (tri(f, k, m, 1), tri(k, n, m, 0.84), tri(m, n, t, 0.94));
    tri([0, 0.2, 0], [s * 0.14, 0, 0], [0, 0, -0.36], 0.9); tri([0, 0.2, 0], [0, 0, 0.36], [s * 0.14, 0, 0], 0.8);
    tri([0, -0.2, 0], [0, 0, -0.36], [s * 0.14, 0, 0], 0.66); tri([0, -0.2, 0], [s * 0.14, 0, 0], [0, 0, 0.36], 0.6);
    tri([s * 0.075, 0.02, -0.2], [0, -0.06, -0.3], [0, 0.72, -0.82], 0.92 - s * 0.1); tri([0, 0.72, -0.82], [s * 0.05, 0.6, -0.78], [0, 0.5, -1.12], 0.8 - s * 0.1);
    tri([s * 0.075, 0.02, 0.2], [0, 0.72, 0.95], [0, -0.06, 0.3], 0.86 - s * 0.1);
  }
  return [P, W, H];
}
export class Flock {
  constructor(parent, cap) {
    this.cap = cap; this.b = [];
    const g = new THREE.InstancedBufferGeometry(), [P, W, H] = craneGeo();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('wing', new THREE.Float32BufferAttribute(W, 1)); g.setAttribute('facet', new THREE.Float32BufferAttribute(H, 1));
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); this.v = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); this.c = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.a); g.setAttribute('iV', this.v); g.setAttribute('iC', this.c); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, mat({ side: THREE.DoubleSide,
      vert: /* glsl */ `in vec4 iA, iV, iC; in float wing, facet; out vec3 col; out float vz;
void main(){ float ph = uTime * 9. + iV.w * 40., f = sin(ph) * .62 + .16, f2 = sin(ph - .9) * .8 + .16; vec3 p = position; float x = abs(p.x), sg = sign(p.x);
  if (wing > .1) { float r = min(x, .62), o = max(x - .62, 0.); p.x = sg * (r * cos(f) + o * cos(f2)); p.y += r * sin(f) + o * sin(f2); }
  vec3 F = normalize(iV.xyz + vec3(0., 0., -.001)), R = normalize(cross(F, vec3(0., 1., 0.))), Up = cross(R, F);
  vec3 w = iA.xyz + (R * p.x + Up * p.y - F * p.z) * iA.w; col = iC.rgb * facet * (.94 + .16 * f * step(.1, wing)); vec4 mv = modelViewMatrix * vec4(w, 1.); vz = -mv.z; gl_Position = projectionMatrix * mv; }`,
      frag: /* glsl */ `in vec3 col; in float vz; void main(){ outColor = vec4(col, vz); }` }));
    this.mesh.frustumCulled = false; parent.add(this.mesh);
    this.f = {};
  }
  add(x, y, z, rgb) { if (this.b.length >= this.cap) this.b.shift(); this.b.push({ x, y, z, vx: rnd.range(-9, 9), vy: rnd.range(-3, 12), vz: rnd.range(-4, 10), c: rgb, p: rnd(), arc: rnd.range(0.12, 0.95), a: rnd() * TAU, r: rnd.range(2.2, 6.2), s: rnd.range(0.62, 0.95), out: 0 }); }
  scatter(k) { for (const b of this.b) if (!b.out && rnd() < k) { b.out = 0.001; b.vx += rnd.range(-26, 26); b.vy += rnd.range(-6, 26); b.vz += rnd.range(4, 26); } }
  clear() { this.b.length = 0; }
  update(dt, dragon, t) {
    const A = this.a.array, V = this.v.array, C = this.c.array; let n = 0;
    this.b = this.b.filter((b) => b.out < 3);
    for (const b of this.b) {
      if (b.out) { b.out += dt; b.vy += 7 * dt; b.vz += 12 * dt; } else {
        const f = dragon.at(b.arc * dragon.len, this.f), a = b.a + t * (0.7 + b.p), r = b.r + Math.sin(t * 1.3 + b.p * 30) * 0.8;
        const tx = f.x + (f.bx * Math.cos(a) + f.nx * Math.sin(a)) * r, ty = f.y + (f.by * Math.cos(a) + f.ny * Math.sin(a)) * r, tz = f.z + (f.bz * Math.cos(a) + f.nz * Math.sin(a)) * r;
        const k = 1 - Math.exp(-dt * 2.6);
        b.vx += ((tx - b.x) * 5 - b.vx) * k + rnd.range(-12, 12) * dt; b.vy += ((ty - b.y) * 5 - b.vy) * k + rnd.range(-12, 12) * dt; b.vz += ((tz - b.z) * 5 - b.vz) * k;
      }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const o = n * 4; A[o] = b.x; A[o + 1] = b.y; A[o + 2] = b.z; A[o + 3] = b.s; V[o] = b.vx; V[o + 1] = b.vy * 0.5; V[o + 2] = b.vz - 9; V[o + 3] = b.p; C[o] = b.c[0]; C[o + 1] = b.c[1]; C[o + 2] = b.c[2]; n++;
    }
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0;
    if (n) for (const a of [this.a, this.v, this.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}

// ---------------------------------------------------------------- the pearl
export class Pearl {
  constructor(parent) {
    this.group = new THREE.Group(); parent.add(this.group);
    this.u = { uK: { value: 1 }, uStill: { value: 0 }, uMeter: { value: 0.5 }, uCol: { value: new THREE.Vector3(1.7, 1.25, 0.5) } };
    const quad = new THREE.PlaneGeometry(2, 2);
    const m = preserveDepth(mat({ uniforms: this.u, depthTest: false,
      vert: 'out vec2 q; void main(){ q = position.xy; vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); mv.xy += position.xy * 3.1; gl_Position = projectionMatrix * mv; }',
      frag: /* glsl */ `in vec2 q; uniform float uK, uStill, uMeter; uniform vec3 uCol;
void main(){
  float r = length(q) * 3.1, a = atan(q.x, q.y);
  float core = smoothstep(.56, .46, r); float swirl = texture(tNoise, vec2(a * .16 + r * .3 - uTime * .25, r * .12)).r;
  vec3 c = mix(uCol, vec3(2.1, 2., 1.7), smoothstep(.5, .0, length(q * 3.1 - vec2(-.14, .16)))); c = mix(c, vec3(1.2, .45, .15), core * smoothstep(.45, .62, swirl) * .55);
  float al = core;
  // Three flames licking round it.
  float fl = texture(tNoise, vec2(a * .48 + uTime * .1, r * .16 - uTime * .55)).r;
  float flame = smoothstep(.0, .3, fl - .28 - (r - .5) * .42) * step(.45, r) * smoothstep(1.75, .7, r);
  c = mix(c, uCol * vec3(1., .72, .5), 1. - core); al = max(al, flame * .85);
  float halo = exp(-r * 1.15) * .5; al = max(al, halo);
  // Stillness meter: a thin arc of ink around the pearl.
  float ring = smoothstep(.07, .02, abs(r - 2.15)); float f = (a + 3.14159265) / 6.2831853;
  float on = step(f, uMeter); float ra = ring * mix(.12, .85, on) * (.45 + .55 * uStill);
  c = mix(c, mix(uInk, vec3(.35, .65, .9), uNight * .7), step(al, ra)); al = max(al, ra);
  outColor = vec4(c, al * uK);
}` }));
    this.mesh = new THREE.Mesh(quad, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 32; this.group.add(this.mesh);
  }
}
export { U, rnd };
