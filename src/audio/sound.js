// The score. It listens to the painting: in ink it plays the dark in-scale, and
// as colour returns two notes rise a half step and the same tune turns bright.
import { SR, bell, brush, buffer, drum, hz, loopNoise, pluck, room, section, sweep, wood } from './voices.js';
import { TAU, clamp, lerp, makeRng, smooth } from '../core/util.js';

const T = (s) => s.split(/[\s|]+/).filter(Boolean).map((k) => { const [d, b] = k.split(':'); return [d === '-' ? null : +d, +b]; });
const IN = [0, 1, 5, 7, 8], YO = [0, 2, 5, 7, 9], HIRA = [0, 2, 3, 7, 8], MAJ = [0, 2, 4, 7, 9];
const P1 = [[0, 3, 5, 6], [2, 5, 7, 8], [0, 3, 5, 7], [3, 5, 8, 10], [0, 3, 5, 6], [2, 5, 7, 9], [3, 5, 8, 10], [0, 3, 5, 8]];
const P2 = [[0, 3, 5, 7], [4, 7, 9, 10], [0, 3, 5, 7], [3, 6, 8, 10], [0, 3, 5, 7], [4, 7, 9, 12], [3, 6, 8, 10], [0, 3, 5, 8]];
const SONG = {
  spring: [T('3:2 4:1 3:1 | 2:1 1:1 0:2 | 0:1 1:1 2:1 3:1 | 4:1.5 3:.5 3:2 | 5:2 6:1 5:1 | 4:1 3:1 2:2 | 3:1 2:1 1:1 0:1 | 1:1 0:3'), T('5:2 7:1 6:1 | 5:1 4:1 3:2 | 4:1 5:1 6:1 5:1 | 3:3 -:1 | 5:2 7:1 8:1 | 7:1 6:1 5:2 | 4:1 3:1 2:1 1:1 | 0:3 -:1')],
  summer: [T('0:.5 2:.5 3:1 4:.5 3:.5 2:1 | 0:.5 2:.5 3:1 5:2 | 7:1 6:.5 5:.5 4:1 3:1 | 4:.5 3:.5 2:1 3:2 | 0:.5 2:.5 3:1 4:.5 3:.5 5:1 | 7:1.5 8:.5 7:2 | 6:1 5:1 4:.5 3:.5 2:1 | 1:1 0:3'), T('8:3 7:1 | 6:1 7:1 5:2 | 6:1.5 5:.5 4:1 3:1 | 5:3 -:1 | 8:2 10:1 9:1 | 8:1 7:1 5:2 | 4:1 5:1 3:1 2:1 | 0:3 -:1')],
  autumn: [T('5:.5 4:.5 3:.5 4:.5 5:1 3:1 | 2:.5 3:.5 4:1 3:2 | 5:.5 4:.5 3:.5 4:.5 5:1 7:1 | 8:1.5 7:.5 5:2 | 7:.5 8:.5 7:.5 5:.5 4:1 5:1 | 3:.5 4:.5 3:.5 2:.5 0:2 | 2:1 3:1 4:1 5:1 | 3:1 5:3'), T('0:1 2:1 3:2 | 4:1 3:1 2:2 | 3:1 5:1 7:2 | 6:1 5:3 | 7:1 8:1 10:2 | 9:1 8:1 7:2 | 5:1 4:1 3:1 2:1 | 0:3 -:1')],
  winter: [T('4:3 3:1 | 2:2 1:2 | 0:3 -:1 | 2:2 3:2 | 4:3 5:1 | 4:2 2:2 | 1:3 0:1 | 0:3 -:1'), T('7:3 8:1 | 7:2 5:2 | 4:3 3:1 | 5:3 -:1 | 8:2 7:2 | 5:2 4:2 | 3:1 2:1 1:2 | 0:3 -:1')],
};
SONG.circle = SONG.spring;
const ACTS = [
  { song: 'spring', bpm: 90, boss: 112, root: 50, ink: IN, sun: YO, prog: P1 }, { song: 'summer', bpm: 104, boss: 126, root: 52, ink: IN, sun: YO, prog: P1 },
  { song: 'autumn', bpm: 112, boss: 128, root: 45, ink: HIRA, sun: MAJ, prog: P2 }, { song: 'winter', bpm: 78, boss: 108, root: 48, ink: HIRA, sun: YO, prog: P2 },
  { song: 'circle', bpm: 92, boss: 134, root: 50, ink: IN, sun: MAJ, prog: P1 },
];
// Which note of the chord on which sixteenth.
const ARP = [['0.....2...3.....', '0...1.....2...3.', '....3...2.....1.'], ['0.1.2.3.2.1.3.2.', '0.2.1.3.4.3.2.1.', '0.1.3.2.1.2.4.3.'], ['0.12.32.1.23.21.', '0.1.2.34.32.1.2.', '0.31.2.40.21.3.2'], ['0123432143215432', '0213243542312010', '0121232345432321']];
const BOSSRIFF = ['0.00.0.10.00.2.1', '0.00.3.20.00.1.0', '0.05.0.40.03.2.1', '0.00.1.00.00.5.4'];
const LOOK = 0.2;

export class Sound {
  constructor() { this.v = {}; this.vol = [0.8, 0.9]; this.flow = 0; this.still = 0; this.E = 0; this.mode = 'title'; this.act = 0; this.n = 0; this.next = 0; this.rng = makeRng(88); this.phase = 0; this.clock = 0; this.latch = [0, 0, 0, 0, 0]; this.arps = [0, 0]; this.lit = 0; this.held = false; this.prepare(); }

  // Carve the instruments a few at a time so the title never hitches.
  async prepare() {
    const v = this.v, set = (k, f) => [k, f];
    this.jobs = [
      ...[38, 45, 52, 59, 66, 73, 80, 87].map((m) => set('koto' + m, () => pluck(m, { secs: m < 50 ? 3 : m < 70 ? 2.5 : 1.8, t60: m < 50 ? 3.4 : m < 70 ? 2.6 : 1.7, bright: lerp(0.62, 0.5, (m - 38) / 50) }))),
      set('taiko', () => drum({ f0: 128, f1: 70, t: 0.44, slap: 0.62, slapF: 1200, secs: 1 })), set('chu', () => drum({ f0: 190, f1: 104, drop: 0.03, t: 0.42, slap: 0.6, slapF: 1500, secs: 0.8 })), set('shime', () => drum({ f0: 420, f1: 318, drop: 0.012, t: 0.13, slap: 0.9, slapF: 4200, slapT: 0.012, secs: 0.3, drive: 1.2 })),
      set('oda', () => drum({ f0: 92, f1: 49, drop: 0.06, t: 1.05, slap: 0.5, slapF: 520, slapT: 0.045, secs: 2, drive: 2.6 })), set('kachi', () => wood([1180, 1730, 2890], 0.022, 0.16)), set('hyo', () => wood([1820, 2410, 4120], 0.05, 0.4, 0.8)), set('bone', () => wood([720, 1190, 1960], 0.03, 0.2, 0.7)),
      set('rin', () => bell(74)), set('bigbell', () => bell(43, 7.5, { parts: [[1, 1, 7], [2.02, 0.7, 5.5], [2.76, 0.5, 4], [4.1, 0.34, 2.6], [5.6, 0.2, 1.4], [7.9, 0.1, 0.8]], beat: 0.8, soft: 0.008 })), set('kane', () => bell(86, 0.7, { parts: [[1, 1, 0.5], [1.52, 0.7, 0.34], [2.7, 0.5, 0.2], [4.3, 0.25, 0.1]], beat: 7 })),
      ...[36, 43].map((m) => set('shami' + m, () => pluck(m + 12, { secs: 0.9, t60: 0.7, bright: 0.92, pos: 0.07, pick: 1.1, buzz: 0.35, res: [[240, 5, 9], [620, 6, 5], [1500, 8, 3]] }))),
      ...[50, 62, 74].map((m) => set('str' + m, () => section(m, { cut: m < 60 ? 1500 : 2300 }))), ...[62, 74].map((m) => set('sho' + m, () => section(m, { voices: 3, spread: 3, vib: 0, cut: 3400, width: 0.22 }))),
      set('brush', () => brush(0.42, 700, 3000, 900)), set('paper', () => brush(1.05, 500, 2600, 1400, 0.05)), set('whoosh', () => brush(0.36, 300, 1900, 420, 0.8)), set('dive', () => brush(0.7, 2300, 1100, 260, 0.8)), set('air', () => sweep(0.09, () => [3600, 1], 0.7)),
      set('puff', () => { const a = sweep(0.2, (t) => [lerp(900, 240, t), (1 - t) ** 3], 0.8), o = a; for (let i = 0; i < o.length; i++) o[i] += 0.7 * Math.sin(TAU * (260 - 130 * (i / o.length)) * (i / SR)) * (1 - i / o.length) ** 2; return o; }),
      set('splash', () => sweep(1.3, (t) => [lerp(2600, 500, t ** 0.5), (1 - t) ** 2.4 * Math.min(1, t * 40)], 0.6)), set('low', () => { const o = sweep(2.8, (t) => [lerp(130, 60, t), Math.min(1, t * 14) * (1 - t) ** 1.6 * (0.7 + 0.3 * Math.sin(t * 60))], 0.9); return o; }), set('snapN', () => sweep(0.5, (t) => [lerp(5200, 700, t), (1 - t) ** 7], 0.5)),
      set('roar', () => { const n = Math.floor(1.9 * SR), o = new Float32Array(n), a = sweep(1.9, (t) => [lerp(760, 300, t), 1], 1.6); let ph = 0; for (let i = 0; i < n; i++) { const t = i / n, f = lerp(92, 46, t ** 0.6) * (1 + 0.04 * Math.sin(i / 900)); ph += f / SR; const saw = (ph % 1) * 2 - 1, am = 0.55 + 0.45 * Math.sin(ph * TAU * 0.5); o[i] = Math.tanh((saw * 1.1 + a[i] * 2.4 * am) * 1.6) * Math.min(1, t * 12) * (1 - t) ** 1.3 * 0.8; } return o; }),
      set('wind', () => loopNoise(7, (t) => [380 + 240 * Math.sin(t * TAU * 2) + 120 * Math.sin(t * TAU * 5), 0.65 + 0.35 * Math.sin(t * TAU * 3 + 1)], 2.2)), set('rain', () => loopNoise(4, () => [4200, 1], 0.5)), set('breath', () => loopNoise(2.4, () => [1500, 1], 0.5)),
      set('uguisu', warbler), set('semi', cicada), set('mushi', cricket), set('chime', () => bell(93, 2.6, { parts: [[1, 1, 2.4], [2.76, 0.5, 1.1], [5.4, 0.2, 0.4]], beat: 2.2 })), 
      set('hall', () => room(3.4)),
    ];
    // What is heard first is made first.
    const first = ['koto52', 'koto66', 'koto73', 'hall', 'brush', 'rin', 'bigbell', 'taiko', 'paper', 'koto59', 'koto80', 'koto45', 'whoosh', 'hyo', 'wind', 'rain', 'breath'], rank = (k) => (first.indexOf(k) + 1 || 99); this.jobs.sort((a, b) => rank(a[0]) - rank(b[0]));
    let t = performance.now(); const rest = async () => { if (performance.now() - t < 5) return; await new Promise((r) => setTimeout(r, this.gap ?? (this.ctx ? 5 : 14))); t = performance.now(); };
    for (const [k, make] of this.jobs) { let r = make(); if (r.next) { let q; while (!(q = r.next()).done) await rest(); r = q.value; } v[k] = buffer(r instanceof Float32Array ? [r] : r); if (k === 'hall' && this.ctx) this.conv.buffer = v.hall; if (k === 'breath') this.beds(); await rest(); }
    this.jobs = null; this.beds();
  }

  // ---------------------------------------------------------------- the room
  open(ctx) {
    this.ctx = ctx; const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    this.out = ctx.createWaveShaper(); const cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 1.6, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); } this.out.curve = cv; const trim = g(1 / 1.6, null); this.out.connect(ctx.destination); trim.connect(this.out); const c = (this.comp = ctx.createDynamicsCompressor()); c.threshold.value = -15; c.knee.value = 12; c.ratio.value = 5; c.attack.value = 0.004; c.release.value = 0.2; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 36; hp.Q.value = 0.5; c.connect(hp); hp.connect(trim);
    this.mus = g(this.vol[0], null); this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 18000; this.lp.Q.value = 0.4; this.duck = g(1, c); this.mus.connect(this.lp); this.lp.connect(this.duck);
    this.sfx = g(this.vol[1], c); this.bed = g(this.vol[1], c); this.conv = ctx.createConvolver(); this.wet = g(0.85, c); const cut = ctx.createBiquadFilter(); cut.type = 'highpass'; cut.frequency.value = 170; cut.Q.value = 0.4; this.conv.connect(cut); cut.connect(this.wet); this.musS = g(this.vol[0], this.conv); this.sfxS = g(this.vol[1], this.conv); if (this.v.hall) this.conv.buffer = this.v.hall;
    this.next = this.now() + 0.08; this.lpF = 18000; if (!this.jobs) this.beds();
  }
  now() { return this.sim ?? this.ctx.currentTime; }
  start() { if (!this.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { this.open(new C({ latencyHint: 'interactive' })); } catch { return; } } this.ctx.resume?.(); }
  hold(v) { this.held = v; if (!this.ctx?.suspend) return; if (v) { this.duck.gain.setTargetAtTime(0, this.now(), 0.05); clearTimeout(this.hT); this.hT = setTimeout(() => this.held && this.ctx.suspend(), 260); } else { clearTimeout(this.hT); this.ctx.resume(); this.duck.gain.setTargetAtTime(1, this.now(), 0.1); } }
  volume(m, s) { this.vol = [m, s]; if (!this.ctx) return; const t = this.now(); for (const [n, v] of [[this.mus, m], [this.musS, m], [this.sfx, s], [this.sfxS, s], [this.bed, s]]) n.gain.setTargetAtTime(v, t, 0.04); }

  play(k, t, { rate = 1, gain = 1, pan = 0, send = 0.2, sfx = true, lp = 0, dur = 0, from = 0 } = {}) {
    const b = this.v[k], c = this.ctx; if (!b || !c || gain < 0.002) return null; const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; let n = s;
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.3; n.connect(f); n = f; }
    const g = c.createGain(); g.gain.value = gain; n.connect(g); n = g; if (pan) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n.connect(p); n = p; }
    n.connect(sfx ? this.sfx : this.mus); if (send) { const q = c.createGain(); q.gain.value = send; n.connect(q); q.connect(sfx ? this.sfxS : this.musS); }
    s.start(Math.max(t, 0), from); if (dur) { g.gain.setValueAtTime(gain, t + dur); g.gain.setTargetAtTime(0, t + dur, 0.06); s.stop(t + dur + 0.5); } return { s, g };
  }
  near(set, m) { let b = set[0]; for (const x of set) if (Math.abs(x - m) < Math.abs(b - m)) b = x; return b; }
  koto(m, t, g = 0.4, o = {}) { const k = this.near([38, 45, 52, 59, 66, 73, 80, 87], m); return this.play('koto' + k, t, { rate: 2 ** ((m - k) / 12) * (1 + (this.rng() - 0.5) * 0.0016), gain: g, send: 0.24, sfx: false, ...o }); }
  shami(m, t, g = 0.3, o = {}) { const k = this.near([48, 55], m) - 12; return this.play('shami' + k, t, { rate: 2 ** ((m - k - 12) / 12), gain: g, send: 0.1, sfx: false, ...o }); }
  swell(kind, set, m, t, d, g, pan = 0) {
    const k = this.near(set, m), b = this.v[kind + k], c = this.ctx; if (!b) return; const s = c.createBufferSource(), e = c.createGain(), p = c.createStereoPanner(); s.buffer = b; s.loop = true; s.loopStart = 0.3; s.loopEnd = 4.7; s.playbackRate.value = 2 ** ((m - k) / 12); p.pan.value = pan;
    e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + Math.min(1.1, d * 0.4)); e.gain.setValueAtTime(g, t + d * 0.8); e.gain.linearRampToValueAtTime(0.0001, t + d + 0.9); s.connect(e); e.connect(p); p.connect(this.mus); const q = c.createGain(); q.gain.value = 0.5; p.connect(q); q.connect(this.musS); s.start(t, this.rng() * 2); s.stop(t + d + 1);
  }
  // Shakuhachi: a breath, a bent pitch, a slow vibrato that arrives late.
  flute(m, t, d, g = 0.2, from = null, o = {}) {
    const c = this.ctx, f = hz(m); if (!this.wave) this.wave = c.createPeriodicWave(new Float32Array(8), new Float32Array([0, 1, 0.42, 0.2, 0.07, 0.05, 0.02, 0.01]));
    const w = c.createOscillator(), e = c.createGain(), v = c.createOscillator(), vg = c.createGain(), p = c.createStereoPanner(); w.setPeriodicWave(this.wave); const f0 = from ? hz(from) : f * 0.955; w.frequency.setValueAtTime(f0, t); w.frequency.setTargetAtTime(f, t + 0.012, from ? 0.028 : 0.045);
    v.frequency.value = 5 + this.rng() * 0.5; vg.gain.setValueAtTime(0, t); vg.gain.setValueAtTime(0, t + 0.22); vg.gain.linearRampToValueAtTime(f * 0.0085, t + 0.6); v.connect(vg); vg.connect(w.frequency); w.connect(e); p.pan.value = o.pan ?? 0.12; e.connect(p); p.connect(this.mus); const q = c.createGain(); q.gain.value = 0.55; p.connect(q); q.connect(this.musS);
    e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + 0.07); e.gain.linearRampToValueAtTime(g * 0.82, t + 0.2); e.gain.linearRampToValueAtTime(g * 0.95, t + Math.max(0.24, d * 0.7)); e.gain.setTargetAtTime(0.0001, t + d * 0.93, 0.07); w.start(t); v.start(t); w.stop(t + d + 0.5); v.stop(t + d + 0.5);
    if (this.v.breath) { const b = c.createBufferSource(), bp = c.createBiquadFilter(), bg = c.createGain(); b.buffer = this.v.breath; b.loop = true; bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 2.2; bg.gain.setValueAtTime(0.0001, t); bg.gain.linearRampToValueAtTime(g * 1.1, t + 0.03); bg.gain.setTargetAtTime(g * 0.24, t + 0.05, 0.06); bg.gain.setTargetAtTime(0.0001, t + d * 0.9, 0.06); b.connect(bp); bp.connect(bg); bg.connect(p); b.start(t, this.rng() * 1.5); b.stop(t + d + 0.4); }
  }

  // ---------------------------------------------------------------- the land's own voices
  beds() {
    if (!this.ctx || this.bedN || !this.v.wind || !this.v.rain) return; const c = this.ctx; this.bedN = {};
    for (const [k, f] of [['wind', 1], ['rain', 1]]) { const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.v[k]; s.loop = true; s.playbackRate.value = f; g.gain.value = 0; s.connect(g); g.connect(this.bed); s.start(this.now()); this.bedN[k] = g; }
  }
  bedTo(k, v) { const n = this.bedN?.[k]; if (!n || Math.abs((n.want ?? -1) - v) < 0.004) return; n.want = v; n.gain.setTargetAtTime(v, this.now(), 0.6); }
  call(k, t, g, rate = 1) { this.play(k, t, { gain: g, rate, pan: this.rng() * 1.6 - 0.8, send: 0.7 }); }

  // ---------------------------------------------------------------- scale and time
  get A() { return ACTS[this.act] || ACTS[0]; }
  get bpm() { const A = this.A; return this.mode === 'boss' ? A.boss : this.mode === 'title' ? 72 : this.mode === 'ask' ? 66 : this.mode === 'bloom' ? 88 : this.mode === 'end' ? 74 : this.mode === 'calm' ? A.bpm * 0.94 : A.bpm; }
  get lightness() { return this.mode === 'boss' || this.mode === 'ask' ? 0 : ['calm', 'bloom', 'end', 'title'].includes(this.mode) ? 1 : this.flow; }
  tune() { const { ink, sun } = this.A, q = this.lightness; let k = 0; for (let i = 0; i < 5; i++) this.latch[i] = ink[i] === sun[i] ? sun[i] : q > [0.34, 0.6][k++] ? sun[i] : ink[i]; }
  deg(d, oct = 0) { const i = ((d % 5) + 5) % 5; return this.A.root + this.latch[i] + 12 * (Math.floor(d / 5) + oct); }
  grid() { if (!this.ctx || this.held) return null; const now = this.now(), d = 15 / this.bpm; let t = this.next; while (t - d > now + 0.04) t -= d; return { t0: this.clock + (t - now), d }; }
  restart(mode, lead = 0.1) { this.mode = mode; this.n = 0; if (this.ctx) this.next = this.now() + lead; this.bar0 = -1; this.last = null; this.tune(); }

  season(i) { this.act = i; this.restart('season', 0.5); this.fresh = true; if (this.ctx) { const t = this.now() + 0.25; this.play('bigbell', t, { gain: 0.34, rate: 2 ** ((this.A.root - 45) / 12), send: 0.6, sfx: false }); } }
  boss(i) { this.act = i; this.restart('boss', 0.4); this.phase = 0; if (this.ctx) { const t = this.now(); this.play('oda', t + 0.02, { gain: 0.9, send: 0.5 }); this.play('bigbell', t + 0.02, { gain: 0.3, rate: 0.66, send: 0.6 }); } }
  calm() { this.restart('calm', 0.35); }
  title() { this.act = 0; this.restart('title', 0.3); }
  finale(k) { this.act = 4; this.restart(k, k === 'bloom' ? 1.1 : 0.4); if (k === 'bloom' && this.ctx) { const t = this.now(); this.play('bigbell', t, { gain: 0.6, rate: 2 ** (-5 / 12), send: 0.9 }); this.play('rin', t, { gain: 0.6, send: 0.8 }); this.play('rin', t + 0.02, { gain: 0.4, rate: 1.5, send: 0.8 }); this.play('oda', t, { gain: 1, send: 0.5 }); for (let i = 0; i < 16; i++) this.koto(this.deg(i, 0), t + 0.12 + i * 0.052, 0.34, { pan: i / 8 - 1, sfx: true }); } }

  mood(g) {
    this.clock = g.clock; if (!this.ctx) return; this.flow = g.flowS; this.still = g.still; const b = g.boss; this.phase = Math.max(0, b?.phase ?? 0); this.inFight = b?.mode === 'fight' || b?.mode === 'stagger';
    const night = g.world.season.night, f = g.dead ? 420 : lerp(18000, 560, smooth(0.05, 0.9, this.still)); if (Math.abs(f - this.lpF) > this.lpF * 0.06) { this.lpF = f; this.lp.frequency.setTargetAtTime(f, this.now(), g.dead ? 0.25 : 0.07); }
    this.bedTo('wind', (night ? 0.12 : 0.05) + clamp(g.speed / 90) * 0.06 + g.storm * 0.08); this.bedTo('rain', g.storm * 0.2); this.act < 0 || this.pump();
  }
  pump() {
    const now = this.now(); if (this.held) return; if (this.next < now - 0.25) this.next = now + 0.06;
    while (this.next < now + LOOK) { try { this.step(this.next, this.n); } catch (e) { if (!this.told) { this.told = true; console.error(e); } } this.next += 15 / this.bpm; this.n++; }
  }

  // ---------------------------------------------------------------- one sixteenth of music
  step(t, n) {
    const s = n % 16, bar = Math.floor(n / 16), b8 = bar % 8, A = this.A, r = this.rng, M = this.mode, q = 60 / this.bpm;
    if (s === 0) { this.tune(); const want = M === 'boss' ? 0.75 + 0.12 * this.phase : M === 'calm' ? 0.62 : M === 'bloom' ? 1 : M === 'title' || M === 'end' ? 0.12 : M === 'ask' ? 0 : clamp(this.flow * 1.15 + (bar > 7 ? 0.14 : 0)); this.E += (want - this.E) * (M === 'season' ? 0.5 : 1); if (bar % 2 === 0) this.arps = [Math.floor(r() * 3), Math.floor(r() * 4)]; }
    const E = this.E, ch = A.prog[b8], hum = (r() - 0.5) * 0.008, song = SONG[A.song], part = song[Math.floor(bar / 8) % 4 === 2 ? 1 : 0], swing = this.act === 2 && s % 2 ? q * 0.045 : 0; t += swing;

    // Harmony under everything.
    if (s === 0 && bar % (M === 'boss' ? 2 : 1) === 0 && M !== 'ask') {
      const d = q * 4 * (M === 'boss' ? 2 : 1), warm = clamp(this.lightness * 1.3 - 0.15), deep = M === 'boss';
      const pcs = ch.map((c) => (this.deg(c) + 120) % 12); ch.forEach((c, i) => { if (pcs.some((p, j) => j < i && [1, 11].includes((((pcs[i] - p) % 12) + 12) % 12))) return; const m = this.deg(c, i ? 1 : 0), pan = (i - 1.5) * 0.36; if (!deep) this.swell('sho', [62, 74], m + (i > 1 ? 0 : 0), t, d, 0.05 * (1 - warm * 0.55) * (i ? 1 : 0.5), pan); if (E > 0.22 || deep) this.swell('str', [50, 62, 74], m - (deep ? 12 : 0), t, d, (m < 60 ? 0.72 : 1) * (deep ? 0.052 : lerp(0.03, 0.1, clamp(E))) * (deep ? 1 : 0.45 + warm * 0.55), -pan); });
      if (M === 'bloom') this.swell('str', [50, 62, 74], this.deg(ch[2], 2), t, d, 0.07, 0.3);
    }
    if (M === 'ask') { if (s === 0) { this.play('oda', t, { gain: 0.5, send: 0.4, sfx: false }); this.swell('sho', [62, 74], this.deg(0, 1), t, q * 4, 0.05); } if (s === 3) this.play('oda', t, { gain: 0.28, send: 0.4, sfx: false }); if (bar % 2 && s === 8) this.koto(this.deg([3, 4, 2, 0][(bar >> 1) % 4], 1), t, 0.34, { send: 0.6 }); return; }

    // The tune: koto alone while the page is bare, then the flute takes it up.
    if (s === 0 && b8 === 0) { this.mel = []; let at = 0; for (const [d, len] of part) { this.mel.push([Math.round(at * 4), d, len]); at += len; } }
    if (this.mel) for (const [at, d, len] of this.mel) if (at === b8 * 16 + s && d !== null) {
      const cyc = Math.floor(bar / 8) % 4, sing = M === 'bloom' || M === 'calm' || (M === 'season' && E > 0.46 && cyc !== 1), solo = M === 'title' || M === 'end' || (M === 'season' && (E < 0.5 || cyc === 1)), hi = this.act === 2 || this.act === 3 ? 2 : 1, loud = hi > 1 ? 0.165 : 0.24;
      if (sing) { const m = this.deg(d, hi); if (len >= 1.5 && r() < 0.4) { this.flute(this.deg(d + 1, hi), t, 0.09, loud * 0.55, this.last); this.flute(m, t + 0.085, len * q - 0.085, loud, this.deg(d + 1, hi)); } else this.flute(m, t + hum, len * q, loud, this.last); this.last = m; if (M === 'bloom') { this.koto(m + 12, t, 0.2, { pan: -0.3 }); this.koto(m, t, 0.22, { pan: -0.2 }); } } else this.last = null;
      if (solo) { const m = this.deg(d, this.act === 2 ? 2 : 1), g = M === 'season' ? lerp(0.56, 0.34, E) : 0.55; this.koto(m, t + hum, g, { pan: 0.12, send: 0.4 }); if (len >= 2 && r() < 0.6) { this.koto(m, t + q * len * 0.5, g * 0.34, { pan: 0.12, send: 0.5 }); this.koto(m, t + q * len * 0.5 + 0.09, g * 0.22, { pan: 0.12, send: 0.5 }); } }
    }

    // Koto figures.
    const lvl = M === 'title' || M === 'end' ? 0 : E > 0.82 ? 3 : E > 0.52 ? 2 : E > 0.2 ? 1 : 0;
    if (M !== 'boss') {
      const c = ARP[lvl][this.arps[0]][s]; if (c !== '.' && !(bar === 0 && M === 'season')) { const i = +c, d = ch[i % 4] + 5 * Math.floor(i / 4); this.koto(this.deg(d, 1), t + hum, (lvl ? 0.22 : 0.17) * (s % 4 ? 0.8 : 1.12) * lerp(0.9, 1.2, E), { pan: -0.42 + (i % 4) * 0.12 }); if (lvl === 3 && s % 4 === 2) this.koto(this.deg(d, 2), t + hum, 0.1, { pan: 0.5 }); }
    } else {
      const c = BOSSRIFF[this.arps[1]][s], sh = [0, 0, 2, 0, 0, 3, 2, 1][b8]; if (c !== '.') this.shami(this.deg(+c + (+c ? sh : 0), 0) - (this.A.root > 48 ? 12 : 0) + 12, t, (s % 4 ? 0.26 : 0.38) * (0.8 + this.phase * 0.12), { pan: s % 2 ? 0.3 : -0.25 });
      if (this.phase > 0 && s % 2 === 0) { const a = ARP[1][this.arps[0]][s]; if (a !== '.') this.koto(this.deg(ch[+a % 4], 2), t, 0.1, { pan: 0.45 }); } if (this.phase > 1 && s === 0 && bar % 2 === 0) this.flute(this.deg([7, 6, 5, 6][(bar >> 1) % 4], 1), t, q * 7, 0.15, this.deg(5, 1), { pan: -0.3 });
    }
    // Low string.
    if (M !== 'title' && (E > 0.12 || M === 'end')) { const pat = M === 'boss' ? '0..0..0.0..0..0.' : E > 0.6 ? '0.....0...0..0..' : '0.........0.....'; if (pat[s] !== '.') { let m = this.deg(ch[0], -1); while (m < 33) m += 12; this.koto(m, t, M === 'boss' ? 0.34 : 0.27, { send: 0.08, lp: M === 'boss' ? 1400 : 1600 }); } }

    // Skin and wood.
    const hit = (k, g, o = {}) => this.play(k, t + (r() - 0.5) * 0.006, { gain: g * (0.9 + r() * 0.2), send: 0.16, sfx: false, ...o });
    if (M === 'boss') {
      const D = [['X..x..X...x.X...', 'X..x..X.x.x.X.x.'], ['X..xX..x..X.x.x.', 'X..xX.x.X.x.xxxx'], ['X.xxX.x.X.xxX.x.', 'X.xxX.xxX.xxxxxx']][Math.min(2, this.phase)][b8 % 4 === 3 ? 1 : 0][s]; if (D === 'X') { hit('taiko', 0.46); if (s === 0) hit('oda', 0.34); } else if (D === 'x') hit('chu', 0.3, { pan: 0.3 });
      if (s % 2 === 0 || this.phase > 0) hit('shime', s % 4 === 2 ? 0.17 : 0.09, { pan: -0.35 }); if (this.phase > 1 && (s === 4 || s === 12)) hit('hyo', 0.2, { pan: 0.4 }); if (this.act === 2 && '0..3..6.8..b..e.'.includes(s.toString(16)) && s % 3 === 0) hit('kane', 0.1, { pan: 0.55 });
    } else if (M === 'season' || M === 'calm' || M === 'bloom') {
      const fill = b8 === 7 && s >= 8; if (E > 0.3) { if (s % 4 === 2) hit('shime', 0.1 + E * 0.05, { pan: -0.35 }); else if (E > 0.56 && s % 2 === 0) hit('shime', 0.055, { pan: -0.35 }); }
      if (E > 0.42) { const D = (E > 0.7 ? 'X..x..X...xX..x.' : 'X.....x...X.....')[s]; if (fill && E > 0.6) hit('chu', 0.14 + (s - 8) * 0.03, { pan: 0.25 }); else if (D === 'X') hit('taiko', 0.2 + E * 0.14); else if (D === 'x') hit('chu', 0.2, { pan: 0.25 }); } if (this.act === 2 && E > 0.3 && [0, 3, 6, 10, 12].includes(s)) hit('kane', s ? 0.05 : 0.09, { pan: 0.55 }); if (E > 0.8 && s === 12 && b8 % 2) hit('hyo', 0.14, { pan: 0.4 }); if (M === 'bloom' && s === 0) hit('oda', 0.34);
    }
    if (s === 0 && b8 === 0) this.play('rin', t, { gain: 0.16, rate: 2 ** ((this.deg(0, 2) - 74) / 12), send: 0.7, sfx: false });

    // Whoever lives here.
    if (s === 0 && M !== 'boss' && M !== 'bloom') { const a = this.act, w = r(); if (a === 0 && w < 0.2) this.call('uguisu', t + r(), 0.07, 0.95 + r() * 0.12); if (a === 1 && w < 0.3 && this.flow > 0.2) this.call('semi', t + r(), 0.035, 0.96 + r() * 0.08); if (a === 2 && w < 0.34) this.call('mushi', t + r(), 0.04, 0.95 + r() * 0.1); if (a === 3 && w < 0.4) this.call('chime', t + r() * 2, 0.06, 2 ** ((this.deg(Math.floor(r() * 5), 3) - 81) / 12)); }
  }

  // ---------------------------------------------------------------- what the hands do
  // Each spirit freed is the next note up the scale, on the beat.
  note(i, n, pan = 0, big = false) {
    if (!this.ctx) return; const t = this.now() + 0.004, d = 5 + Math.min(i, 13), m = this.deg(d, 1); this.koto(m, t, 0.46, { pan: pan * 0.7, sfx: true, send: 0.35 }); this.koto(m + 12, t + 0.004, 0.16, { pan: pan * 0.7, sfx: true, send: 0.4 }); this.play('chime', t, { gain: 0.07, rate: 2 ** ((m - 81) / 12), pan, send: 0.5 });
    if (i === n - 1 && n > 2) this.play('rin', t + 0.02, { gain: 0.2, rate: 2 ** ((m - 74) / 12), pan, send: 0.7 }); if (big) { this.play('taiko', t, { gain: 0.42, send: 0.3 }); this.play('rin', t, { gain: 0.24, rate: 2 ** ((this.deg(0, 2) - 74) / 12), send: 0.7 }); }
  }
  cue(k, x = 0, o = {}) {
    if (!this.ctx) return; const t = this.now() + 0.003, r = this.rng, P = (n, p = {}) => this.play(n, t + (p.at || 0), { pan: clamp(x, -1, 1) * 0.7, ...p }), root = 2 ** ((this.deg(0, 2) - 74) / 12);
    const gliss = (a, b, st, g) => { const s = Math.sign(b - a); for (let d = a, i = 0; d !== b; d += s, i++) this.koto(this.deg(d, 1), t + i * st, g, { sfx: true, pan: -0.5 + i * 0.08, send: 0.4 }); };
    switch (k) {
      case 'circle': if (!o.n) { P('brush', { gain: 0.16, pan: 0, rate: 0.9 + r() * 0.2 }); break; } P('brush', { gain: 0.42, pan: 0, rate: 0.85 + r() * 0.2 }); P('rin', { gain: 0.2 + Math.min(0.14, o.n * 0.02), pan: 0, rate: root, send: 0.7 }); if (o.n > 3) P('taiko', { gain: 0.5, pan: 0, send: 0.3 }); if (o.perfect) { P('rin', { gain: 0.3, pan: 0.2, rate: root * 1.498, send: 0.9, at: 0.05 }); P('rin', { gain: 0.2, pan: -0.2, rate: root * 2, send: 0.9, at: 0.11 }); P('oda', { gain: 0.5, pan: 0, send: 0.4 }); } break;
      case 'drop': P('chime', { gain: 0.1, rate: 2 ** ((this.deg(5 + Math.floor(r() * 5), 2) - 93) / 12), send: 0.3 }); P('air', { gain: 0.03 }); break;
      case 'crack': P('hyo', { gain: 0.5, rate: 0.8 }); P('chu', { gain: 0.6 }); P('snapN', { gain: 0.24 }); break;
      case 'dash': P('whoosh', { gain: 0.42, rate: 1 + r() * 0.15, pan: 0 }); P('taiko', { gain: 0.2, rate: 1.5, pan: 0, lp: 400 }); break;
      case 'hurt': P('oda', { gain: 0.9, pan: 0 }); P('splash', { gain: 0.5, rate: 0.6, pan: 0 }); this.shami(this.deg(0, 0) + 12, t, 0.5, { sfx: true }); this.shami(this.deg(0, 0) + 13, t + 0.012, 0.42, { sfx: true }); this.dip(0.35, 0.7); break;
      case 'snap': this.shami(this.deg(4, 1), t, 0.5, { sfx: true }); P('snapN', { gain: 0.5, pan: 0 }); P('kachi', { gain: 0.5, pan: 0 }); break;
      case 'gate': P('hyo', { gain: 0.42, pan: 0, send: 0.4 }); P('whoosh', { gain: 0.2, pan: 0 }); this.koto(this.deg(4 + Math.min(x, 10), 1), t + 0.02, 0.4, { sfx: true, send: 0.4 }); this.koto(this.deg(6 + Math.min(x, 10), 1), t + 0.07, 0.26, { sfx: true, send: 0.4 }); break;
      case 'still': P('dive', { gain: 0.16, rate: 0.5, pan: 0 }); P('rin', { gain: 0.14, rate: root * 0.5, pan: 0, send: 0.9 }); break; case 'stillOut': P('kachi', { gain: 0.25, pan: 0 }); break;
      case 'turn': P('paper', { gain: 0.7, pan: 0, send: 0.35 }); P('hyo', { gain: 0.3, pan: 0, at: 0.62, send: 0.5 }); break;
      case 'fell': gliss(9, -3, 0.07, 0.3); P('oda', { gain: 0.9, pan: 0, send: 0.5 }); P('bigbell', { gain: 0.3, rate: 0.7, pan: 0, send: 0.7 }); this.dip(0.15, 2.2); break; case 'rise': gliss(0, 11, 0.055, 0.28); P('brush', { gain: 0.3, pan: 0, at: 0.1 }); break;
      case 'dive': P('dive', { gain: 0.5 }); break; case 'shoot': P('puff', { gain: 0.32, rate: 0.85 + r() * 0.3 }); break;
      case 'thunder': P('low', { gain: 0.8, pan: 0, send: 0.4 }); break; case 'rumble': P('low', { gain: 0.95, rate: 0.8, pan: 0 }); break;
      case 'bolt': P('snapN', { gain: 0.8, rate: 0.7 }); P('oda', { gain: 0.8 }); P('low', { gain: 0.7, at: 0.05 }); break;
      case 'stagger': P('oda', { gain: 1, pan: 0, send: 0.6 }); P('bigbell', { gain: 0.5, pan: 0, rate: 0.75, send: 0.8 }); P('hyo', { gain: 0.5, pan: 0, send: 0.6 }); gliss(0, 10, 0.045, 0.24); this.dip(0.4, 1.2); break;
      case 'free': P('oda', { gain: 1, pan: 0, send: 0.6 }); P('bigbell', { gain: 0.6, pan: 0, rate: 2 ** ((this.A.root - 43) / 12), send: 0.9 }); this.lit = 1; { const m = this.mode; this.mode = 'calm'; this.tune(); gliss(0, 18, 0.06, 0.32); [0, 3, 5, 7].forEach((d, i) => { this.swell('str', [50, 62, 74], this.deg(d, 1), t + 0.1, 3.6, 0.14, (i - 1.5) * 0.4); P('rin', { gain: 0.16, rate: 2 ** ((this.deg(d, 2) - 74) / 12), at: 0.3 + i * 0.16, send: 0.9 }); }); this.mode = m; } this.mode = 'calm'; this.restart('calm', 3.4); break;
      case 'splash': P('splash', { gain: 0.8 }); P('oda', { gain: 0.5 }); break; case 'noose': P('brush', { gain: 0.4, rate: 0.5, pan: 0 }); P('rin', { gain: 0.16, rate: root * 1.06, pan: 0, send: 0.8 }); break;
      case 'vanish': P('dive', { gain: 0.3, rate: 1.5 }); P('chime', { gain: 0.16, rate: 1.33, send: 0.8 }); break; case 'roar': P('roar', { gain: 0.9, pan: 0, send: 0.5, rate: [1.1, 1.35, 1.2, 0.72, 0.95][this.act] || 1 }); this.dip(0.6, 0.6); break;
      case 'clap': for (let i = 0; i < 6; i++) P('bone', { gain: 0.5, at: i * 0.022, rate: 0.7 + r() * 0.6 }); P('oda', { gain: 1, pan: 0, send: 0.4 }); break; case 'slam': P('oda', { gain: 0.95, send: 0.4 }); P('low', { gain: 0.5, rate: 1.5 }); P('splash', { gain: 0.24, rate: 0.7 }); break;
      case 'eclipse': P('bigbell', { gain: 0.8, rate: 0.5, pan: 0, send: 0.9 }); P('low', { gain: 0.8, rate: 0.6, pan: 0 }); break; default:
    }
  }
  dip(to, d) { const g = this.duck.gain, t = this.now(); g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.02); g.setTargetAtTime(1, t + d * 0.4, d * 0.4); }
}

// ---------------------------------------------------------------- birds and insects
const tone = (secs, fn) => { const n = Math.floor(secs * SR), o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const [f, g] = fn(i / SR, secs); ph += (TAU * f) / SR; o[i] = Math.sin(ph) * g * 0.8; } return o; };
// Bush warbler: one long held breath, then "ke-kyo".
function warbler() { return tone(1.75, (s) => { if (s < 0.95) return [1650 + s * 40, Math.min(1, s * 5) * smooth(0.95, 0.86, s) * 0.8]; const u = s - 1.0; if (u < 0) return [2400, 0]; if (u < 0.16) return [lerp(2500, 3900, u / 0.16), Math.sin((Math.PI * u) / 0.16)]; if (u < 0.36) return [lerp(4300, 2300, (u - 0.16) / 0.2), Math.sin((Math.PI * (u - 0.16)) / 0.2)]; if (u < 0.64) return [lerp(3300, 2100, (u - 0.36) / 0.28), Math.sin((Math.PI * (u - 0.36)) / 0.28) * 0.9]; return [2000, 0]; }); }
function cicada() { const a = sweep(4.2, (t) => [4700, 1], 7), n = a.length; for (let i = 0; i < n; i++) { const s = i / SR, u = i / n; a[i] *= Math.sin(Math.PI * u) ** 0.8 * (0.45 + 0.55 * Math.sin(TAU * (2.1 + u) * s) ** 2) * (0.6 + 0.4 * Math.sin(TAU * 92 * s)); } return a; }
function cricket() { return tone(2.4, (s) => { const e = Math.sin((Math.PI * s) / 2.4); return [4150 + 25 * Math.sin(s * 11), e * (0.5 + 0.5 * Math.sin(TAU * 27 * s)) * (0.6 + 0.4 * Math.sin(TAU * 1.7 * s))]; }); }
