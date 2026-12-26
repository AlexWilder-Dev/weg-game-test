// Bodies that bend: a control polyline the vertex shader wraps a mesh around,
// and membranes stretched between moving rays for fins, wings and cloth.
import * as THREE from 'three';
import { clamp, damp } from '../core/util.js';
import { creatureMaterial } from './creature.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _t = new THREE.Vector3();
export class Spine {
  constructor(n, z0, len, big = 1) {
    this.n = n; this.big = big; this.len = len * big; this.seg = this.len / (n - 1); this.z0 = z0;
    const V = () => Array.from({ length: n }, () => new THREE.Vector3());
    this.p = V(); this.o = V(); this.u = V().map((v) => v.set(0, 1, 0)); this.roll = 0;
    this.uniforms = { uSP: { value: this.o }, uSU: { value: this.u }, uSZ: { value: new THREE.Vector2(z0, len) } };
    this.place(0, 0, 0, 0, 0, 1);
  }
  // Straight behind (x,y,z) along (dx,dy,dz).
  place(x, y, z, dx, dy, dz) { this.p.forEach((v, i) => v.set(x + dx * this.seg * i, y + dy * this.seg * i, z + dz * this.seg * i)); this.settle(0); }
  // The head moves; everything else is pulled along by the one before it.
  lead(x, y, z) {
    const p = this.p; p[0].set(x, y, z);
    for (let i = 1; i < this.n; i++) { _t.subVectors(p[i], p[i - 1]); const l = _t.length() || 1e-4; p[i].copy(p[i - 1]).addScaledVector(_t, this.seg / l); }
  }
  // Undulate sideways, growing towards the tail.
  settle(t, amp = 0, k = 0.16, w = 4, grow = 1.6) {
    const { p, o, u, n } = this;
    for (let i = 0; i < n; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)]; _t.subVectors(b, a).normalize();
      _a.set(Math.sin(this.roll), Math.cos(this.roll), 0); const d = _a.dot(_t); _a.addScaledVector(_t, -d); if (_a.lengthSq() < 0.02) _a.copy(u[Math.max(0, i - 1)]).addScaledVector(_t, -u[Math.max(0, i - 1)].dot(_t)); _a.normalize();
      u[i].lerp(_a, 0.35).normalize();
      const f = i / (n - 1), s = amp * (0.12 + f ** grow) * Math.sin(f * this.len * k - t * w); _b.crossVectors(u[i], _t).normalize(); o[i].copy(p[i]).addScaledVector(_b, s);
    }
  }
  // Frame at arc fraction f: position, tangent (towards the tail), up, right.
  at(f, out) {
    const { o, u, n } = this, s = clamp(f) * (n - 1), i = Math.min(n - 2, Math.floor(s)), q = s - i, a = o[Math.max(0, i - 1)], b = o[i], c = o[i + 1], d = o[Math.min(n - 1, i + 2)];
    const O = out || (this.F ||= { p: new THREE.Vector3(), t: new THREE.Vector3(), u: new THREE.Vector3(), r: new THREE.Vector3() }), q2 = q * q, q3 = q2 * q;
    for (const k of ['x', 'y', 'z']) { O.p[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * q + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * q2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * q3); O.t[k] = 0.5 * (c[k] - a[k] + 2 * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * q + 3 * (3 * b[k] - a[k] - 3 * c[k] + d[k]) * q2); }
    O.t.normalize(); O.u.copy(u[i]).lerp(u[i + 1], q); O.u.addScaledVector(O.t, -O.u.dot(O.t)).normalize(); O.r.crossVectors(O.u, O.t); return O;
  }
  static frame() { return { p: new THREE.Vector3(), t: new THREE.Vector3(), u: new THREE.Vector3(), r: new THREE.Vector3() }; }
  get vhead() {
    return /* glsl */ `
uniform vec3 uSP[${this.n}], uSU[${this.n}]; uniform vec2 uSZ;
void bend(inout vec3 p, inout vec3 n){
  float z = p.z - uSZ.x, s = clamp(z / uSZ.y, 0., 1.) * ${(this.n - 1).toFixed(1)}; int i = int(min(floor(s), ${(this.n - 2).toFixed(1)})); float q = s - float(i);
  vec3 a = uSP[max(i - 1, 0)], b = uSP[i], c = uSP[i + 1], d = uSP[min(i + 2, ${this.n - 1})];
  vec3 A = c - a, B = 2. * a - 5. * b + 4. * c - d, C = 3. * b - a - 3. * c + d;
  vec3 P = .5 * (2. * b + A * q + B * q * q + C * q * q * q), T = normalize(A + 2. * B * q + 3. * C * q * q), U = mix(uSU[i], uSU[i + 1], q);
  U = normalize(U - T * dot(U, T)); vec3 R = cross(U, T); float ex = z - clamp(z, 0., uSZ.y);
  p = P + (R * p.x + U * p.y + T * ex) * ${this.big.toFixed(3)}; n = R * n.x + U * n.y + T * n.z;
}`;
  }
}

// S rays of K points joined into one surface.
export class Membrane {
  constructor(parent, S, K, opts = {}) {
    this.S = S; this.K = K; const n = S * K;
    this.p = new Float32Array(n * 3); this.nr = new Float32Array(n * 3);
    const col = new Float32Array(n * 4), uv = new Float32Array(n * 4), idx = [];
    for (let s = 0; s < S; s++) for (let k = 0; k < K; k++) {
      const i = s * K + k, t = k / (K - 1), u = s / (S - 1); col.set(opts.color ? opts.color(u, t) : [1, 1, 1, 0.6], i * 4); uv.set([t, u, S, opts.fray ?? 0.8], i * 4);
      if (s < S - 1 && k < K - 1 && !(opts.split && opts.split(s))) idx.push(i, i + 1, i + K, i + 1, i + K + 1, i + K);
    }
    const g = new THREE.BufferGeometry(); this.aP = new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage); this.aN = new THREE.BufferAttribute(this.nr, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aP); g.setAttribute('normal', this.aN); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setAttribute('mv4', new THREE.BufferAttribute(uv, 4)); g.setIndex(idx);
    this.material = creatureMaterial({
      side: THREE.DoubleSide, fog: opts.fog, uniforms: opts.uniforms, vhead: 'in vec4 mv4; out vec4 mb;', vbody: 'mb = mv4;', fhead: 'in vec4 mb;' + (opts.fhead || ''),
      fbody: `float ry = abs(fract(mb.y * (mb.z - 1.)) - .5) * 2., br = texture(tNoise, vec2(mb.y * ${(opts.rays ?? 2.2).toFixed(2)}, mb.x * .22)).b;
        if (br < smoothstep(.55, 1.04, mb.x) * mb.w) discard;
        float vein = smoothstep(.72, 1., ry); base *= .82 + br * .36; base = mix(base, base * .66, vein * .6); tone = sat(tone * (.55 + .9 * smoothstep(.35, .7, br)) + vein * .35); gloss = .1;` + (opts.fbody || ''),
    });
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; parent.add(this.mesh);
  }
  set(s, k, x, y, z) { const i = (s * this.K + k) * 3; this.p[i] = x; this.p[i + 1] = y; this.p[i + 2] = z; }
  commit() {
    const { p, nr, S, K } = this;
    for (let s = 0; s < S; s++) for (let k = 0; k < K; k++) {
      const a = (Math.max(0, s - 1) * K + k) * 3, b = (Math.min(S - 1, s + 1) * K + k) * 3, c = (s * K + Math.max(0, k - 1)) * 3, d = (s * K + Math.min(K - 1, k + 1)) * 3, i = (s * K + k) * 3;
      const ax = p[b] - p[a], ay = p[b + 1] - p[a + 1], az = p[b + 2] - p[a + 2], bx = p[d] - p[c], by = p[d + 1] - p[c + 1], bz = p[d + 2] - p[c + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1; nr[i] = x / l; nr[i + 1] = y / l; nr[i + 2] = z / l;
    }
    this.aP.needsUpdate = this.aN.needsUpdate = true;
  }
}
export { damp };
