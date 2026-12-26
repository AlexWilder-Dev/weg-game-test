// Clay in code: signed distance fields meshed with naive surface nets.
import * as THREE from 'three';

export const S = {
  sphere: (p, x, y, z, r) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) - r,
  ell: (p, x, y, z, a, b, c) => {
    const X = (p[0] - x) / a, Y = (p[1] - y) / b, Z = (p[2] - z) / c, k0 = Math.hypot(X, Y, Z), k1 = Math.hypot(X / a, Y / b, Z / c);
    return k1 < 1e-9 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
  },
  cap: (p, a, b, ra, rb = ra) => {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2];
    let h = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz); h = h < 0 ? 0 : h > 1 ? 1 : h;
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
  },
  box: (p, x, y, z, a, b, c, r) => {
    const X = Math.abs(p[0] - x) - a + r, Y = Math.abs(p[1] - y) - b + r, Z = Math.abs(p[2] - z) - c + r;
    return Math.hypot(Math.max(X, 0), Math.max(Y, 0), Math.max(Z, 0)) + Math.min(Math.max(X, Y, Z), 0) - r;
  },
  add: (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; },
  cut: (a, b, k) => { const h = Math.max(k - Math.abs(-b - a), 0) / k; return Math.max(a, -b) + h * h * k * 0.25; },
};

// sdf(p) → distance. paint(p, n) → [r, g, b, inkTone].
export function sculpt({ sdf, min, max, step, paint }) {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1, ny = Math.ceil((max[1] - min[1]) / step) + 1, nz = Math.ceil((max[2] - min[2]) / step) + 1;
  const v = new Float32Array(nx * ny * nz), p = [0, 0, 0];
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let x = 0; x < nx; x++, i++) { p[0] = min[0] + x * step; p[1] = min[1] + j * step; p[2] = min[2] + k * step; v[i] = sdf(p); }
  const idx = new Int32Array(nx * ny * nz).fill(-1), pos = [], tri = [];
  const sx = 1, sy = nx, sz = nx * ny;
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const g = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + j * sy + k * sz; let m = 0;
    for (let c = 0; c < 8; c++) { g[c] = v[o + (c & 1) * sx + ((c >> 1) & 1) * sy + ((c >> 2) & 1) * sz]; if (g[c] < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let X = 0, Y = 0, Z = 0, n = 0;
    for (const [a, b] of E) {
      if ((g[a] < 0) === (g[b] < 0)) continue;
      const t = g[a] / (g[a] - g[b]);
      X += (a & 1) + ((b & 1) - (a & 1)) * t; Y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; Z += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++;
    }
    idx[o] = pos.length / 3;
    pos.push(min[0] + (i + X / n) * step, min[1] + (j + Y / n) * step, min[2] + (k + Z / n) * step);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) tri.push(a, c, b, a, d, c); else tri.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = i + j * sy + k * sz, s = v[o] < 0;
    if (s !== v[o + sx] < 0) quad(idx[o - sy - sz], idx[o - sz], idx[o], idx[o - sy], !s);
    if (s !== v[o + sy] < 0) quad(idx[o - sx - sz], idx[o - sx], idx[o], idx[o - sz], !s);
    if (s !== v[o + sz] < 0) quad(idx[o - sx - sy], idx[o - sy], idx[o], idx[o - sx], !s);
  }
  const cnt = pos.length / 3, nor = new Float32Array(cnt * 3), col = new Float32Array(cnt * 4), e = step * 0.6, q = [0, 0, 0];
  for (let i = 0; i < cnt; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const f = (a, b, c) => { q[0] = a; q[1] = b; q[2] = c; return sdf(q); };
    let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l;
    nor[i * 3] = a; nor[i * 3 + 1] = b; nor[i * 3 + 2] = c;
    // Cavity: how far the field falls short a little way out along the normal.
    const occ = Math.max(0.35, Math.min(1, 0.35 + (f(x + a * step * 3, y + b * step * 3, z + c * step * 3) / (step * 3)) * 0.65));
    q[0] = x; q[1] = y; q[2] = z;
    const r = paint ? paint(q, [a, b, c]) : [1, 1, 1, 0.8];
    col[i * 4] = r[0] * occ; col[i * 4 + 1] = r[1] * occ; col[i * 4 + 2] = r[2] * occ; col[i * 4 + 3] = Math.min(1, r[3] + (1 - occ) * 0.5);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setIndex(tri);
  return geo;
}

// Merge geometries that share position/normal/color.
export function fuse(list) {
  const pos = [], nor = [], col = [], idx = [];
  for (const g of list) {
    const base = pos.length / 3, P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array;
    for (let i = 0; i < P.length; i++) { pos.push(P[i]); nor.push(N[i]); }
    for (let i = 0; i < C.length; i++) col.push(C[i]);
    const I = g.index; for (let i = 0; i < I.count; i++) idx.push(base + I.getX(i));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}
