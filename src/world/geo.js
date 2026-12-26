// Procedural geometry: karst peaks, trees, gates, pagodas, boats.
import * as THREE from 'three';
import { TAU, clamp, fbm3, lerp, makeRng, mixRgb, noise3, ridge3, smooth } from '../core/util.js';

// ---------------------------------------------------------------- builder
// Accumulates primitives into one buffer: position, normal, colour + ink tone.
export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.x = []; this.m = new THREE.Matrix4(); this.stack = []; }
  push(m) { this.stack.push(this.m.clone()); this.m.multiply(m); return this; }
  pop() { this.m = this.stack.pop(); return this; }
  at(x, y, z, ry = 0, rx = 0, rz = 0, s = 1) {
    const sc = typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s);
    return this.push(new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), sc));
  }
  add(geo, rgb = [1, 1, 1], tone = 0.8, extra = null) {
    const g = geo, base = this.p.length / 3, pos = g.attributes.position, nor = g.attributes.normal;
    const nm = _nm.getNormalMatrix(this.m), flip = this.m.determinant() < 0;
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(this.m); this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); this.n.push(_v.x, _v.y, _v.z);
      this.c.push(rgb[0], rgb[1], rgb[2], tone);
      if (extra) this.x.push(...extra);
    }
    const idx = g.index;
    const cnt = idx ? idx.count : pos.count;
    for (let i = 0; i < cnt; i += 3) {
      const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
      if (flip) this.i.push(base + a, base + c, base + b); else this.i.push(base + a, base + b, base + c);
    }
    return this;
  }
  box(w, h, d, rgb, tone) { return this.add(new THREE.BoxGeometry(w, h, d), rgb, tone); }
  cyl(r0, r1, h, rgb, tone, seg = 10) { return this.add(new THREE.CylinderGeometry(r1, r0, h, seg, 1), rgb, tone); }
  tube(pts, radii, rgb, tone, seg = 7) { return this.add(tubeGeo(pts, radii, seg), rgb, tone); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4));
    if (this.x.length) g.setAttribute('extra', new THREE.Float32BufferAttribute(this.x, 4));
    g.setIndex(this.i);
    return g;
  }
}
const _s = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _nm = new THREE.Matrix3();

// Tapered tube through points, with parallel-transported rings.
export function tubeGeo(pts, radii, seg = 7, caps = true) {
  const P = pts.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p)));
  const pos = [], nor = [], idx = [];
  const t = new THREE.Vector3(), n = new THREE.Vector3(), b = new THREE.Vector3(), prev = new THREE.Vector3();
  for (let i = 0; i < P.length; i++) {
    t.subVectors(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]).normalize();
    if (i === 0) { n.set(0, 1, 0); if (Math.abs(t.y) > 0.9) n.set(1, 0, 0); } else n.copy(prev);
    n.addScaledVector(t, -n.dot(t)).normalize(); prev.copy(n);
    b.crossVectors(t, n);
    const r = Array.isArray(radii) ? radii[i] : radii(i / (P.length - 1));
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * TAU, c = Math.cos(a), s = Math.sin(a);
      const nx = n.x * c + b.x * s, ny = n.y * c + b.y * s, nz = n.z * c + b.z * s;
      pos.push(P[i].x + nx * r, P[i].y + ny * r, P[i].z + nz * r); nor.push(nx, ny, nz);
    }
  }
  for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * seg + j, c = i * seg + ((j + 1) % seg);
    idx.push(a, c, a + seg, c, c + seg, a + seg);
  }
  if (caps) for (const [r, flip] of [[0, true], [P.length - 1, false]]) for (let j = 1; j < seg - 1; j++) {
    const a = r * seg; if (flip) idx.push(a, a + j + 1, a + j); else idx.push(a, a + j, a + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

// ---------------------------------------------------------------- mountains
// Unit-height peaks, radius about .3, with fluted walls and grown-over ledges.
export function peakGeo(seed, kind, radial, rows) {
  const r = makeRng(seed), ox = r() * 50, oy = r() * 50, oz = r() * 50;
  const lean = [r.range(-0.12, 0.12), r.range(-0.12, 0.12)];
  const squash = r.range(0.68, 1), bulge = r.range(0.3, 0.6);
  const pos = [], idx = [];
  const prof = {
    tower: (v) => 0.27 * (1 - v ** 7) ** 0.5 * (1.12 - 0.3 * v + 0.13 * Math.sin((v + bulge) * 5)),
    cone: (v) => 0.4 * (1 - v ** 1.65) ** 0.85 * (1 + 0.18 * Math.sin(v * 6 + bulge * 4)),
    crag: (v) => 0.36 * (1 - v ** 2.6) ** 0.72 * (1.05 - 0.25 * v),
    islet: (v) => 0.95 * (1 - v ** 1.8) ** 0.8,
  }[kind];
  const rough = { tower: 0.34, cone: 0.3, crag: 0.5, islet: 0.26 }[kind];
  for (let j = 0; j <= rows; j++) {
    const v0 = j / rows, v = v0 ** 0.92;
    const rb = prof(Math.min(v, 0.9999));
    for (let i = 0; i < radial; i++) {
      const a = (i / radial) * TAU, c = Math.cos(a), s = Math.sin(a);
      const lobes = fbm3(c * 1.15 + ox, s * 1.15 + oy, v * 1.7 + oz, 3);
      const flute = ridge3(c * 2.7 + ox, s * 2.7 + oz, v * 0.9 + oy, 3);
      const step = v * (kind === 'tower' ? 6.5 : 4.5) + lobes * 2.2;
      const ledge = smooth(0.55, 1, step - Math.floor(step));
      let rr = rb * (1 + rough * lobes * 1.5 + (flute - 0.55) * 0.3 - ledge * (kind === 'islet' ? 0.11 : 0.075));
      rr = Math.max(rr, 0.004);
      const mx = lean[0] * v * v + noise3(ox, v * 2.2, 3.3) * 0.09 * v, mz = lean[1] * v * v + noise3(oy, v * 2.2, 8.1) * 0.09 * v;
      const y = v + lobes * 0.05 * smooth(0.4, 1, v) + flute * 0.012;
      pos.push(c * rr + mx, y, s * rr * squash + mz);
    }
  }
  const top = pos.length / 3 - radial;
  // Close the crown onto its own centre.
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < radial; i++) { cx += pos[(top + i) * 3]; cy += pos[(top + i) * 3 + 1]; cz += pos[(top + i) * 3 + 2]; }
  pos.push(cx / radial, cy / radial + 0.004, cz / radial);
  for (let j = 0; j < rows; j++) for (let i = 0; i < radial; i++) {
    const a = j * radial + i, b = j * radial + ((i + 1) % radial);
    idx.push(a, a + radial, b, b, a + radial, b + radial);
  }
  for (let i = 0; i < radial; i++) idx.push(top + i, top + radial, top + ((i + 1) % radial));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Where trees may cling: upward-facing vertices, scattered and spread out.
export function anchors(g, count, seed, minY = 0.3, minUp = 0.42) {
  const r = makeRng(seed), p = g.attributes.position, n = g.attributes.normal, out = [];
  for (let tries = 0; tries < 4000 && out.length < count; tries++) {
    const i = Math.floor(r() * p.count), y = p.getY(i);
    if (n.getY(i) < minUp || y < minY) continue;
    const a = [p.getX(i), y, p.getZ(i)];
    if (out.some((o) => Math.hypot(o[0] - a[0], (o[1] - a[1]) * 0.5, o[2] - a[2]) < 0.05)) continue;
    out.push(a);
  }
  return out;
}

// ---------------------------------------------------------------- trees
// Trunk triangles plus foliage dabs that turn to face the viewer.
// `card`: corner.xy, atlas cell, ambient occlusion. Cell < 0 marks solid wood.
export function treeGeo(seed, kind) {
  const r = makeRng(seed);
  const pos = [], nor = [], card = [], idx = [];
  const wood = (pts, radii, seg = 5) => {
    const g = tubeGeo(pts, radii, seg, false), base = pos.length / 3, P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); card.push(0, 0, -1, 1); }
    for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
  };
  const dab = (x, y, z, nx, ny, nz, size, cell, ao, flat = 1) => {
    const base = pos.length / 3, a = flat < 1 ? r.range(-0.25, 0.25) : r() * TAU, c = Math.cos(a) * size, s = Math.sin(a) * size;
    const l = Math.hypot(nx, ny, nz) || 1;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      pos.push(x, y, z); nor.push(nx / l, ny / l, nz / l);
      card.push(u * c - v * s, (u * s + v * c) * flat, cell + (u > 0 ? 0.5 : 0) + (v > 0 ? 0.25 : 0), ao);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const blob = (x, y, z, rx, ry, rz, count, size, cell, flat = 1) => {
    for (let i = 0; i < count; i++) {
      const u = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - u * u), k = lerp(0.55, 1, r());
      const nx = Math.cos(a) * q, ny = u, nz = Math.sin(a) * q;
      dab(x + nx * rx * k, y + ny * ry * k, z + nz * rz * k, nx, ny + 0.25, nz, size * r.range(0.75, 1.2), cell, clamp(0.55 + ny * 0.45, 0.1, 1), flat);
    }
  };
  if (kind === 'blossom') {
    const bend = r.range(-0.25, 0.25), bend2 = r.range(-0.2, 0.2);
    const t = [[0, -0.06, 0], [bend * 0.4, 0.18, bend2 * 0.3], [bend, 0.36, bend2], [bend * 0.7, 0.52, bend2 * 1.3]];
    wood(t, [0.055, 0.042, 0.033, 0.02], 6);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + r() * 0.7, d = r.range(0.25, 0.42), h = r.range(0.55, 0.78);
      const e = [bend * 0.8 + Math.cos(a) * d, h, bend2 + Math.sin(a) * d];
      wood([[bend * 0.95, 0.36 + i * 0.03, bend2], [lerp(bend, e[0], 0.55), h - 0.12, lerp(bend2, e[2], 0.55)], e], [0.022, 0.014, 0.006], 4);
      blob(e[0], e[1] + 0.05, e[2], 0.25, 0.17, 0.25, 11, 0.15, 0);
    }
    blob(bend * 0.8, 0.86, bend2, 0.28, 0.17, 0.28, 13, 0.16, 0);
  } else if (kind === 'pine') {
    // Huangshan pine: crooked trunk, flat cloud-like shelves.
    const k = r.range(0.12, 0.3) * r.sign();
    const t = [[0, -0.05, 0], [k * 0.5, 0.25, 0.03], [k * 0.3, 0.5, -0.03], [k * 0.9, 0.74, 0], [k * 0.8, 0.95, 0.02]];
    wood(t, [0.045, 0.036, 0.028, 0.018, 0.006], 5);
    for (let i = 0; i < 6; i++) {
      const h = lerp(0.34, 0.98, i / 5), a = r() * TAU, d = r.range(0.12, 0.36) * (1.15 - h * 0.55);
      const tx = lerp(k * 0.4, k * 0.85, h), x = tx + Math.cos(a) * d, z = Math.sin(a) * d;
      wood([[tx, h - 0.09, 0], [x, h - 0.02, z]], [0.014, 0.006], 4);
      blob(x, h, z, 0.25 * (1.25 - h * 0.6), 0.045, 0.22 * (1.25 - h * 0.6), 8, 0.13, 2, 0.62);
    }
  } else if (kind === 'fir') {
    const k = r.range(-0.05, 0.05);
    wood([[0, -0.05, 0], [k * 0.4, 0.5, 0], [k, 1.02, 0]], [0.032, 0.02, 0.003], 5);
    for (let i = 0; i < 11; i++) {
      const u = i / 10, h = lerp(0.14, 0.99, u), w = lerp(0.31, 0.025, u ** 0.9) * r.range(0.86, 1.1), n = i > 8 ? 3 : 6;
      for (let j = 0; j < n; j++) {
        const a = (j / n) * TAU + i * 1.3 + r() * 0.5, c = Math.cos(a), q = Math.sin(a), d = r.range(0.5, 0.95);
        dab(k * h + c * w * d, h - w * 0.2 * d, q * w * d, c, 0.75, q, (0.075 + w * 0.26) * r.range(0.85, 1.15), 2, 0.25 + 0.75 * (0.35 * d + 0.65 * u), 0.8);
      }
    }
  } else if (kind === 'bamboo') {
    for (let i = 0; i < 6; i++) {
      const x = r.range(-0.17, 0.17), z = r.range(-0.17, 0.17), b = r.range(-0.12, 0.12), h = r.range(0.75, 1.05);
      wood([[x, -0.03, z], [x + b * 0.3, h * 0.5, z], [x + b, h, z + b * 0.3]], [0.011, 0.01, 0.004], 5);
      for (let j = 0; j < 6; j++) { const t = lerp(0.42, 1, j / 5); dab(x + b * t * t + r.range(-0.08, 0.08), h * t, z + r.range(-0.08, 0.08), r.range(-1, 1), 0.8, r.range(-1, 1), 0.12, 3, 0.4 + 0.6 * t, 0.85); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('card', new THREE.Float32BufferAttribute(card, 4));
  g.setIndex(idx);
  return g;
}

// Foliage atlas: four cells of brush dabs. Alpha is coverage, red is value.
export function leafAtlas() {
  const S = 512, H = S / 2, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d'), r = makeRng(77);
  const cell = (i, fn) => { x.save(); x.beginPath(); x.rect((i % 2) * H, (i >> 1) * H, H, H); x.clip(); x.translate((i % 2) * H + H / 2, (i >> 1) * H + H / 2); fn(); x.restore(); };
  const tone = () => { const v = Math.floor(r.range(150, 255)); return `rgb(${v},${v},${v})`; };
  cell(0, () => { // blossom
    for (let i = 0; i < 46; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * 92, s = r.range(9, 17); x.save(); x.translate(Math.cos(a) * d, Math.sin(a) * d); x.rotate(r() * TAU); x.fillStyle = tone();
      for (let k = 0; k < 5; k++) { x.rotate(TAU / 5); x.beginPath(); x.ellipse(0, s * 0.62, s * 0.42, s * 0.6, 0, 0, TAU); x.fill(); }
      x.restore();
    }
  });
  cell(1, () => { // maple
    for (let i = 0; i < 50; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * 95, s = r.range(13, 25); x.save(); x.translate(Math.cos(a) * d, Math.sin(a) * d); x.rotate(r() * TAU); x.fillStyle = tone(); x.beginPath();
      for (let k = 0; k < 10; k++) { const q = (k / 10) * TAU, l = k % 2 ? s * 0.34 : s * (k === 0 ? 0.5 : 1); x.lineTo(Math.cos(q) * l, Math.sin(q) * l); }
      x.fill(); x.restore();
    }
  });
  cell(2, () => { // needles: tufts thinning towards a ragged rim
    x.lineCap = 'round';
    for (let i = 0; i < 44; i++) {
      const q = r() * TAU, d = Math.sqrt(r()) * 74, px = Math.cos(q) * d, py = Math.sin(q) * d * 0.72, n = 13, sc = 1 - (d / 74) * 0.35;
      for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + ((k / (n - 1)) - 0.5) * 3.3, l = r.range(22, 38) * sc; x.strokeStyle = tone(); x.lineWidth = r.range(3, 5); x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
    }
  });
  cell(3, () => { // bamboo
    for (let i = 0; i < 28; i++) {
      const a = Math.PI / 2 + r.range(-1.15, 1.15), px = r.range(-70, 70), py = r.range(-92, 26), l = r.range(48, 92), w = r.range(6, 11);
      x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = tone(); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.35, w, l, 0); x.quadraticCurveTo(l * 0.35, -w, 0, 0); x.fill(); x.restore();
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.flipY = false;
  return t;
}

// ---------------------------------------------------------------- built things
const VERMILION = [0.86, 0.22, 0.13], LACQUER = [0.13, 0.11, 0.13], STONE = [0.6, 0.62, 0.64], WOOD = [0.4, 0.27, 0.2], PLASTER = [0.96, 0.92, 0.84], TILE = [0.22, 0.36, 0.42], GOLD = [0.95, 0.72, 0.3];

// Curved roof with upswept corners, square plan.
function roofGeo(w, d, h, over, seg = 10) {
  const pos = [], idx = [];
  const ring = (t) => { // t 0 eave → 1 ridge
    const k = 1 - t, sweep = k ** 1.6;
    const hw = lerp(w * 0.18, w / 2 + over, sweep * 0.72 + k * 0.28), hd = lerp(d * 0.06, d / 2 + over, sweep * 0.72 + k * 0.28);
    const y = h * (1 - k ** 0.62);
    for (let s = 0; s < 4; s++) for (let i = 0; i < seg; i++) {
      const u = (i / seg) * 2 - 1, up = Math.abs(u) ** 4 * h * 0.34 * k * k;
      const e = [[u * hw, hd], [hw, -u * hd], [-u * hw, -hd], [-hw, u * hd]][s];
      pos.push(e[0], y + up, e[1]);
    }
  };
  const R = 6, n = seg * 4;
  for (let j = 0; j <= R; j++) ring(j / R);
  for (let j = 0; j < R; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + ((i + 1) % n); idx.push(a, b, a + n, b, b + n, a + n); }
  // Underside.
  const base = pos.length / 3; pos.push(0, h * 0.05, 0);
  for (let i = 0; i < n; i++) idx.push(base, (i + 1) % n, i);
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g = g.toNonIndexed(); g.computeVertexNormals();
  return g;
}

export function toriiGeo() { // opening 2 wide, 2 tall; pillars at x = ±1.12
  const b = new Builder();
  for (const s of [-1, 1]) {
    b.at(s * 1.12, 1.02, 0, 0, 0, s * 0.035).cyl(0.105, 0.088, 2.5, VERMILION, 0.72, 14).pop();
    b.at(s * 1.16, -0.18, 0).cyl(0.15, 0.13, 0.34, LACQUER, 0.95, 14).pop();
  }
  b.at(0, 1.72, 0).box(2.72, 0.15, 0.12, VERMILION, 0.72).pop();
  b.at(0, 2.0, 0).box(0.16, 0.42, 0.09, LACQUER, 0.95).pop();
  // Curved lintel pair.
  const N = 14;
  for (let i = 0; i < N; i++) {
    const u0 = (i / N) * 2 - 1, u1 = ((i + 1) / N) * 2 - 1, y0 = u0 * u0 * 0.13, y1 = u1 * u1 * 0.13, x0 = u0 * 1.62, x1 = u1 * 1.62;
    const a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0) + 0.012;
    b.at((x0 + x1) / 2, 2.26 + (y0 + y1) / 2, 0, 0, 0, a).box(L, 0.13, 0.16, VERMILION, 0.72).pop();
    b.at((x0 + x1) / 2 * 1.05, 2.375 + (y0 + y1) / 2 * 1.12, 0, 0, 0, a).box(L * 1.06, 0.1, 0.23, LACQUER, 0.95).pop();
  }
  return b.build();
}

export function pagodaGeo(tiers = 5) {
  const b = new Builder();
  b.at(0, 0.06, 0).box(1.5, 0.12, 1.5, STONE, 0.35).pop();
  let y = 0.12;
  for (let i = 0; i < tiers; i++) {
    const k = 1 - i * 0.12, w = 0.92 * k, h = 0.3 * (1 - i * 0.04);
    b.at(0, y + h / 2, 0).box(w * 0.9, h, w * 0.9, PLASTER, 0.12).pop();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.at(sx * w * 0.45, y + h / 2, sz * w * 0.45).cyl(0.032, 0.032, h, VERMILION, 0.7, 6).pop();
    for (let q = 0; q < 4; q++) b.at(0, y + h * 0.42, 0, q * Math.PI / 2).at(0, 0, w * 0.452).box(w * 0.26, h * 0.7, 0.02, [1.6, 1.05, 0.45], 0.55).pop().pop();
    for (let q = 0; q < 4; q++) b.at(0, y + h * 0.94, 0, q * Math.PI / 2).at(0, 0, w * 0.46).box(w * 1.0, 0.035, 0.035, VERMILION, 0.7).pop().pop();
    b.at(0, y + h, 0).add(roofGeo(w, w, 0.19, 0.27 * k), TILE, 0.88).pop();
    y += h + 0.13;
  }
  b.at(0, y + 0.3, 0).cyl(0.026, 0.008, 0.62, GOLD, 0.8, 6).pop();
  for (let i = 0; i < 5; i++) b.at(0, y + 0.14 + i * 0.07, 0).cyl(0.062 - i * 0.008, 0.062 - i * 0.008, 0.016, GOLD, 0.8, 10).pop();
  return b.build();
}

export function pavilionGeo() {
  const b = new Builder();
  b.at(0, 0.05, 0).box(1.3, 0.1, 1.3, STONE, 0.35).pop();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.at(sx * 0.48, 0.4, sz * 0.48).cyl(0.045, 0.04, 0.7, VERMILION, 0.7, 8).pop();
  for (let q = 0; q < 4; q++) b.at(0, 0.7, 0, q * Math.PI / 2).at(0, 0, 0.48).box(1.0, 0.05, 0.05, VERMILION, 0.7).pop().pop();
  b.at(0, 0.74, 0).add(roofGeo(1.0, 1.0, 0.42, 0.3), TILE, 0.9).pop();
  b.at(0, 1.2, 0).add(new THREE.SphereGeometry(0.06, 8, 6), GOLD, 0.8).pop();
  return b.build();
}

export function boatGeo() {
  const b = new Builder();
  const N = 12, pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const u = (i / N) * 2 - 1, w = 0.24 * (1 - u ** 4) ** 0.6, y = 0.2 + u * u * 0.22;
    pos.push(u * 1.3, y, -w, u * 1.3, 0.02 + u ** 4 * 0.2, -w * 0.5, u * 1.3, 0.02 + u ** 4 * 0.2, w * 0.5, u * 1.3, y, w);
    if (i < N) for (let k = 0; k < 3; k++) { const a = i * 4 + k; idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
  }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals();
  b.add(g, WOOD, 0.85);
  // Woven canopy, a lantern, and a figure in a straw hat.
  const can = new THREE.CylinderGeometry(0.25, 0.25, 0.8, 10, 1, true, 0, Math.PI); can.rotateZ(Math.PI / 2); can.rotateX(-Math.PI / 2);
  b.at(-0.1, 0.18, 0).add(can, [0.62, 0.5, 0.34], 0.7).pop();
  b.at(0.72, 0.42, 0).cyl(0.09, 0.05, 0.36, [0.25, 0.3, 0.4], 0.9, 8).pop();
  b.at(0.72, 0.68, 0).cyl(0.17, 0.01, 0.1, [0.85, 0.72, 0.45], 0.75, 12).pop();
  b.tube([[0.85, 0.5, 0.1], [0.9, 1.35, 0.32]], [0.012, 0.01], WOOD, 0.9, 4);
  b.at(-1.18, 0.62, 0).add(new THREE.SphereGeometry(0.085, 8, 8), [2.6, 1.5, 0.6], 0.5).pop();
  return b.build();
}

export function lanternGeo() { // floating paper lantern, unit height
  const b = new Builder();
  const pts = []; for (let i = 0; i <= 8; i++) { const v = i / 8; pts.push(new THREE.Vector2(0.24 + Math.sin(v * Math.PI) * 0.15, v * 0.86)); }
  b.add(new THREE.LatheGeometry(pts, 10), [2.6, 1.25, 0.42], 0.25);
  b.at(0, 0, 0).cyl(0.22, 0.25, 0.05, LACQUER, 0.9, 10).pop();
  b.at(0, 0.88, 0).cyl(0.25, 0.2, 0.05, LACQUER, 0.9, 10).pop();
  return b.build();
}

export function stoneLanternGeo() {
  const b = new Builder();
  b.at(0, 0.08, 0).cyl(0.24, 0.2, 0.16, STONE, 0.45, 6).pop();
  b.at(0, 0.36, 0).cyl(0.09, 0.08, 0.44, STONE, 0.45, 8).pop();
  b.at(0, 0.61, 0).cyl(0.13, 0.22, 0.08, STONE, 0.5, 6).pop();
  b.at(0, 0.74, 0).cyl(0.14, 0.14, 0.18, [2.4, 1.4, 0.6], 0.3, 6).pop();
  b.at(0, 0.89, 0).cyl(0.31, 0.06, 0.14, STONE, 0.75, 6).pop();
  b.at(0, 0.99, 0).add(new THREE.SphereGeometry(0.055, 8, 6), STONE, 0.75).pop();
  return b.build();
}

// Arched stone bridge, spans x from -1 to 1.
export function bridgeGeo() {
  const b = new Builder(), N = 22;
  for (let i = 0; i < N; i++) {
    const u0 = (i / N) * 2 - 1, u1 = ((i + 1) / N) * 2 - 1, f = (u) => 0.24 * (1 - u * u), y0 = f(u0), y1 = f(u1), a = Math.atan2(y1 - y0, u1 - u0), L = Math.hypot(u1 - u0, y1 - y0) * 1.03;
    b.at((u0 + u1) / 2, (y0 + y1) / 2, 0, 0, 0, a).box(L, 0.035, 0.2, WOOD, 0.8).pop();
    for (const s of [-1, 1]) {
      b.at((u0 + u1) / 2, (y0 + y1) / 2 + 0.085, s * 0.095, 0, 0, a).box(L, 0.012, 0.014, VERMILION, 0.7).pop();
      if (i % 2 === 0) b.at(u0, y0 + 0.055, s * 0.095).box(0.014, 0.1, 0.016, VERMILION, 0.7).pop();
    }
  }
  for (const u of [-0.98, 0.98]) for (const s of [-1, 1]) b.at(u, 0.09, s * 0.1).cyl(0.018, 0.018, 0.2, GOLD, 0.8, 6).pop();
  return b.build();
}

// A moon bridge wide enough for a dragon. Two units long, rise .42.
export function moonBridgeGeo() {
  const b = new Builder(), N = 44, f = (u) => 0.42 * (1 - u * u) - 0.03;
  for (let i = 0; i < N; i++) {
    const u0 = (i / N) * 2 - 1, u1 = ((i + 1) / N) * 2 - 1, y0 = f(u0), y1 = f(u1), a = Math.atan2(y1 - y0, u1 - u0), L = Math.hypot(u1 - u0, y1 - y0) * 1.04, x = (u0 + u1) / 2, y = (y0 + y1) / 2;
    b.at(x, y, 0, 0, 0, a).box(L, 0.016, 0.13, WOOD, 0.8).pop();
    for (const s of [-1, 1]) {
      b.at(x, y - 0.014, s * 0.05, 0, 0, a).box(L, 0.02, 0.012, VERMILION, 0.72).pop();
      b.at(x, y + 0.036, s * 0.064, 0, 0, a).box(L, 0.006, 0.007, VERMILION, 0.7).pop();
      b.at(x, y + 0.021, s * 0.064, 0, 0, a).box(L, 0.004, 0.004, VERMILION, 0.7).pop();
      if (i % 2 === 0) { b.at(u0, y0 + 0.022, s * 0.064).box(0.006, 0.042, 0.008, VERMILION, 0.7).pop(); if (i % 6 === 0) b.at(u0, y0 + 0.052, s * 0.064).cyl(0.0015, 0.007, 0.018, GOLD, 0.8, 6).pop(); }
    }
  }
  for (const u of [0.42, 0.6, 0.76, 0.9]) for (const e of [-1, 1]) { const h = f(u); for (const s of [-1, 1]) b.at(u * e, h / 2 - 0.03, s * 0.045).cyl(0.0085, 0.011, h + 0.06, VERMILION, 0.72, 8).pop(); b.at(u * e, h * 0.62, 0).box(0.008, 0.012, 0.12, VERMILION, 0.72).pop(); }
  return b.build();
}

export function reedGeo(seed) {
  const r = makeRng(seed), pos = [], nor = [], card = [], idx = [];
  for (let i = 0; i < 16; i++) {
    const x = r.range(-0.5, 0.5), z = r.range(-0.5, 0.5), h = r.range(0.5, 1.1), b = r.range(-0.3, 0.3), w = 0.018, base = pos.length / 3;
    for (let k = 0; k <= 3; k++) { const t = k / 3; for (const s of [-1, 1]) { pos.push(x + b * t * t + s * w * (1 - t * 0.9), h * t, z); nor.push(0, 0.6, 0.8); card.push(0, 0, -2, t); } }
    for (let k = 0; k < 3; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('card', new THREE.Float32BufferAttribute(card, 4)); g.setIndex(idx);
  return g;
}
export { mixRgb };
