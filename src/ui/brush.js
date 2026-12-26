// A bristle brush for flat canvases: lettering, seals, the final painting.
import { GLYPHS } from './glyphs.js';
import { clamp, hash1, lerp, makeRng, noise3, smooth } from '../core/util.js';

// Draw along points as a bundle of bristles that run dry.
export function stroke(x, pts, { w = 20, color = '#15151a', seed = 1, dry = [0.04, 0.8], taper = [0.03, 0.12], alpha = 1, bristles, wobble = 0.08, close = false } = {}) {
  const P = close ? [...pts, pts[0]] : pts, L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const tot = L[L.length - 1]; if (!(tot > 0)) return;
  const N = clamp(Math.ceil(tot / 5), 24, 420), Q = []; let k = 0;
  for (let i = 0; i <= N; i++) { const d = (i / N) * tot; while (k < L.length - 2 && L[k + 1] < d) k++; const t = (d - L[k]) / (L[k + 1] - L[k] || 1); Q.push([lerp(P[k][0], P[k + 1][0], t), lerp(P[k][1], P[k + 1][1], t)]); }
  const nr = Q.map((_, i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(N, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  const B = bristles || clamp(Math.round(w * 1.5), 10, 90), r = makeRng(Math.floor(seed * 9973) + 1);
  x.save(); x.strokeStyle = color; x.lineCap = 'round'; x.lineJoin = 'round';
  for (let j = 0; j < B; j++) {
    const u = (j / (B - 1)) * 2 - 1 + r.range(-0.04, 0.04), load = 1 - 0.5 * Math.abs(u) ** 3 + r.range(-0.24, 0.1), s0 = r.range(0, 0.02) + Math.abs(u) * taper[0] * 0.6, s1 = 1 - r.range(0, taper[1]) - Math.abs(u) * taper[1] * 0.5;
    x.lineWidth = ((2 * w) / B) * r.range(1.1, 2.0); x.globalAlpha = alpha * r.range(0.78, 1); let on = false;
    for (let i = 0; i <= N; i++) {
      const t = i / N, n = noise3(j * 0.31 + seed * 17, t * tot * 0.012, seed * 5) * 0.5 + 0.5, d = lerp(dry[0], dry[1], t), show = t >= s0 && t <= s1 && n * 0.72 + load * 0.42 > d * 1.02;
      if (show) { const p = smooth(0, taper[0] * 2 + 0.001, t) * 0.35 + 0.65, wv = w * p * (1 + wobble * Math.sin(t * 9 + seed * 6)) * lerp(1.05, 0.8, t), X = Q[i][0] + nr[i][0] * u * wv, Y = Q[i][1] + nr[i][1] * u * wv; if (!on) { x.beginPath(); x.moveTo(X, Y); on = true; } else x.lineTo(X, Y); } else if (on) { x.stroke(); on = false; }
    }
    if (on) x.stroke();
  }
  x.restore();
}
export const arc = (cx, cy, r, a0, a1, n = 90, sq = 1) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n), k = 1 + (i / n - 0.5) * 0.06; return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k * sq]; });
export function enso(x, cx, cy, r, o = {}) { stroke(x, arc(cx, cy, r, o.a0 ?? 1.95, (o.a0 ?? 1.95) + (o.turn ?? 6.0)), { w: r * 0.17, dry: [0.02, 0.86], ...o }); }

export function glyph(x, ch, px, py, size, color) { const g = GLYPHS[ch]; if (!g) return 0; x.save(); x.translate(px, py); x.scale(size / 1000, size / 1000); x.fillStyle = color || '#15151a'; x.fill(new Path2D(g[1])); x.restore(); return (g[0] * size) / 1000; }
export const svg = (ch, cls = '') => `<svg class="g ${cls}" viewBox="0 0 1000 1000" aria-hidden="true"><path d="${GLYPHS[ch][1]}"/></svg>`;

// A vermilion stamp.
export function seal(x, chars, px, py, s, color = '#c5291c', paper = '#f3ead9') {
  x.save(); x.translate(px, py); const n = chars.length, h = s * n; x.fillStyle = color; x.beginPath(); x.roundRect(0, 0, s, h, s * 0.1); x.fill(); x.globalCompositeOperation = 'source-atop'; [...chars].forEach((c, i) => glyph(x, c, s * 0.08, i * s + s * 0.06, s * 0.84, paper));
  const r = makeRng(7); x.fillStyle = paper; for (let i = 0; i < 90 * n; i++) { x.globalAlpha = r.range(0.1, 0.55); const q = r.range(0.004, 0.018) * s; x.fillRect(r() * s, r() * h, q, q); } x.restore();
}

// Lettering that bleeds into the paper and later dries away.
export class Ink {
  constructor(cv, w, h) { this.cv = cv; cv.width = w; cv.height = h; this.x = cv.getContext('2d'); this.w = w; this.h = h; this.n = 0; }
  // draw(ctx) paints the finished mark; order(x, y) in 0..1 says when each point is reached.
  set(draw, order = (u, v) => u * 0.35 + v * 0.65) {
    const { w, h } = this, c = document.createElement('canvas'); c.width = w; c.height = h; const o = c.getContext('2d', { willReadFrequently: true }); draw(o); const d = o.getImageData(0, 0, w, h).data, idx = [], A = [], T = [], G = [], C = [];
    for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) { const i = (y * w + q) * 4; if (d[i + 3] < 6) continue; idx.push(i); A.push(d[i + 3]); C.push(d[i], d[i + 1], d[i + 2]); const n = noise3(q * 0.021, y * 0.021, 3) * 0.5 + 0.5, f = noise3(q * 0.16, y * 0.05, 9) * 0.5 + 0.5; T.push(clamp(order(q / w, y / h)) * 0.8 + n * 0.14 + f * 0.05); G.push(n * 0.65 + f * 0.35); }
    this.idx = Uint32Array.from(idx); this.A = Uint8Array.from(A); this.C = Uint8Array.from(C); this.T = Float32Array.from(T); this.G = Float32Array.from(G); this.im = this.x.createImageData(w, h); this.last = -1; return this;
  }
  // k: how much has been written. out: how much has faded.
  paint(k, out = 0) {
    const key = k * 1000 + out; if (key === this.last || !this.idx) return; this.last = key; const { idx, A, T, G, C, im } = this, D = im.data;
    for (let i = 0; i < idx.length; i++) { const o = idx[i]; let a = (k * 1.12 - T[i]) * 9; a = a < 0 ? 0 : a > 1 ? 1 : a; if (out > 0) { let e = (G[i] - out * 1.3 + 0.24) * 4.4; e = e < 0 ? 0 : e > 1 ? 1 : e; a *= e; } D[o] = C[i * 3]; D[o + 1] = C[i * 3 + 1]; D[o + 2] = C[i * 3 + 2]; D[o + 3] = A[i] * a; }
    this.x.putImageData(im, 0, 0);
  }
}
export { hash1 };
