// The scroll: land unrolls ahead of the dragon in chunks and is forgotten behind.
import * as THREE from 'three';
import { U } from '../render/shared.js';
import { TAU, clamp, fbm3, lerp, makeRng, noise3, smooth } from '../core/util.js';
import { Path } from './path.js';
import { SEASONS } from './seasons.js';
import { P, propMaterial, rockMaterial, skyMaterial, treeMaterial, waterMaterial } from './materials.js';
import { anchors, boatGeo, moonBridgeGeo, lanternGeo, leafAtlas, pagodaGeo, pavilionGeo, peakGeo, reedGeo, stoneLanternGeo, toriiGeo, treeGeo } from './geo.js';
import { Drift, Falls } from './weather.js';

export const CHUNK = 150;
const AHEAD = 11, NEAR = 4;
const CROWN = { blossom: ['blossom', 0], maple: ['blossom', 1], bamboo: ['bamboo', 3], fir: ['fir', 2], pine: ['pine', 2] };

class Pool {
  constructor(parent, geo, material, cap, own = false) {
    this.cap = cap;
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.c = own ? new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage) : null;
    this.mesh = new THREE.Mesh(this.wrap(geo), material);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    parent.add(this.mesh);
    this.n = 0;
  }
  wrap(geo) {
    const g = new THREE.InstancedBufferGeometry();
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(geo.index);
    g.setAttribute('iA', this.a); g.setAttribute('iB', this.b);
    if (this.c) g.setAttribute('iC', this.c);
    g.instanceCount = 0;
    return g;
  }
  swap(geo) { this.mesh.geometry.dispose(); this.mesh.geometry = this.wrap(geo); this.mesh.geometry.instanceCount = this.n; }
  begin() { this.n = 0; }
  put(o) {
    if (this.n >= this.cap) return;
    const i = this.n * 4, A = this.a.array, B = this.b.array;
    A[i] = o[0]; A[i + 1] = o[1]; A[i + 2] = o[2]; A[i + 3] = o[3];
    B[i] = o[4]; B[i + 1] = o[5]; B[i + 2] = o[6]; B[i + 3] = o[7];
    if (this.c) this.c.array[this.n] = o[8] || 0;
    this.n++;
  }
  end() {
    this.a.clearUpdateRanges(); this.b.clearUpdateRanges();
    if (this.n) { this.a.addUpdateRange(0, this.n * 4); this.b.addUpdateRange(0, this.n * 4); this.a.needsUpdate = this.b.needsUpdate = true; if (this.c) { this.c.clearUpdateRanges(); this.c.addUpdateRange(0, this.n); this.c.needsUpdate = true; } }
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
  }
}

export class World {
  constructor(scene, tier) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.path = new Path();
    this.chunks = new Map();
    this.season = SEASONS[0];
    this.index = 0;
    this.seed = 20260;
    this.setPieces = [];
    this.quiet = 0;

    const hi = tier.mobile ? [26, 28] : [44, 48], lo = tier.mobile ? [14, 14] : [22, 24];
    this.kinds = [];
    const add = (kind, seed, wMin) => this.kinds.push({ kind, hi: peakGeo(seed, kind, ...hi), lo: peakGeo(seed, kind, ...lo), wMin });
    add('tower', 11); add('tower', 23); add('tower', 37);
    add('cone', 5); add('cone', 17);
    add('crag', 41); add('crag', 53);
    add('islet', 61); add('islet', 71);
    for (const k of this.kinds) {
      k.spots = anchors(k.lo, k.kind === 'islet' ? 22 : 16, 7, k.kind === 'islet' ? 0.25 : 0.42, k.kind === 'islet' ? 0.5 : 0.34);
      const p = k.hi.attributes.position, c = p.count - 1;
      k.top = [p.getX(c), p.getY(c), p.getZ(c)];
    }

    const rock = rockMaterial(false), rockM = rockMaterial(true);
    for (const k of this.kinds) {
      k.pHi = new Pool(this.root, k.hi, rock, 60);
      k.pLo = new Pool(this.root, k.lo, rock, 110);
      k.pM = new Pool(this.root, k.lo, rockM, 60);
    }
    this.atlas = leafAtlas();
    this.crownGeo = {};
    const crownMat = treeMaterial(this.atlas, P.leafA, P.leafB, false), crownM = treeMaterial(this.atlas, P.leafA, P.leafB, true);
    const pineMat = treeMaterial(this.atlas, P.pineA, P.pineB, false);
    const cap = tier.mobile ? 260 : 520;
    const first = this.crownFor('blossom');
    this.crowns = [0, 1, 2].map((i) => ({ p: new Pool(this.root, first[i], crownMat, cap), m: new Pool(this.root, first[i], crownM, cap >> 1) }));
    this.pines = [101, 113].map((s) => new Pool(this.root, treeGeo(s, 'pine'), pineMat, cap));
    this.reeds = new Pool(this.root, reedGeo(3), crownMat, 160);
    const prop = propMaterial(false), propM = propMaterial(true);
    this.propMat = prop;
    const torii = toriiGeo();
    this.props = {
      torii: new Pool(this.root, torii, prop, 40, true), pagoda: new Pool(this.root, pagodaGeo(5), prop, 16, true),
      pavilion: new Pool(this.root, pavilionGeo(), prop, 20, true), boat: new Pool(this.root, boatGeo(), prop, 30, true),
      stone: new Pool(this.root, stoneLanternGeo(), prop, 60, true), bridge: new Pool(this.root, moonBridgeGeo(), prop, 8, true),
      lantern: new Pool(this.root, lanternGeo(), prop, 260, true),
    };
    this.propsM = { torii: new Pool(this.root, torii, propM, 40, true), bridge: new Pool(this.root, this.props.bridge.mesh.geometry, propM, 4, true), boat: new Pool(this.root, boatGeo(), propM, 30, true) };
    this.falls = new Falls(this.root, 30);

    this.sky = new THREE.Mesh(new THREE.IcosahedronGeometry(1500, 3), skyMaterial());
    this.sky.frustumCulled = false; this.sky.renderOrder = -100;
    scene.add(this.sky);
    this.water = new THREE.Mesh(polar(tier.mobile ? 72 : 120, tier.mobile ? 42 : 72, 2400), waterMaterial());
    this.water.frustumCulled = false; this.water.renderOrder = 5;
    scene.add(this.water);
    this.drift = new Drift(scene, tier.mobile ? 260 : 620);
    this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3(); this.f = new THREE.Vector3();
    this.path.style = (s) => this.route(s);
  }

  crownFor(tree) {
    if (this.crownGeo[tree]) return this.crownGeo[tree];
    const [kind, cell] = CROWN[tree];
    return (this.crownGeo[tree] = [201, 233, 257].map((s) => {
      const g = treeGeo(s, kind), c = g.attributes.card;
      if (kind === 'blossom' && cell !== 0) for (let i = 0; i < c.count; i++) if (c.getZ(i) >= 0) c.setZ(i, c.getZ(i) + cell);
      return g;
    }));
  }

  // Heading and altitude wander; set pieces may override.
  route(s) {
    const S = this.season, q = this.quiet; if (this.straight) return { yaw: 0, alt: S.alt + 4 };
    const yaw = (noise3(s * 0.00125, this.index * 7.7, 0.5) * 1.5 + noise3(s * 0.0033, 4.2, this.index) * 0.6) * S.bend * (1 - q * 0.75);
    let alt = S.alt + noise3(s * 0.0021, 9.1, this.index * 3.3) * 22 * (1 - q * 0.6);
    for (const p of this.setPieces) if (p.alt && s > p.s0 && s < p.s1) alt = lerp(alt, p.alt(s), smooth(p.s0, p.s0 + 200, s) * smooth(p.s1, p.s1 - 200, s));
    return { yaw, alt: Math.max(alt, S.cloudSea ? 34 : 21) };
  }

  setSeason(i, s = 0, rebuild = true) {
    this.index = i;
    const S = (this.season = SEASONS[i]);
    this.applyPalette(S);
    const g = this.crownFor(S.tree);
    this.crowns.forEach((c, j) => { c.p.swap(g[j]); c.m.swap(g[j]); });
    this.drift.setSeason(S);
    if (rebuild) this.rebuild(s);
  }

  applyPalette(S) {
    const set = (u, a) => u.value.set(a[0], a[1], a[2]);
    set(U.uPaper, S.paper); set(U.uInk, S.ink); set(U.uSkyTop, S.skyTop); set(U.uSkyHor, S.skyHor); set(U.uSkyLow, S.skyLow);
    U.uSunDir.value.set(...S.sunDir).normalize();
    set(U.uSunCol, S.sunCol); set(U.uKey, S.key); set(U.uShade, S.shade);
    U.uFog.value.set(...S.fog); U.uNight.value = S.night;
    for (const k of ['rockA', 'rockB', 'mossA', 'mossB', 'leafA', 'leafB', 'pineA', 'pineB', 'waterA', 'waterB']) set(P[k], S[k]);
    P.uSnow.value = S.snow; P.uAurora.value = S.aurora; P.uCloudSea.value = S.cloudSea; this.water.material.blendColor.setScalar(0.36 * (1 - S.cloudSea)); set(P.uSunInk, S.sunInk); P.uSunR.value = S.sunR;
  }

  // One landmark per season, met more than once.
  pieces(S) {
    const out = [], v = new THREE.Vector3(), on = (c0, s) => s >= c0 && s < c0 + CHUNK, face = (s) => { this.path.tangent(s, this.f); return Math.atan2(this.f.x, this.f.z); };
    if (S.id === 'spring') for (const s of [1150, 2700, 4300, 6100]) out.push({ s0: s - 420, s1: s + 420, alt: () => 30, keep: 70, at: s, grow: (c, c0, o, spot) => { if (on(c0, s)) { spot(s, 0, v); o.props.push(['bridge', [v.x, 0, v.z, face(s), 168, 168, 168, 0.4, 0]]); } } });
    if (S.id === 'summer') for (const s0 of [620, 2500, 4400, 6300]) out.push({ s0, s1: s0 + 760, alt: () => 40, grow: (c, c0, o, spot, r) => {
      if (c0 < s0 || c0 > s0 + 700) return;
      for (const side of [-1, 1]) for (let i = 0; i < 2; i++) { const s = c0 + (i + 0.5 + r.range(-0.2, 0.2)) * (CHUNK / 2), K = this.kinds[Math.floor(r() * 3)], h = r.range(220, 330), w = h * r.range(0.62, 0.8), rad = w * 0.34; spot(s, side * (rad + r.range(44, 58)), v); if (this.clear(v.x, v.z, rad, s) < 40) continue; o.peaks.push({ K, inst: [v.x, -h * 0.03, v.z, r() * TAU, w, h, w, r()], far: false }); if (r() < 0.75) { this.path.pos(s - 70, this.tmp2); const dx = this.tmp2.x - v.x, dz = this.tmp2.z - v.z, l = Math.hypot(dx, dz); o.falls.push([v.x + (dx / l) * rad * 0.82, 0, v.z + (dz / l) * rad * 0.82, Math.atan2(dx, dz), r.range(12, 24), h * r.range(0.5, 0.66), 1, r()]); } }
    } });
    if (S.id === 'autumn') for (const [s0, n] of [[560, 26], [2450, 16], [4000, 26], [6000, 26]]) out.push({ s0: s0 - 160, s1: s0 + n * 36 + 160, alt: () => 34, keep: 56, grow: (c, c0, o, spot) => { for (let i = 0; i < n; i++) { const s = s0 + i * 36; if (on(c0, s)) { spot(s, 0, v); o.props.push(['torii', [v.x, -2, v.z, face(s), 34, 33, 34, (i * 0.37) % 1, 0]]); } } } });
    if (S.id === 'circle') for (let k = 0; k < 7; k++) { const s = 1500 + k * 2300; out.push({ s0: s - 700, s1: s + 400, alt: () => 48, keep: 210, grow: (c, c0, o, spot) => { if (on(c0, s)) { spot(s, 0, v); o.props.push(['torii', [v.x, -60, v.z, face(s), 96, 92, 96, 0.3, 0]]); } } }); }
    return out;
  }

  rebuild(s) {
    this.chunks.clear();
    this.setPieces = this.pieces(this.season);
    this.path.replan(s); this.path.pos(s, this.tmp); const d = this.season.sunDir, l = Math.hypot(d[0], d[2]); this.vista = { x: this.tmp.x, z: this.tmp.z, fx: d[0] / l, fz: d[2] / l, k: this.season.sunR + 0.05 };
    this.lastChunk = null;
    this.stream(s);
  }

  // New heading beyond s; the land there is redrawn to match.
  reroute(now, s) { this.path.replan(s); for (const k of this.chunks.keys()) if ((k + 1) * CHUNK > s - 160) this.chunks.delete(k); this.lastChunk = null; this.stream(now); }

  stream(s) {
    const c0 = Math.floor(s / CHUNK) - 1;
    if (this.lastChunk === c0) return;
    this.lastChunk = c0;
    for (const k of this.chunks.keys()) if (k < c0) this.chunks.delete(k);
    for (let c = c0; c <= c0 + AHEAD; c++) if (!this.chunks.has(c)) this.chunks.set(c, this.grow(c));
    this.path.trim(s);
    this.pack(c0);
  }

  clear(x, z, r, s) { // horizontal distance from the rail, minus footprint
    let best = 1e9;
    for (let q = s - 420; q <= s + 640; q += 40) { this.path.pos(q, this.tmp2); best = Math.min(best, Math.hypot(this.tmp2.x - x, this.tmp2.z - z)); }
    return best - r;
  }

  grow(c) {
    const S = this.season, L = S.land, r = makeRng(this.seed + c * 7919 + this.index * 104729);
    const out = { peaks: [], crowns: [], pines: [], reeds: [], props: [], falls: [] };
    const s0 = c * CHUNK;
    const spot = (s, t, v) => { this.path.pos(s, v); this.path.tangent(s, this.f); const l = Math.hypot(this.f.x, this.f.z) || 1; v.x += (-this.f.z / l) * t; v.z += (this.f.x / l) * t; return v; };
    const pickKind = () => { const q = r(); const k = q < L.tower ? 'tower' : q < L.tower + L.cone ? 'cone' : 'crag'; const m = this.kinds.filter((x) => x.kind === k); return m[Math.floor(r() * m.length)]; };
    const open = this.quiet > 0.5 ? 0.15 : smooth(-0.32, 0.2, noise3(c * 0.31, this.index * 5.1, 2.2));
    const v = this.tmp, keep = this.setPieces.reduce((m, p) => (p.keep && s0 + CHUNK > p.s0 && s0 < p.s1 ? Math.max(m, p.keep) : m), 0);

    const peak = (t0, t1, h0, h1, far, margin) => {
      for (let tries = 0; tries < 4; tries++) {
        const K = pickKind(), side = r.sign(), h = r.range(h0, h1) * L.tall, w = h * (K.kind === 'tower' ? r.range(0.85, 1.25) : r.range(1.0, 1.55));
        const rad = w * (K.kind === 'tower' ? 0.34 : 0.46), s = s0 + r() * CHUNK;
        spot(s, side * (rad + r.range(t0, t1)), v);
        if (this.clear(v.x, v.z, rad, s) < Math.max(margin, keep)) continue;
        const V = this.vista; if (V) { const dx = v.x - V.x, dz = v.z - V.z, f = dx * V.fx + dz * V.fz; if (f > 0 && f < 2400 && Math.abs(dx * V.fz - dz * V.fx) - rad < 26 + f * V.k) continue; }
        const rot = r() * TAU, inst = [v.x, -h * 0.03, v.z, rot, w, h, w, r()];
        out.peaks.push({ K, inst, far });
        const cs = Math.cos(rot), sn = Math.sin(rot);
        const put = (a) => [v.x + (cs * a[0] + sn * a[2]) * w, a[1] * h - h * 0.03, v.z + (-sn * a[0] + cs * a[2]) * w];
        if (!far) {
          const n = Math.floor(K.spots.length * r.range(0.35, 0.9) * L.trees);
          for (let i = 0; i < n && i < K.spots.length; i++) { const p = put(K.spots[i]), z = r.range(11, 22) * (h > 200 ? 1.25 : 1); out.pines.push([p[0], p[1] - z * 0.06, p[2], r() * TAU, z, z, z, r()]); }
          if (r() < 0.16 && K.kind !== 'crag') { const p = put(K.top), z = r.range(13, 19); out.props.push(['pagoda', [p[0], p[1] - z * 0.16, p[2], r() * TAU, z, z * 1.1, z, r(), 0]]); }
          else if (r() < 0.14) { const p = put(K.top), z = r.range(9, 13); out.props.push(['pavilion', [p[0], p[1] - z * 0.2, p[2], r() * TAU, z, z, z, r(), 0]]); }
          if (K.kind !== 'cone' && (S.id === 'summer' ? r() < 0.6 : r() < 0.2)) {
            this.path.pos(s - 60, this.tmp2);
            const dx = this.tmp2.x - v.x, dz = this.tmp2.z - v.z, l = Math.hypot(dx, dz), tw = K.kind === 'tower', q = tw ? rad * r.range(0.76, 0.86) : w * 0.3;
            out.falls.push([v.x + (dx / l) * q, 0, v.z + (dz / l) * q, Math.atan2(dx, dz), r.range(7, 15), h * (tw ? r.range(0.5, 0.68) : r.range(0.3, 0.44)), 1, r()]);
          }
        }
        return;
      }
    };
    const nearN = Math.round(L.near * lerp(0.25, 1.25, open));
    for (let i = 0; i < nearN; i++) peak(8, 60, 110, 210, false, 46);
    for (let i = 0; i < L.mid; i++) peak(120, 330, 130, 270, false, 60);
    for (let i = 0; i < L.far; i++) peak(420, 980, 190, 380, true, 180);

    for (let i = 0; i < L.islets; i++) {
      const K = this.kinds[7 + Math.floor(r() * 2)], w = r.range(15, 34), h = r.range(6, 15), s = s0 + r() * CHUNK, side = r.sign();
      spot(s, side * (w + r.range(30, 105)), v);
      if (this.clear(v.x, v.z, w, s) < 28) continue;
      const rot = r() * TAU, cs = Math.cos(rot), sn = Math.sin(rot);
      out.peaks.push({ K, inst: [v.x, -1.2, v.z, rot, w, h, w, r()], far: false });
      const at = (a) => [v.x + (cs * a[0] + sn * a[2]) * w, a[1] * h - 1.2, v.z + (-sn * a[0] + cs * a[2]) * w];
      const n = Math.round(r.range(3, 7) * L.trees);
      for (let j = 0; j < n && j < K.spots.length; j++) { const p = at(K.spots[j]), z = r.range(13, 25); out.crowns.push([p[0], p[1] - 0.6, p[2], r() * TAU, z, z, z, r()]); }
      if (r() < 0.45) { const p = at(K.spots[(n + 1) % K.spots.length]); const z = r.range(3.6, 5); out.props.push(['stone', [p[0], p[1] - 0.3, p[2], r() * TAU, z, z, z, r(), 0]]); }
      if (r() < 0.3) {
        const a = Math.atan2(this.f.x, this.f.z), z = r.range(6, 9), l = Math.hypot(this.f.x, this.f.z), x = v.x + (side * this.f.z / l) * (w + 9), q = v.z - (side * this.f.x / l) * (w + 9);
        if (out.peaks.every((k) => Math.hypot(k.inst[0] - x, k.inst[2] - q) > k.inst[4] * 0.42 + 14 || k.inst[4] === w)) out.props.push(['torii', [x, -0.5, q, a, z, z, z, r(), 0]]);
      }
      for (let j = 0; j < 3; j++) { const a = r() * TAU; out.reeds.push([v.x + Math.cos(a) * w * 0.93, -0.4, v.z + Math.sin(a) * w * 0.85, r() * TAU, 5, r.range(4, 7), 5, r()]); }
    }
    if (S.cloudSea < 0.5) {
      for (let i = 0; i < 2; i++) if (r() < 0.55) { const s = s0 + r() * CHUNK; spot(s, r.sign() * r.range(14, 70), v); out.props.push(['boat', [v.x, 0, v.z, r() * TAU, 6.5, 6.5, 6.5, r(), 0]]); }
    }
    if (S.id === 'winter') for (let i = 0; i < 20; i++) { spot(s0 + r() * CHUNK, r.sign() * r.range(42, 260), v); const z = r.range(3, 6); out.props.push(['lantern', [v.x, r.range(12, 150), v.z, r() * TAU, z, z, z, r(), 1]]); }
    if (S.id === 'spring' && c > 3) for (let i = 0; i < 3; i++) if (r() < 0.4) { spot(s0 + r() * CHUNK, r.sign() * r.range(40, 160), v); const z = r.range(2.4, 3.4); out.props.push(['lantern', [v.x, r.range(8, 50), v.z, r() * TAU, z, z, z, r(), 0]]); }

    for (const p of this.setPieces) if (p.grow) p.grow(c, s0, out, spot, r, this);
    return out;
  }

  pack(c0) {
    const pools = [...this.kinds.flatMap((k) => [k.pHi, k.pLo, k.pM]), ...this.crowns.flatMap((c) => [c.p, c.m]), ...this.pines, this.reeds, ...Object.values(this.props), ...Object.values(this.propsM), this.falls];
    pools.forEach((p) => p.begin());
    const order = [...this.chunks.keys()].sort((a, b) => a - b);
    for (const c of order) {
      const d = c - c0, ch = this.chunks.get(c), near = d <= (this.near ?? NEAR), mirror = d <= NEAR + 1 && !this.season.cloudSea;
      for (const { K, inst, far } of ch.peaks) { (near && !far ? K.pHi : K.pLo).put(inst); if (mirror && !far) K.pM.put(inst); }
      ch.crowns.forEach((o, i) => { const p = this.crowns[i % 3]; p.p.put(o); if (d <= NEAR && !this.season.cloudSea) p.m.put(o); });
      if (d <= NEAR + 3) ch.pines.forEach((o, i) => this.pines[i % 2].put(o));
      if (d <= 3) ch.reeds.forEach((o) => this.reeds.put(o));
      for (const [k, o] of ch.props) { this.props[k].put(o); if (mirror) this.propsM[k]?.put(o); }
      ch.falls.forEach((o) => this.falls.put(o));
    }
    pools.forEach((p) => p.end());
  }

  update(s, dt, cam) {
    this.stream(s);
    this.sky.position.copy(cam);
    this.water.position.set(cam.x, this.season.cloudSea ? -26 : 0, cam.z);
    this.drift.update(dt, cam);
  }
}

function polar(seg, rings, R) {
  const pos = [0, 0, 0], idx = [];
  for (let j = 1; j <= rings; j++) { const q = j / rings, rr = R * (q * 0.05 + 0.95 * q ** 3.2); for (let i = 0; i < seg; i++) { const a = ((i + (j % 2) * 0.5) / seg) * TAU; pos.push(Math.cos(a) * rr, 0, Math.sin(a) * rr); } }
  for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i);
  for (let j = 0; j < rings - 1; j++) for (let i = 0; i < seg; i++) { const a = 1 + j * seg + i, b = 1 + j * seg + ((i + 1) % seg); idx.push(a, b, a + seg, b, b + seg, a + seg); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return g;
}
export { clamp, fbm3 };
