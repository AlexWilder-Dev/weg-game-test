// Every instrument here is grown from noise and sine. No samples.
import { TAU, clamp, lerp, makeRng } from '../core/util.js';

export const SR = 44100;
const rnd = makeRng(4242), noise = () => rnd() * 2 - 1;
export const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export function buffer(chans) { const b = new AudioBuffer({ length: chans[0].length, numberOfChannels: chans.length, sampleRate: SR }); chans.forEach((c, i) => b.copyToChannel(c, i)); return b; }
function finish(o, peak = 0.9, fade = 0.02) { let m = 1e-6; for (let i = 0; i < o.length; i++) { const a = Math.abs(o[i]); if (a > m) m = a; } const k = peak / m, f = Math.floor(fade * SR); for (let i = 0; i < o.length; i++) o[i] *= k * (i > o.length - f ? (o.length - i) / f : 1); return o; }
// Two-pole resonator added onto a dry signal: wooden bodies and skins.
function body(x, list) { const o = x.slice(); for (const [f, q, g] of list) { const r = Math.exp((-Math.PI * f) / (q * SR)), a1 = 2 * r * Math.cos((TAU * f) / SR), a2 = -r * r, k = (1 - r) * g; let y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const y = x[i] * k + a1 * y1 + a2 * y2; y2 = y1; y1 = y; o[i] += y; } } return o; }

// Plucked string: a burst of noise chasing its own tail (Karplus–Strong).
export function pluck(m, { secs = 2.6, t60 = 2.8, bright = 0.5, pos = 0.13, pick = 0.35, buzz = 0, res = [[196, 9, 5], [410, 11, 4], [890, 14, 2.4]] } = {}) {
  const f = hz(m), P = SR / f, N = Math.floor(P - 0.5), frac = P - 0.5 - N, n = Math.floor(secs * SR), d = new Float32Array(N + 2), o = new Float32Array(n);
  let lp = 0; const k = lerp(0.18, 0.95, bright), ex = new Float32Array(N + 2); for (let i = 0; i < N + 2; i++) { lp += (noise() - lp) * k; ex[i] = lp; }
  const c = Math.max(1, Math.floor(N * pos)); for (let i = 0; i < N + 2; i++) d[i] = ex[i] - ex[(i + N + 2 - c) % (N + 2)] * 0.9;
  const rho = 10 ** (-3 / (f * t60)), S = clamp(lerp(0.5, 0.14, bright) * (f < 200 ? 0.7 : 1), 0.05, 0.5); let p = 0, last = 0, ap = 0, apx = 0; const C = (1 - frac) / (1 + frac), L = N + 1;
  for (let i = 0; i < n; i++) {
    const x = d[p], y = rho * ((1 - S) * x + S * last); last = x; const z = C * y + apx - C * ap; apx = y; ap = z; d[p] = z; p = (p + 1) % L;
    o[i] = buzz ? x + buzz * Math.tanh(x * 7) * Math.exp(-i / (SR * 0.35)) : x;
  }
  for (let i = 0; i < 420; i++) o[i] += noise() * pick * (1 - i / 420) ** 3; // the pick itself
  return finish(body(o, res), 0.9, 0.12);
}

export function drum({ f0 = 95, f1 = 52, drop = 0.045, t = 0.9, tone = 1, slap = 0.5, slapF = 900, slapT = 0.02, modes = [[1.59, 0.42, 0.4], [2.14, 0.26, 0.22], [2.65, 0.14, 0.14]], drive = 1.6, secs = 1.6 }) {
  const n = Math.floor(secs * SR), o = new Float32Array(n); let ph = 0, lp = 0; const pm = modes.map(() => rnd() * TAU), k = 1 - Math.exp((-TAU * slapF) / SR);
  for (let i = 0; i < n; i++) {
    const s = i / SR, f = f1 + (f0 - f1) * Math.exp(-s / drop); ph += (TAU * f) / SR; let y = Math.sin(ph) * Math.exp((-s * 4.6) / t) * tone;
    modes.forEach(([r, g, d], j) => { pm[j] += (TAU * f * r) / SR; y += Math.sin(pm[j]) * g * Math.exp((-s * 4.6) / (t * d)); });
    lp += (noise() - lp) * k; y += lp * slap * 3.2 * Math.exp(-s / slapT); o[i] = Math.tanh(y * drive) * Math.min(1, s * 2200);
  }
  return finish(o, 0.95);
}
export function wood(fs, t, secs = 0.3, click = 0.5) { const n = Math.floor(secs * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) { const s = i / SR; let y = 0; fs.forEach((f, j) => (y += Math.sin(TAU * f * s) * Math.exp(-s / (t * (1 - j * 0.18))) * (1 - j * 0.2))); o[i] = y + noise() * click * Math.exp(-s / 0.0025); } return finish(o, 0.9); }
// Struck bronze: stretched partials, each a slightly mistuned pair so it breathes.
export function bell(m, secs = 6.5, { parts = [[1, 1, 7], [2.71, 0.62, 4.4], [5.12, 0.34, 2.4], [8.05, 0.16, 1.2], [11.4, 0.08, 0.6]], beat = 0.55, soft = 0.004 } = {}) {
  const n = Math.floor(secs * SR), f = hz(m);
  return [0, 1].map((ch) => {
    const o = new Float32Array(n);
    parts.forEach(([r, g, t], j) => {
      if (f * r > 17000) return; const q = Math.exp(-6.9 / (t * SR));
      for (const e of [-1, 1]) { const w = (TAU * (f * r + (e * beat * (1 + j * 0.4)) / 2)) / SR, p = rnd() * TAU + ch * 0.9 * e, a1 = 2 * q * Math.cos(w), a2 = -q * q; let y2 = Math.sin(p - 2 * w) * g, y1 = Math.sin(p - w) * g; for (let i = 0; i < n; i++) { const y = a1 * y1 + a2 * y2; y2 = y1; y1 = y; o[i] += y; } }
    });
    for (let i = 0; i < soft * SR; i++) o[i] *= i / (soft * SR); return finish(o, 0.7, 0.3);
  });
}
// A bowed section: detuned band-limited saws behind a gentle filter. width < 1 gives the reedy shō.
export function section(m, { secs = 5, voices = 6, spread = 9, cut = 2300, vib = 5, width = 0 } = {}) {
  const n = Math.floor(secs * SR), f = hz(m); const blep = (t, dt) => (t < dt ? ((t /= dt), t + t - t * t - 1) : t > 1 - dt ? ((t = (t - 1) / dt), t * t + t + t + 1) : 0);
  return [0, 1].map(() => {
    const o = new Float32Array(n);
    for (let v = 0; v < voices; v++) {
      const det = 2 ** (rnd.range(-spread, spread) / 1200), lr = rnd.range(0.7, 1.3), lp0 = rnd() * TAU, vr = rnd.range(4.4, 5.6), g = rnd.range(0.7, 1); let ph = rnd();
      for (let i = 0; i < n; i++) { const s = i / SR, dt = (f * det * (1 + (vib / 1731) * Math.sin(lp0 + s * TAU * vr) + 0.0012 * Math.sin(lp0 * 2 + s * lr))) / SR; ph += dt; if (ph >= 1) ph -= 1; let y = 2 * ph - 1 - blep(ph, dt); if (width) { let p2 = ph + width; if (p2 >= 1) p2 -= 1; y -= 2 * p2 - 1 - blep(p2, dt); } o[i] += y * g; }
    }
    const k = 1 - Math.exp((-TAU * cut) / SR); let a = 0, b = 0, h = 0; const hk = 1 - Math.exp((-TAU * 90) / SR); for (let i = 0; i < n; i++) { a += (o[i] - a) * k; b += (a - b) * k; h += (b - h) * hk; o[i] = b - h; }
    return finish(o, 0.6, 0.05);
  });
}
// Noise through a moving band: wind, paper, breath, brush.
export function sweep(secs, fn, q = 1.2) {
  const n = Math.floor(secs * SR), o = new Float32Array(n); let l = 0, b = 0;
  for (let i = 0; i < n; i++) { const [f, g] = fn(i / n), w = 2 * Math.sin(Math.PI * Math.min(0.22, f / SR)), h = noise() - l - b / q; b += w * h; l += w * b; o[i] = b * g; }
  return finish(o, 0.9, 0.01);
}
export function brush(secs, f0, f1, f2, grain = 0.5) { let g = 1; return sweep(secs, (t) => { if (rnd() < 0.004) g = lerp(1, rnd(), grain); const f = t < 0.45 ? lerp(f0, f1, t / 0.45) : lerp(f1, f2, (t - 0.45) / 0.55); return [f, Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 1.3 * g]; }, 0.9); }
export function loopNoise(secs, fn, q) { const o = sweep(secs, fn, q), f = Math.floor(0.4 * SR), n = o.length - f, r = new Float32Array(n); for (let i = 0; i < n; i++) r[i] = i < f ? o[i] * (i / f) + o[n + i] * (1 - i / f) : o[i]; return r; }
export function room(secs = 3.4, bright = 0.5) {
  const n = Math.floor(secs * SR); return [0, 1].map(() => { const o = new Float32Array(n); let lp = 0; for (let i = 0; i < n; i++) { const s = i / SR, k = lerp(0.75, 0.05, Math.min(1, s / (secs * 0.7)) ** 0.6) * lerp(0.6, 1.2, bright); lp += (noise() - lp) * Math.min(1, k); const pre = s < 0.018 ? 0 : 1; o[i] = lp * Math.exp((-6.9 * s) / secs) * pre * (s < 0.09 ? 0.75 : 1); } for (let k = 0; k < 9; k++) { const i = Math.floor(rnd.range(0.012, 0.085) * SR); o[i] += rnd.range(-0.7, 0.7); } let e = 0; for (const v of o) e += v * v; e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) o[i] *= e; return o; });
}
