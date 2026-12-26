// Flat strands turned to face the viewer: manes, whiskers, tails, feathers, silk.
import * as THREE from 'three';
import { creatureMaterial } from './creature.js';

export class Ribbons {
  constructor(parent, strands, pts, opts = {}) {
    this.S = strands; this.K = pts;
    const n = strands * pts;
    this.c = new Float32Array(n * 3); this.w = new Float32Array(n);
    this.pos = new Float32Array(n * 6); this.nor = new Float32Array(n * 6);
    const col = new Float32Array(n * 8), rib = new Float32Array(n * 8), idx = [];
    for (let s = 0; s < strands; s++) for (let k = 0; k < pts; k++) for (let e = 0; e < 2; e++) {
      const i = (s * pts + k) * 2 + e, t = k / (pts - 1), c = opts.color ? opts.color(s, t) : [1, 1, 1, 0.9];
      col.set(c, i * 4); rib.set([t, e * 2 - 1, (s * 0.37) % 1, opts.tuft ?? 1], i * 4);
      if (k < pts - 1 && e === 0) idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
    const g = new THREE.BufferGeometry();
    this.aP = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aN = new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aP); g.setAttribute('normal', this.aN);
    this.aC = new THREE.BufferAttribute(col, 4);
    g.setAttribute('color', this.aC); g.setAttribute('rib', new THREE.BufferAttribute(rib, 4)); g.setIndex(idx);
    this.material = opts.material || creatureMaterial({
      side: THREE.DoubleSide, fog: opts.fog,
      vhead: 'in vec4 rib; out vec4 rb;', vbody: 'rb = rib;',
      fhead: 'in vec4 rb;',
      // Tips break up into bristles.
      fbody: `float br = texture(tNoise, vec2(rb.y * .16 + rb.z, rb.x * .35 + rb.z * 3.)).b;
        if (rb.w > .01 && br < smoothstep(.5, 1.02, rb.x) * .7 * rb.w) discard;
        base *= .78 + br * .5; gloss = .16;`,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  set(s, k, x, y, z, w) { const i = s * this.K + k; this.c[i * 3] = x; this.c[i * 3 + 1] = y; this.c[i * 3 + 2] = z; this.w[i] = w; }
  // cam: viewer position in this mesh's own space.
  commit(cam) {
    const { c, w, pos, nor, S, K } = this;
    for (let s = 0; s < S; s++) for (let k = 0; k < K; k++) {
      const i = s * K + k, a = (s * K + Math.max(0, k - 1)) * 3, b = (s * K + Math.min(K - 1, k + 1)) * 3, o = i * 3;
      const tx = c[b] - c[a], ty = c[b + 1] - c[a + 1], tz = c[b + 2] - c[a + 2];
      const vx = cam.x - c[o], vy = cam.y - c[o + 1], vz = cam.z - c[o + 2];
      let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx;
      const l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
      const vl = Math.hypot(vx, vy, vz) || 1, q = i * 6, h = w[i];
      pos[q] = c[o] - sx * h; pos[q + 1] = c[o + 1] - sy * h; pos[q + 2] = c[o + 2] - sz * h;
      pos[q + 3] = c[o] + sx * h; pos[q + 4] = c[o + 1] + sy * h; pos[q + 5] = c[o + 2] + sz * h;
      const nx = vx / vl, ny = vy / vl + 0.35, nz = vz / vl;
      nor[q] = nx - sx * 0.7; nor[q + 1] = ny - sy * 0.7; nor[q + 2] = nz - sz * 0.7;
      nor[q + 3] = nx + sx * 0.7; nor[q + 4] = ny + sy * 0.7; nor[q + 5] = nz + sz * 0.7;
    }
    this.aP.needsUpdate = this.aN.needsUpdate = true;
  }
}

// Hanging chain with wind: whiskers, beards, streamers.
export class Chain {
  constructor(n, len) { this.n = n; this.seg = len / (n - 1); this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.fresh = true; }
  step(dt, ax, ay, az, wind, t, seed = 0) {
    const { p, o, n, seg } = this;
    if (this.fresh) { for (let i = 0; i < n; i++) { p[i * 3] = o[i * 3] = ax; p[i * 3 + 1] = o[i * 3 + 1] = ay; p[i * 3 + 2] = o[i * 3 + 2] = az + i * seg; } this.fresh = false; }
    const dr = Math.exp(-dt * 5);
    for (let i = 1; i < n; i++) {
      const k = i * 3, g = i / n;
      const vx = (p[k] - o[k]) * dr, vy = (p[k + 1] - o[k + 1]) * dr, vz = (p[k + 2] - o[k + 2]) * dr;
      o[k] = p[k]; o[k + 1] = p[k + 1]; o[k + 2] = p[k + 2];
      const w1 = Math.sin(t * 4.1 + i * 0.75 + seed), w2 = Math.sin(t * 3.3 + i * 0.6 + seed * 2.1);
      p[k] += vx + (wind[0] + w1 * 26 * g) * dt * dt * 6; p[k + 1] += vy + (wind[1] + w2 * 22 * g) * dt * dt * 6; p[k + 2] += vz + wind[2] * dt * dt * 6;
    }
    for (let it = 0; it < 4; it++) {
      p[0] = ax; p[1] = ay; p[2] = az;
      for (let i = 1; i < n; i++) {
        const k = i * 3, j = k - 3, dx = p[k] - p[j], dy = p[k + 1] - p[j + 1], dz = p[k + 2] - p[j + 2], l = Math.hypot(dx, dy, dz) || 1e-4, f = (l - seg) / l;
        if (i === 1) { p[k] -= dx * f; p[k + 1] -= dy * f; p[k + 2] -= dz * f; } else { p[k] -= dx * f * 0.6; p[k + 1] -= dy * f * 0.6; p[k + 2] -= dz * f * 0.6; p[j] += dx * f * 0.4; p[j + 1] += dy * f * 0.4; p[j + 2] += dz * f * 0.4; }
      }
    }
  }
}
