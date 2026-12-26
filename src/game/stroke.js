// Closing the circle. The body is projected through the viewer onto the plane the
// head flies in, so what counts as "inside" is exactly what the player sees.
import { clamp } from '../core/util.js';

export const MIN_ARC = 13;

export function inside(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
export function edgeDistance(poly, x, y) {
  let b = 1e9;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) b = Math.min(b, segDist(x, y, poly[j], poly[j + 1], poly[i], poly[i + 1]));
  return b;
}
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? clamp(((px - ax) * dx + (py - ay) * dy) / l) : 0;
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}
function cross(ax, ay, bx, by, cx, cy, dx, dy) {
  const d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  const d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx), d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  return d1 > 0 !== d2 > 0 && d3 > 0 !== d4 > 0;
}

export function measure(poly) {
  let A = 0, P = 0, cx = 0, cy = 0;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const k = poly[j] * poly[i + 1] - poly[i] * poly[j + 1];
    A += k; cx += (poly[j] + poly[i]) * k; cy += (poly[j + 1] + poly[i + 1]) * k;
    P += Math.hypot(poly[i] - poly[j], poly[i + 1] - poly[j + 1]);
  }
  A /= 2;
  if (Math.abs(A) < 1e-6) return { area: 0, perim: P, cx: poly[0], cy: poly[1], r: 0, round: 0, dir: 1 };
  cx /= 6 * A; cy /= 6 * A;
  // Radius statistics weighted by edge length so sampling density cannot cheat.
  let W = 0, m = 0, q = 0;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const w = Math.hypot(poly[i] - poly[j], poly[i + 1] - poly[j + 1]), r = Math.hypot((poly[i] + poly[j]) / 2 - cx, (poly[i + 1] + poly[j + 1]) / 2 - cy);
    W += w; m += w * r; q += w * r * r;
  }
  m /= W; q = Math.sqrt(Math.max(0, q / W - m * m));
  return { area: Math.abs(A), perim: P, cx, cy, r: m, round: clamp(1 - (q / m) * 1.45), dir: Math.sign(A) };
}

export class Stroke {
  constructor() { this.used = 1e9; this.q = new Float32Array(0); this.hx = null; this.preview = null; this.n = 0; }
  reset() { this.used = 1e9; this.hx = null; this.preview = null; }

  // rings: flat xyz centres from the head back, spaced ds apart. cam: viewer in the same space.
  update(rings, count, ds, len, cam, moved, minArea = 24) {
    if (this.q.length < count * 2) this.q = new Float32Array(count * 2);
    const q = this.q; let n = 0;
    for (; n < count; n++) {
      const o = n * 3, z = rings[o + 2], d = cam.z - z;
      if (d < 7) break; // slipped past the viewer: no longer part of the drawing
      const k = cam.z / d;
      q[n * 2] = cam.x + (rings[o] - cam.x) * k; q[n * 2 + 1] = cam.y + (rings[o + 1] - cam.y) * k;
    }
    this.n = n;
    this.used += moved;
    const hx = q[0], hy = q[1], px = this.hx ?? hx, py = this.hy ?? hy;
    this.hx = hx; this.hy = hy;
    this.preview = null;
    const i0 = Math.ceil(MIN_ARC / ds), i1 = Math.min(n - 2, Math.floor(Math.min(len, this.used) / ds));
    if (moved < 0.02 || i1 <= i0) return null;
    const snap = 2.1;
    let hit = -1, best = 1e9, bi = -1;
    for (let i = i0; i <= i1; i++) {
      const ax = q[i * 2], ay = q[i * 2 + 1], bx = q[i * 2 + 2], by = q[i * 2 + 3];
      const d = segDist(hx, hy, ax, ay, bx, by);
      if (d < snap || cross(px, py, hx, hy, ax, ay, bx, by)) { hit = i; if (d < 0.7) break; if (d > best) break; }
      if (d < best) { best = d; bi = i; }
    }
    if (hit >= 0) {
      const poly = this.poly(hit), m = measure(poly);
      if (m.area > minArea && (4 * Math.PI * m.area) / (m.perim * m.perim) > 0.42) { this.used = 0; return { poly, ...m, arc: hit * ds }; }
    }
    // Would-be circle: shown to the player as a promise.
    if (bi > 0 && best < 15) {
      const poly = this.poly(bi), m = measure(poly);
      if (m.area > minArea * 1.4 && (4 * Math.PI * m.area) / (m.perim * m.perim) > 0.45) this.preview = { poly, gap: best, tx: q[bi * 2], ty: q[bi * 2 + 1], ...m };
    }
    return null;
  }
  poly(end) {
    const step = Math.max(1, Math.floor(end / 90)), out = [];
    for (let i = 0; i < end; i += step) out.push(this.q[i * 2], this.q[i * 2 + 1]);
    out.push(this.q[end * 2], this.q[end * 2 + 1]);
    return out;
  }
}

export const project = (x, y, z, cam) => { const k = cam.z / Math.max(1, cam.z - z); return [cam.x + (x - cam.x) * k, cam.y + (y - cam.y) * k, k]; };
