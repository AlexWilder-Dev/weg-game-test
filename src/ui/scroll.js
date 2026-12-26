// The finished painting: every circle you closed becomes a blossom on one
// branch, and the last one holds the sun.
import { arc, glyph, seal, stroke } from './brush.js';
import { TAU, clamp, fbm3, lerp, makeRng, noise3, smooth } from '../core/util.js';

const INK = '#17161a';
const TINT = [['#d84f7c', '#f7c3d0'], ['#2f8f63', '#cfe6a6'], ['#cf3b1c', '#f5b765'], ['#4a78ab', '#d5e5f1'], ['#c22a1a', '#f3a27c']];
const W = 1200, H = 1600;

function paper(x) {
  const n = document.createElement('canvas'), w = 240, h = 320; n.width = w; n.height = h; const c = n.getContext('2d'), im = c.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const f = fbm3(i * 0.02, j * 0.02, 4, 4) * 9 + (noise3(i * 0.6, j * 0.13, 8) + noise3(i * 0.11, j * 0.7, 2)) * 3.2, e = smooth(0.72, 1.05, Math.hypot(i / w - 0.5, j / h - 0.5) * 1.5) * 22, o = (j * w + i) * 4; im.data[o] = 243 + f - e; im.data[o + 1] = 234 + f - e * 1.15; im.data[o + 2] = 215 + f - e * 1.5; im.data[o + 3] = 255; }
  c.putImageData(im, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(n, 0, 0, W, H);
  const r = makeRng(12); x.lineWidth = 0.8; for (let i = 0; i < 340; i++) { const a = r() * TAU, l = r.range(8, 40), px = r() * W, py = r() * H; x.strokeStyle = r() < 0.5 ? 'rgba(255,252,240,.5)' : 'rgba(120,96,60,.16)'; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * l * 0.5 + r.range(-6, 6), py + Math.sin(a) * l * 0.5 + r.range(-6, 6), px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
}
function hills(x) {
  for (let k = 0; k < 4; k++) {
    const y0 = 940 + k * 74, g = x.createLinearGradient(0, y0 - 190, 0, y0 + 120); g.addColorStop(0, `rgba(38,44,58,${0.15 + k * 0.035})`); g.addColorStop(1, 'rgba(38,44,58,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(-10, y0 + 140);
    for (let i = 0; i <= 160; i++) { const u = i / 160, q = noise3(u * 3.4 + k * 9, k * 3.3, 1), t = Math.max(0, noise3(u * 6.5 + k * 4, 7, k)) ** 0.6; x.lineTo(u * W, y0 - (0.35 + q * 0.5) * 120 - t * 150 * (1 - k * 0.16) + noise3(u * 60, k, 5) * 7); } x.lineTo(W + 10, y0 + 140); x.fill();
  }
}
function sun(x, cx, cy, r) {
  const g = makeRng(5); x.save(); x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.clip(); x.fillStyle = 'rgba(206,52,30,.86)'; x.fillRect(cx - r, cy - r, r * 2, r * 2);
  for (let i = 0; i < 90; i++) { const y = cy - r + g() * r * 2; x.strokeStyle = g() < 0.5 ? 'rgba(236,104,52,.13)' : 'rgba(150,20,18,.10)'; x.lineWidth = g.range(2, 16); x.beginPath(); x.moveTo(cx - r, y); x.bezierCurveTo(cx - r * 0.3, y + g.range(-14, 14), cx + r * 0.3, y + g.range(-14, 14), cx + r, y + g.range(-10, 10)); x.stroke(); }
  x.restore();
}
const curve = (P, n = 60) => { const o = []; for (let i = 0; i <= n; i++) { const s = (i / n) * (P.length - 1), k = Math.min(P.length - 2, Math.floor(s)), q = s - k, a = P[Math.max(0, k - 1)], b = P[k], c = P[k + 1], d = P[Math.min(P.length - 1, k + 2)]; o.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * q + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * q * q + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * q ** 3))); } return o; };

// Plum blossom: a wash pooled at the rim, five soft folds, a crown of stamens.
function blossom(x, P, px, py, R, T, c, r) {
  const gold = c.k >= 94, trace = (k) => { x.beginPath(); P.forEach((q, i) => { const X = px + (q[0] - px) * k, Y = py + (q[1] - py) * k; i ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.closePath(); }, a0 = r() * TAU;
  x.save(); trace(1); x.globalAlpha = 0.92; x.fillStyle = '#fbf3e6'; x.fill(); x.clip();
  const g = x.createRadialGradient(px, py, R * 0.08, px, py, R * 1.08); g.addColorStop(0, '#fff6ea'); g.addColorStop(0.34, T[1]); g.addColorStop(0.8, T[1]); g.addColorStop(1, T[0]); x.globalAlpha = 0.86; x.fillStyle = g; x.fillRect(px - R * 2, py - R * 2, R * 4, R * 4);
  for (let i = 0; i < 5; i++) { const a = a0 + (i / 5) * TAU + r.range(-0.12, 0.12), bx = px + Math.cos(a) * R * 1.05, by = py + Math.sin(a) * R * 1.05, h = x.createRadialGradient(bx, by, 0, bx, by, R * 0.62); h.addColorStop(0, T[0]); h.addColorStop(1, T[0] + '00'); x.globalAlpha = 0.5; x.fillStyle = h; x.fillRect(px - R * 2, py - R * 2, R * 4, R * 4); x.globalAlpha = 0.55; x.strokeStyle = T[0]; x.lineWidth = Math.max(0.8, R * 0.035); x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo(px + Math.cos(a + 0.12) * R * 0.75, py + Math.sin(a + 0.12) * R * 0.75, px + Math.cos(a) * R * 0.46, py + Math.sin(a) * R * 0.46); x.stroke(); }
  x.restore(); stroke(x, P, { w: R * 0.045 + 0.7, color: T[0], seed: r() * 50, dry: [0.0, 0.5], bristles: 5, close: true });
  const n = Math.min(17, 8 + c.n), tip = gold ? '#c8921f' : INK; x.save(); x.strokeStyle = tip; x.fillStyle = tip; x.lineWidth = Math.max(0.7, R * 0.024);
  for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU + r.range(-0.1, 0.1), l = R * r.range(0.3, 0.52), X = px + Math.cos(a) * l, Y = py + Math.sin(a) * l; x.globalAlpha = 0.72; x.beginPath(); x.moveTo(px + Math.cos(a) * R * 0.08, py + Math.sin(a) * R * 0.08); x.lineTo(X, Y); x.stroke(); x.globalAlpha = 0.95; x.beginPath(); x.arc(X, Y, Math.max(1, R * 0.045), 0, TAU); x.fill(); }
  x.restore(); if (gold) stroke(x, arc(px, py, R * 1.14, a0, a0 + 5.7, 36), { w: 1.7, color: '#c8921f', seed: r() * 50, dry: [0, 0.55], bristles: 4 });
}

export function compose(cv, g) {
  cv.width = W; cv.height = H; const x = cv.getContext('2d'), r = makeRng(2024); paper(x);
  const sig = g.signature || g.gallery[g.gallery.length - 1] || { p: arc(0, 0, 1, 0, TAU, 40).flat(), k: 90 }; hills(x); sun(x, 600, 560, 168);
  // The last circle, exactly as it was drawn.
  const pts = []; for (let i = 0; i < sig.p.length; i += 2) pts.push([600 + sig.p[i] * 325, 560 - sig.p[i + 1] * 325]); const e0 = pts[0]; pts.push([lerp(pts[pts.length - 1][0], e0[0], 0.4), lerp(pts[pts.length - 1][1], e0[1], 0.4)]);
  stroke(x, pts, { w: 46, color: INK, seed: 4.2, dry: [0.02, 0.88], bristles: 84, taper: [0.03, 0.1] });
  // One branch, many twigs.
  const main = [[-40, 1350], [150, 1292], [330, 1236], [520, 1190], [700, 1096], [880, 1052], [1040, 960], [1230, 905]], twigs = [[[210, 1276], [260, 1180], [345, 1120], [390, 1040]], [[430, 1214], [520, 1270], [640, 1296], [742, 1356]], [[640, 1130], [668, 1040], [742, 980], [768, 902]], [[860, 1058], [950, 1108], [1060, 1112], [1150, 1160]], [[330, 1236], [390, 1310], [470, 1366]], [[960, 1010], [985, 930], [1050, 872]], [[60, 1318], [90, 1230], [150, 1176]]];
  const lines = [curve(main, 90), ...twigs.map((t) => curve(t, 40))]; lines.forEach((l, i) => stroke(x, l, { w: i ? 8 : 24, color: INK, seed: 7 + i, dry: i ? [0.05, 0.7] : [0.0, 0.62], taper: [0.02, i ? 0.4 : 0.05], bristles: i ? 12 : 34 }));
  const placed = [], list = [...g.gallery].sort((a, b) => b.n + b.k * 0.02 - a.n - a.k * 0.02).slice(0, 130);
  const crowd = clamp(Math.sqrt(58 / Math.max(1, list.length)), 0.66, 1.2);
  for (const c of list) {
    const R = crowd * clamp(17 + 5 * c.n + (c.k >= 94 ? 6 : 0), 19, 56); let best = null;
    for (let t = 0; t < 26; t++) { const l = lines[r() < 0.36 ? 0 : 1 + Math.floor(r() * (lines.length - 1))], p = l[Math.floor(lerp(0.08, 1, r()) * (l.length - 1))], a = r() * TAU, d = r() * (R * 0.9 + 14), q = [p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d - 4], gap = placed.reduce((m, o) => Math.min(m, Math.hypot(o[0] - q[0], o[1] - q[1]) - (o[2] + R) * 0.86), 99) - (q[0] < 40 || q[0] > W - 40 ? 60 : 0) - (q[0] > 880 && q[1] > 1310 ? 200 : 0); if (!best || gap > best.gap) best = { q, gap }; if (gap > 4) break; }
    placed.push([...best.q, R]); const [px, py] = best.q, T = TINT[c.a] || TINT[0], P = []; for (let i = 0; i < c.p.length; i += 2) P.push([px + c.p[i] * R, py - c.p[i + 1] * R]);
    blossom(x, P, px, py, R, T, c, r);
  }
  // A few petals already on the wind, clear of the last circle, the words and the seal.
  for (let i = 0; i < 46; i++) { const T = TINT[Math.floor(r() * 5)], px = r.range(30, W - 30), py = lerp(700, 1540, r() ** 0.7), s = r.range(4, 10); if (Math.hypot(px - 600, py - 560) < 400 || (py > 1430 && px < 900) || (py > 1320 && px > 1010)) continue; x.save(); x.translate(px, py); x.rotate(r() * TAU); x.globalAlpha = r.range(0.35, 0.8); x.fillStyle = T[r() < 0.5 ? 0 : 1]; x.beginPath(); x.ellipse(0, 0, s, s * 0.52, 0, 0, TAU); x.fill(); x.restore(); }
  x.fillStyle = INK; x.textBaseline = 'alphabetic'; x.font = '700 30px "Shippori Mincho", serif'; x.letterSpacing = '7px'; x.fillText('ENSŌ', 74, 1492); x.letterSpacing = '0.6px'; x.font = '500 23px "Shippori Mincho", serif';
  const d = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }); x.fillText(`Last circle ${sig.k}% round   ·   ${g.circles} circles drawn   ·   ${d}`, 74, 1530);
  seal(x, '円相', 1052, 1396, 76); void glyph;
}
